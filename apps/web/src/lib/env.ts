/** 前端构建期注入的公开配置（VITE_* 变量会进产物，禁止放任何密钥） */
export const env = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  assetBaseUrl: import.meta.env.VITE_ASSET_BASE_URL ?? '',
  appVersion: import.meta.env.VITE_APP_VERSION ?? 'dev',
} as const;
