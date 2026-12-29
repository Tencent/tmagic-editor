import { resolve } from 'node:path';

import { defineConfig } from 'vitest/config';
import Vue from '@vitejs/plugin-vue';

const r = (p: string) => resolve(import.meta.dirname, p);

const alias = {
  '@editor': r('./packages/editor/src'),
  '@form': r('./packages/form/src'),
  '@form/headless': r('./packages/form/src/headless.ts'),
  '@tmagic/form/headless': r('./packages/form/src/headless.ts'),
  '@tmagic/form': r('./packages/form/src'),
  '@tmagic/editor/headless': r('./packages/editor/src/headless.ts'),
  '@tmagic/editor/sdk': r('./packages/editor/src/sdk.ts'),
  '@tmagic/editor': r('./packages/editor/src'),
  '@tmagic/vue-runtime-help': r('./runtime/vue-runtime-help/src'),
  '@data-source': r('./packages/data-source/src'),
  '@tmagic/core': r('./packages/core/src'),
  '@tmagic/data-source': r('./packages/data-source/src'),
  '@tmagic/dep': r('./packages/dep/src'),
  '@tmagic/schema': r('./packages/schema/src'),
  '@tmagic/utils': r('./packages/utils/src'),
  '@tmagic/form-schema': r('./packages/form-schema/src'),
  '@tmagic/stage': r('./packages/stage/src'),
  '@tmagic/table': r('./packages/table/src'),
  '@tmagic/design': r('./packages/design/src'),
};

export default defineConfig({
  test: {
    coverage: {
      include: ['packages/*/src/**', 'runtime/*/src/**'],
      exclude: [
        './runtime/*/tests/**',
        './playground/**',
        './docs/**',
        './packages/*/dist/**',
        './packages/*/types/**',
        './packages/*/tests/**',
        './packages/cli/lib/**',
        './packages/design/**',
        './packages/element-plus-adapter/**',
        './packages/tdesign-vue-next-adapter/**',
      ],
      reporter: ['text-summary', 'json-summary', 'json', 'html'],
      thresholds: {
        lines: 85,
      },
    },
    projects: [
      {
        plugins: [Vue()],
        resolve: { alias },
        test: {
          name: 'dom',
          include: ['./packages/*/tests/**', './runtime/*/tests/**'],
          exclude: [
            './packages/cli/tests/**',
            './packages/editor/tests/unit/sdk/**',
            './packages/editor/tests/unit/hooks/use-stage.spec.ts',
            // 快照用例与黄金文件由 snapshot project 独占收集
            './packages/*/tests/snapshot/**',
            // 多份用例共用的脚手架模块，本身不含用例
            './packages/*/tests/**/helpers/**',
          ],
          environment: 'happy-dom',
          pool: 'vmThreads',
          vmMemoryLimit: '2GB',
          maxWorkers: 8,
          // 配置不同 pool/maxWorkers 的项目需要分到不同 group，否则 vitest 无法调度
          sequence: { groupOrder: 0 },
        },
      },
      {
        plugins: [Vue()],
        resolve: { alias },
        test: {
          name: 'dom-forks',
          include: ['./packages/editor/tests/unit/hooks/use-stage.spec.ts'],
          environment: 'happy-dom',
          pool: 'forks',
          isolate: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        plugins: [Vue()],
        resolve: { alias },
        test: {
          name: 'node',
          include: ['./packages/cli/tests/**', './packages/form/tests/node/**', './packages/editor/tests/unit/sdk/**'],
          // 多份用例共用的脚手架模块，本身不含用例
          exclude: ['./packages/*/tests/**/helpers/**'],
          environment: 'node',
          pool: 'forks',
          isolate: false,
          sequence: { groupOrder: 2 },
        },
      },
      {
        test: {
          name: 'scripts',
          include: ['./scripts/**/*.spec.ts'],
          environment: 'node',
          pool: 'forks',
          isolate: false,
          sequence: { groupOrder: 3 },
        },
      },
      {
        plugins: [Vue()],
        resolve: { alias },
        test: {
          name: 'snapshot',
          // 只收 spec，黄金文件（__golden__/**）不参与收集
          include: ['./packages/*/tests/snapshot/**/*.spec.ts'],
          environment: 'node',
          pool: 'forks',
          isolate: false,
          sequence: { groupOrder: 4 },
        },
      },
    ],
  },
});
