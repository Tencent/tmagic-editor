# AGENTS.md — TMagic编辑器

## 项目概述

TMagic Editor 是魔方平台的可视化编辑器核心库，提供拖拽式组件编辑、配置面板、预览发布等能力。支持 Vue 和 React 双框架 Runtime，采用 pnpm monorepo 管理多个核心包。开源项目，同时支持内部业务定制。

编辑器本体使用 Vue 3；UI 通过 `@tmagic/design` + adapter 接入 Element Plus 或 TDesign Vue Next。

**技术栈：** Vue 3, TypeScript, Vite, rolldown, vitest, VitePress, Element Plus / TDesign Vue Next
**环境：** Node / pnpm 版本以 `package.json` 的 `engines`、`packageManager` 为准
**主仓库：** `https://git.woa.com/vft-magic/tmagic-editor.git`
**开源仓库：** `https://github.com/Tencent/tmagic-editor.git`

## 架构地图

关键目录：

- `packages/` — 核心 npm 包（`editor`、`form`、`stage`、`core`、`cli`、`data-source`、`schema`、`form-schema`、`design`、`utils`、`dep`、`table`、`element-plus-adapter`、`tdesign-vue-next-adapter`）
- `runtime/` — Vue/React Runtime，以及 `vue-runtime-help`、`react-runtime-help`、`tmagic-form`
- `vue-components/` — Vue 业务组件封装
- `react-components/` — React 业务组件封装
- `playground/` — 演示 playground
- `docs/` — VitePress 文档
- `scripts/` — 构建和发布脚本
- `eslint-config/` — 共享 ESLint 配置

## 开发约定

**分支策略（内部约定）：** 开源文档站与 playground 从 `dev` 发布。
**提交规范：** commitlint（`@commitlint/config-conventional`）+ husky，格式 `type(scope): subject`，详见 `CONTRIBUTING.md`
**测试：** 新增或修改的代码必须补充单元测试，覆盖率不低于 85%（lines）。用例目录约定见 `CONTRIBUTING.md`「测试」一节。`pnpm coverage` 执行两层硬门禁：

1. 全仓 lines ≥ 85%（vitest `coverage.thresholds`）
2. 工作区相对 HEAD 的 `packages/*/src`、`runtime/*/src` 变更逐文件 lines ≥ 85%（不含 design / UI adapter；未测新文件按 0% 计）

pre-commit 跑 lint-staged 与 `pnpm check:type`，pre-push 跑 `pnpm check:tests` 与 `pnpm coverage`。`check:tests` 做分支级判断：改了受门禁约束的源码就要同时改用例，`docs` / `chore` / `build` / `style` / `ci` / `test` 类型提交与纯 `.d.ts` 改动豁免。

**快照层：** `packages/*/tests/snapshot/**` 用黄金文件锁住产物形态（保存出的 DSL、`serializeConfig` 输出、无渲染表单校验结果），由独立的 `snapshot` vitest project 收集。`pnpm test:snapshot` 只读校验，`pnpm test:snapshot:update` 重写黄金文件——每个 diff 必须人工 review，CI 下不会写文件。目录与写法见 `CONTRIBUTING.md`「快照」一节。

**CI：** `.github/workflows/test.yml` 在 dev / master 的 push 与 PR 上跑 `check:type` → `check:tests` → `coverage` → 分支级逐文件覆盖率门禁，另有一个 job 跑 `pnpm e2e:dist`（对构建产物跑 e2e）。CI 是兜底，不替代本地收尾：最小相关集（`npx vitest related <file>`、`pnpm coverage:gap`）只用于调试中快速迭代，改完仍要跑完下面的「完整验证」。

**测试可靠性：** 用例必须能在 CI 的并发与共享宿主机下稳定通过，禁止用掩盖 flake 的手段换绿（详见 `CONTRIBUTING.md`「测试可靠性」）。

**验证先行：**

