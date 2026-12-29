import { defineConfig } from '@playwright/test';

/**
 * e2e 只覆盖编辑器真实渲染与交互（happy-dom 覆盖不到的部分）。
 * 用例在 playground 上跑，需要同时拉起 runtime-vue（画布 iframe）与 playground 两个 dev server。
 *
 * 使用系统 Chrome（channel: 'chrome'），避免 playwright 自带浏览器版本与本机缓存不一致时触发下载。
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  // 文件内串行、文件间并发；每个 test 有独立 browser context，localStorage / IndexedDB 天然隔离。
  // CI 的 ubuntu-latest 只有 2 核，开多了只会互相抢 CPU；本地按 4 个 worker 跑。
  workers: process.env.CI ? 2 : 4,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8098',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1600, height: 1000 },
    launchOptions: { args: ['--no-sandbox'] },
  },
  webServer: [
    {
      // build:libs 会执行 tmagic entry，依赖 @tmagic/cli 的 lib/（gitignore，install 不会产出）
      command:
        'pnpm --filter @tmagic/cli build && pnpm --filter runtime-vue build:libs && pnpm --filter runtime-vue dev',
      url: 'http://127.0.0.1:8078/tmagic-editor/playground/runtime/vue/playground/index.html',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: 'pnpm --filter tmagic-playground dev',
      url: 'http://127.0.0.1:8098/tmagic-editor/playground/',
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      // playground 的 vite.config.ts 里 server.open 默认会弹浏览器，e2e 不需要
      env: { ...process.env, TMAGIC_E2E: '1' },
    },
  ],
});
