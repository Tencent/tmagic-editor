import { defineConfig } from '@playwright/test';

import base from './playwright.config';

// e2e 的 dist 模式：跑构建产物，而不是源码。
//
// playground 的 `vite build` 走 NODE_ENV=production，`@tmagic/*` 不再 alias 到各包的 src，
// 而是从 node_modules 解析到各包的 dist——也就是真正发布出去的产物（package exports 解析、
// 抽出的 `dist/style.css` 与 `themes` 下的主题 CSS、按 sessionStorage 动态 import 的 adapter、
// legacy 产物等）。src 模式（`playwright.config.ts`）验证的是同一份源码，产物层坏了它照样全绿。
//
// 产物由 `pnpm e2e:dist` 构建（@tmagic/cli lib → packages dist → runtime-vue → playground），
// 这里只负责用 `vite preview` 起静态服务；runtime iframe 由 runtime-vue 构建时拷进
// `playground/public/runtime/vue`，preview 直接从 dist 命中，不需要再起 8078 dev server。
//
// `reuseExistingServer: false`：8098 上如果还挂着 dev server，直接失败，
// 避免「以为在测产物、其实连的是源码」。
export default defineConfig({
  ...base,
  webServer: [
    {
      command: 'pnpm --filter tmagic-playground exec vite preview --host 127.0.0.1 --port 8098 --strictPort',
      url: 'http://127.0.0.1:8098/tmagic-editor/playground/',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