- 修 bug 前先回答「现有验证为什么没拦住它」（用例缺失 / 断言过弱 / 场景没构造 / 门禁管不到），先补一个修复前必然失败的验证，再改代码；回归用例放 `packages/<pkg>/tests/regression/`，可用 `pnpm gen:case <file> --regression` 生成骨架。
- 新增 feature 必须同步提交配套验证，覆盖对外可观测行为；没有验证的 feature 不算完成。
- 现有验证挡不住的场景按类型补齐：产物形态用快照层，真实渲染与交互用 `pnpm e2e`，发布产物能否正常跑用 `pnpm e2e:dist`，其余用单元用例。

**完整验证：** 每次修改完成后都要跑一遍完整验证，全部通过才算改完：

```bash
pnpm check:type && pnpm lint && pnpm check:tests && pnpm coverage && pnpm test:snapshot && pnpm e2e
```

调试过程中可以先用最小相关集（`npx vitest related <file>`、`pnpm coverage:gap`）快速迭代，但收尾必须跑完上面整条并如实报告结果；不允许只跑局部就宣称完成。

**禁止事项：**

- 禁止在核心包中引入腾讯内部专有依赖（开源项目）
- 禁止直接修改 CHANGELOG.md，应通过 `pnpm changelog` 生成
- 禁止提交未达 85% 测试覆盖率的新增/修改代码
- 禁止用加超时 / 重试 / 全局串行 / 弱化断言 / normalizer 抹掉不稳定行为的方式让用例变绿
- 禁止不查现有验证缺口就直接改 bug 修复代码
- 禁止提交没有配套验证的 feature
- 禁止只跑局部验证（最小相关集）就宣称修改完成

## 编码原则

1. **防过度防御**：几乎不会发生的边界/并发问题，讲清概率并经用户确认后再加，严禁为“理论上更稳”私自膨胀代码。
2. **入口单次校验**：外部数据只在边界校验一次，内部靠类型系统流转，禁止层层重复判断。
3. **拒绝提前抽象**：单次使用的逻辑就近内联，不随意提前拆分无意义的 helper。
4. **控制复杂度**：非必要不用 try/catch，能单函数清晰搞定的别硬拆。

## 常用命令

    pnpm bootstrap        # 安装依赖并构建
    pnpm pg               # 启动 Vue playground
    pnpm pg:react         # 启动 React playground
    pnpm build            # 完整构建（DTS + 包）
    pnpm test             # 运行测试
    npx vitest related <file>  # 只跑受影响用例（含依赖该源码的用例）
    pnpm coverage         # 运行测试、生成覆盖率，并执行 85% 门禁
    pnpm check:tests      # 校验改动源码是否同时补了测试
    pnpm coverage:gap     # 列出变更文件未覆盖的行 / 分支 / 函数
    pnpm gen:case <file>  # 生成 spec 骨架（--regression 生成回归用例）
    pnpm test:snapshot    # 只读校验快照层黄金文件
    pnpm test:snapshot:update  # 重写黄金文件（diff 必须人工 review）
    pnpm e2e              # 真实浏览器跑 e2e/ 下的编辑器关键旅程（src 模式，自动拉起 dev server）
    pnpm e2e:dist         # 同上，但先构建产物再对 dist 跑（CI 用；验 package 产物与主题 CSS）
    pnpm check:type       # TypeScript 类型检查
    pnpm lint-fix         # ESLint 修复
    pnpm docs:dev         # 启动文档开发
    pnpm release          # 发版

## 深入阅读

| 文档            | 说明                       |
| --------------- | -------------------------- |
| CONTRIBUTING.md | 贡献指南、提交规范、测试约定 |
| docs/           | VitePress 文档站            |
| CHANGELOG.md    | 变更日志（由脚本生成）      |

## 维护约定

本文件是给 AI 助手看的入口，保持简短、准确、可执行：

- 只写能影响开发行为的信息；背景介绍、教程类内容放到 `docs/`，细节放 `CONTRIBUTING.md`，这里只留链接。
- 不手工复制可从代码直接读到的信息（版本号、依赖列表等），写明出处即可。
- 改动 `package.json` 的 `scripts`、git hooks、门禁脚本（`scripts/check-*.mjs`）、`packages/` 或 `runtime/` 的包列表时，同步更新本文件对应条目。
