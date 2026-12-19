import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// 语言选择会持久化到 localStorage，用例之间必须清空，否则切换过语言的用例会污染后续用例
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});
