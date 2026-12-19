/** 分页总数（至少 1 页：空结果也显示第 1 / 1 页） */
export function totalPages(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
