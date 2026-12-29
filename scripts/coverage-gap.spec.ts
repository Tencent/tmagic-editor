import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, test } from 'vitest';

import { collectUncovered, formatFileReport, runGap, toRanges } from './coverage-gap.mjs';

const cli = fileURLToPath(new URL('./coverage-gap.mjs', import.meta.url));

const spawnCli = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

const createEntry = () => ({
  path: '/repo/packages/core/src/Node.ts',
  statementMap: {
    0: { start: { line: 10, column: 0 }, end: { line: 12, column: null } },
    1: { start: { line: 20, column: 0 }, end: { line: 20, column: null } },
    2: { start: { line: 30, column: 0 }, end: { line: 31, column: null } },
  },
  s: { 0: 1, 1: 0, 2: 0 },
  branchMap: {
    0: {
      loc: { start: { line: 40, column: 4 }, end: { line: 42, column: null } },
      type: 'if',
      locations: [
        { start: { line: 40, column: 4 }, end: { line: 42, column: null } },
        { start: {}, end: {} },
      ],
      line: 40,
    },
  },
  b: { 0: [1, 0] },
  fnMap: {
    0: { name: 'covered', decl: { start: { line: 5, column: 0 } } },
    1: { name: 'uncovered', decl: { start: { line: 50, column: 0 } } },
    2: { loc: { start: { line: 60, column: 0 } } },
  },
  f: { 0: 1, 1: 0, 2: 0 },
});

describe('scripts/coverage-gap.mjs 纯函数', () => {
  test('toRanges 合并连续行并去重排序', () => {
    expect(toRanges([5, 3, 4, 10, 12, 11, 3])).toEqual(['3-5', '10-12']);
    expect(toRanges([])).toEqual([]);
    expect(toRanges([7])).toEqual(['7']);
  });

  test('collectUncovered 汇总未覆盖行、分支与函数', () => {
    const uncovered = collectUncovered(createEntry());

    expect(uncovered.lines).toEqual(['20', '30-31']);
    expect(uncovered.branches).toEqual([{ line: 40, type: 'if' }]);
    expect(uncovered.functions).toEqual([
      { line: 50, name: 'uncovered' },
      { line: 60, name: '(anonymous)' },
    ]);
  });

  test('collectUncovered 容忍缺失的 map', () => {
    expect(collectUncovered({} as any)).toEqual({ lines: [], branches: [], functions: [] });
  });

  test('formatFileReport 输出未覆盖明细', () => {
    const report = formatFileReport('packages/core/src/Node.ts', collectUncovered(createEntry()));

    expect(report).toContain('packages/core/src/Node.ts');
    expect(report).toContain('未覆盖行: 20, 30-31');
    expect(report).toContain('未覆盖分支: 40(if)');
    expect(report).toContain('未覆盖函数: 50 uncovered, 60 (anonymous)');
  });

  test('formatFileReport 全覆盖时给出结论', () => {
    expect(formatFileReport('packages/core/src/Node.ts', { lines: [], branches: [], functions: [] })).toBe(
      'packages/core/src/Node.ts\n  全部覆盖',
    );
  });
});

describe('scripts/coverage-gap.mjs runGap', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
    tmpDirs.length = 0;
  });

  const createRoot = (coverage?: Record<string, unknown>) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-gap-'));
    tmpDirs.push(root);
    if (coverage) {
      fs.mkdirSync(path.join(root, 'coverage'), { recursive: true });
      fs.writeFileSync(path.join(root, 'coverage', 'coverage-final.json'), JSON.stringify(coverage));
    }
    return root;
  };

  test('缺少 coverage-final.json 时失败', () => {
    const root = createRoot();
    const errors: string[] = [];

    const code = runGap({
      root,
      changedFiles: [],
      log: { error: (m: string) => errors.push(m), log: () => {} } as any,
    });

    expect(code).toBe(1);
    expect(errors[0]).toContain('Missing');
  });

  test('没有门禁源码变更时直接返回', () => {
    const root = createRoot({});
    const logs: string[] = [];

    const code = runGap({
      root,
      changedFiles: ['packages/design/src/Button.vue', 'packages/core/tests/Node.spec.ts'],
      log: { error: () => {}, log: (m: string) => logs.push(m) } as any,
    });

    expect(code).toBe(0);
    expect(logs[0]).toContain('没有需要检查的源码变更');
  });

  test('输出变更文件的未覆盖明细', () => {
    const root = createRoot({});
    fs.writeFileSync(
      path.join(root, 'coverage', 'coverage-final.json'),
      JSON.stringify({ [path.join(root, 'packages/core/src/Node.ts')]: createEntry() }),
    );
    const logs: string[] = [];

    const code = runGap({
      root,
      changedFiles: ['packages/core/src/Node.ts'],
      log: { error: () => {}, log: (m: string) => logs.push(m) } as any,
    });

    expect(code).toBe(0);
    expect(logs.join('\n')).toContain('未覆盖行: 20, 30-31');
  });

  test('路径分隔符差异也能匹配到条目', () => {
    const root = createRoot();
    const abs = path.join(root, 'packages', 'core', 'src', 'Node.ts');
    fs.mkdirSync(path.join(root, 'coverage'), { recursive: true });
    fs.writeFileSync(
      path.join(root, 'coverage', 'coverage-final.json'),
      JSON.stringify({ [abs.replaceAll('\\', '/')]: createEntry() }),
    );
    const logs: string[] = [];

    const code = runGap({
      root,
      changedFiles: ['packages/core/src/Node.ts'],
      log: { error: () => {}, log: (m: string) => logs.push(m) } as any,
    });

    expect(code).toBe(0);
    expect(logs.join('\n')).toContain('未覆盖行');
  });

  test('无覆盖率数据的文件提示 0%', () => {
    const root = createRoot({});
    const logs: string[] = [];

    const code = runGap({
      root,
      changedFiles: ['packages/utils/src/brand-new.ts'],
      log: { error: () => {}, log: (m: string) => logs.push(m) } as any,
    });

    expect(code).toBe(0);
    expect(logs.join('\n')).toContain('无覆盖率数据');
  });
});

describe('scripts/coverage-gap.mjs CLI', () => {
  test('--files + --coverage 输出未覆盖明细', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-gap-cli-'));
    const coveragePath = path.join(root, 'coverage-final.json');
    fs.writeFileSync(coveragePath, JSON.stringify({ [path.join(root, 'packages/core/src/Node.ts')]: createEntry() }));

    const result = spawnCli([
      '--root',
      root,
      '--coverage',
      'coverage-final.json',
      '--files',
      'packages/core/src/Node.ts',
    ]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('未覆盖行: 20, 30-31');
    fs.rmSync(root, { recursive: true, force: true });
  });

  test('缺少覆盖率文件时退出码为 1', () => {
    const result = spawnCli([
      '--root',
      os.tmpdir(),
      '--coverage',
      'not-exist.json',
      '--files',
      'packages/core/src/Node.ts',
    ]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Missing');
  });
});
