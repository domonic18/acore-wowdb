/**
 * 法术描述文本解析（AoWoW `SpellList::parseText` 六步同源，非交互模式）：
 * ① 描述变量表 `$k=v` 替换 `$<k>`（含自引用展开）；② `$?cond[A][B]` 条件——`sN` / `aN`（是否已学会法术）一律取假分支，
 * 数值条件按算术求值；③ `${...}` 公式（跨法术引用 `$42208m1`、`$d` 换算成秒、手写算术求值器代替 PHP eval）；
 * ④ 普通变量 `$s/$m/$M/$o/$a/$t/$d/$g/$l/...`；⑤ `$l单数:复数;` 单复数；⑥ 去 `|cffXXXXXX` 颜色码，保留换行。
 * 数值按 80 级（受 MaxLevel 封顶）折算，见 `spell-values.ts`。纯函数：零数据库 / 零文件 I/O。
 */

import { formatSpellTime } from '@acore-wowdb/shared';

import type { SpellDbcTables, SpellRow } from '../extractors/spell.extractor.js';
import { MAX_PLAYER_LEVEL } from './quest-rewards.js';
import {
  applyAmountOperator,
  calculateAmountForCurrent,
  resolveDurationMs,
  type AmountOperator,
} from './spell-values.js';

export interface SpellTextContext {
  readonly spell: SpellRow;
  readonly tables: SpellDbcTables;
  /** 以 ID 索引的 Spell 表，供 `$42208m1` 这类跨法术引用 */
  readonly spellsById: ReadonlyMap<number, SpellRow>;
  /** 展示用角色等级，默认 80 */
  readonly charLevel?: number;
}

/** `$str/$agi/...` 属性变量在非交互模式下的展示名（PHP 变量名区分大小写：全大写与全小写同名，混合大小写未知） */
const STAT_LABELS: Readonly<Record<string, string>> = {
  pl: '等级',
  ap: 'AP',
  rap: 'RAP',
  sp: 'SP',
  spa: 'SPA',
  spfi: 'SPFI',
  spfr: 'SPFR',
  sph: 'SPH',
  spn: 'SPN',
  sps: 'SPS',
  bh: 'BH',
  spi: 'SPI',
  sta: 'STA',
  str: 'STR',
  agi: 'AGI',
  int: 'INT',
  ar: '护甲',
  ph: 'PH',
  pfi: 'PFI',
  pn: 'PN',
  pfr: 'PFR',
  ps: 'PS',
  pa: 'PA',
  pbh: 'PBH',
  pbhd: 'PBHD',
  hnd: 'HND',
  mws: 'MWS',
  ows: 'OWS',
  rws: 'RWS',
  mw: 'mw',
  ow: 'ow',
  rw: 'rw',
  mwb: 'mwb',
  owb: 'owb',
  rwb: 'rwb',
};

function statLabel(name: string): string | null {
  if (Object.hasOwn(STAT_LABELS, name)) return STAT_LABELS[name]!;
  const lower = name.toLowerCase();
  if (Object.hasOwn(STAT_LABELS, lower) && name === lower.toUpperCase()) {
    return lower === 'pl' || lower === 'ar' ? STAT_LABELS[lower]! : lower.toUpperCase();
  }
  return null;
}

/** 公式函数 `$abs(a)` …，PHP 布尔结果按 `true → 1 / false → ''` 转字符串 */
type FormulaValue = number | boolean;

const toNum = (v: FormulaValue): number => (typeof v === 'boolean' ? (v ? 1 : 0) : v);

