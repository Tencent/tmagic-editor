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

**分支策略（内部约定）：** 日常开发走 `dev`；test/prod 对应 `master`。开源文档站与 playground 从 `dev` 发布。
**提交规范：** commitlint（`@commitlint/config-conventional`）+ husky，格式 `type(scope): subject`，详见 `CONTRIBUTING.md`
**测试：** 新增或修改的代码必须补充单元测试，覆盖率不低于 85%（lines）。用例目录约定见 `CONTRIBUTING.md`「测试」一节。`pnpm coverage` 执行两层硬门禁：

1. 全仓 lines ≥ 85%（vitest `coverage.thresholds`）
2. 工作区相对 HEAD 的 `packages/*/src`、`runtime/*/src` 变更逐文件 lines ≥ 85%（不含 design / UI adapter；未测新文件按 0% 计）

pre-commit 跑 lint-staged 与 `pnpm check:type`，pre-push 跑 `pnpm check:tests` 与 `pnpm coverage`。`check:tests` 做分支级判断：改了受门禁约束的源码就要同时改用例，`docs` / `chore` / `build` / `style` / `ci` / `test` 类型提交与纯 `.d.ts` 改动豁免。

**禁止事项：**

- 禁止在核心包中引入腾讯内部专有依赖（开源项目）
- 禁止直接修改 CHANGELOG.md，应通过 `pnpm changelog` 生成
- 禁止提交未达 85% 测试覆盖率的新增/修改代码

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
