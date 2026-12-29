/**
 * 用例脚手架：按源文件推导测试路径与环境，生成带 license 头的 spec 骨架。
 *
 * node scripts/gen-case.mjs <source-file> [--root dir] [--regression] [--env node|dom] [--force]
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const SOURCE_FILE = /^(packages|runtime)\/([^/]+)\/src\/(.+)\.(vue|ts|tsx)$/;

/** 这些源码在 node 环境下测试（与 vitest.config.ts 的 node project 对齐） */
const NODE_ENV_SOURCES = [/^packages\/cli\//, /^packages\/editor\/src\/sdk\//, /^packages\/form\/src\/headless\.ts$/];

const ALIAS = { editor: '@editor', form: '@form', 'data-source': '@data-source' };

const LICENSE_HEADER = `/*
 * Tencent is pleased to support the open source community by making TMagicEditor available.
 *
 * Copyright (C) 2025 Tencent.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */`;

export const parseSourcePath = (sourcePath) => {
  const normalized = sourcePath.replaceAll('\\', '/');
  const matched = SOURCE_FILE.exec(normalized);
  if (!matched) return null;

  const [, scope, pkg, rest, ext] = matched;
  return { scope, pkg, rest, ext, normalized };
};

export const resolveTestPath = ({ root, sourcePath, regression = false }) => {
  const parsed = parseSourcePath(sourcePath);
  if (!parsed) return null;

  const { scope, pkg, rest } = parsed;
  const name = path.posix.basename(rest);
  // runtime 用例沿用既有的 .test.ts 命名，packages 用 .spec.ts
  const ext = scope === 'runtime' ? 'test.ts' : 'spec.ts';

  if (regression) {
    return path.posix.join(scope, pkg, 'tests', 'regression', `${name}.${ext}`);
  }

  const testsDir = path.join(root, scope, pkg, 'tests');
  const hasUnitDir = existsSync(path.join(testsDir, 'unit'));
  if (hasUnitDir) {
    return path.posix.join(scope, pkg, 'tests', 'unit', `${rest}.${ext}`);
  }

  return path.posix.join(scope, pkg, 'tests', `${name}.${ext}`);
};

export const resolveEnv = ({ sourcePath, env }) => {
  if (env) return env;
  const normalized = sourcePath.replaceAll('\\', '/');
  return NODE_ENV_SOURCES.some((pattern) => pattern.test(normalized)) ? 'node' : 'dom';
};

export const resolveImportPath = ({ testPath, sourcePath }) => {
  const parsed = parseSourcePath(sourcePath);
  if (!parsed) return null;

  const { scope, pkg, rest, ext } = parsed;
  const suffix = ext === 'vue' ? '.vue' : '';
  const alias = scope === 'packages' ? ALIAS[pkg] : undefined;
  if (alias) return `${alias}/${rest}${suffix}`;

  const from = path.posix.dirname(testPath);
  const to = path.posix.join(scope, pkg, 'src', `${rest}${suffix}`);
  const relative = path.posix.relative(from, to);
  return relative.startsWith('.') ? relative : `./${relative}`;
};

export const renderSpec = ({ sourcePath, testPath, env, regression }) => {
  const parsed = parseSourcePath(sourcePath);
  const name = path.posix.basename(parsed.rest);
  const importPath = resolveImportPath({ testPath, sourcePath });
  const lines = [LICENSE_HEADER, ''];

  if (env === 'node') lines.push('// @vitest-environment node', '');

  lines.push("import { describe, test } from 'vitest';", '');
  lines.push(`// TODO: 按需引入被测模块，例如 import Target from '${importPath}';`, '');
  lines.push(`describe('${name}', () => {`);

  if (regression) {
    lines.push('  // TODO: 写明问题现象与修复 commit，先复现失败再断言修复后的行为');
  }

  lines.push(`  test.todo('${name} 基础行为');`, '});', '');

  return lines.join('\n');
};

export const runGen = ({ root, sourcePath, regression = false, env, force = false, log = console }) => {
  const testPath = resolveTestPath({ root, sourcePath, regression });
  if (!testPath) {
    log.error(`无法识别源文件（需形如 packages|runtime/<pkg>/src/**/*.{vue,ts,tsx}）：${sourcePath}`);
    return 1;
  }

  const absTestPath = path.resolve(root, testPath);
  if (existsSync(absTestPath) && !force) {
    log.error(`${testPath} 已存在，加 --force 覆盖。`);
    return 1;
  }

  const resolvedEnv = resolveEnv({ sourcePath, env });
  mkdirSync(path.dirname(absTestPath), { recursive: true });
  writeFileSync(absTestPath, renderSpec({ sourcePath, testPath, env: resolvedEnv, regression }));

  log.log(`已生成 ${testPath}（${resolvedEnv} 环境）`);
  log.log(`下一步：npx vitest related ${sourcePath.replaceAll('\\', '/')}`);
  return 0;
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      root: { type: 'string' },
      regression: { type: 'boolean', default: false },
      env: { type: 'string' },
      force: { type: 'boolean', default: false },
    },
  });

  const root = path.resolve(values.root || path.dirname(fileURLToPath(import.meta.url)), values.root ? '.' : '..');
  const sourcePath = positionals[0];

  if (!sourcePath) {
    console.error('用法: node scripts/gen-case.mjs <source-file> [--regression] [--env node|dom] [--force]');
    process.exit(1);
  }

  process.exit(runGen({ root, sourcePath, regression: values.regression, env: values.env, force: values.force }));
}
