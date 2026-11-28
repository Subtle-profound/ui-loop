---
name: ui-loop
description: >
  Zero-dependency visual feedback loop: screenshot a web UI, measure it, and pixel-diff
  before/after. Use whenever you must SEE a rendered interface — verifying a UI change,
  checking horizontal overflow, tap targets under 24px, truncated text or console errors,
  capturing a page behind a login, or doing visual regression.
  Triggers: screenshot, screenshot the UI, look at the page, render check, visual regression,
  pixel diff, responsive check, logged-in screenshot, 截图, 看看界面, 渲染结果, UI 改完验证.
argument-hint: "[shot|serve|login|diff|loop] [args]"
---

# ui-loop: make the agent actually look

**English** · 中文阅读版见 [SKILL.zh-CN.md](./SKILL.zh-CN.md)

One command, any directory: `ui <subcommand>`. Nothing to install — it reuses an existing `playwright-core` and the local browser.

## When to use it

- The user asks what a UI looks like, whether it is broken, or to "look at the render".
- Before claiming any `.html/.css/.js/.tsx/.vue` change is done. No screenshot, not done.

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
