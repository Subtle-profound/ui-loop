# ui-loop

**中文版（阅读用）** · 英文主文档见 [README.md](./README.md)

一条命令，让 agent 真的*看见*界面。

零依赖：不用 `npm install`，不下载浏览器，没有构建步骤。它通过单文件驱动一个 Playwright 兼容的 API，直接拉起你机器上已有的 Chromium/Edge，输出截图和机器可读的渲染度量。

```bash
ui shot --tag look
```

三个视口（390 / 768 / 1440）写入 `shots/look/`，并打印一行 JSON：

```json
{"ok":true,"tag":"look","scrollsX":false,"smallTargets":0,"truncated":0,
 "consoleErrors":0,"pageErrors":0,"failedReq":0,"httpErr":0}
```

## 为什么需要它

只读源码的模型会很有信心地宣称布局已修好。这个工具给它眼睛：能看渲染结果，能发现横向溢出、小于 24px 的触控目标、文字截断和控制台报错，也能证明一次改动确实动到了预期区域的像素。

## 触发词

命中任意一条，就先跑 `ui shot`，不要靠读源码猜。

| 意图 | 中文说法 |
|---|---|
| **要看** | 截个图、截张图、出个图、给我看看、打开看看、长什么样、渲染出来、看看效果、跑起来看看 |
| **验证改动** | 改完看看、验证一下界面、确认改好了、到底有没有生效、UI 改完验证 |
| **发现问题** | 界面崩了、样式乱了、错位、对不齐、挤在一起、溢出、横向滚动条、文字被截、点击区域太小、间距不对 |
| **对照** | 前后对比、对比一下、差异对比、像素对比、视觉回归、回归测试 |
| **视口** | 手机上看、移动端看看、小屏/窄屏看看、响应式、自适应、平板看看 |
| **登录态** | 登录后看看、登录态截图、后台页面截图、需要登录的页面 |
| **交付** | 出张给 PR/README 用的图、各状态都截一张 |

英文对应说法见 [README.md](./README.md) 的 Triggers 一节。不触发的场景：纯逻辑 / 数据 / API / 配置改动且没有视觉面。

## 子命令

| 命令 | 作用 |
|---|---|
| `ui serve` | 零依赖静态服务器 + SSE 热重载（默认 `demo/`） |
| `ui shot --tag <名字>` | 截图（mobile 390 / tablet 768 / desktop 1440）+ 度量 |
| `ui login` | 登录一次，会话持久化到 `.auth/<host>_<port>.json` |
| `ui diff <a> <b>` | 像素对照 + 热图；`--assert` 有真实差异则 exit 1 |
| `ui loop` | 起服务器，之后文件一变就自动重截 |

## 常用参数

```bash
ui shot --url http://127.0.0.1:3000 --tag x        # 换目标
ui shot --tag x --viewport mobile,desktop          # 只截部分视口
ui shot --tag x --clip "#app"                      # 组件特写
ui shot --tag x --headed                           # 有头，人工旁观
ui shot --tag x --wait-for ".card"                 # 先等元素出现
ui shot --tag x --cookie "sid=abc"                 # 直接注入 cookie
ui shot --tag x --storage-state .auth/foo.json     # 指定会话文件
ui login --url U --user admin --pass 123456 --need "Members" --headless
ui diff base after --viewport desktop.fold --tol 8 --assert
```

会话会被自动发现：`shot` 会查找 `.auth/<host>_<port>.json`，存在就带上，所以登录只需做一次。

## 产物

- `shots/<tag>/<viewport>.fold.png` — 首屏
- `shots/<tag>/<viewport>.full.png` — 全页（超高页面自动切分为 `.partN.png`，上限 16000px）
- `shots/<tag>/<viewport>.<selector>.clip.png` — 特写
- `shots/<tag>/meta.json` — 全部度量
- `shots/<a>-vs-<b>/<viewport>.diff.png` — 热图，红色=变化的像素，另附 `diff.json`

