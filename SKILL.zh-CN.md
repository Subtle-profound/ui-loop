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
