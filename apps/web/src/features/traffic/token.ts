/** 后台统计页的令牌只住浏览器会话：不进 localStorage、不进 URL、不进构建产物 */
export const TRAFFIC_TOKEN_STORAGE_KEY = 'wowdb:traffic-token';

export function readTrafficToken(): string {
  try {
    return window.sessionStorage.getItem(TRAFFIC_TOKEN_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeTrafficToken(token: string): void {
  try {
    window.sessionStorage.setItem(TRAFFIC_TOKEN_STORAGE_KEY, token);
  } catch {
    // 存储不可用时仅本次页面会话生效
  }
}

export function clearTrafficToken(): void {
  try {
    window.sessionStorage.removeItem(TRAFFIC_TOKEN_STORAGE_KEY);
  } catch {
    // 忽略：存储本就不可用
  }
}
