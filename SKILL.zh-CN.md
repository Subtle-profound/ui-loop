---
name: ui-loop-zh
description: ui-loop 的中文阅读副本（不用于安装）。真正生效的 skill 定义是 SKILL.md。
---

# ui-loop：让 agent 真的看一眼

**中文阅读副本** · 生效版本见 [SKILL.md](./SKILL.md)

一条命令，任意目录：`ui <子命令>`。无需安装——复用已有 `playwright-core` 和本机浏览器。

## 什么时候必须用

- 用户问界面长什么样、是不是坏了、"帮我看看渲染结果"。
- 任何 `.html/.css/.js/.tsx/.vue` 改动，在声明"改好了"之前。没截图就不算改完。

## 触发词

按用户真实意图分组。命中任意一条，就先跑 `ui shot`，不要靠读源码猜。

| 意图 | 中文说法 | English |
|---|---|---|
| **要看** | 截个图、截张图、出个图、给我看看、打开看看、长什么样、什么样子、渲染出来、看看效果、跑起来看看、实际效果 | screenshot, capture the page, show me the page, let me see it, what does it look like, how does it render |
| **验证改动** | 改完看看、改完了给我看、验证一下界面、验证一下样式、确认改好了、到底有没有生效、UI 改完验证 | verify the UI, check the layout, confirm the change, did it land |
| **发现问题** | 界面崩了、样式乱了、错位、对不齐、没对齐、挤在一起、重叠、溢出、撑破了、横向滚动条、文字被截、点击区域太小、间距不对、排版乱了 | broken, looks off, misaligned, overlapping, overflowing, text cut off, too small to click |
| **对照** | 前后对比、对比一下、差异对比、像素对比、视觉回归、回归测试、截图对比 | before and after, visual diff, pixel diff, visual regression |
| **视口** | 手机上看、手机端看看、移动端看看、小屏看看、窄屏看看、响应式、自适应、平板看看 | responsive, mobile view, tablet view, narrow screen |
| **登录态** | 登录后看看、登录态截图、后台页面截图、需要登录的页面 | logged-in screenshot, behind auth, admin page screenshot |
| **交付** | 出张给 PR 用的图、给 README 配图、各状态都截一张 | screenshot for the PR/README, capture the states |

不触发的场景：纯逻辑 / 数据 / API / 配置改动且没有视觉面；已有堆栈能直接定位的问题。

## 命令

```bash
ui serve                        # 静态服务器 + SSE 热重载（demo 目录，5173 起顺延）
ui shot --tag base              # 三档视口（390 / 768 / 1440）+ 度量
ui shot --tag base --url http://127.0.0.1:3000 --viewport desktop --clip "#app"
ui login --user admin --pass 123456 --need "Members" --headless   # 会话 -> .auth/<host>_<port>.json
ui diff base after              # 像素对照 + 热图；--assert 有差异则 exit 1
ui loop                         # 存盘即重截
```

`shot` 会自动发现 `.auth/<host>_<port>.json`；也可用 `--storage-state FILE` 或 `--cookie "name=value"` 直接注入。

## 通过标准

| 检查 | 判据 |
|---|---|
| 运行时错误 | consoleErrors = 0，pageErrors = 0 |
| 网络 | failedReq = 0，httpErr = 0 |
| 横向溢出 | 所有视口 scrollsX 为 false |
| 触控目标 | smallTargets 为空（min(w,h) >= 24px） |
| 文字截断 | truncated = 0，或刻意 ellipsis 且带 title |
| 改动生效 | diffRatio > 0.001 且 bbox 与预期区域重叠 |

## 流程

1. `ui shot --tag base-<要点>`
2. 用图片查看器打开 `shots/<tag>/desktop.full.png` 与 `mobile.full.png`；细节用 `--clip` 出特写，避免大图被降采样。
3. 改代码。
4. `ui shot --tag after-<要点>`
5. `ui diff base-<要点> after-<要点>`，读 diffRatio / bbox / 分带占比，再看 `.diff.png` 热图（红=变化像素）。

## 环境说明

- 不需要 npm/pnpm/npx；不要为了这个工具安装包。
- PATH 里有 `node` 就够（18+）。
- 浏览器：Chrome / Edge / Chromium，自动发现；可用 `browser.executable` 或 `REA_BROWSER_EXECUTABLE` 覆盖。
- 机器私有路径写在 `~/.ui-loop.json`，绝不写进仓库的 `config.json`。
- 目标、视口、阈值都在 `config.json` 里改，不在代码里改。
- 产物：`shots/<tag>/`（`<viewport>.fold.png`、`.full.png`、`.clip.png`、`meta.json`）；对照产物在 `shots/<a>-vs-<b>/`。