const FORMULA_FUNCTIONS: Readonly<Record<string, (args: readonly number[]) => FormulaValue>> = {
  abs: ([a]) => Math.abs(toNum(a!)),
  ceil: ([a]) => Math.ceil(toNum(a!)),
  floor: ([a]) => Math.floor(toNum(a!)),
  min: ([a, b]) => Math.min(toNum(a!), toNum(b!)),
  max: ([a, b]) => Math.max(toNum(a!), toNum(b!)),
  gt: ([a, b]) => toNum(a!) > toNum(b!),
  lt: ([a, b]) => toNum(a!) < toNum(b!),
  gte: ([a, b]) => toNum(a!) >= toNum(b!),
  lte: ([a, b]) => toNum(a!) <= toNum(b!),
  eq: ([a, b]) => toNum(a!) == toNum(b!),
  cond: ([a, b, c]) => (toNum(a!) ? b! : c!),
  clamp: ([a, low, hi]) => Math.min(Math.max(toNum(a!), toNum(low!)), toNum(hi!)),
};

const FUNCTION_NAMES: ReadonlySet<string> = new Set(
  Object.keys(FORMULA_FUNCTIONS).flatMap((name) => [name, name.toUpperCase()]),
);

/** PHP 浮点转字符串：14 位有效数字并去尾零 */
function phpNumber(value: number): string {
  if (!Number.isFinite(value)) return '';
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(14)));
}

/** PHP `round()`：四舍五入远离零 */
function phpRound(value: number, precision: number): number {
  const factor = 10 ** precision;
  const scaled = value * factor;
  return (Math.sign(scaled) * Math.floor(Math.abs(scaled) + 0.5)) / factor;
}

function formatFormulaValue(value: FormulaValue): string {
  if (typeof value === 'boolean') return value ? '1' : '';
  return phpNumber(value);
}

/** PHP `sprintf` 的 `%d` / `%.Nf` / `%s`：数字参数按 PHP 规则转字符串，字符串参数原样 */
type SprintfArg = number | string;

function sprintf(format: string, ...args: readonly SprintfArg[]): string {
  let index = 0;
  return format.replace(
    /%(\.\d+)?([dfs])/g,
    (whole, precision: string | undefined, kind: string) => {
      const value = args[index++] ?? 0;
      if (kind === 's') return typeof value === 'string' ? value : phpNumber(value);
      const numeric = typeof value === 'string' ? Number(value) : value;
      if (kind === 'd') return String(Math.trunc(numeric));
      return numeric.toFixed(precision ? Number(precision.slice(1)) : 6);
    },
  ) as string;
}

/**
 * 手写算术求值器（替代 PHP `eval`）：数字、`+ - * / %`、括号、一元正负与 `$func(a, b)`；
 * 含其他字符或语法不合法时返回 null（对应 PHP eval 抛错后原样返回）。
 */
