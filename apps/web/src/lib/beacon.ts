import { env } from './env';

export type BeaconEvent =
  | { readonly type: 'page'; readonly path: string }
  | { readonly type: 'search'; readonly q: string; readonly empty: boolean };

/**
 * 业务统计 beacon（fire-and-forget）：keepalive 让离开页面时的上报也能发出，
 * 任何失败都静默吞掉，绝不影响页面交互；服务端自行归一化与去重。
 */
export function sendBeacon(event: BeaconEvent): void {
  void fetch(new URL(`${env.apiBaseUrl}/beacon`, window.location.origin), {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  }).catch(() => undefined);
}
