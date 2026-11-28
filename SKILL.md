---
name: ui-loop
description: >
  Zero-dependency visual feedback loop: screenshot a web UI, measure it, and pixel-diff
  before/after. Use whenever you must SEE a rendered interface — verifying a UI change,
  checking horizontal overflow, tap targets under 24px, truncated text or console errors,
  capturing a page behind a login, or doing visual regression.
  Triggers (English): screenshot, take a screenshot, grab a screenshot, capture the page,
  capture the screen, show me the page, let me see it, I want to see it, what does it look
  like, how does it look, how does it render, look at the UI, open it and look, render it,
  render check, visual check, does it look right, is it broken, UI is broken, the layout is
  broken, looks off, looks wrong, the styles are broken, misaligned, overlapping, overflowing,
  horizontal scroll, scrollbar appears, text is cut off, text overflow, too small to click,
  spacing is wrong, verify the UI, verify the layout, check the layout, check the render,
  confirm the change, did it land, before and after, compare before and after, what changed
  visually, visual diff, pixel diff, pixel comparison, visual regression, screenshot diff,
  responsive check, responsive, mobile view, tablet view, check on mobile, narrow screen,
  phone width, desktop view, logged-in screenshot, behind auth, capture after login, admin
  page screenshot, screenshot for the PR, screenshot for the README, capture the states,
  break the UI, stress the UI.
  Triggers (中文): 截图, 截个图, 截张图, 给我截图, 截一下, 出个图, 看看界面, 看一下界面, 看下界面,
  打开看看, 打开看一眼, 给我看看, 我看看, 让我看看, 长什么样, 什么样子, 渲染出来, 渲染结果,
  渲染看看, 实际效果, 看看效果, 看下效果, 跑起来看看, 界面崩了, 界面乱了, 样式崩了, 样式乱了,
  错位, 对不齐, 没对齐, 挤在一起, 重叠, 溢出, 撑破了, 横向滚动条, 文字被截, 文字溢出,
  点击区域太小, 排版乱了, 间距不对, 验证一下界面, 验证一下样式, 改完看看, 改完了给我看,
  UI 改完验证, 确认改好了, 到底有没有生效, 有没有改坏, 前后对比, 对比一下, 差异对比, 像素对比,
  视觉回归, 回归测试, 截图对比, 手机上看, 手机端看看, 移动端看看, 小屏看看, 窄屏看看,
  响应式, 自适应, 平板看看, 登录后看看, 登录态截图, 后台页面截图, 需要登录的页面,
  出张给 PR 用的图, 给 README 配图.
argument-hint: "[shot|serve|login|diff|loop] [args]"
---

# ui-loop: make the agent actually look

**English** · 中文阅读版见 [SKILL.zh-CN.md](./SKILL.zh-CN.md)

One command, any directory: `ui <subcommand>`. Nothing to install — it reuses an existing `playwright-core` and the local browser.

## When to use it

- The user asks what a UI looks like, whether it is broken, or to "look at the render".
- Before claiming any `.html/.css/.js/.tsx/.vue` change is done. No screenshot, not done.

## Trigger phrases

Grouped by what the user is actually asking for. Any one of these is enough — run `ui shot` instead of answering from the source code.

| Intent | English | 中文 |
|---|---|---|
| **See it** | screenshot, take a screenshot, capture the page, show me the page, let me see it, what does it look like, how does it render, look at the UI, render it | 截个图, 出个图, 给我看看, 打开看看, 长什么样, 渲染出来, 看看效果, 跑起来看看 |
| **Verify a change** | verify the UI, check the layout, confirm the change, did it land, does it look right, sanity check the page, UI change done | 改完看看, 验证一下界面, 确认改好了, 到底有没有生效, UI 改完验证 |
| **Something is wrong** | it's broken, the layout is broken, looks off, misaligned, overlapping, overflowing, horizontal scrollbar, text cut off, too small to click, spacing is wrong | 界面崩了, 样式乱了, 错位, 对不齐, 挤在一起, 溢出, 横向滚动条, 文字被截, 点击区域太小, 间距不对, 排版乱了 |
| **Compare** | before and after, compare before and after, what changed visually, visual diff, pixel diff, visual regression, screenshot diff | 前后对比, 对比一下, 差异对比, 像素对比, 视觉回归, 回归测试 |
| **Viewport** | responsive, mobile view, tablet view, check on mobile, narrow screen, phone width, desktop view | 手机上看, 移动端看看, 小屏/窄屏看看, 响应式, 自适应, 平板看看 |
| **Behind auth** | logged-in screenshot, behind auth, capture after login, admin page screenshot | 登录后看看, 登录态截图, 后台页面截图, 需要登录的页面 |
| **Deliverable** | screenshot for the PR, screenshot for the README, capture the states | 出张给 PR/README 用的图, 各状态都截一张 |

Words that do **not** trigger it: pure logic, data, API or config changes with no visual surface, and anything already answered by a stack trace.

## Commands

```bash
ui serve                        # static server + SSE hot reload (demo dir, port 5173+)
ui shot --tag base              # three viewports (390 / 768 / 1440) + metrics
ui shot --tag base --url http://127.0.0.1:3000 --viewport desktop --clip "#app"
ui login --user admin --pass 123456 --need "Members" --headless   # session -> .auth/<host>_<port>.json
ui diff base after              # pixel diff + heatmap; --assert exits 1 on difference
ui loop                         # re-shoot on save
```

`shot` auto-discovers `.auth/<host>_<port>.json`; `--storage-state FILE` or `--cookie "name=value"` inject directly.

## Pass criteria

| Check | Threshold |
|---|---|
| Runtime errors | consoleErrors = 0, pageErrors = 0 |
| Network | failedReq = 0, httpErr = 0 |
| Horizontal overflow | scrollsX false on all viewports |
| Tap targets | smallTargets empty (min(w,h) >= 24px) |
| Truncation | truncated = 0, or deliberate ellipsis with a title |
| Change landed | diffRatio > 0.001 and bbox overlaps the intended region |

## Workflow

1. `ui shot --tag base-<topic>`
2. Open `shots/<tag>/desktop.full.png` and `mobile.full.png` with the image reader; use `--clip` for detail so large images are not downscaled.
3. Edit the code.
4. `ui shot --tag after-<topic>`
5. `ui diff base-<topic> after-<topic>`, read diffRatio / bbox / band shares, then open the `.diff.png` heatmap (red = changed pixels).

## Environment notes

- No npm/pnpm/npx needed; never try to install packages for this.
- `node` on PATH is enough (any 18+).
- Browser: Chrome, Edge or Chromium, auto-discovered; override with `browser.executable` or `REA_BROWSER_EXECUTABLE`.
- Machine-local paths belong in `~/.ui-loop.json`, never in the repo's `config.json`.
- Target, viewports and thresholds live in `config.json`, never in code.
- Artifacts: `shots/<tag>/` (`<viewport>.fold.png`, `.full.png`, `.clip.png`, `meta.json`); diffs in `shots/<a>-vs-<b>/`.
