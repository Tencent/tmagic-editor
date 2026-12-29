import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, test } from 'vitest';

import {
  checkTestAccompaniment,
  collectChanges,
  EXEMPT_COMMIT_TYPES,
  formatFailures,
  isDeclarationFile,
  isTestFile,
  parseCommitType,
  resolveBase,
  runGate,
} from './check-test-accompaniment.mjs';

const cli = fileURLToPath(new URL('./check-test-accompaniment.mjs', import.meta.url));

const spawnCli = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

const git = (cwd: string, args: string[]) => spawnSync('git', args, { cwd, encoding: 'utf8' });

const commit = (cwd: string, message: string) => {
  git(cwd, ['add', '-A']);
  git(cwd, ['-c', 'user.email=test@tmagic.local', '-c', 'user.name=test', 'commit', '-m', message]);
};

describe('scripts/check-test-accompaniment.mjs 纯函数', () => {
  test('isTestFile 只认 packages/runtime 下的 spec/test 文件', () => {
    expect(isTestFile('packages/editor/tests/unit/Editor.spec.ts')).toBe(true);
    expect(isTestFile('runtime/vue-runtime-help/tests/use-dsl.test.ts')).toBe(true);
    expect(isTestFile('packages/editor/tests/unit/helpers/index.ts')).toBe(false);
    expect(isTestFile('packages/editor/src/utils/editor.spec.ts')).toBe(false);
    expect(isTestFile('scripts/check-coverage.spec.ts')).toBe(false);
  });

  test('isDeclarationFile 识别 .d.ts', () => {
    expect(isDeclarationFile('packages/core/src/type.d.ts')).toBe(true);
    expect(isDeclarationFile('packages/core/src/type.ts')).toBe(false);
  });

  test('parseCommitType 解析 conventional 提交类型', () => {
    expect(parseCommitType('fix(stage): restore hover')).toBe('fix');
    expect(parseCommitType('feat!: breaking')).toBe('feat');
    expect(parseCommitType('chore: release v1.8.10')).toBe('chore');
    expect(parseCommitType('随手改一下')).toBeNull();
    expect(parseCommitType(undefined)).toBeNull();
  });

  test('豁免类型集合覆盖 docs/chore/build/style/ci/test', () => {
    for (const type of ['docs', 'chore', 'build', 'style', 'ci', 'test']) {
      expect(EXEMPT_COMMIT_TYPES.has(type)).toBe(true);
    }
    expect(EXEMPT_COMMIT_TYPES.has('fix')).toBe(false);
  });

  test('改了源码且没有测试变更时失败', () => {
    const result = checkTestAccompaniment({
      workspace: ['packages/core/src/Node.ts'],
      committed: [],
      commits: [],
    });

    expect(result.needsTests).toBe(true);
    expect(result.failures).toEqual(['packages/core/src/Node.ts']);
  });

  test('同时改了测试时通过', () => {
    const result = checkTestAccompaniment({
      workspace: ['packages/core/src/Node.ts', 'packages/core/tests/Node.spec.ts'],
      committed: [],
      commits: [],
    });

    expect(result.needsTests).toBe(true);
    expect(result.testFiles).toEqual(['packages/core/tests/Node.spec.ts']);
    expect(result.failures).toEqual([]);
  });

  test('只改 .d.ts 时不要求补测试', () => {
    const result = checkTestAccompaniment({
      workspace: ['packages/core/src/type.d.ts'],
      committed: [],
      commits: [],
    });

    expect(result.sourceFiles).toEqual([]);
    expect(result.failures).toEqual([]);
  });

  test('非门禁源码（design / adapter / playground / tests）不触发', () => {
    const result = checkTestAccompaniment({
      workspace: [
        'packages/design/src/Button.vue',
        'packages/element-plus-adapter/src/index.ts',
        'playground/src/main.ts',
        'packages/core/tests/Node.spec.ts',
        'runtime/vue-runtime-help/tests/use-dsl.test.ts',
      ],
      committed: [],
      commits: [],
    });

    expect(result.needsTests).toBe(false);
    expect(result.failures).toEqual([]);
  });

  test('runtime 源码变更同样要求补测试', () => {
    const failed = checkTestAccompaniment({
      workspace: ['runtime/vue-runtime-help/src/hooks/use-app.ts'],
      committed: [],
      commits: [],
    });
    expect(failed.failures).toEqual(['runtime/vue-runtime-help/src/hooks/use-app.ts']);

    const passed = checkTestAccompaniment({
      workspace: ['runtime/vue-runtime-help/src/hooks/use-app.ts', 'runtime/vue-runtime-help/tests/use-app.test.ts'],
      committed: [],
      commits: [],
    });
    expect(passed.failures).toEqual([]);
  });

  test('提交类型全部豁免时不要求补测试', () => {
    const result = checkTestAccompaniment({
      workspace: [],
      committed: ['packages/core/src/Node.ts'],
      commits: [{ hash: 'a', subject: 'chore: bump', type: 'chore', touchesSource: true }],
    });

    expect(result.needsTests).toBe(false);
    expect(result.failures).toEqual([]);
  });

  test('分支上存在非豁免提交且动了源码时要求补测试', () => {
    const result = checkTestAccompaniment({
      workspace: [],
      committed: ['packages/core/src/Node.ts'],
      commits: [
        { hash: 'a', subject: 'chore: bump', type: 'chore', touchesSource: true },
        { hash: 'b', subject: 'fix(core): keep rem', type: 'fix', touchesSource: true },
      ],
    });

    expect(result.needsTests).toBe(true);
    expect(result.failures).toEqual(['packages/core/src/Node.ts']);
  });

  test('提交未触及源码时不要求补测试', () => {
    const result = checkTestAccompaniment({
      workspace: [],
      committed: ['docs/guide/index.md'],
      commits: [{ hash: 'a', subject: 'fix(docs): typo', type: 'fix', touchesSource: false }],
    });

    expect(result.needsTests).toBe(false);
    expect(result.failures).toEqual([]);
  });

  test('formatFailures 输出文件清单与提示', () => {
    const message = formatFailures(['packages/core/src/Node.ts']);
    expect(message).toContain('Test accompaniment gate failed');
    expect(message).toContain('packages/core/src/Node.ts');
    expect(message).toContain('pnpm gen:case');
    expect(formatFailures([])).toBe('Test accompaniment gate failed (源码变更缺少对应测试):');
  });
});

