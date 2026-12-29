## Issue 提交

#### 对于贡献者

在提 issue 前请确保满足一下条件：

- 必须是一个 bug 或者功能新增。
- 已经在 issue 中搜索过，并且没有找到相似的 issue 或者解决方案。

## Pull request

我们除了希望听到您的反馈和建议外，我们也希望您接受代码形式的直接帮助，对我们的 GitHub 发出 pull request 请求。

以下是具体步骤：

#### Fork仓库

点击 `Fork` 按钮，将需要参与的项目仓库 fork 到自己的 Github 中。

#### Clone 已 fork 项目

在自己的 github 中，找到 fork 下来的项目，git clone 到本地。

```bash
$ git clone git@github.com:<yourname>/tmagic-editor.git
```

#### 添加 tmagic-editor 仓库

将 fork 源仓库连接到本地仓库：

```bash
$ git remote add <name> <url>
# 例如：
$ git remote add tmagic git@github.com:Tencent/tmagic-editor.git
```

#### 保持与 tmagic-editor 仓库的同步

更新上游仓库：

```bash
$ git pull --rebase <name> <branch>
# 等同于以下两条命令
$ git fetch <name> <branch>
$ git rebase <name>/<branch>
```

## Commit

对于如何提交 git commit message，我们有非常精确的规则。我们希望所有的 commit message 更具可读性，这样在查看项目历史记录会变得容易，同时我们使用 commit message 生成 Changelog.

