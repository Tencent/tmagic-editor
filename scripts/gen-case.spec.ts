import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, test } from 'vitest';

import { parseSourcePath, renderSpec, resolveEnv, resolveImportPath, resolveTestPath, runGen } from './gen-case.mjs';

const cli = fileURLToPath(new URL('./gen-case.mjs', import.meta.url));

const spawnCli = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

describe('scripts/gen-case.mjs 路径推导', () => {
  test('parseSourcePath 解析包名与相对路径', () => {
    expect(parseSourcePath('packages/editor/src/utils/editor.ts')).toEqual({
      scope: 'packages',
      pkg: 'editor',
      rest: 'utils/editor',
      ext: 'ts',
      normalized: 'packages/editor/src/utils/editor.ts',
    });
    expect(parseSourcePath('packages\\form\\src\\fields\\Text.vue')).toEqual({
      scope: 'packages',
      pkg: 'form',
      rest: 'fields/Text',
      ext: 'vue',
      normalized: 'packages/form/src/fields/Text.vue',
    });
    expect(parseSourcePath('runtime/vue-runtime-help/src/hooks/use-dsl.ts')).toEqual({
      scope: 'runtime',
      pkg: 'vue-runtime-help',
      rest: 'hooks/use-dsl',
      ext: 'ts',
      normalized: 'runtime/vue-runtime-help/src/hooks/use-dsl.ts',
    });
  });

  test('parseSourcePath 拒绝非 packages|runtime/*/src 文件', () => {
    expect(parseSourcePath('packages/editor/tests/unit/Editor.spec.ts')).toBeNull();
    expect(parseSourcePath('playground/src/main.ts')).toBeNull();
    expect(parseSourcePath('packages/editor/src/style.css')).toBeNull();
  });

  test('有 tests/unit 的包镜像 src 目录结构', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-case-'));
    fs.mkdirSync(path.join(root, 'packages/editor/tests/unit'), { recursive: true });

    expect(resolveTestPath({ root, sourcePath: 'packages/editor/src/utils/editor.ts' })).toBe(
      'packages/editor/tests/unit/utils/editor.spec.ts',
    );
    expect(resolveTestPath({ root, sourcePath: 'packages/editor/src/components/ToolButton.vue' })).toBe(
      'packages/editor/tests/unit/components/ToolButton.spec.ts',
    );

    fs.rmSync(root, { recursive: true, force: true });
  });

  test('扁平 tests 的包直接放在 tests 下', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-case-'));
    fs.mkdirSync(path.join(root, 'packages/core/tests'), { recursive: true });

    expect(resolveTestPath({ root, sourcePath: 'packages/core/src/Node.ts' })).toBe('packages/core/tests/Node.spec.ts');

    fs.rmSync(root, { recursive: true, force: true });
  });

  test('--regression 落到 tests/regression', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-case-'));
    fs.mkdirSync(path.join(root, 'packages/core/tests'), { recursive: true });

    expect(resolveTestPath({ root, sourcePath: 'packages/core/src/Node.ts', regression: true })).toBe(
      'packages/core/tests/regression/Node.spec.ts',
    );

    fs.rmSync(root, { recursive: true, force: true });
  });

  test('无法识别的源文件返回 null', () => {
    expect(resolveTestPath({ root: os.tmpdir(), sourcePath: 'README.md' })).toBeNull();
  });

  test('runtime 用例沿用 .test.ts 命名', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-case-'));
    fs.mkdirSync(path.join(root, 'runtime/vue-runtime-help/tests'), { recursive: true });

    expect(resolveTestPath({ root, sourcePath: 'runtime/vue-runtime-help/src/hooks/use-dsl.ts' })).toBe(
      'runtime/vue-runtime-help/tests/use-dsl.test.ts',
    );
    expect(
      resolveTestPath({ root, sourcePath: 'runtime/vue-runtime-help/src/hooks/use-dsl.ts', regression: true }),
    ).toBe('runtime/vue-runtime-help/tests/regression/use-dsl.test.ts');

    fs.rmSync(root, { recursive: true, force: true });
  });

  test('resolveEnv 默认 dom，node 场景显式切换', () => {
    expect(resolveEnv({ sourcePath: 'packages/editor/src/utils/editor.ts' })).toBe('dom');
    expect(resolveEnv({ sourcePath: 'packages/editor/src/sdk/index.ts' })).toBe('node');
    expect(resolveEnv({ sourcePath: 'packages/form/src/headless.ts' })).toBe('node');
    expect(resolveEnv({ sourcePath: 'packages/cli/src/index.ts' })).toBe('node');
    expect(resolveEnv({ sourcePath: 'packages/editor/src/utils/editor.ts', env: 'node' })).toBe('node');
  });

  test('resolveImportPath 有别名用别名，否则用相对路径', () => {
    expect(
      resolveImportPath({
        testPath: 'packages/editor/tests/unit/utils/editor.spec.ts',
        sourcePath: 'packages/editor/src/utils/editor.ts',
      }),
    ).toBe('@editor/utils/editor');

    expect(
      resolveImportPath({
        testPath: 'packages/editor/tests/unit/components/ToolButton.spec.ts',
        sourcePath: 'packages/editor/src/components/ToolButton.vue',
      }),
    ).toBe('@editor/components/ToolButton.vue');

    expect(
      resolveImportPath({
        testPath: 'packages/core/tests/Node.spec.ts',
        sourcePath: 'packages/core/src/Node.ts',
      }),
    ).toBe('../src/Node');

    expect(
      resolveImportPath({
        testPath: 'runtime/vue-runtime-help/tests/use-dsl.test.ts',
        sourcePath: 'runtime/vue-runtime-help/src/hooks/use-dsl.ts',
      }),
    ).toBe('../src/hooks/use-dsl');
  });
});

