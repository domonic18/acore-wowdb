/**
 * WorldMapArea.AreaName 是客户端内部短名：驼峰无空格、介词粘连（"StrandoftheAncients"）、
 * 时光之穴前缀 "CoT"。拿到 enUS AreaTable 参照前它只是区域英文名的临时来源，
 * 这里只整理空白与介词大小写，不纠正客户端自身拼写（Aszhara / Ogrimmar 等以 enUS 回填为准）。
 */
const PARTICLE = /^(of|the)$/i;
const COT_PREFIX = /^CoT(?=\s|[A-Z])/;

function splitWords(body: string): string[] {
  const spaced = body.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([a-z])([A-Z])/g, '$1 $2');
  return spaced
    .split(/\s+/)
    .flatMap((word) =>
      word.split(/(?<=[A-Za-z])(of|the)(?=$|[A-Z]|of|the)/i).filter((part) => part !== ''),
    )
    .filter((word) => word !== '');
}

export function humanizeAreaName(raw: string): string {
  // 前缀先剥离再放回，避免驼峰规则把 "CoT" 自身拆成 "Co T"
  const prefixed = COT_PREFIX.test(raw);
  const words = splitWords(prefixed ? raw.replace(COT_PREFIX, '') : raw);
  if (prefixed && words.length > 0) words.unshift('CoT');
  return words
    .map((word, index) => {
      if (index === 0 || !PARTICLE.test(word)) return word;
      // "CoT The Black Morass"：紧跟前缀的 The 是实体名开头，保持大写
      if (/^the$/i.test(word) && words[index - 1] === 'CoT') return word;
      return word.toLowerCase();
    })
    .join(' ');
}