function evaluateArithmetic(expr: string): FormulaValue | null {
  const length = expr.length;
  let pos = 0;

  const skipWs = (): void => {
    while (pos < length && /\s/.test(expr[pos]!)) pos++;
  };

  const parsePrimary = (): FormulaValue | null => {
    skipWs();
    if (pos >= length) return null;
    const ch = expr[pos]!;
    if (ch === '(') {
      pos++;
      const inner = parseAdd();
      if (inner === null) return null;
      skipWs();
      if (expr[pos] !== ')') return null;
      pos++;
      return inner;
    }
    if (ch === '-') {
      pos++;
      const operand = parsePrimary();
      return operand === null ? null : -toNum(operand);
    }
    if (ch === '+') {
      pos++;
      return parsePrimary();
    }
    if (ch === '$') {
      const call = /^\$(\w+)\s*\(/.exec(expr.slice(pos));
      const fn = call ? FORMULA_FUNCTIONS[call[1]!] : undefined;
      if (!call || !fn) return null;
      pos += call[0].length;
      const args: number[] = [];
      for (;;) {
        skipWs();
        if (expr[pos] === ')') {
          pos++;
          break;
        }
        const arg = parseAdd();
        if (arg === null) return null;
        args.push(toNum(arg));
        skipWs();
        if (expr[pos] === ',') {
          pos++;
          continue;
        }
        if (expr[pos] === ')') {
          pos++;
          break;
        }
        return null;
      }
      return fn(args);
    }
    const number = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(expr.slice(pos));
    if (!number) return null;
    pos += number[0].length;
    return Number(number[0]);
  };

  const parseMul = (): FormulaValue | null => {
    let left = parsePrimary();
    if (left === null) return null;
    for (;;) {
      skipWs();
      const op = expr[pos];
      if (op !== '*' && op !== '/' && op !== '%') return left;
      pos++;
      const right = parsePrimary();
      if (right === null) return null;
      const a = toNum(left);
      const b = toNum(right);
      if (op === '*') left = a * b;
      else if (op === '/') left = b === 0 ? NaN : a / b;
      else left = b === 0 ? NaN : Math.trunc(a) % Math.trunc(b);
    }
  };

  const parseAdd = (): FormulaValue | null => {
    let left = parseMul();
    if (left === null) return null;
    for (;;) {
      skipWs();
      const op = expr[pos];
      if (op !== '+' && op !== '-') return left;
      pos++;
      const right = parseMul();
      if (right === null) return null;
      left = op === '+' ? toNum(left) + toNum(right) : toNum(left) - toNum(right);
    }
  };

  const result = parseAdd();
  if (result === null || Number.isNaN(toNum(result))) return null;
  skipWs();
  return pos === length ? result : null;
}

/** AoWoW `resolveEvaluation`：含属性变量时替换为展示名（不可求值），否则算术求值 */
function resolveEvaluation(formula: string): string {
  const vars = formula.match(/\$\w+/g) ?? [];
  const evalable = vars.every((raw) => FUNCTION_NAMES.has(raw.slice(1)));
  if (vars.length > 0 && !evalable) {
    return formula.replace(/\$(\w+)/g, (whole, name: string) => {
      if (FUNCTION_NAMES.has(name)) return name.toUpperCase();
      return statLabel(name) ?? `<UNK: $${name}>`;
    });
  }
  if (evalable && vars.length > 0) {
    const result = evaluateArithmetic(formula);
    return result === null ? formula : formatFormulaValue(result);
  }
  if (formula.includes('</dfn>') || formula.includes('<!--')) return formula;
  const result = evaluateArithmetic(formula);
  return result === null ? formula : formatFormulaValue(result);
}

/** AoWoW `matchVariableString`：`[op, oparg, lookup, var, effIdx, switch]`，不匹配返回 null */
interface VariableParts {
  readonly op: string | null;
  readonly oparg: string | null;
  readonly lookup: number | null;
  readonly variable: string | null;
  readonly effectIndex: number | null;
  readonly switchParts: readonly string[] | null;
  readonly length: number;
}

function matchVariableString(input: string): VariableParts | null {
  const gender = /^([lg])([^:]*:[^;]*);/i.exec(input);
  if (gender) {
    return {
      op: null,
      oparg: null,
      lookup: null,
      variable: gender[1]!,
      effectIndex: null,
      switchParts: gender[2]!.split(':'),
      length: gender[0].length,
    };
  }
  const basic = /^(\d+)?([a-z]|bc)([123])?\b/i.exec(input);
  if (basic) {
    return {
      op: null,
      oparg: null,
      lookup: basic[1] ? Number(basic[1]) : null,
      variable: basic[2]!,
      effectIndex: basic[3] ? Number(basic[3]) : null,
      switchParts: null,
      length: basic[0].length,
    };
  }
  const withOperator = /^(([-+*/])(\d+);)?(\d+)?(([-+*/])(\d+);)?([a-z]|bc)([123])?\b/i.exec(input);
  if (withOperator) {
    return {
      op: withOperator[6] ?? withOperator[2] ?? null,
      oparg: withOperator[7] ?? withOperator[3] ?? null,
      lookup: withOperator[4] ? Number(withOperator[4]) : null,
      variable: withOperator[8]!,
      effectIndex: withOperator[9] ? Number(withOperator[9]) : null,
      switchParts: null,
      length: withOperator[0].length,
    };
  }
  return null;
}

interface ResolvedVariable {
  readonly minPoints: string | null;
  readonly maxPoints: string | null;
  readonly fmtStringMin: string | null;
  readonly fmtStringMax: string | null;
}

const NULL_VARIABLE: ResolvedVariable = {
  minPoints: null,
  maxPoints: null,
  fmtStringMin: null,
  fmtStringMax: null,
};

const isNumericString = (value: string | null | undefined): value is string =>
  value !== null &&
  value !== undefined &&
  /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(value.trim());

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseSpellText(raw: string, ctx: SpellTextContext): string {
  const { spell, tables } = ctx;
  const charLevel = ctx.charLevel ?? MAX_PLAYER_LEVEL;
  if (!raw || raw === '[]') return '';

  const effectOf = (src: SpellRow, effIdx: number) => src.effects[effIdx - 1];
  const radiusMax = (src: SpellRow, effIdx: number): number =>
    tables.radii.get(effectOf(src, effIdx)?.radiusIndex ?? 0)?.max ?? 0;
  const rangeMaxHostile = (src: SpellRow): number => tables.ranges.get(src.rangeIndex)?.max1 ?? 0;

  const resolveVariableString = (parts: VariableParts): ResolvedVariable => {
    if (!parts.variable) return NULL_VARIABLE;
    const effIdx = parts.effectIndex ?? 1;
    let outputFmtMin = '%d';
    let outputFmtMax = '%d';
    let fmtStringMin: string | null = null;
    const fmtStringMax: string | null = null;
    let minPoints: number | null = null;
    let maxPoints: number | null = null;

    const srcSpell =
      parts.lookup && parts.lookup !== spell.id
        ? (ctx.spellsById.get(parts.lookup) ?? null)
        : spell;
    if (!srcSpell) return NULL_VARIABLE;

    const operator: AmountOperator | null =
      parts.op && '+-*/%^'.includes(parts.op) && isNumericString(parts.oparg)
        ? { op: parts.op, arg: Number(parts.oparg) }
        : null;

    switch (parts.variable) {
      case 'z':
        fmtStringMin = '<旅店>';
        break;
      case 'g':
      case 'G':
        fmtStringMin = `<${parts.switchParts?.[0] ?? ''}/${parts.switchParts?.[1] ?? ''}>`;
        break;
      case 'l':
      case 'L':
        fmtStringMin = `$l${parts.switchParts?.[0] ?? ''}:${parts.switchParts?.[1] ?? ''};`;
        break;
      case 'd':
      case 'D': {
        let base = resolveDurationMs(srcSpell, tables);
        fmtStringMin = formatSpellTime(base, 'duration', 'zh-CN');
        if (operator && Number.isFinite(base)) base = applyAmountOperator(base, operator);
        minPoints = Math.max(0, base);
        break;
      }
      case 'm':
      case 'M': {
        const amount = calculateAmountForCurrent(srcSpell, effIdx, charLevel, 1, operator);
        minPoints = parts.variable === 'm' ? amount.min : amount.max;
        break;
      }
      case 'o':
      case 'O': {
        const effect = effectOf(srcSpell, effIdx);
        const periode = effect?.auraPeriod || 5000;
        const ticks = Math.trunc(resolveDurationMs(srcSpell, tables) / periode);
        const amount = calculateAmountForCurrent(srcSpell, effIdx, charLevel, ticks, operator);
        minPoints = amount.min;
        maxPoints = amount.max;
        break;
      }
      case 's':
      case 'S': {
        const amount = calculateAmountForCurrent(srcSpell, effIdx, charLevel, 1, operator);
        if (parts.variable === 'S') outputFmtMin = outputFmtMax = '%.1f';
        minPoints = amount.min;
        maxPoints = amount.max;
        break;
      }
      default: {
        const effect = effectOf(srcSpell, effIdx);
        let base: number;
        switch (parts.variable.toLowerCase()) {
          case 'e':
            base = effect?.amplitude ?? 0;
            outputFmtMin = '%.1f';
            break;
          case 'f':
            base = 0;
            outputFmtMin = '%.1f';
            break;
          case 'a':
            base = radiusMax(srcSpell, effIdx);
            break;
          case 'b':
            base = effect?.pointsPerCombo ?? 0;
            break;
          case 'c':
            base = srcSpell.manaCost;
            break;
          case 'h':
            base = srcSpell.procChance;
            break;
          case 'i':
            base = srcSpell.maxTargets;
            break;
          case 'n':
            base = srcSpell.procCharges;
            break;
          case 'p':
            base = srcSpell.manaCostPct;
            break;
          case 'q':
            base = effect?.miscValue ?? 0;
            break;
          case 'r':
            base = rangeMaxHostile(srcSpell);
            break;
          case 't':
            base = (effect?.auraPeriod ?? 0) / 1000;
            break;
          case 'u':
            base = srcSpell.stackAmount;
            break;
          case 'v':
            base = srcSpell.maxTargetLevel;
            break;
          case 'x':
            base = effect?.chainTargets ?? 0;
            break;
          case 'bc':
            base = effect?.bonusCoefficient ?? 0;
            break;
          default:
            return NULL_VARIABLE;
        }
        if (operator && Number.isFinite(base)) base = applyAmountOperator(base, operator);
        minPoints = base;
      }
    }

    return {
      minPoints: minPoints === null ? null : sprintf(outputFmtMin, minPoints),
      maxPoints: maxPoints === null ? null : sprintf(outputFmtMax, maxPoints),
      fmtStringMin,
      fmtStringMax,
    };
  };

  let data = raw;

  // step 1: description variables
  const variablesRaw = tables.descriptionVariables.get(spell.descriptionVariablesId);
  if (variablesRaw) {
    const variables = new Map<string, string>();
    for (const line of variablesRaw.split('\n')) {
      const match = /\$(\w*\d*)=(.*)/i.exec(line.trim());
      if (match) variables.set(match[1]!, match[2]!);
    }
    for (let finished = false; !finished;) {
      finished = true;
      for (const [key, value] of variables) {
        const reference = /\$<(\w*\d*)>/i.exec(value);
        if (!reference) continue;
        variables.set(
          key,
          value.replaceAll(`$<${reference[1]!}>`, `\${${variables.get(reference[1]!) ?? ''}}`),
        );
        finished = false;
      }
    }
    for (const [key, value] of variables) data = data.replaceAll(`$<${key}>`, value);
  }

  // step 2: conditions
  data = resolveCondition(data);

  // step 3: formulas
  data = handleFormulas(data);

  // step 4: variables
  data = handleVariables(data);

  // step 5: plural / last-value switch
  for (let guard = 0; guard < 500; guard++) {
    const match = /([\d.]+)([^\d]*)(\$[l|]:*)([^:]*):([^;]*);/i.exec(data);
    if (!match) break;
    const plurals = match[5]!.split(':');
    let replace = '';
    if (plurals.length === 2) {
      // AoWoW：11–14 的少年数既不取单数也不取 paucal，而是落到空串
      const number = match[1]!;
      const lastDigit = number.slice(-1);
      const teen = ['11', '12', '13', '14'].includes(number);
      if (lastDigit === '1' && number !== '11') replace = match[4]!;
      else if (['2', '3', '4'].includes(lastDigit) && !teen) replace = plurals[0]!;
      else if (!teen) replace = plurals[1]!;
    } else {
      replace = Number(match[1]) === 1 ? match[4]! : plurals[0]!;
    }
    data = data.replace(
      new RegExp(escapeRegExp(`${match[1]}${match[2]}${match[3]}${match[4]}:${match[5]};`), 'gi'),
      `${match[1]}${match[2]}${replace}`,
    );
  }

  // step 6: color codes & line endings
  data = data.replace(/\|cff([a-f0-9]{6})(.+?)\|r/gi, '$2');
  return data.replaceAll('\r', '');

  /** 从 `startPos`（指向 `$?`）起按括号切分 `$?cond[A][B]`：parts 交替为条件文本 / 分支内容 */
  function splitCondition(input: string, startPos: number): { parts: string[]; endPos: number } {
    let brktCnt = 0;
    let curPos = startPos + 2;
    let curPart = 0;
    const parts: string[] = [];
    let isLastElse = false;
    while (curPos < input.length) {
      const char = input[curPos]!;
      curPos++;
      if (char === '[') {
        brktCnt++;
        if (brktCnt === 1) curPart++;
        if (brktCnt === 1 && curPart % 2 === 1 && !(parts[curPart - 1] ?? '').trim()) {
          isLastElse = true;
        }
        if (!parts[curPart]) continue;
      }
      parts[curPart] = (parts[curPart] ?? '') + char;
      if (char === ']') {
        brktCnt--;
        if (brktCnt === 0) {
          parts[curPart] = parts[curPart]!.slice(0, -1);
          curPart++;
        }
        if (brktCnt > 0) continue;
        if (isLastElse) break;
      }
    }
    if (brktCnt > 0) parts[3] = parts[3] ?? '';
    return { parts, endPos: curPos };
  }

  /**
   * `$?cond[A][B]`（含 elseif 链与嵌套）：`sN` / `aN`（是否已学会 / 带有光环）无法离线判断，一律取假分支；
   * 仅 `!sN` 取真分支；数值条件按算术求值。
   */
  function resolveCondition(input: string): string {
    for (let guard = 0; input.includes('$?') && guard < 500; guard++) {
      const startPos = input.indexOf('$?');
      const { parts, endPos } = splitCondition(input, startPos);
      let targetPart = 3;
      const knowMatch = /\(?(!)?[as](\d+)\)?$/i.exec(parts[0] ?? '');
      if (knowMatch) {
        if (knowMatch[1] === '!') targetPart = 1;
      } else {
        const evalMatch = /(([\W\D]*[as]\d+)|([^[]*))/i.exec(parts[0] ?? '');
        if (evalMatch?.[3]) {
          const condition = resolveEvaluation(evalMatch[3]);
          if (isNumericString(condition) && Number(condition) !== 0) targetPart = 1;
        }
      }
      let target = parts[targetPart] ?? '';
      if (target.includes('$?')) target = resolveCondition(target);
      input = input.slice(0, startPos) + target + input.slice(endPos);
    }
    return input;
  }

  function resolveFormulaString(
    formula: string,
    precision: number,
  ): {
    value: string;
    suffix: string;
  } {
    let fSuffix = '%s';
    let current = formula;

    // nested formulas first
    for (let guard = 0; current.includes('${') && guard < 500; guard++) {
      const startPos = current.indexOf('${');
      let brktCnt = 0;
      let curPos = startPos;
      let outStr = '';
      while (curPos < current.length) {
        const char = current[curPos]!;
        if (char === '}') brktCnt--;
        if (brktCnt) outStr += char;
        if (char === '{') brktCnt++;
        if (!brktCnt && curPos !== startPos) break;
        curPos++;
      }
      curPos++;
      // AoWoW：`}` 后可跟单个精度位 `.N`，仅对嵌套公式生效
      let nestedPrecision = 0;
      if (current[curPos] === '.') {
        curPos++;
        nestedPrecision = Number.parseInt(current[curPos] ?? '', 10) || 0;
        curPos++;
      }
      const nested = resolveFormulaString(outStr, nestedPrecision);
      if (nested.suffix !== '%s') fSuffix = nested.suffix;
      current = current.slice(0, startPos) + nested.value + current.slice(curPos);
    }

    // variables
    let pos = 0;
    let npos = 0;
    let str = '';
    while ((npos = current.indexOf('$', pos)) !== -1) {
      if (npos !== pos) str += current.slice(pos, npos);
      pos = npos + 1;
      const parts = matchVariableString(current.slice(pos));
      if (!parts) {
        str += '#';
        continue;
      }
      pos += parts.length;
      const resolved = resolveVariableString(parts);
      let minPoints = resolved.minPoints;
      let fmtStringMin = resolved.fmtStringMin;
      if (parts.variable?.toLowerCase() === 'd') {
        minPoints = isNumericString(minPoints) ? phpNumber(Number(minPoints) / 1000) : minPoints;
        fmtStringMin = null;
      }
      str += minPoints ?? '';
      if (fmtStringMin !== null) fSuffix = fmtStringMin;
    }
    str += current.slice(pos);
    str = str.replaceAll('#', '$');

    const evaled = resolveEvaluation(str);
    const numeric = isNumericString(evaled);
    return {
      value: numeric ? phpNumber(phpRound(Number(evaled), precision)) : evaled,
      suffix: fSuffix,
    };
  }

  function handleFormulas(input: string): string {
    let data = input;
    for (let guard = 0; data.includes('${') && guard < 500; guard++) {
      const startPos = data.indexOf('${');
      let brktCnt = 0;
      let curPos = startPos;
      let outStr = '';
      while (curPos < data.length) {
        const char = data[curPos]!;
        if (char === '}') brktCnt--;
        if (brktCnt) outStr += char;
        if (char === '{') brktCnt++;
        if (!brktCnt && curPos !== startPos) break;
        curPos++;
      }
      curPos++;
      let precision = 0;
      if (curPos + 1 < data.length && data[curPos] === '.' && /\d/.test(data[curPos + 1]!)) {
        precision = Number(data[curPos + 1]);
        curPos += 2;
      }
      const resolved = resolveFormulaString(outStr, precision);
      const numeric = isNumericString(resolved.value);
      const resolvedValue = sprintf(
        resolved.suffix,
        numeric ? Math.abs(Number(resolved.value)) : NaN,
      );
      const replacement = numeric
        ? resolvedValue
        : resolved.suffix.replace(/%(\.\d+)?[dfs]/g, resolved.value);
      data = data.slice(0, startPos) + replacement + data.slice(curPos);
    }
    return data;
  }

  function handleVariables(input: string): string {
    let pos = 0;
    let npos = 0;
    let str = '';
    while ((npos = input.indexOf('$', pos)) !== -1) {
      if (npos !== pos) str += input.slice(pos, npos);
      pos = npos + 1;
      const parts = matchVariableString(input.slice(pos));
      if (!parts) {
        str += '#';
        continue;
      }
      pos += parts.length;
      const resolved = resolveVariableString(parts);
      let resolvedText: SprintfArg = isNumericString(resolved.minPoints)
        ? Math.abs(Number(resolved.minPoints))
        : (resolved.minPoints ?? '');
      if (resolved.fmtStringMin !== null) {
        resolvedText = isNumericString(String(resolvedText))
          ? sprintf(resolved.fmtStringMin, Number(resolvedText))
          : resolved.fmtStringMin;
      }
      if (resolved.maxPoints !== null && resolved.minPoints !== resolved.maxPoints) {
        const maxText = sprintf(
          resolved.fmtStringMax ?? '%s',
          Math.abs(Number(resolved.maxPoints)),
        );
        str += sprintf('%s到%s', resolvedText, maxText);
      } else {
        str += typeof resolvedText === 'string' ? resolvedText : phpNumber(resolvedText);
      }
    }
    str += input.slice(pos);
    return str.replaceAll('#', '$');
  }
}