## 通过标准

| 检查 | 判据 |
|---|---|
| 运行时错误 | `consoleErrors` = 0，`pageErrors` = 0 |
| 网络 | `failedReq` = 0，`httpErr` = 0 |
| 横向溢出 | 每个视口 `scrollsX` 均为 false |
| 触控目标 | `smallTargets` 为空（min(w,h) >= 24px） |
| 文字截断 | `truncated` 为 0，或刻意 ellipsis 且带 `title` |
| 改动生效 | `diffRatio > compare.maxDiffRatio` 且 `bbox` 与预期区域重叠 |

不要为了让报告变干净而放宽阈值。

## 安装

```bash
git clone https://github.com/Subtle-profound/ui-loop.git
cd ui-loop
node run.mjs shot --tag look
```

想要全局 `ui` 命令，把这个目录加进 `PATH`（Windows 复制 `ui.cmd`；macOS/Linux：`ln -s "$PWD/bin/ui" /usr/local/bin/ui`）。

### 浏览器自动发现（通常零配置）

仓库里没有写死的绝对路径，`lib/config.mjs` 在运行时解析两样东西：

| 需要 | 解析顺序 |
|---|---|
| `playwright-core` | `REA_PLAYWRIGHT_PATH` → `browser.playwrightPath` → `./node_modules/playwright-core` → Node 模块解析 |
| 浏览器可执行文件 | `REA_BROWSER_EXECUTABLE` → `browser.executable` → 系统标准安装位置 → Playwright 自带 Chromium |

只要 `npm i playwright-core`（或任何 Node 能解析到的已有安装）就够了。真正需要改的只有 `target.url`，而且仅当你不使用自带 demo 时。

机器私有配置放 `~/.ui-loop.json`，会按 key 深一层合并覆盖 `config.json`，因此可以只覆盖单个字段而不 fork 配置文件：

```json
{ "browser": { "playwrightPath": "/opt/node_modules/playwright-core/index.js" } }
```

自带的 `demo/` 页面刻意使用中文数据：用来压宽字形、超长不可断邮箱和 999+ 计数。

### 依赖与许可

本仓库不内嵌、不复制任何第三方源码，运行时加载以下组件：

| 组件 | 角色 | 许可证 |
|---|---|---|
| `playwright-core` | 浏览器自动化 API | Apache-2.0 |
| Chrome / Edge / Chromium | 机器上已安装的浏览器 | 专有（Google / Microsoft）或 BSD 式（Chromium） |
| Node.js >= 18 | 运行时 | MIT |

本仓库不链接、不修改、不分发这些作品。详见 [THIRD-PARTY.md](./THIRD-PARTY.md)；本仓库自身为 MIT（见 [LICENSE](./LICENSE)）。

### 装成 Agent Skill

```bash
mkdir -p ~/.dsh/skills/ui-loop && cp SKILL.md ~/.dsh/skills/ui-loop/
```

`SKILL.md` 带有触发词和通过标准，agent 会自动发现这个能力并按门禁使用。

## 目录结构

```
run.mjs      入口（serve|shot|login|diff|loop）
serve.mjs    静态服务器 + 热重载 + 可选登录门（--gate user:pass）
shot.mjs     截图 + 度量（自动 storageState / --cookie / --clip）
login.mjs    登录并持久化会话
diff.mjs     像素对照 + 热图
lib/config.mjs
demo/        可改的演示页
bin/ui       POSIX 启动器
ui.cmd       Windows 启动器
```

## 已知边界

- 只截加载时就存在的状态。需要点击或滚动才出现的内容，用 `--url` 直达那一页，或改 demo 的初始状态。
- 超过 16000px 的页面会被切分，而不是一张整图。
- 认证基于 cookie / storageState；流程中途依赖硬件证明或 WebAuthn 的站点不在范围内。

MIT 许可。
