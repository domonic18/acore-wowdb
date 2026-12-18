/**
 * 资产管线落盘元数据常量：manifest 每次写回内容都变，禁止缓存；内容不可变对象（图标 / 地图贴图 / 3D 模型）
 * 允许浏览器与 CDN 长缓存，--force 重传后需 PurgeUrlsCache。
 */
export const MANIFEST_CONTENT_TYPE = 'application/json; charset=utf-8';
export const MANIFEST_CACHE_CONTROL = 'no-cache';
export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