describe('scripts/gen-case.mjs 渲染与写入', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
    tmpDirs.length = 0;
  });

  const createRoot = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-case-run-'));
    tmpDirs.push(root);
    fs.mkdirSync(path.join(root, 'packages/core/tests'), { recursive: true });
    return root;
  };

  test('renderSpec 生成 license 头、describe 与 todo', () => {
    const content = renderSpec({
      sourcePath: 'packages/core/src/Node.ts',
      testPath: 'packages/core/tests/Node.spec.ts',
      env: 'dom',
      regression: false,
    });

    expect(content).toContain('Tencent is pleased to support the open source community');
    expect(content).toContain("import { describe, test } from 'vitest';");
    expect(content).toContain("describe('Node', () => {");
    expect(content).toContain("test.todo('Node 基础行为');");
    expect(content).toContain('../src/Node');
    expect(content).not.toContain('@vitest-environment');
  });

  test('node 环境写入环境声明', () => {
    const content = renderSpec({
      sourcePath: 'packages/editor/src/sdk/index.ts',
      testPath: 'packages/editor/tests/unit/sdk/index.spec.ts',
      env: 'node',
      regression: false,
    });

    expect(content).toContain('// @vitest-environment node');
  });

  test('回归用例附带现象说明提示', () => {
    const content = renderSpec({
      sourcePath: 'packages/core/src/Node.ts',
      testPath: 'packages/core/tests/regression/Node.spec.ts',
      env: 'dom',
      regression: true,
    });

    expect(content).toContain('问题现象与修复 commit');
  });

  test('runGen 写入文件并打印下一步', () => {
    const root = createRoot();
    const logs: string[] = [];

    const code = runGen({
      root,
      sourcePath: 'packages/core/src/Node.ts',
      log: { error: () => {}, log: (m: string) => logs.push(m) } as any,
    });

    expect(code).toBe(0);
    expect(fs.existsSync(path.join(root, 'packages/core/tests/Node.spec.ts'))).toBe(true);
    expect(logs.join('\n')).toContain('npx vitest related packages/core/src/Node.ts');
  });

  test('runGen 默认不覆盖已有文件', () => {
    const root = createRoot();
    const target = path.join(root, 'packages/core/tests/Node.spec.ts');
    fs.writeFileSync(target, 'existing');
    const errors: string[] = [];

    const code = runGen({
      root,
      sourcePath: 'packages/core/src/Node.ts',
      log: { error: (m: string) => errors.push(m), log: () => {} } as any,
    });

    expect(code).toBe(1);
    expect(errors[0]).toContain('--force');
    expect(fs.readFileSync(target, 'utf8')).toBe('existing');
  });

  test('runGen --force 覆盖已有文件', () => {
    const root = createRoot();
    const target = path.join(root, 'packages/core/tests/Node.spec.ts');
    fs.writeFileSync(target, 'existing');

    const code = runGen({
      root,
      sourcePath: 'packages/core/src/Node.ts',
      force: true,
      log: { error: () => {}, log: () => {} } as any,
    });

    expect(code).toBe(0);
    expect(fs.readFileSync(target, 'utf8')).toContain("describe('Node'");
  });

  test('runGen 拒绝无法识别的源文件', () => {
    const root = createRoot();
    const errors: string[] = [];

    const code = runGen({
      root,
      sourcePath: 'README.md',
      log: { error: (m: string) => errors.push(m), log: () => {} } as any,
    });

    expect(code).toBe(1);
    expect(errors[0]).toContain('无法识别源文件');
  });
});

describe('scripts/gen-case.mjs CLI', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
    tmpDirs.length = 0;
  });

  test('生成 spec 文件', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-case-cli-'));
    tmpDirs.push(root);
    fs.mkdirSync(path.join(root, 'packages/core/tests'), { recursive: true });

    const result = spawnCli(['--root', root, 'packages/core/src/Node.ts']);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('packages/core/tests/Node.spec.ts');
    expect(fs.existsSync(path.join(root, 'packages/core/tests/Node.spec.ts'))).toBe(true);
  });

  test('不传源文件时报错', () => {
    const result = spawnCli([]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('用法');
  });
});