describe('scripts/check-test-accompaniment.mjs 变更收集', () => {
  const resolveRun =
    (refs: Record<string, string>, branch = 'feature') =>
    (args: string[]) => {
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return `${branch}\n`;
      if (args[0] === 'rev-parse' && args[1] === '--verify') return refs[args[2]] ? `${refs[args[2]]}\n` : '';
      return '';
    };

  test('resolveBase 优先使用显式 base', () => {
    expect(resolveBase({ base: 'upstream/dev', run: () => '', env: {} })).toBe('upstream/dev');
  });

  test('resolveBase 依次尝试候选引用', () => {
    const run = resolveRun({ HEAD: 'head-sha', 'origin/master': 'master-sha' });
    expect(resolveBase({ run, env: {} })).toBe('origin/master');
  });

  test('resolveBase 在 origin/dev 等于 HEAD 时仍返回 origin/dev', () => {
    const run = resolveRun({ HEAD: 'same-sha', 'origin/dev': 'same-sha', 'origin/master': 'master-sha' });
    expect(resolveBase({ run, env: {} })).toBe('origin/dev');
  });

  test('resolveBase 在 master 分支优先 origin/master', () => {
    const run = resolveRun({ HEAD: 'head-sha', 'origin/dev': 'dev-sha', 'origin/master': 'master-sha' }, 'master');
    expect(resolveBase({ run, env: {} })).toBe('origin/master');
  });

  test('resolveBase 在 PR 上使用 GITHUB_BASE_REF', () => {
    const run = resolveRun({ HEAD: 'head-sha', 'origin/dev': 'dev-sha', 'origin/master': 'master-sha' });
    expect(resolveBase({ run, env: { GITHUB_BASE_REF: 'master' } })).toBe('origin/master');
  });

  test('resolveBase 在 push 上使用 GITHUB_EVENT_BEFORE', () => {
    const before = 'before-sha';
    const run = resolveRun({
      HEAD: 'head-sha',
      'origin/dev': 'head-sha',
      [before]: before,
    });
    expect(resolveBase({ run, env: { GITHUB_EVENT_BEFORE: before } })).toBe(before);
  });

  test('resolveBase 忽略全 0 的 GITHUB_EVENT_BEFORE', () => {
    const run = resolveRun({ HEAD: 'head-sha', 'origin/dev': 'dev-sha' });
    expect(resolveBase({ run, env: { GITHUB_EVENT_BEFORE: '0'.repeat(40) } })).toBe('origin/dev');
  });

  test('resolveBase 全部不可用时返回空串', () => {
    expect(resolveBase({ run: () => '', env: {} })).toBe('');
  });

  test('collectChanges 解析工作区、已提交文件与提交类型', () => {
    const run = (args: string[]) => {
      const key = args.join(' ');
      if (key === 'rev-parse --abbrev-ref HEAD') return 'feature\n';
      if (key === 'rev-parse --verify HEAD') return 'head-sha\n';
      if (key === 'rev-parse --verify origin/dev') return 'dev-sha\n';
      if (key.startsWith('rev-parse')) return '';
      if (key.startsWith('merge-base')) return 'base-sha\n';
      if (key.startsWith('log')) {
        return '\u001eaaa\u001ffix(core): keep rem\npackages/core/src/Node.ts\n\n\u001ebbb\u001fchore: bump\npackage.json\n';
      }
      if (key.includes('--cached')) return '';
      if (key.includes('ls-files')) return 'packages/core/tests/New.spec.ts\n';
      if (key.includes('mergeBase') || key.includes('base-sha')) return 'packages/core/src/Node.ts\n';
      return 'packages/core/src/Node.ts\n';
    };

    const changes = collectChanges({ run, cwd: '.', env: {} });

    expect(changes.base).toBe('origin/dev');
    expect(changes.workspace).toContain('packages/core/src/Node.ts');
    expect(changes.workspace).toContain('packages/core/tests/New.spec.ts');
    expect(changes.committed).toEqual(['packages/core/src/Node.ts']);
    expect(changes.commits).toEqual([
      { hash: 'aaa', subject: 'fix(core): keep rem', type: 'fix', touchesSource: true },
      { hash: 'bbb', subject: 'chore: bump', type: 'chore', touchesSource: false },
    ]);
  });

  test('没有可用 base 时只收集工作区变更', () => {
    const run = (args: string[]) => (args[0] === 'rev-parse' ? '' : 'packages/core/src/Node.ts\n');

    const changes = collectChanges({ run, cwd: '.', env: {} });

    expect(changes.base).toBe('');
    expect(changes.committed).toEqual([]);
    expect(changes.commits).toEqual([]);
  });

  test('runGate 使用 changedFiles 时跳过 git', () => {
    const errors: string[] = [];
    const code = runGate({
      changedFiles: ['packages/core/src/Node.ts'],
      log: { error: (message: string) => errors.push(message) } as any,
    });

    expect(code).toBe(1);
    expect(errors[0]).toContain('packages/core/src/Node.ts');
  });

  test('runGate 通过时不输出错误', () => {
    const errors: string[] = [];
    const code = runGate({
      changedFiles: ['packages/core/src/Node.ts', 'packages/core/tests/Node.spec.ts'],
      log: { error: (message: string) => errors.push(message) } as any,
    });

    expect(code).toBe(0);
    expect(errors).toEqual([]);
  });
});

