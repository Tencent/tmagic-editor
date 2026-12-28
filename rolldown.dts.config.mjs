import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { dts } from 'rolldown-plugin-dts';

if (!existsSync('temp')) {
  console.warn(
    'no temp dts files found. run `tsc -p tsconfig.build-browser.json && vue-tsc --declaration --emitDeclarationOnly --project tsconfig.build-vue.json` first.',
  );
  process.exit(1);
}

removeScss('temp/packages/editor/src/index.d.ts');
removeScss('temp/packages/form/src/index.d.ts');
removeScss('temp/packages/design/src/index.d.ts');
removeScss('temp/packages/table/src/index.d.ts');

const packages = readdirSync('temp/packages');
const runtimes = readdirSync('temp/runtime');
const targets = process.env.TARGETS ? process.env.TARGETS.split(',') : null;
const targetPackages = targets ? packages.filter((pkg) => targets.includes(pkg)) : packages;

const dirname = path.dirname(fileURLToPath(import.meta.url));

const aliasEntries = [
  { find: /^@form\//, replacement: `${path.join(dirname, './temp/packages/form/src')}/` },
  { find: /^@editor\//, replacement: `${path.join(dirname, './temp/packages/editor/src')}/` },
  { find: /^@data-source\//, replacement: `${path.join(dirname, './temp/packages/data-source/src')}/` },
];

function aliasPlugin() {
  return {
    name: 'dts-alias',
    resolveId(source) {
      for (const { find, replacement } of aliasEntries) {
        if (find.test(source)) {
          let resolved = source.replace(find, replacement);
          resolved = resolved.replace(/\/\//g, '/');
          resolved = resolved.replace(/\.js$/, '');
          if (existsSync(`${resolved}.d.ts`)) {
            return `${resolved}.d.ts`;
          }
          if (existsSync(resolved)) {
            return resolved;
          }
          return `${resolved}.d.ts`;
        }
      }
    },
  };
}

function packageDtsConfigs(pkg, base) {
  // index 是必选入口：缺失说明 tsc / vue-tsc 没产出声明，直接失败而不是静默少一个包
  if (!existsSync(`./temp/${base}/${pkg}/src/index.d.ts`)) {
    throw new Error(`缺少入口声明：temp/${base}/${pkg}/src/index.d.ts`);
  }

  const entries = ['index', 'headless', 'sdk', 'browser', 'sdk-instance'].filter((entry) =>
    existsSync(`./temp/${base}/${pkg}/src/${entry}.d.ts`),
  );

  // 多入口共享 chunk 的文件名带内容 hash，重新构建后旧 chunk 不会自动清理，
  // 而 `types` 目录整体随包发布，先清空避免把上一轮的残留声明打进 npm 包。
  rmSync(`${base}/${pkg}/types`, { recursive: true, force: true });

  const input = Object.fromEntries(
    entries.map((entry) => [entry, path.resolve(dirname, 'temp', base, pkg, 'src', `${entry}.d.ts`)]),
  );
  return [
    {
      input,
      external: (id) =>
        !id.startsWith('.') &&
        !path.isAbsolute(id) &&
        !id.startsWith('@editor/') &&
        !id.startsWith('@form/') &&
        !id.startsWith('@data-source/'),
      plugins: [aliasPlugin(), ...dts({ dtsOnly: true, tsconfig: false })],
      output: {
        dir: `${base}/${pkg}/types`,
        format: 'es',
        entryFileNames: '[name].d.ts',
      },
    },
  ];
}

export default [
  ...targetPackages.flatMap((pkg) => packageDtsConfigs(pkg, 'packages')),
  ...runtimes.flatMap((pkg) => packageDtsConfigs(pkg, 'runtime')),
];

function removeScss(path) {
  writeFileSync(path, readFileSync(path).toString().replace("import './theme/index.scss';", ''));
}
