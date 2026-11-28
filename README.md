# ui-loop

**English** · 中文阅读版见 [README.zh-CN.md](./README.zh-CN.md)

One command, and an agent can actually *see* the UI it just built.

Zero dependencies: no `npm install`, no bundled browser download, no build step. It drives a Playwright-compatible API through a single file, launches the Chromium/Edge you already have, and gives you screenshots plus machine-readable render metrics.

```bash
ui shot --tag look
```

That writes three viewports (390 / 768 / 1440) into `shots/look/` and prints one line of JSON:

```json
{"ok":true,"tag":"look","scrollsX":false,"smallTargets":0,"truncated":0,
 "consoleErrors":0,"pageErrors":0,"failedReq":0,"httpErr":0}
```

## Why

A model that only reads source code will confidently claim a layout is fixed. This gives it eyes: it can look at the render, detect horizontal overflow, find tap targets under 24px, catch truncation and console errors, and prove a change moved the pixels it was supposed to move.

## Triggers

Any of these means "go look at the render" — run `ui shot` instead of reasoning about the source.

| Intent | Say it like |
|---|---|
| See it | screenshot, take a screenshot, capture the page, show me the page, let me see it, what does it look like, how does it render, look at the UI |
| Verify a change | verify the UI, check the layout, confirm the change, did it land, does it look right |
| Something is wrong | it's broken, looks off, misaligned, overlapping, overflowing, horizontal scrollbar, text cut off, too small to click, spacing is wrong |
| Compare | before and after, visual diff, pixel diff, visual regression, screenshot diff |
| Viewport | responsive, mobile view, tablet view, narrow screen, phone width |
| Behind auth | logged-in screenshot, behind auth, admin page screenshot |
| Deliverable | screenshot for the PR, screenshot for the README, capture the states |

中文触发词覆盖在同一份 `SKILL.md` 的 description 里（截个图 / 看看界面 / 样式乱了 / 前后对比 / 移动端看看 / 登录后看看 …）。

## Subcommands

| Command | What it does |
|---|---|
| `ui serve` | Zero-dependency static server + SSE hot reload (defaults to `demo/`) |
| `ui shot --tag <name>` | Screenshots (mobile 390 / tablet 768 / desktop 1440) + metrics |
| `ui login` | Sign in once, persist the session to `.auth/<host>_<port>.json` |
| `ui diff <a> <b>` | Pixel comparison + heatmap; `--assert` exits 1 on any real difference |
| `ui loop` | Serve, then re-shoot every time a file changes |

## Flags

```bash
ui shot --url http://127.0.0.1:3000 --tag x        # different target
ui shot --tag x --viewport mobile,desktop          # subset of viewports
ui shot --tag x --clip "#app"                      # component close-up
ui shot --tag x --headed                           # visible browser, for humans
ui shot --tag x --wait-for ".card"                 # wait for a selector first
ui shot --tag x --cookie "sid=abc"                 # inject cookies directly
ui shot --tag x --storage-state .auth/foo.json     # explicit session file
ui login --url U --user admin --pass 123456 --need "Members" --headless
ui diff base after --viewport desktop.fold --tol 8 --assert
```

Sessions are auto-discovered: `shot` looks for `.auth/<host>_<port>.json` and uses it when present, so the login step happens once and never again.

## Output

- `shots/<tag>/<viewport>.fold.png` — first screen
- `shots/<tag>/<viewport>.full.png` — full page (very tall pages split into `.partN.png`, capped at 16000px)
- `shots/<tag>/<viewport>.<selector>.clip.png` — close-ups
- `shots/<tag>/meta.json` — every metric
- `shots/<a>-vs-<b>/<viewport>.diff.png` — heatmap, red = changed pixels, plus `diff.json`

## Pass criteria

| Check | Threshold |
|---|---|
| Runtime errors | `consoleErrors` = 0, `pageErrors` = 0 |
| Network | `failedReq` = 0, `httpErr` = 0 |
| Horizontal overflow | `scrollsX` false on every viewport |
| Tap targets | `smallTargets` empty (min(w,h) >= 24px) |
| Truncation | `truncated` must be 0, or a deliberate ellipsis with a `title` |
| Change landed | `diffRatio > compare.maxDiffRatio` and `bbox` overlaps the intended region |

Never relax a threshold to make a report look clean.

## Install

```bash
git clone https://github.com/<you>/ui-loop.git
cd ui-loop
node run.mjs shot --tag look
```

To get a global `ui` command, put this directory on your `PATH` (Windows: copy `ui.cmd`; macOS/Linux: `ln -s "$PWD/bin/ui" /usr/local/bin/ui`).

### Browser discovery (usually zero config)

No absolute paths are baked into the repo. Machine-local overrides go in `~/.ui-loop.json`, which is merged over `config.json` (one level deep, per key), so you can override a single field without forking the file:

```json
{ "browser": { "playwrightPath": "/opt/node_modules/playwright-core/index.js" } }
```

`lib/config.mjs` resolves both pieces at runtime:

| Need | Resolution order |
|---|---|
| `playwright-core` | `REA_PLAYWRIGHT_PATH` → `browser.playwrightPath` → `./node_modules/playwright-core` → Node module resolution |
| browser binary | `REA_BROWSER_EXECUTABLE` → `browser.executable` → Edge / Chrome in the standard system locations → Playwright's bundled Chromium |

`npm i playwright-core` (or any existing install Node can resolve) is all that is required. Only `target.url` really needs editing, and only if you are not using the bundled demo.

The bundled `demo/` page is intentionally CJK text: it stress-tests wide glyphs, long unbreakable emails, and 999+ counters.

### Dependencies and licensing

This repository vendors no third-party code and copies no upstream source. It loads these at runtime:

| Component | Role | License |
|---|---|---|
| `playwright-core` | browser automation API | Apache-2.0 |
| Chrome / Edge / Chromium | the browser already installed on the machine | proprietary (Google / Microsoft) or BSD-style |
| Node.js >= 18 | runtime | MIT |

Nothing here links, modifies, or redistributes those works. See [THIRD-PARTY.md](./THIRD-PARTY.md); everything in this repository is MIT (see [LICENSE](./LICENSE)).

### Install as an agent skill

```bash
mkdir -p ~/.dsh/skills/ui-loop && cp SKILL.md ~/.dsh/skills/ui-loop/
```

`SKILL.md` carries the trigger phrases and the pass criteria, so an agent discovers the capability and uses the gates without being told.

## Layout

```
run.mjs      entry point (serve|shot|login|diff|loop)
serve.mjs    static server + hot reload + optional login gate (--gate user:pass)
shot.mjs     screenshots + metrics (auto storageState / --cookie / --clip)
login.mjs    sign in and persist the session
diff.mjs     pixel comparison + heatmap
lib/config.mjs
demo/        editable demo page
bin/ui       POSIX launcher
ui.cmd       Windows launcher
```

## Known limits

- It captures states that exist on load. Content revealed only after a click or scroll needs a direct `--url`, or the demo's initial state changed.
- Pages above 16000px are split rather than captured in one image.
- Auth is cookie / storageState based; sites that gate on hardware attestation or WebAuthn mid-flow are out of scope.

MIT licensed.
