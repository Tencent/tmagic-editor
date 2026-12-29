/**
 * 覆盖率缺口定位：列出本次变更源码里「哪些行 / 分支 / 函数没被测到」，
 * 用来决定还要补哪几条 case（不是门禁，退出码恒为 0，除非缺少覆盖率数据）。
 *
 * node scripts/coverage-gap.mjs [--root dir] [--coverage file] [--base ref] [--files a,b]
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { isGatedSourceFile } from './check-coverage.mjs';
import { collectChanges } from './check-test-accompaniment.mjs';

export const toRanges = (lines) => {
  const sorted = [...new Set(lines)].sort((a, b) => a - b);
  const ranges = [];
  for (const line of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && last[1] + 1 === line) {
      last[1] = line;
    } else {
      ranges.push([line, line]);
    }
  }
  return ranges.map(([start, end]) => (start === end ? `${start}` : `${start}-${end}`));
};

export const collectUncovered = (entry) => {
  const uncoveredLines = [];
  for (const [id, loc] of Object.entries(entry.statementMap || {})) {
    if (entry.s?.[id] !== 0) continue;
    for (let { line } = loc.start; line <= (loc.end?.line ?? loc.start.line); line += 1) {
      uncoveredLines.push(line);
    }
  }

  const uncoveredBranches = [];
  for (const [id, branch] of Object.entries(entry.branchMap || {})) {
    const counts = entry.b?.[id] || [];
    counts.forEach((count, index) => {
      if (count !== 0) return;
      const line = branch.locations?.[index]?.start?.line ?? branch.loc?.start?.line ?? branch.line;
      if (line !== undefined && line !== null) uncoveredBranches.push({ line, type: branch.type });
    });
  }

  const uncoveredFunctions = [];
  for (const [id, fn] of Object.entries(entry.fnMap || {})) {
    if (entry.f?.[id] !== 0) continue;
    const line = fn.decl?.start?.line ?? fn.loc?.start?.line;
    if (line !== undefined && line !== null) uncoveredFunctions.push({ line, name: fn.name || '(anonymous)' });
  }

  return {
    lines: toRanges(uncoveredLines),
    branches: uncoveredBranches.sort((a, b) => a.line - b.line),
    functions: uncoveredFunctions.sort((a, b) => a.line - b.line),
  };
};

const lookupEntry = (coverage, absPath) => {
  if (coverage[absPath]) return coverage[absPath];
  const normalized = absPath.replaceAll('\\', '/');
  const key = Object.keys(coverage).find((item) => item.replaceAll('\\', '/') === normalized);
  return key ? coverage[key] : null;
};

export const formatFileReport = (rel, uncovered) => {
  const body = [];
  if (uncovered.lines.length > 0) body.push(`  未覆盖行: ${uncovered.lines.join(', ')}`);
  if (uncovered.branches.length > 0) {
    body.push(`  未覆盖分支: ${uncovered.branches.map((item) => `${item.line}(${item.type})`).join(', ')}`);
  }
  if (uncovered.functions.length > 0) {
    body.push(`  未覆盖函数: ${uncovered.functions.map((item) => `${item.line} ${item.name}`).join(', ')}`);
  }
  return body.length > 0 ? `${rel}\n${body.join('\n')}` : `${rel}\n  全部覆盖`;
};

export const runGap = ({
  root,
  coveragePath = path.join(root, 'coverage', 'coverage-final.json'),
  changedFiles,
  base,
  run,
  log = console,
} = {}) => {
  if (!existsSync(coveragePath)) {
    log.error(`Missing ${path.relative(root, coveragePath)}. Run pnpm coverage first.`);
    return 1;
  }

  const coverage = JSON.parse(readFileSync(coveragePath, 'utf8'));
  const changes = changedFiles ? { workspace: changedFiles, committed: [] } : collectChanges({ run, cwd: root, base });
  const targets = [...new Set([...changes.workspace, ...changes.committed])].filter(isGatedSourceFile);

  if (targets.length === 0) {
    log.log('没有需要检查的源码变更。');
    return 0;
  }

  for (const rel of targets) {
    const entry = lookupEntry(coverage, path.resolve(root, rel));
    if (!entry) {
      log.log(`${rel}\n  无覆盖率数据（0%，新文件或未被任何用例加载）`);
      continue;
    }
    log.log(formatFileReport(rel, collectUncovered(entry)));
  }

  return 0;
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { values } = parseArgs({
    options: {
      root: { type: 'string' },
      coverage: { type: 'string' },
      base: { type: 'string' },
      files: { type: 'string' },
    },
  });

  const root = path.resolve(values.root || path.dirname(fileURLToPath(import.meta.url)), values.root ? '.' : '..');
  const coveragePath = values.coverage ? path.resolve(root, values.coverage) : undefined;
  const changedFiles = values.files
    ? values.files
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : undefined;

  process.exit(runGap({ root, coveragePath, changedFiles, base: values.base }));
}
