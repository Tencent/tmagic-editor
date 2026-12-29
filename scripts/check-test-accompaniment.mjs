/**
 * 测试伴随门禁：改了受门禁约束的 packages 源码，就必须同时改测试。
 *
 * 只做分支级判断（不逐提交卡），避免一个 bug 拆成多个提交时被误伤；
 * 断言强度由 coverage 门禁与变异测试兜底，这里只负责「有没有补测试」。
 *
 * node scripts/check-test-accompaniment.mjs [--root dir] [--base ref] [--files a,b] [--print-base]
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { isGatedSourceFile } from './check-coverage.mjs';

/** 这些提交类型即使动了源码也不要求补测试 */
export const EXEMPT_COMMIT_TYPES = new Set(['docs', 'chore', 'build', 'style', 'ci', 'test']);

const TEST_FILE = /^(?:packages|runtime)\/[^/]+\/tests\/.*\.(?:spec|test)\.[jt]sx?$/;

const DEFAULT_BASE_CANDIDATES = ['origin/dev', 'origin/master'];
const MASTER_BASE_CANDIDATES = ['origin/master', 'origin/main', 'origin/dev'];
const ZERO_SHA = /^0+$/;

const defaultRun = (args, cwd) => {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
};

export const isTestFile = (relPath) => TEST_FILE.test(relPath.replaceAll('\\', '/'));

export const isDeclarationFile = (relPath) => relPath.replaceAll('\\', '/').endsWith('.d.ts');

export const parseCommitType = (subject) => {
  const matched = /^([a-z]+)(?:\([^)]*\))?!?:/.exec(String(subject || '').trim());
  return matched ? matched[1] : null;
};

const linesOf = (run, args, cwd) =>
  String(run(args, cwd) || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const shaOf = (run, cwd, ref) => String(run(['rev-parse', '--verify', ref], cwd) || '').trim();

const originRef = (name) => (String(name).startsWith('origin/') ? String(name) : `origin/${name}`);

export const resolveBase = ({ run = defaultRun, cwd, base, env = process.env } = {}) => {
  if (base) return base;

  const exists = (ref) => Boolean(shaOf(run, cwd, ref));

  // PR：对比目标分支，避免 master 上的 PR 被 origin/dev 带偏
  if (env.GITHUB_BASE_REF) {
    const candidate = originRef(env.GITHUB_BASE_REF);
    if (exists(candidate)) return candidate;
  }

  // push：origin/<branch> 已经等于 HEAD，必须用推送前的 SHA
  const before = String(env.GITHUB_EVENT_BEFORE || '').trim();
  const head = shaOf(run, cwd, 'HEAD');
  if (before && !ZERO_SHA.test(before) && exists(before) && shaOf(run, cwd, before) !== head) {
    return before;
  }

  const branch = String(run(['rev-parse', '--abbrev-ref', 'HEAD'], cwd) || '').trim();
  const candidates = branch === 'master' || branch === 'main' ? MASTER_BASE_CANDIDATES : DEFAULT_BASE_CANDIDATES;

  for (const candidate of candidates) {
    if (exists(candidate)) return candidate;
  }
  return '';
};

const collectCommits = (run, cwd, range) => {
  // \x1e 分隔提交，\x1f 分隔 hash 与 subject，避免 subject 里的换行/空格干扰解析
  const raw = String(run(['log', '--format=%x1e%H%x1f%s', '--name-only', range], cwd) || '');
  return raw
    .split('\u001e')
    .filter(Boolean)
    .map((block) => {
      const [header, ...fileLines] = block.split('\n');
      const [hash, subject] = header.split('\u001f');
      const files = fileLines.map((line) => line.trim()).filter(Boolean);
      return {
        hash,
        subject,
        type: parseCommitType(subject),
        touchesSource: files.some((file) => isGatedSourceFile(file) && !isDeclarationFile(file)),
      };
    })
    .filter((commit) => commit.hash);
};

export const collectChanges = ({ run = defaultRun, cwd, base, env } = {}) => {
  const workspace = [
    ...linesOf(run, ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'], cwd),
    ...linesOf(run, ['diff', '--name-only', '--cached', '--diff-filter=ACMR'], cwd),
    ...linesOf(run, ['ls-files', '--others', '--exclude-standard'], cwd),
  ];

  const resolvedBase = resolveBase({ run, cwd, base, env });
  const mergeBase = resolvedBase ? String(run(['merge-base', 'HEAD', resolvedBase], cwd)).trim() : '';
  const range = mergeBase ? `${mergeBase}..HEAD` : '';

  return {
    base: resolvedBase,
    workspace: [...new Set(workspace)],
    committed: range ? linesOf(run, ['diff', '--name-only', '--diff-filter=ACMR', mergeBase, 'HEAD'], cwd) : [],
    commits: range ? collectCommits(run, cwd, range) : [],
  };
};

export const checkTestAccompaniment = ({ workspace = [], committed = [], commits = [] }) => {
  const changed = [...new Set([...workspace, ...committed])];
  const sourceFiles = changed.filter((file) => isGatedSourceFile(file) && !isDeclarationFile(file));
  const testFiles = changed.filter(isTestFile);

  const needsTests =
    workspace.some((file) => isGatedSourceFile(file) && !isDeclarationFile(file)) ||
    commits.some((commit) => commit.touchesSource && !EXEMPT_COMMIT_TYPES.has(commit.type));

  return {
    needsTests,
    sourceFiles,
    testFiles,
    failures: needsTests && testFiles.length === 0 ? sourceFiles : [],
  };
};

export const formatFailures = (failures) => {
  const header = 'Test accompaniment gate failed (源码变更缺少对应测试):';
  const body = failures.map((file) => `  ${file}`).join('\n');
  const hint = '请为以上文件补充或更新测试：pnpm gen:case <file>';
  return body ? `${header}\n${body}\n${hint}` : header;
};

export const runGate = ({ root, base, changedFiles, run, env, log = console } = {}) => {
  const changes = changedFiles
    ? { workspace: changedFiles, committed: [], commits: [] }
    : collectChanges({ run, cwd: root, base, env });

  const { failures } = checkTestAccompaniment(changes);

  if (failures.length > 0) {
    log.error(formatFailures(failures));
    return 1;
  }

  return 0;
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { values } = parseArgs({
    options: {
      root: { type: 'string' },
      base: { type: 'string' },
      files: { type: 'string' },
      'print-base': { type: 'boolean' },
    },
  });

  const root = path.resolve(values.root || path.dirname(fileURLToPath(import.meta.url)), values.root ? '.' : '..');

  if (values['print-base']) {
    const resolved = resolveBase({ cwd: root, base: values.base });
    if (!resolved) {
      console.error('Unable to resolve compare base');
      process.exit(1);
    }
    process.stdout.write(`${resolved}\n`);
    process.exit(0);
  }

  const changedFiles = values.files
    ? values.files
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : undefined;

  process.exit(runGate({ root, base: values.base, changedFiles }));
}
