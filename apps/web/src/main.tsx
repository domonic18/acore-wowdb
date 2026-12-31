import './app/theme.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';

const container = document.getElementById('root');
if (!container) throw new Error('缺少 #root 挂载点');

// 交棒：清掉 index.html 里的静态加载外壳（入口 JS 到位前显示），再由 React 挂载
container.replaceChildren();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
