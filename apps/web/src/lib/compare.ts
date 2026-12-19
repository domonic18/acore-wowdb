import { useSyncExternalStore } from 'react';

export interface CompareItem {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly icon: string;
  readonly quality: number;
  readonly inventoryType: number;
}

export const COMPARE_STORAGE_KEY = 'wowdb:compare';
export const COMPARE_MAX_ITEMS = 4;

/** 加入结果：不同槽位时以新物品开启新一轮对比，满员时拒绝 */
export type CompareAddStatus = 'added' | 'exists' | 'replaced' | 'full';

function isCompareItem(value: unknown): value is CompareItem {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Readonly<Record<string, unknown>>;
  return (
    typeof record.id === 'number' &&
    Number.isInteger(record.id) &&
    record.id > 0 &&
    typeof record.nameZh === 'string' &&
    typeof record.nameEn === 'string' &&
    typeof record.icon === 'string' &&
    typeof record.quality === 'number' &&
    typeof record.inventoryType === 'number'
  );
}

function loadCompareItems(): CompareItem[] {
  try {
    const raw = window.localStorage.getItem(COMPARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isCompareItem).slice(0, COMPARE_MAX_ITEMS);
  } catch {
    // 隐私模式 / 损坏的旧数据都视为空对比栏
    return [];
  }
}

let items: CompareItem[] = typeof window === 'undefined' ? [] : loadCompareItems();
const listeners = new Set<() => void>();

function persist() {
  try {
    window.localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // 存储不可用时仅本次会话生效
  }
}

function emit() {
  persist();
  listeners.forEach((listener) => listener());
}

function subscribeCompare(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCompareItems(): readonly CompareItem[] {
  return items;
}

/** 加入前先判定结果，供按钮禁用态与满员提示复用 */
export function compareAddStatus(
  current: readonly CompareItem[],
  entry: CompareItem,
): CompareAddStatus {
  if (current.some((item) => item.id === entry.id)) return 'exists';
  if (current.length === 0) return 'added';
  if (current.some((item) => item.inventoryType !== entry.inventoryType)) return 'replaced';
  if (current.length >= COMPARE_MAX_ITEMS) return 'full';
  return 'added';
}

export function addCompareItem(entry: CompareItem): CompareAddStatus {
  const status = compareAddStatus(items, entry);
  if (status === 'exists' || status === 'full') return status;
  items = status === 'replaced' ? [entry] : [...items, entry];
  emit();
  return status;
}

export function removeCompareItem(id: number): void {
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return;
  items = next;
  emit();
}

export function toggleCompareItem(entry: CompareItem): CompareAddStatus | 'removed' {
  if (items.some((item) => item.id === entry.id)) {
    removeCompareItem(entry.id);
    return 'removed';
  }
  return addCompareItem(entry);
}

/** 把已选物品挪到首位（对比页切换基准列后同步对比栏顺序） */
export function setCompareBaseline(id: number): void {
  const target = items.find((item) => item.id === id);
  if (!target || items[0]?.id === id) return;
  items = [target, ...items.filter((item) => item.id !== id)];
  emit();
}

export function clearCompare(): void {
  if (items.length === 0) return;
  items = [];
  emit();
}

export function useCompareItems(): readonly CompareItem[] {
  return useSyncExternalStore(subscribeCompare, getCompareItems, getCompareItems);
}