本项目使用了 `@commitlint` 作为 commit lint 工具，并使用 [`@commitlint/config-conventional`](https://www.npmjs.com/package/@commitlint/config-conventional)作为基础规则，请使用下面任意一种方式提交你的 commit.

- 全局安装 `npm install -g commitizen`，然后使用 `cz` 提交
- 使用 `git commit -a` 提交，请注意 message 符合我们的要求

### 提交格式

每个 commit message 包括 **header**, **body** 和 **footer**.

header 具有特殊的格式，包括 **type**, **scope** 和 **subject**, type 和 subject 是必须的，scope 是可选的。

```vim
<type>(<scope>): <subject>
<BLANK LINE>
<body>
<BLANK LINE>
<footer>
```

提交 message 的任何行不能超过 100 个字符！确保 message 在 GitHub 以及各种 git 工具中更易于阅读。

注脚应该包含 [closing reference to an issue](https://help.github.com/articles/closing-issues-via-commit-messages/) 如果有的话.

示例:

```vim
docs(changelog): update change log to beta.5
```

```vim
fix(editor): resize error

Component doesn't refresh when resize it.

fix #123
```

### Type

必须是以下选项之一:

- **feat**: 一个新特性
- **fix**: 一次 bug 修复
- **docs**: 只是对文档进行修改
- **style**: 不影响代码本身含义的代码风格修改
- **refactor**: 既不属于新特性又不是 bug 修改的代码修改
- **perf**: 性能优化
- **test**: 添加或修改测试用例
- **build**: 修改构建工具
- **ci**: 修改自动化脚本
- **chore**: 构建过程或辅助工具的变动
- **revert**: 回滚提交

### Scope

Scope 应该是本次修改所影响模块的名称（文件夹名称或其他有意义的单词）。

```vim
<prefix:name>
<prefix:name1,name2>
```

其他情况可以忽略 scope:

- 使用 `docs`, `build` 或 `ci` 等全局修改(例如:`docs: add missing type`).

### Subject

Subject 是本次修改的简洁描述:

- 使用祈使句、现在时，例如：使用 "change" 而不是 "changed"、"changes"
- 不大写第一个字母
- 不以小数点(.)结尾

### Body

Body 应包含修改的动机，并对比这与以前的行为，是本次修改的详细描述：

- 使用祈使句、现在时，例如：使用 "change" 而不是 "changed"、"changes"

### Footer

Footer 应包含 **Breaking Changes** 和关闭或关联的 **Issues**

- **Breaking Changes** 应该以 `BREAKING CHANGE:` 开头
- 关闭或关联的 **Issues** 使用 `fix #123` 或者 `re #123`

## 测试

新增或修改 `packages/*/src` 或 `runtime/*/src` 下的代码时必须同步补充测试，门禁与覆盖率要求见 `AGENTS.md`「开发约定」。

`vitest.config.ts` 已把 `@tmagic/core`、`@tmagic/data-source`、`@tmagic/dep`、`@tmagic/schema`、`@tmagic/utils`、`@tmagic/stage` 等依赖包 alias 到 `src`，因此改动这些底层包会真实影响 editor / stage / runtime 的用例；`npx vitest related <file>` 也会把依赖方用例一并选出来。

### 常用命令

```bash
pnpm gen:case packages/core/src/Node.ts              # 生成 spec 骨架
pnpm gen:case packages/core/src/Node.ts --regression # 生成回归用例骨架
pnpm gen:case runtime/vue-runtime-help/src/hooks/use-app.ts
npx vitest related packages/core/src/Node.ts         # 只跑受影响的用例（含依赖方）
pnpm coverage                                        # 全量测试 + 85% 覆盖率门禁
pnpm coverage:gap                                    # 列出变更文件里未覆盖的行 / 分支 / 函数
pnpm check:tests                                     # 校验「改了源码是否同时改了测试」
pnpm test:snapshot                                   # 只读校验快照层黄金文件
pnpm test:snapshot:update                            # 重写黄金文件（diff 必须人工 review）
pnpm e2e                                             # 真实浏览器跑 e2e/ 下的编辑器关键旅程（src 模式）
pnpm e2e:dist                                        # 同上，但先构建产物、对 dist 跑（CI 用）
```

### e2e

`e2e/` 下的用例在真实浏览器里跑编辑器（happy-dom 覆盖不到的渲染与交互），使用系统 Chrome（`channel: 'chrome'`）。e2e 不进 pre-push，需要时手动或由 CI 触发。同一份用例有两种跑法：

| 命令            | 配置                        | 跑的是什么                                                                                                                                                    |
| --------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm e2e`      | `playwright.config.ts`      | src 模式：`webServer` 先构建 `@tmagic/cli` 与 runtime-vue 资源，再拉起 runtime-vue 与 playground 两个 dev server；playground 在 dev 下把 `@tmagic/*` alias 到各包 `src` |
| `pnpm e2e:dist` | `playwright.dist.config.ts` | dist 模式：先构建产物（`@tmagic/cli` lib → 各包 `dist` → runtime-vue → playground），再用 `vite preview` 起静态服务；`@tmagic/*` 从 node_modules 解析到 `dist` |

dist 模式验的是真正发布出去的东西：package exports 解析、抽出的 `dist/style.css` 与 `themes` 主题 CSS、按 sessionStorage 动态 import 的 adapter、legacy 产物——src 模式验的是和单测同一份源码，产物层坏了它照样全绿。CI 的 e2e job 跑 dist 模式；本地默认用 src 模式，起服务快、定位准。

dist 模式的两个约束：`pnpm e2e:dist` 每次都重新构建（产物过期会跑到旧 dist）；`reuseExistingServer: false`，8098 上挂着 dev server 时直接失败，不会「以为在测产物、其实连的是源码」。runtime iframe 由 runtime-vue 构建时拷进 `playground/public/runtime/vue`，preview 直接从 dist 命中，不需要再起 8078 dev server。

`fullyParallel: false` + `workers`（CI 2、本地 4）表示按 spec 文件并发、文件内仍串行；每个 test 有独立 browser context，编辑器状态都在 `localStorage` / `sessionStorage` / IndexedDB 里，不共享服务。CI 机器只有 2 核，worker 开多了会互相抢 CPU，反而更慢。拖拽类用例要等 stage 加载遮罩淡出等显式就绪状态，不能靠 sleep 或重试掩盖负载下的时序问题。

公共选择器与动作集中在 `e2e/helpers.ts`，用例按功能面拆分：

| 文件                      | 覆盖                                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `editor.spec.ts`          | 编辑器加载、点击追加组件、选中节点后属性面板联动                                                                     |
| `props-panel.spec.ts`     | 改组件名称同步图层、改文本同步画布、事件 / 显示条件页签                                                              |
| `fields.spec.ts`          | 字段组件：样式输入 / 下拉 / 单选图标组 / 取色器 / 开关、代码块选择、事件配置（含联动类型选「代码」）、显示条件、页面片创建与选择、数据源配置面板与字段添加弹框 |
| `form-validation.spec.ts` | 表单验证：代码块名称必填、联动类型必填、显示条件必填、数据源字段弹框必填、Form Playground 提交拦截                                       |
| `toolbar.spec.ts`         | 删除 / 撤销 / 重做、保存提示、缩放、历史记录、设备切换                                                               |
| `page-bar.spec.ts`        | 切换页面、新增页面                                                                                                   |
| `sidebar.spec.ts`         | 新增代码块 / 基础数据源、删除确认浮层不被侧栏裁剪（teleport 到 body 且可命中的真实 hit-test）、等依赖就绪后删除与绑定关系拦截 |
| `interaction.spec.ts`     | 组件列表拖拽到画布、快捷键删除 / 撤销 / 复制 / 粘贴、流式布局拖拽显示插入位置指示线并调整图层顺序                    |
| `runtime.spec.ts`         | 预览弹窗、runtime 内事件（弹窗、页面跳转）、数据源变化后的渲染更新与显示条件生效                                       |
| `iterator-mock.spec.ts`   | 配置迭代器容器并绑定子组件到数据源字段，新增 / 更新数据源 mock 后画布预览同步更新                                    |
| `playgrounds.spec.ts`     | Form / Form Editor / Table playground                                                                                |

React runtime playground 暂未纳入：其 dev server 目前无法转换 `react-components` 下的 tsx。

### 快照

产物形态本身就是契约的改动（保存 / 导出的 DSL、序列化文本、无渲染校验结果等「错了也不报错、只会静默产出坏结果」的输出），用黄金文件锁住完整产物。

- `packages/<pkg>/tests/snapshot/*.spec.ts` — 快照用例，由 `vitest.config.ts` 里独立的 `snapshot` project 收集（其它 project 不收集该目录）。
- `packages/<pkg>/tests/snapshot/__golden__/**` — 黄金文件，随用例一起提交。
- 写法：`await expect(text).toMatchFileSnapshot('./__golden__/x.json')`（必须 `await`）；内容用 `JSON.stringify(value, null, 2) + '\n'`，保证 diff 可读。
- `pnpm test:snapshot` 只读校验，`pnpm test:snapshot:update` 重写黄金文件。CI 下 vitest 不写快照，缺文件或不一致直接失败。

规则：

- 每个黄金文件 diff 必须人工 review，确认是预期行为变化才提交；不允许「顺手 update 让它变绿」。
- 只归一真正不确定的标识（例如 `guid()` 生成的节点 id 换成稳定 token），并在该用例里写清理由；禁止用 normalizer 抹掉真实的不稳定行为。
- 黄金文件里禁止出现由真实时钟算出的值（见「测试可靠性」）。

### 测试可靠性

用例必须能在 CI 的并发与共享宿主机下稳定通过。

- **掩盖 flake 不算修复。** 以下手段一律不接受：没搞清等待的状态就加超时、加 retry、把所有文件改成串行、吞掉异常或 unhandled rejection、弱化断言、用 normalizer 抹掉不稳定行为、断言或清理前加 sleep。
- **资源原子分配。** 网络 fixture 用 `listen(0)` 绑定回环并等 listening 后再读地址，临时目录用 `mkdtemp`；不要「先探测空闲再占用」。进程隔离不等于端口、可预测路径、外部服务、子进程隔离。
- **清理到静止。** 获取资源后立刻注册清理，断言失败也要释放；`abort()` / `close()` / `kill()` 必须 await 各自的完成信号，只调用不算清理完成。
- **同步状态而不是 sleep。** 等待显式的就绪事件、握手、状态迁移或外部可观测条件；timeout 只用来兜上界，不能充当让断言成立的条件。
- **期望值不依赖运行日期。** 禁止把 fixture 时间戳与真实时钟组合出期望值（相对时间、过期窗口、按「今天」分组等）；需要时注入或伪造时钟，并在 teardown 恢复。
- **守卫必须先红一次。** 新增的回归用例、静态或语料守卫，要先引入回归观察它失败，再撤销；竞态用 barrier 证明操作确实重叠，重复执行不构成竞态测试。
- **验证世界，不信自述。** 断言外部可观测状态（文件内容、事件、退出码、产物），不要只探测被测对象自己的输出。
- 不要因为一个 fixture 缺隔离就把整套用例串行化：先收窄独占范围或改资源分配。`playwright.config.ts` 的 `fullyParallel: false` 只保证同一 spec 文件内串行，文件之间是并发的，新增 e2e 用例不要依赖全局串行来保证正确性。

### 目录约定

- `packages/<pkg>/tests/unit/**` — 常规用例，目录结构镜像 `src`；`runtime/<pkg>/tests/**` 沿用 `.test.ts` 命名。
- `packages/<pkg>/tests/regression/<name>.spec.ts` — 缺陷回归用例，文件头写清问题现象与修复 commit，先复现失败再断言修复后的行为。
- `packages/<pkg>/tests/**/helpers/**` — 多份用例共用的脚手架（vitest 不会把这里当成用例收集）。需要 `localStorage` 时用 `packages/editor/tests/unit/helpers/local-storage.ts` 的 `installLocalStorageMock()`。
- Node 环境下运行的用例在文件顶部声明 `// @vitest-environment node`（`packages/cli`、`packages/editor/src/sdk`、`packages/form/src/headless`）。

### 门禁

`pre-push` 会依次执行 `pnpm check:tests` 与 `pnpm coverage`，判断规则与豁免条件见 `AGENTS.md`「开发约定」。

`.github/workflows/test.yml` 在 dev / master 的 push 与 PR 上跑 `check:type` → `check:tests` → `coverage` → 分支级逐文件覆盖率门禁，另有一个 job 跑 `pnpm e2e`。本地 pre-push 的逐文件门禁只看工作区相对 HEAD 的改动，整条分支的变更由 CI 兜底；本地按需跑最小相关集即可，全量交给 CI。