describe('scripts/check-test-accompaniment.mjs CLI', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
    tmpDirs.length = 0;
  });

  const createRepo = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'accompaniment-'));
    tmpDirs.push(root);
    git(root, ['init', '-b', 'dev']);
    fs.mkdirSync(path.join(root, 'packages/core/src'), { recursive: true });
    fs.mkdirSync(path.join(root, 'packages/core/tests'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages/core/src/Node.ts'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(root, 'packages/core/tests/Node.spec.ts'), 'export {};\n');
    commit(root, 'chore: init');
    return root;
  };

  test('--print-base 输出显式 base', () => {
    const result = spawnCli(['--root', os.tmpdir(), '--base', 'HEAD', '--print-base']);

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('HEAD');
  });

  test('--print-base 在无法解析 base 时失败', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'accompaniment-base-'));
    tmpDirs.push(root);
    git(root, ['init', '-b', 'feature']);
    fs.writeFileSync(path.join(root, 'README.md'), 'x\n');
    commit(root, 'chore: init');

    const result = spawnSync(process.execPath, [cli, '--root', root, '--print-base'], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_BASE_REF: '', GITHUB_EVENT_BEFORE: '' },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Unable to resolve compare base');
  });

  test('--files 指定源码且无测试时失败', () => {
    const result = spawnCli(['--root', os.tmpdir(), '--files', 'packages/core/src/Node.ts']);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Test accompaniment gate failed');
    expect(result.stderr).toContain('packages/core/src/Node.ts');
  });

  test('--files 同时包含测试时通过', () => {
    const result = spawnCli([
      '--root',
      os.tmpdir(),
      '--files',
      'packages/core/src/Node.ts,packages/core/tests/Node.spec.ts',
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  test('工作区改了源码但没改测试时失败', () => {
    const root = createRepo();
    fs.writeFileSync(path.join(root, 'packages/core/src/Node.ts'), 'export const a = 2;\n');

    const result = spawnCli(['--root', root, '--base', 'HEAD']);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('packages/core/src/Node.ts');
  });

  test('工作区同时改了测试时通过', () => {
    const root = createRepo();
    fs.writeFileSync(path.join(root, 'packages/core/src/Node.ts'), 'export const a = 2;\n');
    fs.writeFileSync(path.join(root, 'packages/core/tests/Node.spec.ts'), 'export const t = 1;\n');

    const result = spawnCli(['--root', root, '--base', 'HEAD']);

    expect(result.status).toBe(0);
  });

  test('分支上 fix 提交动了源码但没补测试时失败', () => {
    const root = createRepo();
    fs.writeFileSync(path.join(root, 'packages/core/src/Node.ts'), 'export const a = 2;\n');
    commit(root, 'fix(core): keep rem size');

    const result = spawnCli(['--root', root, '--base', 'HEAD~1']);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('packages/core/src/Node.ts');
  });

  test('分支上 chore 提交动了源码时通过', () => {
    const root = createRepo();
    fs.writeFileSync(path.join(root, 'packages/core/src/Node.ts'), 'export const a = 2;\n');
    commit(root, 'chore(core): tidy');

    const result = spawnCli(['--root', root, '--base', 'HEAD~1']);

    expect(result.status).toBe(0);
  });

  test('分支上 fix 提交同时补了测试时通过', () => {
    const root = createRepo();
    fs.writeFileSync(path.join(root, 'packages/core/src/Node.ts'), 'export const a = 2;\n');
    fs.writeFileSync(path.join(root, 'packages/core/tests/Node.spec.ts'), 'export const t = 1;\n');
    commit(root, 'fix(core): keep rem size');

    const result = spawnCli(['--root', root, '--base', 'HEAD~1']);

    expect(result.status).toBe(0);
  });
});
