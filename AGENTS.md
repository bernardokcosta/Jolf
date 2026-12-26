# AGENTS.md — JOLF (Jolf)

Original, self-hosted 3D mini golf game for 2–6 players (`AGPL-3.0-only`). Built as a runtime plugin for [Veyvox](https://github.com/bernardokcosta/veyvox) voice channels and playable standalone (solo vs bot) in the browser via GitHub Pages. TypeScript strict monorepo: pnpm 10 workspaces, Node `^22.22.2 || ^24.15.0 || >=26.0.0`.

## Commands

```bash
pnpm install
pnpm typecheck                        # tsc --noEmit across engine, server-plugin, web
pnpm test                             # Vitest across all packages
pnpm build                            # engine → server-plugin (esbuild) → web (vite); order matters
pnpm --filter @jolf/web build:pages   # standalone GitHub Pages build (--base=/Jolf/)
pnpm pack:plugin                      # packs dist/jolf-plugin-<version>.tar.gz + updates manifest.json
```

CI (`ci.yml`) runs `typecheck`, `test`, `build`, `pack:plugin`, then `build:pages` on Node 24 (pack before pages because the Pages build overwrites `web/dist` and the pack guard rejects it). Tagging `v*` triggers `release.yml`, which uploads `jolf-plugin-<version>.tar.gz` to GitHub Releases. Pushing to `main` triggers `pages.yml` to deploy `https://bernardokcosta.github.io/Jolf/`.

## Layout

```text
packages/engine/        — Pure deterministic physics, procedural hole generator, match rules (@jolf/engine)
packages/server-plugin/ — VeyvoxGameServerPlugin adapter bundled to single-file dist/server.mjs (@jolf/server-plugin)
packages/web/           — React 19 + Vite + Tailwind 3 + Zustand 5 + Three.js UI (@jolf/web)
                          src/transport/veyvoxBridge.ts  (opaque iframe postMessage bridge)
                          src/transport/localTransport.ts (standalone solo vs bot, in-browser engine)
scripts/pack-plugin.mjs — Deterministic USTAR/PAX .tar.gz packager + manifest.json updater
scripts/perf/           — Fake Veyvox host + Chrome driver: run.mjs (before/after table), looks.mjs (pixel diff), play.mjs (full match)
manifest.json           — Veyvox GameManifest v1 pointer (URL + SHA-256 + sizeBytes)
assets/                 — source art; the served copy lives in packages/web/public/assets
```

## Gotchas (read before touching code)

- **`packages/engine` must stay isomorphic (Node + browser) and deterministic.** No Node built-ins, no `Math.random`, no wall-clock reads: fixed-step simulation, seeded RNG only, time enters the sim as `step * SIM_DT`. The server is the authority; clients re-simulate the shot locally for animation and snap to the snapshot's `endPos`.
- **`packages/server-plugin/dist/server.mjs` must have zero external runtime dependencies.** Veyvox loads it directly without `pnpm install`. Keep `esbuild --bundle` self-contained.
- **Veyvox 1.18+ runs the plugin in its own locked-down process.** Only computing builtins (`crypto`, `events`, `util`...) can be imported, `fetch` and files are absent, a call that takes over 5 s kills the process, and arguments/results must be JSON. Host calls except `notifyChannel`/`log` block on a round trip, so keep them out of hot paths. Contract: `hostTypes.ts`, a verbatim copy of Veyvox's `packages/shared/src/gamePluginApi.ts`.
- **Veyvox 1.18.4 client features are optional.** Visibility, key relay and full screen depend on `features` in `host:init`, and `veyvoxBridge.ts` sends nothing new when it is missing, so one bundle also runs on older versions. A new shortcut must be added to `GAME_KEY_CODES`.
- **Inside Veyvox the host plays the sound.** `playSfx` and the music go through `transport.audio`; new sounds are plain files in `public/assets/audio` (`fetch` is blocked by the CSP). Outside Veyvox they are `<audio>` elements.
- **`.immersive` leaves the top centre free.** On phones Veyvox draws three buttons there, and the iframe cannot read the safe area. Anything new at the top needs a look in that mode, both ways up.
- **A closed game sends no `leave`.** Veyvox can unmount the iframe while the player stays in the call; the engine drops them from the turns through `watching`. A reconnect loses invalidations, so the store re-reads the state (`needsResync`).
- **`realtime.data` is not declared on purpose.** It would need admin approval and make the manifest invalid before Veyvox 1.18.4; a turn-based game does not need it.
- **Never throw `jolf_*` codes out of the plugin.** Veyvox only knows its own error codes and answers anything else with HTTP 500. Rule rejections are returned as `JolfRejection` and turned back into `TransportError` by `veyvoxBridge.ts`.
- **Permissions are declared in `scripts/pack-plugin.mjs`.** An undeclared host call throws; asking for a new one holds the update until an instance admin approves it.
- **Asset URLs in `packages/web` must stay relative (`./assets/...`).** The same bundle is served by Veyvox under its plugin asset route and on GitHub Pages under `/Jolf/`. (The Pages build rewrites only the entry script/css to the `/Jolf/` base.)
- **`build:pages` overwrites `packages/web/dist`.** Before `pnpm pack:plugin`, regenerate the normal plugin build with `pnpm build`; the pack script refuses a Pages-flavored dist (absolute `/Jolf/` entry assets). CI therefore packs **before** running `build:pages`.
- **Opaque iframe sandbox in Veyvox.** Never access host storage directly; route state/commands through `transport` (`postMessage`).
- **Keep `manifest.json` SHA-256 synced with the GitHub Release asset.** The pack script pins the gzip OS header byte to `0x03` so the tarball SHA is identical on Windows and Linux; `release.yml` additionally fails if the tag ≠ `package.json` version or if the generated tar's SHA/size diverge from the committed `manifest.json`.
- **Layout has two axes: size and pointer.** `useCompactLayout` (and the `compact:` Tailwind screen, keep both queries equal) picks the phone HUD; `useTouchInput` / `coarse:` picks touch controls and 44px targets. A tablet is touch but not compact. Panels must scroll inside the screen (`ModalFrame`), and small text uses rem, not px, so it scales on large monitors.
- **Collision size = drawn size.** `WALL_HALF_WIDTH`, `GATE_HALF_WIDTH`, `SWEEPER_*` in `simulate.ts` are shared with the renderer; change the shape in one place only. Fixed pieces go through `collideStatic` (deepest contact first), never a per-wall loop, or wall seams deflect the ball again.
- **Hats are cosmetic but must not cross pieces.** `hatClearance.ts` folds the brim in the vertex shader; a new solid obstacle needs an entry in `collectHatPlanes`.
- **The render loop skips frames on purpose.** `FramePacer` (`framePacing.ts`) draws every monitor frame only while the ball, camera, aim or an effect moves; moving obstacles get at least 60/s and pure scenery 30/s. New input or state that must show at once calls `wake()` in `GameCanvas`; a new continuous animation the player follows goes into `busy`.
- **The shadow map is refreshed by hand** (`shadowMap.autoUpdate = false`): anything new that moves a shadow caster sets `shadowDirty`.
- **The next hole is built, compiled and uploaded during the pause that closes the current one** (`prepareUpcoming`), and the old one is disposed a frame after the swap, because disposing first would throw away the shaders both share. Course textures are cached and never disposed; the exception is `boostTextures`.
- **Flat transparent two-sided pieces need `forceSinglePass: true`,** or three draws them twice and recomputes their shader key every frame.
- **`pointercancel` never shoots.** In `GameCanvas`, only `pointerup` of the aiming pointer fires; a second finger or a system gesture drops the aim.
- **Bots in local/standalone mode think in `bot.worker.ts`,** with a same-thread fallback in `BotThinker`.

## Rules

- **TypeScript strict, no `any` in engine/server code. Complete implementations only** — no placeholders or TODO stubs.
- **License compatibility:** `AGPL-3.0-only`. Any new dependency must be permissive (`MIT`/`ISC`/`Apache-2.0`/`BSD`) or weak-copyleft at arm's length.
- **Server is the authority:** clients only send `{angleRad, power}` + revision; never trust client-supplied positions or scores.
- **Release checklist:** `pnpm typecheck` + `pnpm test` + `pnpm build` + `pnpm --filter @jolf/web build:pages` + `pnpm pack:plugin` all exit 0 before tagging a new `vX.Y.Z` release (then rebuild normal + repack so the committed `manifest.json` matches the plugin build).
