<!-- Added for Groupon Desk (fork of Paseo, Apache-2.0). -->

# Groupon Desk, a fork of Paseo

This branch (`groupon`) is Groupon Desk's fork of [Paseo](https://github.com/getpaseo/paseo) by
Mohamed Boudra, licensed under Apache-2.0. `LICENSE` and its copyright line are unchanged. The fork
started at Paseo's tag `v0.12.0` and took `v0.13.1` by a merge (2026-10-26), not a rebase:
`groupon` only moves forward, so every commit Groupon Desk ever pinned stays on the branch.

Every changed source file carries a first-line comment "Changed for Groupon Desk (fork of Paseo,
Apache-2.0): <what>", and every added file "Added for Groupon Desk". Files that cannot carry a
comment are listed here instead (Apache-2.0, section 4(b)):

| File                                                                                                                                                                                                   | What changed                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/app/package.json`, `package-lock.json`                                                                                                                                                       | `tweetnacl` as the app's own dependency: a colleague's device opens a shared workspace's key from the NaCl box the owner's hand made                                                                                                                                                                                  |
| `packages/server/package.json`, `packages/app/package.json` (development), `package-lock.json`                                                                                                         | `smol-toml`: the daemon reads and writes a project's config in `.groupon/desk.toml`; the app's end-to-end helpers write it                                                                                                                                                                                            |
| `packages/server/package.json`, `package-lock.json`                                                                                                                                                    | `playwright-core` 1.58.2 (the root's installed version): the daemon's own browser for a workspace's browser tabs, section "A browser tab lives on the hand"                                                                                                                                                           |
| `paseo.json` (removed)                                                                                                                                                                                 | This repository's own worktree setup and scripts moved to `.groupon/desk.toml`                                                                                                                                                                                                                                        |
| `public-docs/mcp.md`, `skills/paseo/SKILL.md`                                                                                                                                                          | The `set_workspace_label` tool is listed (see the section on an agent labelling its chat); `delete_workspace`, `purge_archived_workspaces` and `list_workspaces { includeArchived }` (see the section on deleting archived workspaces)                                                                                |
| `packages/desktop/package.json`                                                                                                                                                                        | `productName` Groupon Desk Work                                                                                                                                                                                                                                                                                       |
| `packages/app/eas.json`                                                                                                                                                                                | Paseo's App Store Connect id removed                                                                                                                                                                                                                                                                                  |
| `packages/app/public/manifest.json`                                                                                                                                                                    | The web app's name, short name Desk, description and icons (any and maskable)                                                                                                                                                                                                                                         |
| `packages/app/assets/images/icon.png`, `splash-icon.png`, `android-icon-foreground.png`                                                                                                                | The work window's icon, the Groupon G in curly braces `{ G }`, rendered from `packages/desktop/assets/brand/icon.svg`                                                                                                                                                                                                 |
| `packages/app/assets/images/notification-icon.png`                                                                                                                                                     | Groupon Desk's icon, rendered from the Desk's `AppIcon.png`                                                                                                                                                                                                                                                           |
| `packages/app/assets/images/favicon*.png` (the six status variants and `favicon.png`)                                                                                                                  | The `{ G }` on the green tile: `favicon-*.svg` (each marked in its first line) crop `packages/desktop/assets/brand/icon.svg` to its tile (viewBox `100 100 824 824`, no shadow), the status variants add Paseo's dot at the same place; rendered to 48 by 48 with `sharp`, `favicon.png` a copy of `favicon-dark.png` |
| `packages/app/public/apple-touch-icon.png`, `pwa-icon-192.png`, `pwa-icon-512.png`                                                                                                                     | The `{ G }` icon for the web app                                                                                                                                                                                                                                                                                      |
| `.oxfmtrc.json`, `.oxlintrc.json`                                                                                                                                                                      | `packages/app/public/mermaid-runtime.*.js` (a generated minified bundle) is in neither tool's scope                                                                                                                                                                                                                   |
| `packages/app/public/mermaid-runtime.<hash>.js`                                                                                                                                                        | Generated by `npm run build:mermaid-runtime` (`mermaid/build-runtime.mjs`): the Mermaid runtime of `html.gen.ts` as a script file, for a page whose policy forbids inline script (see the section on the strict policy below); the hash is in the name, and the build removes the previous file                       |
| `packages/desktop/assets/icon.icns`, `icon.ico`, `icon.png`, `icon-dev.png` (the Dock icon of a development run), `32x32.png`, `64x64.png`, `128x128.png`, `128x128@2x.png`, `brand/iconTemplate*.png` | The `{ G }` icon for macOS, Windows and Linux, rendered from `packages/desktop/assets/brand/icon.svg` and `icon-mono.svg`                                                                                                                                                                                             |

The other eight languages (`ar`, `es`, `fr`, `ja`, `ko`, `pt-BR`, `ru`, `zh-CN`) name Groupon Desk
wherever Paseo's name stood (2026-10-20); the rest of their text is Paseo's, and the Groupon
screens show English in every language.

## What the fork takes off Paseo's screens

Paseo's code for these stays, so a rebase onto a new tag stays small; only the way to it is gone.

- **Clone from GitHub.** Add project offers one GitHub way, the fork's From GitHub
  (`packages/app/src/groupon/github-project-sheet.tsx`): on github.com or on Groupon's GitHub
  Enterprise (`github.groupondev.com`), switched at the top, the person's organisations, teams and
  repositories (on the enterprise also any other organisation, found by name), opening on the host,
  organisation and team picked last time, cloned with `gh` from that host into the Mac's checkout
  folder and added as a normal project. Its folder step has a second way, "Already on the Mac": the
  person browses that Mac from its home folder into the checkout wherever it lies, whatever its
  folder is called, and Add this folder adds it as it is with `project.add`, nothing downloaded
  (owner, 2026-10-23: "let me choose where the repository is on my computer"). Only a folder whose
  `origin` names the repository may be added (the daemon's listing says which, rows of it read
  "This repository"); a checkout whose origin the daemon cannot name (a worktree, an include) is
  added and then checked by the project key Paseo answers, and a Mac whose daemon predates the
  listing's `checkout` is told to update. A host `gh` is not signed in to shows the command that
  signs it in. `components/add-project-flow.tsx`
  filters Paseo's `github` method out of the menu.
- **Pair device and pairing offers.** A phone reaches a Mac through Core once signed in with the
  same Google account, so Settings shows Your phone (`groupon/phone-section.tsx`: the work window's
  web address per environment, `GROUPON_DESK_WEB_URL`, and its QR code) where Paseo had Pair
  device, and no screen shows, exports or takes a pairing offer: `PASEO_PAIRING_OFFERS`
  (`groupon/pairing-policy.ts`) hides the QR scan and the pasted pairing link among the ways to add
  a host and on the welcome screen, and the direct form no longer takes a relay link.
- **Direct connection, Add host and SSH: Your Macs instead.** No host is added by hand in any
  build (owner, 2026-10-20: a person connects only to their own signed-in devices; there are no
  public addresses). `PASEO_MANUAL_HOSTS` (`groupon/pairing-policy.ts`) is off: the welcome screen
  is Your Macs (`groupon/your-macs-screen.tsx`, its model `groupon/your-macs-model.ts`), the
  person's Macs from the hub with the `{ G }` mark on top; a Mac whose hand is on Core's relay, or
  this Mac when its daemon answers directly, opens on tap, and the window goes to it by itself the
  moment one is online; a Mac without a running hand says so in one sentence (press Work window
  in Groupon Desk there, or `groupon desk serve install`); when every listed Mac is in that state,
  one line above the list says the Macs are signed in but none is serving; only with no Mac on the
  hub at all does the screen say Groupon Desk is probably not installed and connected yet and link
  its disk image (`GROUPON_DESK_DOWNLOAD_URL`). The hub is re-read every 15 s on that screen, and for the
  whole window (`groupon/hub-sync.tsx`, so Your Macs and the `On <Mac>` picker never need a restart) every
  30 s while it is in the foreground, at once when it regains focus or visibility, and when a hub
  Mac's connection comes online or drops; a failed read keeps the last list and its error line. A Mac the hub no
  longer names (forgotten on the hub: sold, wiped, a test server gone) loses its saved host after the read, and with it
  its workspaces in the sidebar (`forgottenHostIds`): only a host reached through a relay alone, and nothing while a
  Mac's offer failed to open or the hub lists no Mac. Each hub Mac's
  relay offer arrives sealed under the person's relay key; since Paseo 0.13 a relay connection must
  carry the daemon's password, so the hand seals the offer and the password together and
  `groupon/sealed-pairing.ts` opens both (an offer an older hand sealed alone still opens, without a
  password).
  Your Macs and Settings show when the hub was last read ("updated 14:05") beside Refresh. The sidebar's and the settings'
  host pickers have no Add host option (`components/hosts/host-picker.tsx`), the settings with no
  host show Your Macs where Paseo had Add host and never mount the add-host modals
  (`screens/settings-screen.tsx`), and every other "Add host" link (`buildSettingsAddHostRoute`,
  the add-project flow with no host) opens Your Macs. Paseo's `add-host-modal.tsx`,
  `add-host-method-modal.tsx` and `add-remote-ssh-host-modal.tsx` stay, unreachable; Paseo's
  end-to-end specs that drive them (`e2e/`) do not apply to this fork.
- **Host on New workspace: "On <Mac>" instead.** Beside the repository dropdown, New workspace
  always shows which Mac the workspace and its agent start on, even with one Mac (owner,
  2026-10-20: "I do not understand where I choose on which computer it runs"). The list is the
  person's Macs from the hub (`groupon/mac-picker.tsx`, its model `groupon/mac-picker-model.ts`),
  this Mac first and chosen by default unless the route names a project; a Mac that is not
  connected (Your Macs' notion) is listed greyed with the reason, "hand not running",
  "connecting" or "different vault", and cannot be chosen. One row per Mac: keyed by its daemon's
  server id and the hub's machine id, named by the hub's alias or name, never by the label Paseo's
  host registry stored (two hub records naming one daemon are one Mac, in Your Macs too); a
  registry host no hub Mac stands behind is left out of a release build and listed as "stored
  host" only in a development build. Choosing a Mac is Paseo's host switch
  (`screens/new-workspace-screen.tsx`, `screens/new-workspace/form/index.tsx`), so the
  repository list, Local / Worktree and the started task belong to that Mac. Paseo's Host picker
  is not shown on New workspace.
- **"This computer", green, in every list of Macs** (owner, 2026-10-21: "I want to see better that
  it is this computer, as a green label"). The computer the window runs on carries a green label
  "This computer" right after its name (`groupon/this-computer-badge.tsx`, the model's `badge`),
  apart from the grey caption under the name (which no longer starts with "This Mac"): in New
  workspace's picker and its "On <Mac>" button, Add project and From GitHub, Your Macs, Improve
  this repository, and Start a ticket's subtitle. The other Macs carry none.
- **"+ New workspace" under every project's last workspace** (owner, 2026-10-21): the row Paseo
  draws only for a project with no workspace is drawn under the last workspace of a project that
  has some, the same look and action (`buildSidebarProjectChildrenModel`,
  `components/sidebar-workspace-list.tsx`).
- **Host on Add project and From GitHub: this Mac first, always.** Paseo's Add project went
  straight to the only connected host, so on a Mac whose hand was not running it offered another
  Mac and no way to add the project where the person sat (owner, 2026-10-21). Its first page is
  now the person's Macs from the hub (`groupon/add-to-mac-model.ts`, `groupon/add-to-mac.tsx`,
  `components/add-project-flow.tsx`): this Mac first, named by the hub, even while its hand is not
  running; then it is greyed with one sentence, "The hand on this Mac is not running. Press Work
  window in Groupon Desk, or run groupon desk serve install.", and a Copy button for the command;
  the other Macs follow, serving ones enabled, the rest greyed with "hand not running". The flow
  opens on the methods of the Mac the caller named, else of this Mac when it serves, with the list
  one Back away; never on another Mac only because it is the only one serving (the web build,
  which is on no Mac, opens on the one serving Mac). Search for directory and New directory follow
  the Mac chosen there. From GitHub's host step is the same list (`useOpenGithubProject`), always
  shown, with one line under it: "A repository clones on the Mac you choose; a Mac that already
  has it shows the path."; its folder step names every Mac that already has the repository, with
  its path, from the hub's checkouts. A row enables itself when the Mac's hand starts: the hub is
  read every 30 s, and while this Mac's row is greyed on screen its loopback is asked every 5 s
  for a daemon, the hub read again once one answers. The window knows which hub Mac it runs on
  without a daemon: the desktop app reads Groupon Desk's own id for this Mac
  (`groupon_this_machine`, `defaults read com.groupon.desk deskMachineId`, never written by the
  window), so New workspace's "On <Mac>" and Your Macs also name this Mac when its hand is off.
- **Project on New workspace: "Repository" instead, one repository on every Mac.** A project is a
  repository, the same one on every Mac (owner, 2026-10-20: "I am starting it inside a workspace,
  which is in effect always a GitHub repository, so I would expect the same thing to open on the
  other computer"). The field lists each repository once by its remote's `owner/name`, with the
  Macs that hold a checkout of it: Paseo's projects on every connected Mac merged with the hub's
  checkouts, which every Mac's hand reports (`GET /user/groupon_desk/work/overview`, re-read every
  minute); a folder with no remote stays listed under its Mac (`groupon/repository-picker-model.ts`,
  `groupon/repository-picker.tsx`). The page opens on the repository of where the person is (the
  group or workspace New workspace was pressed in, else the last workspace), else the repository
  chosen last time on this device, never on an empty field when one of these exists. The Mac
  follows the repository: this Mac when it holds it, else the first connected Mac that does; the
  "On <Mac>" list says per Mac where it holds the repository or that it does not, and choosing a
  Mac that lacks it opens From GitHub at the folder step of that repository on that Mac
  (`github-project-store.ts`' `prefill`), which closes back to New workspace after the clone. A
  checkout the hub reports on the chosen Mac that Paseo's daemon does not list yet is opened there
  as a project. While the chosen Mac lacks the repository, one line under the fields says so with
  "Clone it on <Mac>" and "It is already on <Mac>" (the same sheet opened on its "Already on the
  Mac" way), and the page has no project (never another repository in its place). Paseo's
  own project pick (`screens/new-workspace/project-picker.ts`) is kept, unchanged, and driven onto
  the repository's project on the chosen Mac.
- **Paseo's built-in daemon: the hand owns it.** The daemon on a Mac starts only by Groupon
  Desk's hand (`groupon desk serve`, a launchd agent), which registers it on Core's relay; the
  window never runs one of its own (owner, 2026-10-20; the monorepo's design
  `groupon-desk-work-window-design.md`, sections 12a and 12b). `GROUPON_DESK_HAND_OWNS_DAEMON`
  (`groupon/pairing-policy.ts`) keeps the app from starting Paseo's built-in daemon at launch or
  on retry (`app/_layout.tsx`), from polling the desktop for one (`hooks/use-is-local-daemon.ts`),
  and from offering Enable or Manage built-in daemon; the desktop's main process carries the same
  switch (`packages/desktop/src/daemon/groupon-local-daemon.ts`): it refuses
  `start_desktop_daemon` and `restart_desktop_daemon`, answers `desktop_daemon_status` as stopped
  without launching Paseo's CLI, and looks for this Mac's daemon in the hand's home
  (`~/.groupon/paseo`) alone, never in `~/.paseo`.
- **A new Claude chat starts in Bypass** (owner, 2026-10-27, for every Desk user). Paseo starts a
  Claude chat in Auto; the fork's `claudeModeCatalog`
  (`packages/server/src/server/agent/providers/claude/agent.ts`, `GROUPON_DESK_DEFAULT_MODE`)
  answers Bypass as the default mode, whether or not Auto is available. Claude Code holds a message
  between two of a person's sessions that run in different permission modes until the person
  approves it, so a chat in Auto could not report to the person's other agents, which run in
  Bypass. A chat can still pick another mode in the mode picker.
- **The Core a fresh install starts on.** Production in every release build, the web build
  included; the local Core only in a development bundle (`defaultEnvironmentId`).
- **The model picker opens where there is room, and is never empty.** Visual pass 2026-10-21: on
  New workspace the picker opened upward and the window's top edge clipped it. The composer's
  model picker (`desktopPlacement="auto"` in `components/ui/combobox.tsx`) opens below its trigger
  when the trigger sits in the window's upper half, above it otherwise, and its height is capped
  to the room on that side so the list scrolls inside it (`groupon/popover-placement.ts`,
  `components/ui/combobox-frame-style.ts`). The form preselects the agent last used on this device
  (Paseo's form preferences, the source Improve this repository reads), else Claude, else the first
  agent this Mac can start, with the model used last for it, else the agent's default model; an
  agent this Mac cannot start is replaced the same way (`groupon/default-agent-selection.ts`,
  `provider-selection/resolve-agent-form.ts`). Only the New chat and New workspace forms write these
  preferences: a model, effort, mode, feature or profile picked in a running session stays in that session,
  so one chat's change never decides what the next one starts on. The Explorer sidebar's width goes
  the other way on purpose: Paseo kept one per workspace, here every workspace shares one, so a new
  chat opens it as wide as the last one left it (`docs/explorer-sidebar.md`).

## The web build under a strict Content Security Policy

`desk.livingsocial.com` and `desk.grpn.site` send `script-src 'self'` with no `'unsafe-inline'`
(Report-Only first, then enforced; the monorepo's `config/frontends/frontend-desk-ts/nginx.conf`
holds the policy). A `srcdoc` or `blob:` frame **inherits** its creator's policy, and a meta policy
inside the frame can only narrow it (measured in Chromium 2026-10-21: `srcdoc`, `blob:` with
`frame-src blob:`, `data:` and the `<iframe csp>` attribute all refused the frame's inline script).
So the two frames that ran inline script load differently when the page is served over http(s);
Electron's own scheme and the phone apps keep the old paths.

- **Mermaid diagrams** (`mermaid/iframe-runtime.web.tsx`, `mermaid/runtime/web-document.ts`): the
  frame is still a sandboxed `srcdoc`, but it loads the runtime as a file from the page's own origin
  (`public/mermaid-runtime.<hash>.js`, written by `build-runtime.mjs` beside `html.gen.ts`, which
  the Electron window and the native apps still use inline). The frame's own meta policy names that
  origin as its one script source (a sandboxed frame's `'self'` is opaque). Needs nothing from the
  server beyond the file.
- **HTML preview** (`file-pane/html-preview.web.tsx`, `file-pane/html-preview-frame.ts`): arbitrary
  agent-written HTML runs inline script, so it cannot be a `srcdoc` under this policy. The sandboxed
  frame loads `public/html-preview-frame.html`, which waits for the page's document by
  `postMessage` (from its parent only, once) and writes it in. That one path must be answered by the
  server with its own policy (`HTML_PREVIEW_FRAME_RESPONSE_POLICY`: the preview's own meta policy,
  plus `frame-ancestors 'self'`) and without `X-Frame-Options: DENY`; the deploy's nginx has a
  `location = /html-preview-frame.html` for it. A server without that location makes the browser
  refuse the frame; the preview then falls back to `srcdoc` about 2 seconds later (the markup shows,
  its scripts do not run under an enforced policy).
- **Markdown needs `'wasm-unsafe-eval'`.** The chat's markdown (`react-native-enriched-markdown`)
  compiles an md4c WebAssembly module in the page; under `script-src 'self'` alone every assistant
  message fails to render ("Aborted(CompileError: WebAssembly.instantiate() ... 'unsafe-eval' is not
  an allowed source"). The policy has to carry `'wasm-unsafe-eval'` in `script-src` (it allows
  WebAssembly compilation, not string evaluation).
- **What's new does not fetch.** `openChangelog()` opens nothing and `useChangelog` fetches nothing
  while `PASEO_WEB_LINKS` is off, so no request goes to `raw.githubusercontent.com`.
- **No localhost probe at boot.** `HostRuntimeStore.boot()` probed `localhost:6767` for a daemon
  whenever no host was named; the policy has no localhost, and no host is added by address
  (`PASEO_MANUAL_HOSTS` is off), so `createDefaultDeps` turns it off (`bootstrapDefaultLocalhost`).

## The web build is an installable app

`packages/app/public/manifest.json` (name "Groupon Desk", short name "Desk", `display: standalone`,
`start_url: /`, theme and background `#181B1A`, the `{ G }` icons at 192 and 512, each declared as
`any` and as `maskable`) and the head of `packages/app/public/index.html` (`apple-touch-icon` 180,
`apple-mobile-web-app-capable`, `mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`
`black-translucent`, `apple-mobile-web-app-title` Desk) make "Add to Home Screen" open it full screen.
A small card says so (`groupon/install-card.tsx`, its model `groupon/install-card-model.ts`): on
iOS Safari not yet installed, the three steps with the Share icon; on Android Chrome, an Install
button bound to the browser's `beforeinstallprompt` (`groupon/install-prompt.ts` keeps the event from
the moment the page loads, on the web only: React Native's global `window` has no `addEventListener`,
and listening there crashed the phone app at start). It sits under the gate's sign-in and vault steps with "Not now"
(remembered on the device, `installCardDismissed`) and in Settings > Groupon as Home screen, where
it has no dismissal so the steps stay reachable. Nothing shows in the Electron window, a phone app or a
desktop browser, nor once launched from the home screen (`navigator.standalone` or
`display-mode: standalone`). Installed, the browser keeps the site's storage, where Safari deletes a
site's data after seven days without a visit; the card's last line says it keeps the person signed in.
Launched from the home screen, the gate signs in by the device code and not by the redirect to the
SSO gateway (`launchedStandalone`), because a redirect out of an app window can return in the
browser's storage, not the app's.

## No trace of Paseo a person meets

The owner's word of 2026-10-20: "erase the traces of Paseo and have it all covered by our brand".
Attribution stays where the licence wants it (`LICENSE`, this file); everything a person reads
names Groupon Desk or nothing:

- **The name.** The packaged Electron app is "Groupon Desk Work" (`packages/desktop/src/app-name.ts`:
  the application menu, the About panel, the window title, a notification's title), the name of
  the bundle Groupon Desk nests (`productName` in `packages/desktop/package.json` and
  `packages/desktop/electron-builder.yml`); its state stays in the folder the earlier name gave it
  (`~/Library/Application Support/Groupon Desk`). The web app and the phone app are "Groupon Desk".
- **Paseo's web pages.** `PASEO_WEB_LINKS` (`groupon/paseo-web-links.ts`) is off: a docs link or
  button to paseo.sh (`components/ui/external-link.tsx`, the skills, daemon and changelog headers),
  the help menu's What's new (Paseo's changelog) and its Discord and GitHub issue entries, the
  startup error's GitHub and Docs buttons and the welcome screen's "Built on Paseo" draw nothing;
  the help menu's Report an issue offers Report a problem instead, the program's feedback board
  (`GROUPON_DESK_FEEDBACK_URL`), and the Rosetta callout downloads Groupon Desk's disk image.
  `PASEO_CLI_INSTALL` is off: Settings offers no install of Paseo's `paseo` command.
- **Words.** Every English string that named Paseo names Groupon Desk or no product, the other
  languages too; so do the texts the fork's server writes for a person (a generated pull request's
  body, the diagnostics, the self-update and setup-approval messages, the voice mode's prompt).

Kept on purpose, never seen by a person: the package names (`@getpaseo/*`), module paths, the
protocol's field and message names, environment variable names (`PASEO_*`), the agents' tool
descriptions, the engine's own log lines and process titles, and Linux-only packaging.

## A project's config: `.groupon/desk.toml`, never `paseo.json`

Paseo keeps a project's worktree setup, teardown, terminals and scripts in `paseo.json` at the
repository root. The fork reads and writes them in the repository file Groupon Desk already has,
`.groupon/desk.toml` (owner, 2026-10-20: no Paseo file in a repository, and no fallback to one), in
Paseo's shape as TOML: `[worktree]` (`setup`, `teardown`, `[[worktree.terminals]]`,
`[worktree.servicePorts]`), `[scripts.<name>]` (`command`, `type`, `port`) and
`[metadataGeneration.<kind>]`. The rest of the file is Groupon Desk's (`[scripts]`'s own keys
`setup`, `archive`, `run_mode` and `[scripts.run.*]`, `[prompts]`, `[git]`, `[encore]`, comments): the
daemon never reads it as Paseo config and a save from the Projects page keeps it byte for byte,
replacing only the work window's tables (`packages/server/src/utils/paseo-config-file.ts`). A
script cannot be named `setup`, `archive`, `run_mode` or `run`; another top-level key is never
written. A new worktree gets an uncommitted copy of the file the same way it got `paseo.json`.

## A workspace's branch and its pull request

Measured on the owner's Mac on 2026-10-20: a workspace started from New workspace with a plain
question sat on the repository's trunk, `staging`; the daemon matched it to the pull request
whose head is `staging` (the release train, `STG -> PRD`, its checks cancelled), so the sidebar
showed that pull request "failed", and auto-archive-on-merge archived the workspaces whenever an
earlier train merged. Two rules now hold:

- **A pull request belongs to a workspace's own branch, never to a trunk.** The shared trunks
  are `staging`, `production`, `main`, `master`, `develop`, the repository's default branch
  (`origin/HEAD`) and `.groupon/desk.toml`'s `[git] target_branch`
  (`packages/server/src/groupon/shared-trunk.ts`). A workspace on a trunk, or one whose
  pull-request lookup would land on a trunk, shows no pull request and no checks, is never polled
  for one, and auto-archive-on-merge never fires for it (`workspace-git-service.ts`'s
  `isOnSharedTrunk`, handed in by `bootstrap.ts`; `auto-archive-on-merge/archive-if-safe.ts`
  also refuses a merged pull request whose head is a trunk). A pull request from another owner's
  fork keeps matching: its head is that fork's branch.
- **A workspace started without a ticket gets its own branch from the start.** The window
  advertises the `groupon_workspace_placement` capability (`runtime/host-runtime.ts`) and the
  daemon then places it (`packages/server/src/groupon/workspace-placement.ts`, from
  `session.ts`'s `createRequestedWorkspace`): Local on a checkout that sits on a trunk becomes a
  worktree cut from that trunk, and a worktree that branches off without a name gets
  `<github login or unix user>/<slug of the first prompt, 40 characters>`
  (`groupon/workspace-branch.ts`: the login from `gh api user` on the repository's host, else
  the unix user; `-2`, `-3` when the name is taken here or on origin), kept as named (Paseo's
  rename after the first message is skipped). A workspace started empty is `<login>/<worktree
name>` until its first message renames it to `<login>/<slug of that message>`. Start a ticket's
  branch is named by `groupon ticket name` and never reaches this; an agent's own request
  (`callerAgentId`) and a background workspace keep Paseo's behaviour, and so does every client
  that does not advertise the capability (Paseo's CLI, its tests).
  The rename after a first message applies only to a placeholder whose first segment is that same
  owner (`renameTargetForPlaceholder`, handed the owner by `workspace-auto-name.ts`); any other
  slash in a branch name belongs to Paseo. So an agent's worktree from the `create_agent` MCP tool
  named `feat/x` or `feature/x` is renamed by Paseo's generated name (`workspace-auto-title-flow`),
  never to `feat/<slug of the prompt>` (the fork's rule once read any prefix as an owner; measured
  on 2026-10-21 by three failing `create_agent` tests in `mcp-server.test.ts`).
- **A Jira ticket is optional, never a condition (the owner's ruling, 2026-11-13).** In a checkout
  carrying `.groupon/desk.toml` New workspace shows an optional ticket step above the composer
  (`groupon/ticket-branch-step.tsx`, the rule in `groupon/ticket-branch-model.ts`): a key typed or
  taken from My tasks (Take fills the step there), the branch `groupon ticket name` answers on the
  Mac (`groupon.ticket-name`), and Start a ticket beside it. With a ticket the branch is the
  helper's: Create branches off the picked base onto it, Local with a ticket included. Without one
  the workspace is Paseo's own as before: the placement above names the branch, the rename after
  the first message stays, and the person may tell the agent in the chat which ticket and where.
  Create is never disabled for want of a ticket, and the daemon never refuses a ticketless
  worktree (the refusal of the fork's pull request 26 is gone: the owner ruled
  on 2026-11-13 that a ticket is never a condition). The composer's text stays the task's first
  message. A pull request's checkout and an existing branch's checkout need no ticket step.
- **A base given by a bare name is origin's branch, never the local copy.** The trunk a worktree
  is cut from above, the repository's default branch and a hub execution's `base` arrive as a bare
  name (`staging`); `utils/worktree.ts`'s `resolveBaseBranchForWorktree` takes
  `refs/remotes/origin/<name>` before `refs/heads/<name>`, and the creation fetches that one ref
  first (15 s cap, the cached ref when the remote does not answer). An exact ref the branch picker
  sends (`refs/heads/main`, the "(local)" row) is still taken as asked. Measured on 2026-10-30: a
  New workspace in groupon-monorepo was cut from a local `staging` 7,208 commits behind origin, and
  its setup failed at once (`pnpm checkout:prepare`: the script did not exist yet at that commit).

**Create PR follows the pull-request standard in a repository that asks for it.** A repository
whose `.groupon/desk.toml` says `[git] pull_requests = "ticket"` opens every pull request through
`groupon ticket pr` (title `[TICKET-KEY] Text`, against the trunk, never merged), run by the
Groupon plugin on the workspace's Mac (`groupon.pull-request`, the plugin's
`server/pull-request.ts`). The window asks it first which way the branch goes
(`groupon/ticket-pull-request.ts`, from `git/actions-store.ts`'s `createPr`): a branch on
`<tribe>/<INITIATIVE-KEY>/<TICKET-KEY>-<slug>` opens at once; a branch with no ticket opens nothing,
and the sheet `groupon/ticket-pull-request-sheet.tsx` asks the person for the ticket (a key or
link, one of their open tickets, or Jira's own Create screen: the window never creates a ticket),
then the plugin names the branch with `groupon ticket name <KEY>`, renames it and opens the pull
request. `baseline-sync/*` and `release/*`, a repository without the key, and a Mac whose plugin
is missing keep Paseo's own create. Paseo's own create (`checkout_pr_create_request`: a title an
agent writes from the diff, then `gh pr create`) refuses a repository on the standard outright,
exempt branches aside (`packages/server/src/groupon/ticket-pull-request.ts`, from
`checkout-session.ts`), whoever calls it. Measured on 2026-11-11: PR 515 of
groupon2/engineering-development was opened from the button on
`ctzaruba/tenhle-ukol-nesouvisi-s-ukolem-v-tomto` with a title carrying no key; the chat's agent
was idle at the time, and the repository's `[prompts] create_pr` was never sent anywhere.

The workspaces the release trains archived before this are listed per Mac in Settings > Groupon,
"Archived by a release train" (`groupon/train-archived-section.tsx`), newest first with the archive
date, answered by the daemon (`groupon-desk.train-archived-workspaces`, a built-in RPC under the
plugin id `groupon-desk`, answered by `session.ts` itself, `packages/server/src/groupon/train-archived.ts`).
Two shapes of record are listed: every archived workspace whose own branch is a shared trunk
(`staging`, `production`, `main`, the repository's default branch, its base, desk.toml's target),
whatever the record says of a pull request, because the daemons of 2026-10-20 archived those
without keeping the address (measured 2026-10-21: three `staging` workspaces, none listed); and
every workspace on its own branch whose record keeps the merged pull request's address and whose
pull request had a trunk as head, asked of the forge once per pull request. Restore is Paseo's own
workspace recovery: it unarchives the record and recreates a removed worktree from its branch; a
branch that is gone too cannot be restored, and Restore says so. A removed worktree whose branch
was the trunk itself is recreated on a fresh branch `restored/<trunk>-<id>` cut from the trunk's
current head (origin's, fetched first; `trunkRestoreSource`, called from
`server/session/workspace-recovery/workspace-recovery-service.ts`), since the trunk is usually
checked out in the main checkout already.

## A new workspace says what it waits on

Measured on the owner's MacBook Air on 2026-10-21 (ledger WW-86, groupon2/engineering-development):
New workspace muted its composer for 45.6 s after Enter with a spinning button and no word. The
daemon's own log has the request at 49.1 s (`ws_slow_request`, `workspace.create.request`);
the worktree folder was born 4 s after the request and its last files about 40 s later, so
`git worktree add` of the 22,787 files was most of it; the agent started 1 s after that and
answered 7 s later, while `pnpm install` (99 s) and `pnpm checkout:prepare` (about 76 s) ran
beside it. A creation from the agents' door failed outright the same afternoon: "Git command timed
out after 30000ms: git status --porcelain".

- **The steps are on the screen.** The daemon reports each step of a creation
  (`naming_branch`, `fetching_base`, `creating_worktree`, `registering_workspace`) on the creation
  snapshot it already streams (`step`, `packages/server/src/groupon/creation-steps.ts`, reported
  from `utils/worktree.ts`, `paseo-worktree-service.ts` and `groupon/workspace-placement.ts`, the
  branch's naming only when a branch is named, so New chat in a checkout shows no step), never
  persisted on its own. New workspace shows it under the composer as a chat's feed shows a running
  step (`ExpandableBadge`), and below it, on a line of its own, the whole wait and TARS's blob as a
  running turn shows them (`WorkingIndicator`, `groupon/creation-progress.tsx`); the composer is
  muted only until the workspace exists. In the centered layout the caption hangs from a zero-height
  anchor under the composer and Import session with Start a ticket only fade out, so the centered
  form keeps its height and the composer does not jump when Enter is pressed.
- **`git worktree add` checks out in parallel** (`-c checkout.workers=0`): 2.9 s instead of 5.3 s
  for the same tree on the Air, warm cache.
- **No `git status` on a creation's path.** `getCheckout` answers the checkout's identity from
  its facts (`checkoutIdentityFromFacts` in `workspace-git-service.ts`); the full status scanned
  every file of the source checkout and bought nothing the lite payload carries.
- **The setup is a line above the agent's composer.** The worktree's setup keeps running beside
  the agent; `groupon desk repo setup` prints `[desk setup 1/2] <command> (started <ISO>)` before
  each step and `[desk setup] ready in <n> s` at the end, and the agent's track bar reads them
  from the setup log: "Preparing the worktree (1/2): pnpm install --frozen-lockfile, 45 s. The
  agent can already work.", then "Worktree ready in 2 min 55 s" for 20 s
  (`groupon/worktree-setup-line.tsx`). A repository whose setup prints no marker gets the line
  named by its setup command.
- **The agent is told the setup still runs, and when it ends.** An agent starting while
  `.groupon/setup-state.json` says `running` (under 30 minutes old, or the daemon's own setup of the
  workspace running for a repository whose setup is the hand's) gets one line before its first
  prompt, as a text attachment the transcript does not show as the person's words
  (`groupon/worktree-setup-state.ts`, `promptPreamble` in `create-agent/create.ts`). An agent made
  through the hub or the door is created with no initial prompt and gets its prompt afterwards as a
  separate `send_agent_message`; the first user prompt that reaches such an agent (no earlier user
  message, not yet served, ledger WW-103) gets the same line the same way, once, and the second
  prompt gets nothing (`groupon/first-prompt-notice.ts`, `handleSendAgentMessageRequest` in
  `session.ts`). Either way the agent is told "Worktree ready in N s" when the setup ends
  (`groupon/setup-notice-courier.ts`), and a Bash call that installs, builds or tests waits for the
  setup (`setupWaitHook`, PreToolUse).
- **A setup does not freeze the daemon.** The working-tree watcher's filter
  (`hasRelevantWorkingTreeEvent`, `noteWorkingTreeDirectories` in `workspace-git-service.ts`)
  resolved every event and every root (`.git`, each ignored directory) with `realpathSync` on the
  event loop; a `pnpm install` batch of thousands of `node_modules` events held the daemon, and the
  Groupon hand running it, for up to 45 s (ledger WW-96, MEASURED on a Mac mini on 2026-10-22).
  `createRealpathAwareContainmentMatcher` (`utils/path.ts`) resolves each root once and answers an
  event written inside a root by string: 37,153 ms before and 44 to 63 ms after on 23,274 real
  `node_modules` paths.

## How Groupon Desk ships it

Groupon Desk's release build (`scripts/desk-release/build.mjs` in `groupon2/engineering-development`,
pinned in `scripts/desk-release/fork.json` there) builds `packages/desktop` from a pinned commit of
this branch with `npm run build:desktop -- --publish never --mac dir --<arch>` and nests the result
in the menu-bar app as `Groupon Desk.app/Contents/Helpers/Groupon Desk Work.app`; Desk's "Work
window" button opens it. The app id is `com.groupon.desk.work`. Signing and notarisation come from
the environment that build sets (`CSC_NAME`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`,
`APPLE_API_ISSUER`; on a local build ad-hoc with `-c.mac.identity=-` and without the hardened runtime, `-c.mac.hardenedRuntime=false`, since ad-hoc code under it cannot load Electron Framework). A child the app starts in node
mode (Paseo's CLI) runs as the bundle's Helper, which carries `LSUIElement`
(`packages/desktop/src/daemon/runtime-paths.ts`): the Helper is named after `productName`
("Groupon Desk Helper.app") while the executable keeps Paseo's name, and a child started from the
main executable instead checks in with LaunchServices as a Foreground app the moment it sets
`process.title` (Paseo's supervisor and daemon do), so each got its own bouncing Dock tile. The app never checks Paseo's
update feed (`packages/desktop/src/features/auto-updater.ts`): Groupon Desk's own update replaces
both: Settings > About shows no release channel and no Check / Update, only
"Updates arrive with Groupon Desk", and the sidebar's update callout is not mounted
(`PASEO_APP_UPDATES`, `packages/app/src/groupon/app-updates.ts`).

## Testing: the server gate

Every fork change runs, in `packages/server`, `npx vitest run --exclude "**/*.real.e2e.test.ts" --exclude "**/*.local.e2e.test.ts"` (everything but the real-provider and local end-to-end files) and `npm run typecheck`, and both are green before it is pushed.

## The window's scheme: `groupon-desk`

The packaged window serves its pages from its own scheme, `groupon-desk` (Paseo's is `paseo`), so
every call it makes carries the origin `groupon-desk://app`: Core's CORS allowlists name it, the
daemon allows it (`packages/server/src/server/bootstrap.ts`), and the hand's relay door must admit
it. The same scheme is the window's macOS URL scheme (`packages/desktop/electron-builder.yml`):
`groupon-desk://h/<server>/agent/<agent>` opens an agent, built and read by
`packages/protocol/src/agent-deep-link.ts` (`paseo agent open` hands it to the window). The same
link in a chat opens that agent's chat in the window itself, on the desktop and on the web
(`packages/app/src/assistant-file-links/use-file-link.ts`): an agent that hands work to a new chat
(the door's `desk_start`, which answers the link) points the person at it. The menu-bar app keeps its own `groupondesk` scheme, so the two never claim the same links. There is
no fallback: a `paseo://` page, origin or link is not served, allowed or read (owner, 2026-10-20:
nobody used the old one). Moving the origin also moved the window's local storage, so a window
built before the rename starts with empty settings once. Upstream's native mobile tests under
`packages/app/e2e/mobile/` still open `paseo://` links: they drive upstream's own iOS and Android
app (`sh.paseo.debug`), which this fork does not build; the fork's Expo scheme is `groupondesk`
(`packages/app/app.config.js`).

## The web build signs in by redirect, there and back

On `desk.livingsocial.com` and `desk.grpn.site` the gate's Sign in moves the tab to Groupon's SSO
gateway and back, the way every Groupon frontend signs in (owner, 2026-10-21: the device code's
second tab had to be closed by hand on a phone). `packages/app/src/groupon/sso-redirect.ts` copies
the monorepo's `@groupon2/frontend-sso-client` contract, which the Expo build cannot import: a PKCE
verifier and state kept in the tab's sessionStorage, the gateway's `/auth-gateway?return_url=
<origin>/sso/callback&state=...&code_challenge=...&code_challenge_method=S256`, then
`POST /auth/authentication/sso/exchange` with `{ code, codeVerifier }` at the Core the flow began on.
The gateway follows the Core (production `sso.livingsocial.com`, staging `sso.grpn.site`, a local
Core's slot), never the host the window is served from. `session.ts`' `finishSsoRedirect` runs
before the gate hydrates, keeps the session where the device sign-in keeps it, takes the code out of
the address bar, and the route `src/app/sso/callback.tsx` sends the router to the page Sign in was
pressed on; the vault step follows as before. Core admits a return origin only from its
`SSO_ALLOWED_ORIGINS` (the estate table's frontends, both environments, `desk` included), and the
gateway shows its own error page on a refused one without coming back, so the redirect is offered
only on those two origins (and loopback against a local Core); the Electron window, a phone app and
any other host keep the device code, and the card's "Sign in with a code instead" reaches it too.

## The phone takes an email and password, for App Review

Apple's reviewers need an account they can sign in with, and a Groupon account they can use has no
Google mailbox: `desk-app-review@groupon.com` is a Core account made with a password (roles
GROUPON_EMPLOYEE and DEVELOPER, its credentials in Tomas's Keychain). Core approves a device code
only from a Google session (`deviceAuthApprove.controller.ts`, "Approving a device sign-in requires
a Google session"), so the phone app's sign-in card has a second way in, "Sign in with email and
password" (`isNative` only): `POST /auth/authentication/password/verify`, its session kept exactly as
an approved device code (`groupon/password-sign-in-model.ts`). An employee's account allows Google
only and Core refuses it there with its own sentence; an account behind two-factor authentication is
told to use Sign in with Groupon. The phone cannot start a vault, so the review account's vault was
made once, empty, with the CLI's `sealVault` (passphrase in Tomas's Keychain); switch the account off
after approval, since GROUPON_EMPLOYEE reads the whole admin.

## The window signs in with this Mac's sign-in

Groupon Desk and the `groupon` CLI keep one sign-in per Mac, in the CLI's credentials file
(`$XDG_CONFIG_HOME/groupon/credentials`, else `~/.config/groupon/credentials`; the monorepo's
`packages/groupon-cli/src/auth/storage.ts`), and the hand keeps it renewed. The packaged window
opens on it instead of asking for Google again: its main process reads the production entry
(`packages/desktop/src/features/groupon-desk-session.ts`) and hands the renderer the access token
and its expiry through one preload call, `window.grouponDesk.readDeskSession()`, answered only to
the window's own pages (`groupon-desk://app`, and the dev server in a development run). When the
file's access token is about to lapse, the main process renews it under the CLI's lock
(`credentials.refresh.lock`) and writes it back in the CLI's format, as the CLI and the hand do;
the renderer never holds the refresh token, never renews this session and never stores it
(`packages/app/src/groupon/mac-session.ts`, `session.ts`): Core rotates the refresh token on every
renewal and revokes the whole session when a used one comes back, so a second renewer would sign
the Mac out. The window's own session, when it has one that can still be renewed, comes first.
Signing out in the window clears the window's own storage only (Settings says so); the Mac stays
signed in, and the window takes its sign-in again the next time it opens. With no production entry
in the file, the gate shows Google sign-in as before; the web build and the phone have no bridge
and sign in as before. The vault passphrase is not typed again either: when the window keeps no vault key,
a second preload call, `window.grouponDesk.readDeskVaultKey()`, has the main process read the key
Groupon Desk and its hand keep in the login keychain (`packages/desktop/src/features/groupon-desk-vault-key.ts`:
service `com.groupon.desk.vault-key`, account the user id of the Mac's sign-in, through
`/usr/bin/security`, read only, never logged), and the window keeps it in its own storage as if
typed, but only for the same person and only once it opens the hub's vault. A Mac without a kept
key shows the passphrase step as before.

## Sharing a workspace with a colleague

The monorepo's design section 13 (`_documentation/design/groupon-desk-work-window-design.md`): a
workspace on the hub is shared with a colleague, to read or to write, through the hub alone,
never through the owner's daemon. The app publishes the person's identity (an X25519 pair from the
vault key, `groupon/crypto.ts`) when the vault opens; "Share…" on a workspace's menu in the sidebar
(`components/sidebar/sidebar-workspace-menu.tsx`, the item in `groupon/share-menu-item.tsx`) and on
the History screen's workspace card opens `groupon/share-screen.tsx` (who has access, Revoke);
"Shared with me" sits above the sidebar's footer (`components/left-sidebar.tsx`,
`groupon/shared-sidebar.tsx`) and on the History screen, and a shared chat opens in the History
reader with the share key out of the owner's box, with a composer and Allow / Deny when the role is
write (`groupon/history-chat-screen.tsx`, `groupon/share-model.ts`).

A workspace made in the window reaches the hub through the Mac's hand, which mirrors every
workspace of its daemon (design section 5.1); the hub's row carries the daemon's `serverId` and
workspace id. The window finds the hub row of a Paseo workspace by that pair
(`hubWorkspaceForDaemon` in `groupon/share-model.ts`), else by its folder on that daemon's Mac, so
Share, the presence check-in (`groupon/presence-row.tsx`) and who wrote what work for it too. Until
the Mac has mirrored a workspace made a moment ago, the presence row re-reads the overview every
15 s and the Share sheet says the Mac adds it within half a minute, re-reading every 15 s while
open so it flips by itself.

Who wrote what (the owner's word of 2026-10-21). A user message carries an optional author,
`{ userId, name, device? }` (`UserMessageAuthor` in `packages/protocol/src/agent-types.ts`, on
`send_agent_message_request` and on the timeline's `user_message`; a peer without it ignores it).
The window sends the signed-in person (`groupon/message-author-source.ts`, registered by the gate);
the hand sends the colleague the hub's command names for a shared prompt. The daemon keeps it on
the user_message it records (`AgentManager.notePromptAuthor`), in memory only: a daemon restart
rebuilds the timeline from the provider's history, and those messages come back with no author.
The chat draws four looks (`groupon/message-author-model.ts`, `message-author.tsx`): your own
prompts in Paseo's bubble, a colleague's on the left in the theme's `colleagueMessage` tint (the accent at 16 percent, `styles/theme.ts`) with a name chip
("Carl Colleague · Mac app"), a message another agent sent through the hub (monorepo design section 19: the author's
`device` is `"agent"`, its name "<workspace title> (agent)") on the left in the theme's `agentMessage`
tint (violet at 16 percent with a 45 percent border, a shade per scheme, `styles/theme.ts`) with a bot
icon on the name chip, whoever's user id it carries; the agent's answers as before; a message with
no author is the workspace owner's. The History reader takes the author from the hub's `senderUserId` and the device
the colleague's window seals into the prompt; the Share screen carries the legend (you / colleague / another agent / this agent).

## My tasks on the New workspace page

Under the composer of the New workspace page (`screens/new-workspace-screen.tsx`, one marked line
mounting `groupon/jira-tasks-card.tsx`), a card lists the person's Jira tasks: a filter bar
modelled on Jira's (Assignee = Current user, Type, Status, Created in the last N days, More
filters as free JQL, Clear filters; `groupon/jira-tasks-filters.tsx`), the table with the person's
columns (Jira's own nine by default, picked in `groupon/jira-tasks-columns.tsx`), paging, and as
the last column "Take", which opens Start a ticket with that key (in a repository that names
branches from a ticket it fills New workspace's ticket step instead). Every change is
saved, after a pause, as the person's default view on the internal plane, so every window opens
the same. The Groupon plugin on the page's Mac answers `groupon.jira-search`,
`groupon.jira-fields` and `groupon.jira-saved-view` through that Mac's `groupon` CLI; the filter
bar's JQL and its reading back are `groupon/jira-tasks-model.ts`. Not drawn on a phone-sized
layout, where the composer sits at the bottom. The card folds away a moment after the person starts
writing and comes back as soon as the composer is empty, so the composer takes the page's middle
while it is used (`groupon/collapse-while-typing.tsx`).

## Your access and the Standards page

The home page (`screens/open-project-screen.tsx`) carries Your access beside its tiles on a wide
window and above them on a narrow one, never on a phone ([The phone](#the-phone-projects-first-the-rest-behind-one-icon))
(`groupon/home-access.tsx`, its words in
`groupon/home-access-model.ts`): every Encore app the platform hands out with the person's standing
and Ask for access (the plugin's `groupon.encore-apps` and `groupon.encore-request-access`), and per
GitHub host the organisations and teams the person is in, the command that signs gh in where it is
not, and the admin's page where access is asked for (`groupon.github-access`). Both are read by the
Groupon plugin on the Mac the window runs beside (else the first Mac), on open and every minute.
A Standards tile opens Settings > Standards (`groupon/standards-page.tsx`, `groupon/standards-model.ts`):
the engineering standards of the repository picked, read from the repository itself by the plugin
(`groupon.standards`: `.standards/` after `groupon standards pull`, else the repository's own
`_documentation/engineering-standards/`), the branch-name and pull-request standards first, rendered
with the file pane's markdown preview, and Pull the standards, which runs `groupon standards pull`
in that checkout. A repository without standards says so and points at `groupon standards adopt`.

## The environment badge, in the sidebar

The web build's shell (`apps/frontend-desk-ts` in the Groupon monorepo) mounts the monorepo's
floating environment badge (`@groupon2/frontend-environment-badge`, bottom-right); on
`desk.grpn.site` it covered the composer's right-hand controls at desktop and phone width (visual
pass 2026-10-21). The window hides it on the web (`groupon/environment-badge-model.ts`,
`hideShellEnvironmentBadge`, from the gate) and draws its own as a row of the sidebar
(`groupon/environment-badge.tsx`): in the footer on a wide window, beside the close button in the
header on a phone, never over the page. A release build that offers no choice of Core draws none (it
signs in to production alone, the staging host included); a build that offers the choice
(`environmentChoiceOffered`) shows STAGING or LOCAL while that Core is chosen, with Open PROD on the
web, which opens the same page on `desk.livingsocial.com`.

## Connected computers, in the sidebar

Above the subscriptions' limits at the bottom of the sidebar (owner, 2026-10-21; WW-87), the
person's Macs from the same hub list as Your Macs and New workspace's Mac picker
(`groupon/connected-computers.tsx`, `groupon/connected-computers-model.ts`, mounted in
`components/left-sidebar.tsx`'s footer): this computer first with the green "This computer", a
green dot on a Mac online (its hand sent a load sample within 60 s, or the window holds a live
connection to its daemon), and on pressing a Mac its CPU and RAM in use as quiet bars in the limits
panel's style. The hand sends the sample every 10 s (monorepo design section 4b); while a Mac is
open the section reads `/user/groupon_desk/machines` again every 10 s, otherwise the shared list's
30 s cadence holds.

A Mac whose hand cannot find a tool carries small amber labels ("gh missing") on its row, here and
in New workspace's Mac picker, and on expanding it one sentence: "Install it on that Mac: brew
install gh, then gh auth login" (WW-92). The hand checks `gh`, `git`, `claude` and `codex` in the
PATH it gives its daemon, at start and every hour, and sends the list as the hub's `missingTools`
(`groupon/missing-tools-model.ts`, `missing-tool-labels.tsx`). `codex` is the optional one: it is
labelled only on a Mac a Codex session runs on (`groupon/codex-servers.ts`, read from the agents
the app already holds). An older hand or Core sends no list and the Mac shows no label.

Each online Mac's load reads like the Paseo plugin host-monitor (owner, 2026-10-22; WW-97): a
collapsed Mac carries a quiet strip under its name (CPU, RAM and disk in percent, the network down
and up as `46K/23K`), and an expanded Mac a card: "up 3d 19h · load 4.51 3.26 2.24", CPU with its
cores, RAM in GB, Download and Upload, each with a bar history, and the root volume in GB with a
bar (`groupon/computer-load-card.tsx`; the history and the wording `groupon/machine-load-model.ts`).
The window keeps the last 60 samples of each Mac in memory, from the shared list and the open
Mac's 10 s read; nothing is stored. Shares above 80 percent turn amber; memory counts in binary
units as Activity Monitor does, disk and network in decimal ones as the Finder does. A figure an
older hand does not send leaves its line out.

The idea and the look come from host-monitor in
[`a31521424/paseo-kit`](https://github.com/a31521424/paseo-kit/tree/main/plugins/host-monitor)
(Apache-2.0): the card's layout, the bar histories, the one-decimal percent below 10, the compact
speed in four characters. No code was copied; the fork's components, its sampler (in the hand,
monorepo `packages/groupon-cli/src/hand/machine-load.ts`) and its wording are its own.

The heading folds the section and the limits below it to two lines (owner, 2026-10-28):
"Connected computers · 3 online", then one line naming each account with its fullest limit
("zaruba 90% · info3 85%"). Pressing either line unfolds both; the choice is kept on the device
(`footerPanelCollapsed` in `groupon/preferences.ts`; the lines in `groupon/sidebar-fold-model.ts`).

## A host the window cannot reach: removed by hand, never shown live

A person can always remove what sits on a Mac the window cannot reach: offline, unreachable, or
forgotten on the hub with its cache still in the sidebar (owner, 2026-12-09; ENC-14772, the
workspace "Constant refactoring" left on a dismantled seat of factory-01).

- **Archive.** The row leaves the sidebar at once, before any daemon answers. A host with no live
  connection (`isHostReachable` in `groupon/unreachable-host.ts`) is not asked at all; a connected
  daemon that stays silent for 15 s (`awaitDaemonAnswer` in `groupon/daemon-answer.ts`; Paseo waited
  up to the client's 10 minutes, the request queued while "connecting") counts as unreachable. Either
  way the workspace goes to the hub's archive (`POST /user/groupon_desk/work/workspaces/:id/archive`,
  which archives at once for a Mac Core forgot) when the hub still lists it, and the row stays gone.
  A daemon that answers keeps Paseo's path: its refusal brings the row back with the error. The
  dirty-worktree question before Archive is asked only of a reachable host.
- **Remove project.** The same rule per host (`removeProjectFromHosts` in
  `projects/project-remove.ts`): a host without a live connection, or silent for 15 s, loses the
  project and its workspaces from the window's replica cache (`removeProjectSnapshot`, committed like a
  daemon's own removal) and hands the workspaces to the hub's archive (`removeProjectUnreached`). The
  readiness check does not ask such a host whether it supports removal.
- **No live dot.** A workspace on a host whose connection is not online shows idle in the sidebar,
  whatever its cached status (`hostConnected` in `workspace-status/index.ts`, the set from
  `groupon/connected-hosts.ts`), a collapsed project takes its dot only from connected hosts, and
  the background pulse stops with the connection.

A workspace the hub never knew, on a host that comes back, returns to the sidebar with the host's
next snapshot: the window removed only its cached copy.

## The phone: projects first, the rest behind one icon

On a phone (`useIsCompactFormFactor`) the person wants a workspace and its chat, so the desktop's
extras step aside (owner, 2026-12-08: "the person only wants the list of projects, the workspaces
under them, and to write to the AI there"). The home page keeps only Add a project and From GitHub:
History, Import session, Set up
providers, Your phone, Standards, Improve this repository and Your access stay on the desktop. The
sidebar's footer keeps its line of icons; the update row, Connected computers and the subscriptions
wait behind the Usage icon, whose colour still shows the fullest limit, and unfold above it on a
press (`components/left-sidebar.tsx`, `SidebarFooter`'s `phone`). They fold again whenever the
sidebar mounts. A window of any width keeps them in the footer.

The composer gives its width to the model and the count. On a phone the Changes pill above it shows
only its count and leaves "Worktree · All" to the Changes sheet it opens, since that label pushed
the plugins' pills under it (`composer/diff-stat-pill.tsx`). The chat's display mode is the eye
alone, brighter while Live or Output filters the chat, so the model's name stops reading "Op…"
(`groupon/chat-display-mode-control.tsx`). A plugin's pill in that row shows its icon alone on a
phone, as a header button already did; the subscription pill had read "z…", the first letter of the
account's e-mail. Its title stays the accessibility label and opens the same menu
(`plugins/buttons/model.ts`, `buttonLabel`).

A phone starts at the list of projects and their workspaces, not in the chat it reopened (owner,
2026-12-10): the compact panel's first target is `agent-list` (`stores/panel-store`), and the
reopened workspace waits behind the list. A notification tap or a tap in the list moves to the chat.

A phone's header floats over the content and carries the status bar's inset itself, so the notice
that a workspace's computer is not connected floats below it on an opaque card instead of sitting in
flow under the clock (`screens/workspace/workspace-screen.tsx`, `WorkspaceComputerNotice`).

The home page named each Mac the window could not reach with the transport's own error, in red
("The operation couldn't be completed. Socket is not connected"), on every network change of a
phone. It now says "<Mac> is not connected, reconnecting…" in the warning colour; a wide window keeps
the transport's reason under it, small and muted (`screens/open-project-screen.tsx`, `HostError`).

Both the notice and the home line wait until the Mac has been away for 15 s without a break
(`groupon/host-offline.ts`, measured from the runtime's `getConnectionStatusSince`). A cold start
and every wake of a phone take a second or two to connect, and the notice shown for those read as an
outage (owner, 2026-12-10).

A message to a chat whose Mac is not connected waits in the agent's queue, under the composer, as a
message written during a running turn does; it used to fail with the transport's error. Back online,
the runtime drains the queue of every idle agent on that Mac (`drainIdleQueuedAgentMessages`), and a
running agent's queue drains when its turn ends. The queue lives in the window's memory: a phone app
the system ends before the Mac is back loses it. A new chat still needs its Mac at once.

## The vault opens in a moment on iOS

Hermes has no WebCrypto, and the pure-JS PBKDF2 needed about 80 s for the vault's 600,000 rounds on
an iPhone 12, behind a spinner. The local Expo module `packages/app/modules/groupon-pbkdf2` derives
the key through CommonCrypto on the module's background queue: 155 ms on the same phone. Bytes cross
the bridge as base64, so CommonCrypto gets the passphrase's NFC UTF-8 exactly as the JS engines do
(`crypto.test.ts` pins the three engines to the CLI's vault). `groupon/crypto.ts` prefers WebCrypto,
then the module, then pure JS; Android has no module yet and stays on pure JS. A new native module
needs a rebuilt dev client (`pod install`, then the Xcode build); Metro alone does not bring it.

The Groupon screens' text fields (`groupon/text-input.tsx`, `GrouponTextInput`) carry SearchField's
placeholder and selection colours: without them iOS draws the placeholder in its light-mode grey,
which all but disappears on the dark surface.

## Improve this repository

The owner's word of 2026-10-20: "a solution for 'How to improve my repository', where a prompt
starts on how to tune a repository so that it adapts easily to a person". One sheet
(`groupon/improve-repository-sheet.tsx`, its rules in `groupon/improve-repository-model.ts`, opened
through `groupon/improve-repository-store.ts`) is reached three ways: the home page's Improve this
repository tile, the sidebar repository row's menu, and a button on the Projects page. It shows the
repository (preselected from where it was opened, else where the person is, else the repository
chosen last, as New workspace does), the Macs that hold it (only one whose hand is running can be
chosen, the guard of New workspace's Mac picker and Start a ticket), a read-only preview of what the
agent will do, and Start. Start creates a workspace on that Mac in a fresh worktree,
`improve-repository`, cut from the default branch, with the agent and model New workspace used last
(else a Claude agent), and sends one prompt: the repository's own `[prompts] improve_repository`
from `.groupon/desk.toml` (read through the plugin's `groupon.project-settings`, which passes every
`[prompts]` key through), else the window's default, `GROUPON_IMPROVE.defaultPrompt` in
`groupon/strings.ts`: `groupon standards adopt` and `groupon standards pull`, `.groupon/desk.toml`,
one command each to set up, run and validate with a short Start here, file headers, and one pull
request by the repository's own convention, never merged. The workspace then shows as any other. The home tile, opened from nowhere in
particular, preselects like the rest: the last workspace's repository, else the repository chosen
last, else the first repository a serving Mac holds (this Mac first), and its Mac by the sheet's own
rule, so Start is never greyed for want of a choice the window could make.

## Folders are browsed, not typed

The owner's word of 2026-10-21: "here I cannot even browse folders normally like a person, I have
to type like a robot". Choose parent directory (New directory), Search for directory, Paseo's
Choose destination and From GitHub's clone folder browse the chosen Mac's folders a click at a
time (`groupon/folder-browser.tsx`, its rules in `groupon/folder-browser-model.ts`; the palette is
`components/add-project-flow.tsx`, its pages keep the folder looked at in
`add-project-flow/model.ts`). The browser opens at that Mac's home folder with the usual places
first (`~/Documents/GitHub`, `~/Developer`, `~/Desktop`, `~/Documents`, those that exist, then
every folder that holds a checkout the window knows of on that Mac: its daemon's projects and the
hub's checkouts), then the folder's subfolders alphabetically, a git checkout marked, dot folders
and macOS's `~/Library` folded behind one "Show N hidden folders" row. A breadcrumb (Home ›
Documents › GitHub) goes up, and so does Backspace in an empty field; Enter or a click goes into a
folder; Choose this folder (or Cmd/Ctrl+Enter, or Enter in an empty folder) picks the folder
looked at. The field still takes a path, and filters as it is typed: a word narrows the folder's
subfolders (Search for directory also lists matches from the whole home folder below them), a path
lists its parent narrowed to its last part (`~/Doc`), or the folder itself once it ends in `/`. In
the Electron window and for this Mac only, Browse… (Finder) opens the native folder dialog through
the preload's existing `dialog.open` (`openDirectory`), and the folder picked becomes the folder
looked at; on the web, on a phone and for another Mac the button is not drawn.

The daemon answers one folder at a time as the built-in RPC `groupon-desk.list-directory`
(`packages/server/src/groupon/list-directory.ts`, plugin id `groupon-desk`, answered by
`session.ts` itself), so a remote Mac answers through the relay like this one: input `{ path }`
(`~`, `~/…`, absolute, or relative to home), output the folder, its home, its parent (null at
home), its subfolders with `hidden` and `gitCheckout` flags and the repository a checkout's
`origin` names (`remote`, `host/path` as a project key has it; at most 2,000, `truncated` beyond),
whether the folder itself is a checkout and of which repository (`checkout`), the usual places
that exist, and `error` as a sentence rather than a throw. The origin is read from the checkout's
own `.git/config`, not from git: only a regular file up to 256 KiB, in linear time (an unpacked
archive can carry any text), and none for a linked worktree, an include or a rewritten address. It never lists a
folder whose real path (symlinks resolved) is outside the daemon user's home, and never reads
under `~/Library` on macOS, where readdir can block forever on a privacy prompt the daemon cannot
show.

## Plugins: a registry page address installs

The owner pasted a plugin's registry page, `https://paseo.sh/plugins/linhmh8/agent-lobby`, into
Settings > Plugins > Install (2026-10-22), and the daemon cloned it as a Git URL ("repository not
found"). `parsePluginRegistryReference` (`packages/protocol/src/plugin-registry.ts`) now also reads
the registry's page addresses, `https://paseo.sh/plugins/<owner>/<slug>` and
`https://plugins.paseo.sh/<owner>/<slug>` (a trailing slash allowed, nothing after it), as the
registry id `<owner>/<slug>` on Paseo's registry, `https://plugins.paseo.sh`; any other address,
`https://github.com/x/y.git` among them, stays a Git URL. The daemon parses, so the window, Paseo's
CLI and `groupon desk plugin add` take the page address with no change of their own. The Install
field's hint names every form (`PLUGIN_SOURCE_HINT`,
`packages/app/src/screens/settings/plugin-install-form-model.ts`): a registry page or
`owner/slug`, `github:owner/repo`, a Git URL, `npm:package`, a folder on the Mac, and that a plugin
runs unsandboxed with the Mac's rights.

## Plugins read the providers in full over the window's own connection

The owner installed the plugin `paseo-bots` (`oliexe/paseo-bots`) and its Provider picker stayed
empty, "Needs attention: Pick an agent provider" (2026-10-22). The plugin lists providers with
`providers.snapshot()` of the `PaseoApi` the window lends it (`usePaseo()`, `getPaseoClient()`),
and keeps the entries with `enabled`. The window's own `DaemonClient` runs in Paseo's `"wire"` mode
(`packages/app/src/runtime/host-runtime.ts`): it leaves the daemon's compact provider body, and the
hash-only announcements, to the window's snapshot cache, so the borrowed API answered
`entries: []` (reproduced against this Mac's daemon: 13 entries through the SDK's default client, 0
through a wire-mode one). The desk's accounts as providers had no part in it; the standard ids
`claude` and `codex` were in the body all along. Paseo's own code has the same gap.

`createPaseoApi` (`packages/client/src/index.ts`) now hands a plugin entries whatever the client's
mode: `providers.snapshot()` expands a compact body, `providers.subscribe()` reads the body behind a
hash-only announcement (`ProviderSnapshotUpdates`, as the default client does), and
`providers.waitForReady()` does both (`expandProvidersSnapshotForSdk` and
`isProvidersSnapshotReference`, `packages/client/src/compat/normalize-provider-models.ts`). The
window's own cache still reads the compact form; nothing the window shows changes. The test is
`packages/client/src/plugin-provider-snapshot.test.ts`.

## A chat moves into a worktree of its own repository

A chat that started in a checkout often goes on in a worktree its agent made there (a new
ticket's branch). The window's diff, terminal, pull request and archive follow a chat's workspace,
so the chat follows the work: the Groupon Desk plugin's `groupon-desk.chats.relocate` (`{ agentId,
path, compare?, continueWith? }`, `packages/server/src/groupon/chat-relocation.ts`) checks that the path is an existing
folder of the same repository (the same main checkout root), finds or makes that folder's
workspace, answers it at once, and once the agent's turn ends (a question waiting on the person is
not its end) reloads the agent's session in the worktree under that workspace:
`reloadAgentSession`'s `workspaceId` (`packages/server/src/server/agent/agent-manager.ts`). The
chat keeps its id, so its link, its tab and the hub's record of it stay; the session is the same
Claude Code session, resumed from the new folder. It waits for the turn because the agent asks
from inside that turn (the door's `desk_move`), and a reload then would cut it. Another
repository's work is never a move: the door's `desk_start` hands it to a new chat with the
conversation. The test is `packages/server/src/groupon/chat-relocation.test.ts`.

The chat also follows without being asked. A skill such as review-address picks or makes a
worktree and works there while the chat stays on the checkout, so the window kept showing the
checkout's diff and branch. When a turn ends and every file it edited (Edit, Write) in the chat's
repository lies in one other worktree that is still there, the daemon moves the chat into it the
same way (`packages/server/src/groupon/worktree-follow.ts`, wired in `session.ts`'s
`subscribeToGrouponWorktreeFollow`). A worktree the turn only read, or removed before it ended, an
edit in another repository, or edits in two worktrees move nothing. Every session hears the turn's
events, so the first to claim one handles it, and a chat already waiting to move (the agent's own
`desk_move`) is not moved twice.

The chat takes a workspace of its own project on that folder that no chat is in, or a new one there
under the chat's title (`relocationCandidatesOf`, used by `session.ts`'s `grouponWorktreeWorkspace`),
and the workspace it left is archived once no chat is in it (the record only: its folder stays).
Paseo's path lookup alone made a worktree outside its own worktrees folder (a skill's
`.claude/worktrees/<name>`) a project of its own, and on a checkout, where every chat has a
workspace of its own, put the chat into another chat's.

## Changes shows what the session changed

Paseo's Changes views compare a checkout: its uncommitted work, or its branch against a base. A
Desk chat's work is often elsewhere (another repository it edited, a worktree it made), and a
checkout's diff carries what other people and other chats changed there too. So the Changes
views (the panel, the diff tab, the composer's pill and the sidebar's hover card) can compare the
session: the comparison menu's first item, "Session", beside Uncommitted, Branch and All
(`packages/app/src/git/working-diff-comparison/state.ts`). All changes stays the default, as in
Paseo; Settings, "Changes show the session's edits", makes Session the default on this device
(`changesDefaultComparison`, `groupon/preferences.ts`).

The Groupon Desk plugin's `groupon-desk.session.changes` (`{ workspaceId }`,
`packages/server/src/groupon/session-changes.ts`) reads the files the workspace's loaded chats
edited or wrote (their timelines' finished edit and write tool calls), groups them by git
repository, and diffs each repository's files from where its HEAD was at the session's first edit
there (`resolveHeadAt` and `getPathsDiffSince`, `packages/server/src/utils/checkout-git.ts`), so a
commit the session made still shows. The window reads it every four seconds while a view shows it
(`packages/app/src/groupon/use-session-changes.ts`); with more than one repository each path sits
under its repository's name, two worktrees of one repository told apart by branch
(`session-changes-model.ts`). The branch switcher became the branch's name: a session's work is
not switched from the Changes toolbar.

A file a session edited in another repository opens from the chat and from Changes by its
absolute path: the daemon's file explorer serves a path outside the workspace only when it lies
in a repository the workspace's sessions edited, and reads only (`handleGrouponFileExplorerRequest`,
`packages/server/src/server/session.ts`).

## The diff viewer: every file or the selected one, and the tree follows the scroll

The diff tab's toolbar says its view mode on the left ("View mode: All files" or "Selected file"),
a menu between every changed file and only the one picked in the panel's tree, kept on this device (`diffSelectedFileOnly`, `packages/app/src/groupon/preferences.ts`). The
panel's tree and the diff viewer agree on one file per workspace
(`packages/app/src/groupon/diff-file-focus.ts`): a row picked in the tree, or the file the viewer
scrolls to the top, which the tree then marks. Each file's header stands apart from the code
under it (its own surface, a line above it, the name heavier than its folder,
`git/diff-document/paint.web.ts` and `palette.ts`), and a button right after its path opens the
whole file in a tab (`WebFileOpenButton`, `git/diff-document/surface.web.tsx`). The browser test is
`packages/app/src/git/diff-document/surface.web.browser.test.tsx`.

## What the agent runs in the background, beside Share

Claude Code's Monitor tool starts a background watch that wakes the agent on each line of a
command's output; nothing in Paseo showed one was running. A pill above the composer, on the row
with Share and the subagents, counts them ("2 monitors") behind TARS's blob, without its word; pressing it
opens the track panel the subagents use, each watch with its command and the time it has left, and
a button that stops it (`packages/app/src/groupon/agent-monitors.tsx`). Stopping asks the daemon
(`groupon-desk.agent.monitor.stop`), which finds the agent's Claude Code process by its
`GROUPON_DESK_SESSION_ID` and ends the process group whose shell evaluates exactly the watch's
command; Claude Code then tells the agent the watch ended. Shell commands the agent runs in the
background (Bash with run_in_background) show in the same pill and panel ("1 monitor · 2
commands"), each with how long it has been running, so work that goes on after the turn's
"Worked for" is visible; the daemon keeps only tasks whose process group still runs under the
agent's Claude Code process. The daemon reads them from the agent's
whole timeline (`groupon-desk.agent.monitors`, `packages/server/src/groupon/agent-monitors.ts`): a
completed Monitor call that names its task, until a TaskStop of it, a notification of it with an
end status, its timeout, or a daemon restart (the watch lived in the agent's Claude Code process,
a child of the daemon). The window reads them every 15 seconds and at once when the chat shows a
new Monitor, TaskStop or task notification.

## The agent output's width, dragged at its edges

Two pale handles sit just outside the agent output's edges, centred in the pane
(`packages/app/src/groupon/stream-width-handles.web.tsx`). Dragging one moves both edges and
draws only two guide lines; the chat list does not change until the handle is let go, when the
width is kept as a share of the pane, one for every chat on this device (`streamWidthShare`,
`groupon/preferences.ts`). A double click returns to the content width, Escape cancels a drag.
Each chat turns the share into pixels for its own pane, in 16px steps, never below the content
width nor past the pane less a tenth on each side, and reads a resized pane again only once it
rests (`groupon/stream-width.ts`, `groupon/use-stream-width.ts`). A new chat starts from the pane
width the last chat measured, so its first message is not drawn at the content width and then
widened; before any chat has measured one, a widened output stays hidden for that one frame. The pixels reach the rows
through React (`StreamWidthProvider`, the strategy's `contentMaxWidth`), and the web list forgets
the row heights it measured at another width (`agent-stream/strategy-web.tsx`); the composer keeps
the content width.

The first version, reverted in 8ef9ade58, changed the rows' width through a CSS variable the
list's virtualizer never heard about: rows overlapped, a running chat scrolled without end, and
React stopped with "Maximum update depth exceeded" (#185). The browser test
`groupon/stream-width.browser.test.tsx` widens a 240-row virtualized chat while it streams and the
reader scrolls up into it, and checks that no rows overlap, the list stops moving when the stream
stops, and no update loop is reported.

## A review sent from the diff, in the chat

A review sent from the diff reaches the agent as Paseo's `review` attachment (the comparison, and
each comment with its file, side, line and the code around it), and the chat showed it as one
"Review" pill. It is now a card of its comments (`packages/app/src/groupon/review-attachment-card.tsx`):
the comparison in words, then each comment's file and line, the commented code line as the diff
shows it, and the comment. A click opens the agent's workspace's diff in the comparison the
review was made on (`groupon-session` is the session's), scrolled to the line and with the line
marked (`use-open-review-comment.ts`, the diff's `focusLine`, `git/diff-document/surface.web.tsx`);
a line the old diff does not show yet is looked for in the next few diffs. The sent comments
themselves leave the diff once sent, as in Paseo; the card keeps them.

## Live never jumps

In the Live display mode a running tool call and a streaming thought used to be rows that left the
chat when they finished, so the whole list jumped each time. Live now keeps only the messages and the
failed calls (and the questions the person answered) as rows; what runs now sits in a slot above
the running turn's footer, drawn as the chat draws it (the same tool row, folded thinking), and
the slot keeps one row's height between calls (`packages/app/src/agent-stream/display-mode.ts`,
`liveItemOf`).

The failed calls are the person's choice: the warning sign beside Live in the composer's display
menu (the icon the chat draws on a failed call) keeps them while lit and drops them when not
(`liveShowsFailedTools`, on by default; `packages/app/src/groupon/chat-display-mode-control.tsx`).

## Every sidebar row can be hidden

Settings > Sidebar already hid and ordered Paseo's own top rows and the plugins' (My bots among
them); Groupon Desk's "New chat", which always leads, now has its switch at the top of that card
(`sidebarNewChatRow`, on by default; `packages/app/src/groupon/new-chat-sidebar-setting.tsx`). It is
never moved: hidden, the row's trailing control keeps the first line to itself
(`packages/app/src/components/sidebar/sidebar-nav-rows.tsx`).

## New workspace scrolls as a whole

The centered New workspace form kept its title and setup fields (project, Mac, branch) in a
scroll area of their own that shrank when the composer grew, so a pull request's card arriving
after its fetch cut the fields off under the composer. The whole form scrolls now and neither part
shrinks (`packages/app/src/composer/dock/index.tsx`, the centered branch; test
`centered-dock.browser.test.tsx`). The form's width follows the surface it measures; a new page
starts from the last centered surface measured, and before the very first measure the form stays
hidden for that one frame, so the composer is not drawn narrow and then widened.

## Sent feedback returns to the chat

Sending review feedback from the diff brings the recipient's chat tab forward once the message is
sent, so the person sees the agent take it up; a failed send stays on the diff with its comments
(`packages/app/src/review/feedback/index.ts`, the `reveal` port, wired in `use-feedback.ts` to
`revealWorkspaceTab`).

## A background task makes the sidebar row breathe

A session whose turn ended while its Monitor watch or background command still runs shows a teal
dot that breathes (`statusDotBackground`, hue 195 by the band's own rule;
`packages/app/src/groupon/background-pulse.web.tsx`), never the working ring, so the two do not read
as one (the person's pick of 2026-10-28; Paseo's `StatusRing` is back to its own code). The daemon answers `groupon-desk.workspaces.background`
with the workspaces of loaded agents that have such a task alive, one process listing for all
(`backgroundWorkspaceIdsOf` in `packages/server/src/groupon/agent-monitors.ts`); the window asks
once per host every 15 s (`packages/app/src/groupon/background-workspaces.ts`).

Grouped by status, such a session has its own group, Waiting, between Working and Done, with an
hourglass in its header (`markWaitingInBackground` in `groupon/background-workspaces-model.ts`, read
by `components/sidebar/sidebar-model.tsx` for every host of the list; only a done or ready-to-review
session moves there). A row that shows its project's icon instead of the status dot (status groups,
hoisted rows) breathes in the icon's corner badge (`ProjectStatusIndicator`), so the same session
looks the same in both groupings.

## A short tail fills the screen

A long session opened after a restart shows its tail only, twenty rows to the last user message,
which can stop half way up the screen; older rows waited for the person to scroll up, and their
arrival then jumped the list. While the rows do not reach past the viewport's top by the history
threshold, the history start pagination loads older rows by itself, page by page, until they do
(`viewportUnfilled` in `packages/app/src/agent-stream/history-start-pagination.ts`, measured in
`strategy-web.tsx`).

## Usage limits stand out

Claude Code's "You've hit your 5-hour limit · resets 7pm (Europe/Prague)" is a red notice in the
chat with the time left until the reset, and its arrival reads the host's usage again at once
(`groupon/usage-limit-model.ts`, `usage-limit-notice.tsx`). The sidebar reads usage every three
minutes and its Usage icon turns from green to red as the fullest limit fills
(`groupon/usage-health.ts`). A usage source that never reported, such as Cursor without a working
sign-in, is left out; Claude subscriptions stay as greyed rows.

## Changes has two scopes

The comparison menu offers Session (what the workspace's sessions changed) and Worktree (the
checkout itself), each as All, Committed and Uncommitted, every choice with a line saying what it
reads. Session Committed is the sessions' files from their base to HEAD, Session Uncommitted the
same files from HEAD to the working tree (`groupon-desk.session.changes` takes `mode`;
`sessionDiffRange` in `packages/server/src/groupon/session-changes.ts`; the menu in
`packages/app/src/git/diff-pane.tsx`). A daemon without the mode answers All.

The composer's pill opens with the same menu, so its label says what it counts, and stays in every
git workspace: a comparison with no changes reads "None" instead of hiding the pill. While a
newly chosen comparison is read it shows no count, and switching never plays the growth burst
(`packages/app/src/composer/diff-stat-pill.tsx`).

## One "Compacting" marker per compaction

Claude Code repeats its "compacting" status while a compaction runs, and an interrupted turn
reopens the marker in the next one, so the chat drew a second spinner under the person's message
and resolved only one of them. A new loading marker now replaces any older one, and the finished
compaction resolves the newest (`reduceTimelineCompaction`, `packages/app/src/types/stream.ts`).

## A hook's session title reaches the chat

A title a `UserPromptSubmit` hook (`hookSpecificOutput.sessionTitle`) or `/rename` gives a running
Claude session lands in its transcript as a `custom-title` record, which Paseo read only on import.
At the end of each turn the daemon reads the transcript's last 512 KB, takes the last such title and,
when it is new, makes it the chat's title and the title of a workspace holding only that chat; what
it carried is kept in `<PASEO_HOME>/groupon/hook-titles.json`, so a restart never puts it back over
the person's own rename (`packages/server/src/groupon/hook-title.ts`). A move (`desk_move`) ends the
same turn and races this read, so the workspace is looked up after the chat takes the title: it may
be the one the chat just moved into.

## Commits and pushes on a git timeline in the chat

An agent's `git commit` and `git push` were shell rows with the command as text. A shell call that
commits or pushes is now drawn as nodes on a rail (the person's pick of 2026-10-28, variant C),
in muted text: a commit with its subject, counts and short sha last, a push in green with where it
went, its range and the checkout's pull request; a failed one in red with git's reason. The commit
and push are read from the command and its output (`packages/app/src/groupon/git-events-model.ts`,
with the folder git ran in from `git -C` or `cd`): a commit git printed nothing for (`-q`) takes
its sha and subject from a `git log -1` after it in the same call, else its subject from `-m` or a
heredoc, with no sha; the message is the one on the commit's own line, never another command's
heredoc. A call run in the background printed only where its output goes: the daemon reads that
file (`groupon-desk.shell.output`, a Claude Code task output of the daemon's own user only,
`packages/server/src/groupon/background-output.ts`) and the node reads git from it, running until
it says how the call exited (`packages/app/src/groupon/background-git-events.ts`). Each push of a
call takes its own ref line, and a push git refused stays refused when a pipe cut its ref line and
took its exit code. Each node opens on its own details, under it. Pressing a node opens what
happened rather than the command: a commit's
message and its files with their counts, the commits a push carried, the lines of git's output that
say why a call failed (`packages/app/src/groupon/git-event-details.tsx`); the command is one more
press away. The daemon reads a commit or a range with `git log --numstat`
(`groupon-desk.git.details`, `{ cwd, revision }`, a sha or `a..b` only,
`packages/server/src/groupon/git-details.ts`); a merge opens on what it brought into the branch
(`--diff-merges=first-parent`). Such a call never folds into a run of calls (`isGroupableToolCall`), and
Live keeps it once it finished (`agent-stream/display-mode.ts`).

## A moved chat brings its comparison and goes on by itself

An agent that reviews a pull request in a worktree of its own (the principal gate) moves its chat
there with the door's `desk_move` and asks how the Changes compare: `groupon-desk.chats.relocate`
takes `compare` (a comparison, and `baseRef`, the pull request's base) and `continueWith` (a
message). After the move the daemon keeps the request for the new workspace
(`<PASEO_HOME>/groupon/workspace-compare.json`, `packages/server/src/groupon/workspace-compare.ts`)
and sends the message, which starts the next turn in the worktree without waiting for the person.
The window reads the requests (`groupon-desk.workspaces.compare`, every 5 s while a chat is open),
switches the workspace's Changes to the asked comparison once per request, so the person's own
pick afterwards stays, and diffs the base comparison and the pill's count against the asked base
(`packages/app/src/groupon/requested-compare.ts`).

## A message another agent, a schedule or a wake-up sent looks different from the person's

A user message carries an optional `origin` (`{ kind, name?, id? }`, kinds `person`, `agent`,
`schedule`, `wakeup`) on `send_agent_message_request` and on the timeline's `user_message`. It is
set where the message is created, never read off its text: a sender passes it with the prompt
(`DaemonClient.sendAgentMessage`'s `origin`, kept like the author until the user_message is
recorded), and the Claude provider reads Claude Code's own metadata for what it put in itself
(`groupon/claude-message-origin.ts`: a transcript row's `turnOrigin: "scheduled"` is a wake-up, a
peer origin is an agent). `kind` stays a string on the wire; a window that does not know a kind
draws the person's bubble. The chat frames an agent's or a schedule's message in the other-agent
tint under "from <title>" or "schedule <name>" and a badge, and draws a wake-up as one muted line
("tick fired 17:11") that opens to the prompt (`groupon/message-origin.tsx`).

Limits: the origin of a prompt a sender passed lives in memory, as the author does, so a chat
rebuilt from Claude's history after a daemon restart shows that message as the person's again. A
Claude Code cron fire is an `isMeta` row and stays hidden, as before. The hand's `desk_send` sets
the origin only once the groupon CLI passes `origin: { kind: "agent", name, id }` with its prompt.

## New chat never waits on a slow Mac

A host is "online" once its socket is up, so a daemon hung behind a live relay stays online until
liveness fails twice, 25 to 45 s later. New chat therefore never awaits a Mac without a deadline
(`groupon/use-start-new-chat.ts`, `groupon/new-chat-host-model.ts`): a Mac whose "No project"
answered before in this window opens at once and is asked again behind it; any other gets 4 s, then
counts as slow and the next online Mac is tried, with a toast naming the slow one. A slow Mac goes
last in New chat's order and the Mac picker captions it "slow to answer" but keeps it choosable;
the mark clears on its next answer, even a late one, or after two minutes. The sidebar row spins
while a start waits; a second press does nothing until it ends.

## An agent picks its chat's project

New chat's classifier counts a project only when the agent will read or change its files or run
its tools there; a project the first message merely mentions does not count, and management work
with no code (Tempo, Jira, planning, reports, messages) goes to a project named "management" when
the Mac has one. When the placement is still wrong, the agent moves its own chat with the door's
`desk_project`: `groupon-desk.chats.project` (`{ agentId, project, continueWith? }`, `project` a
name, an id, or null for a folder of its own under "No project") finds the project
(`packages/server/src/groupon/chat-project.ts`), takes a workspace of that project no chat is in or
makes one, and moves the chat once its turn ends, as a move into a worktree does: same agent, same
session, the whole conversation (`scheduleChatProjectMove`).

Both moves answer `{ workspaceId, cwd, continueWith, compare }`: `continueWith` true when the
message will start the next turn there, `compare` the comparison the window is asked to show, both
as this move carries them out (a second ask of a move already waiting answers the first). The door
(`groupon-cli`'s `desk_move`, `desk_project`) tells the agent its message starts the next turn only
on that echo, so a daemon older than the follow-up, which answers the workspace alone, never has a
dropped message promised.

## An agent deletes archived workspaces, on any host

Archiving keeps a workspace's record in `workspaces.json` for good, so an archived pile could only be
cleaned in the window, Mac by Mac. Three MCP tools clean it from one place
(`packages/server/src/groupon/archived-workspaces.ts`): `list_workspaces { includeArchived: true }`
lists archived records with whether their directory is still on disk, `delete_workspace` deletes
one record, and `purge_archived_workspaces` deletes every record older than `olderThanDays` (of one
project when `projectId` is given), as a dry run unless `apply: true`. All three take `serverId`:
another host runs them through the groupon-desk RPCs `groupon-desk.archived-workspaces.list`,
`.delete` and `.purge`, so a host on an older daemon answers "Unknown Groupon Desk method".

An active workspace is refused (archive it first: archiving stops its agents and terminals). A
directory is removed only when the record is a worktree workspace, the directory still exists under
Paseo's worktrees root, and no active record uses it; then it goes the way archiving removes it
(`git worktree remove --force`, the directory, `git worktree prune`). A local checkout or folder is a
person's own: its record goes, the directory stays. The directory goes before the record, so a failed
removal keeps the record and nothing is left on disk without one. The workspace's archived chats
stay in the archive.

## An agent labels its chat

An agent puts its own chat under a sidebar label with the MCP tool `set_workspace_label`
(`{ name, assigned?, color?, workspaceId? }`, `packages/server/src/server/agent/tools/paseo-tools.ts`),
so a skill can file its work where the person looks for it: `/principal-gate` files its review
chat under Reviews. The tool goes through the label service the sidebar's menu uses, so the catalog
and the workspace change in one commit and every window shows the label. Without `workspaceId` it
labels the caller's workspace; a label the host lacks is created with `color` (sky when omitted),
an existing one keeps its color, and `assigned: false` takes the label off.

## A session's shell changes are its own

What a session changed from a shell (a script, `sed`, `git commit`) was every commit on HEAD and
every uncommitted file changed after it started there, so two chats in one checkout counted each
other's work. Now a commit counts only when its time falls inside one of the session's own shell
calls, and an uncommitted file only when it changed then (`shellWindowsOf`, `shellEditsOf` in
`packages/server/src/groupon/session-changes.ts`): a call runs from the row before it in the
agent's timeline, when the agent issued it, to its end and 5 s more; a running call up to now.

## The Changes comparison survives a restart

A workspace's comparison (Session or Worktree, All, Committed, Uncommitted) lived only in the
window's memory, so every restart of Groupon Desk put each workspace back on the default. It is
now kept on the device per workspace, the 300 newest (`groupon-desk-diff-comparisons`,
`packages/app/src/git/working-diff-comparison/index.ts`), with the agent requests already taken, so
an agent's request applies once and a later pick of the person's stays across restarts.

## A shared checkout's pull request shows on the chats that worked on it

Paseo reads a pull request per checkout, so every chat on one checkout showed it, a Tempo chat
beside the chat that opened the PR included. The daemon answers which workspaces' loaded chats
worked on their checkout's branch (`groupon-desk.workspaces.worked`: an edit in it, or a commit, a
push or `gh pr create` from it; `packages/server/src/groupon/worked-workspaces.ts`), and a sidebar
row on a shared checkout shows the pull request only when its chat did, or on all of them while
none has (`packages/app/src/groupon/worked-workspaces.ts`). A worktree's pull request stays its own.

A moved chat's workspace takes the chat's title once the move is done, when the chat is alone in
it: the workspace is made when the move is asked, inside the turn, and a hook's title applied at
that turn's end went to the workspace the chat left (`titleGrouponWorkspaceAfterChat`).

## The pull request pane's checks and activity share its height

The pull request pane scrolled the header, the checks and the activity as one column, so a long
activity pushed the checks out of view and a folded activity left its header in the middle of the
pane. The header now stays at the top and the checks and the activity are two blocks, each
scrolling on its own (`packages/app/src/groupon/pr-pane-split.tsx`, wired in
`git/pull-request-panel/pane.tsx`): a folded activity sits at the pane's foot under checks that
take the rest, and with both open Paseo's `ResizeHandle` between them sets the checks' height.
Until the handle is dragged the checks are as tall as their content, at most half the pane; the
dragged share is kept on the device (`groupon-desk-pr-pane-split`), each block keeping a tenth.
The checks list itself no longer scrolls inside a fixed 268 px (`checks-section.tsx`): it fills its
block, so a taller block shows more checks. Each block scrolls only its body, with its scroll bar,
under a header that stays (`Section`'s `scrollBody` in `section-kit.tsx`); GitLab's own checks keep
a scroll of the block.

An image in a comment is inline wherever it sits in a paragraph with other content, inside bold or
a link too (`patches/react-native-enriched-markdown+*.patch`, `markInlineImages` in the library's
web renderer; test `groupon/markdown-inline-images.test.ts`). The library made inline only an
image that was a paragraph's own child, so CodeRabbit's 14 px counters in
`<summary><strong>Pre-merge checks: <img ...>` and linked badges beside text drew as 320 px blocks;
a picture alone in its paragraph, linked or not, stays a block.

The activity fetches the newest 100 reviews, comments and review threads of a pull request, not
the oldest (`last: 100` in `packages/server/src/services/github-service.ts`): on a pull request
with more than 100 reviews Paseo's `first: 100` cut off every recent verdict, so the reviewer rows
showed a long-gone "changes requested" and a later approval never appeared.

## A chat goes on by itself after a change of its own settings

The agents' door changes a session's model and effort (`desk_chat_settings`) for the next turn, so
a skill that wants another model for its task had no turn to run it in until the person wrote.
`groupon-desk.chats.followUp` (`{ agentId, text }`, `packages/server/src/groupon/chat-follow-up.ts`)
sends a message once the chat's turn ends, at once when none runs, which starts the next turn on
the new settings; it answers `continueWith: true`, or false while an earlier follow-up of the same
chat still waits, so a second ask never doubles it.

## A session's diff leaves out the branch switches and merges it made

A session that switched its worktree to a pull request's branch and merged staging into it showed
staging's 523 commits as its own: its diff started from HEAD when it first touched the repository,
on the branch it left. Its base is now HEAD after the last branch switch since then, with what the
newest merge on HEAD's first-parent line brought in taken as given: `git merge-tree` of that base
with the merged-in side, recorded as a commit object with a fixed author and date, so the diff from
it shows the session's commits, edits and conflict resolutions and none of upstream's
(`packages/server/src/groupon/session-base.ts`). When the branch before the session conflicts with
upstream, the base is the merge commit itself. A merge still in progress (`MERGE_HEAD`, the agent
resolving conflicts) counts as the newest merge before its commit exists: every file `git merge`
wrote fell inside the session's shell call and read as its own, 17,923 files in one chat. With no
merge commit to fall back to, a conflicted merge keeps `git merge-tree`'s tree with its conflict
markers as the base, so the diff shows how the session resolved them (67 files in that chat).

## An MCP call reads as a name, not an id

Paseo names only its own MCP tools; any other MCP call showed in the chat as its raw id
(`mcp__groupon-desk__desk_start`) with no summary. `packages/protocol/src/groupon-mcp-tool-display.ts`,
asked by `buildToolCallDisplayModel` after Paseo's catalog, splits the name on the double
underscore (the second part is the server, which may hold single underscores, the rest the tool).
The row's title is, in this order: the Groupon Desk door's own short label (server `groupon-desk`,
a table in the shape of Paseo's catalog: Start task, Read session, Move chat, Chat settings), the
title the tool's server gives it, else the tool's name in words (`getJiraIssue` reads "Get jira
issue"). The door's own titles ("Change a session's model, effort or permission mode") are
sentences, too long for a row. The summary is the call's main argument: a field that names what
the call acts on (a session, a path, a project, a query, a key, a title, a name, a URL), else the
first short string, clipped like Paseo's summaries, never a field whose name says token, secret,
password or key of an API; with no such string the summary is the server's name. A failed call
keeps its error text.

Claude Code reads every server's titles but hands none of them on: a tool call carries only its
name, and the SDK's `mcpServerStatus()` gives each server's tools by name only. So the daemon reads
them itself (`packages/server/src/groupon/mcp-tool-titles.ts`), and nothing waits for it. After a
turn of a Claude process ends, the agent hands that process's `mcpServerStatus()` to the reader
once, off the result's handling and never while a turn runs, without awaiting the answer; a status
that never answers holds up no turn. Each connected server the daemon can open (stdio, HTTP, SSE;
never `paseo`, nor a claude.ai connector, which only Claude Code reaches) is connected to, its
`tools/list` read (a tool's `title`, else its `annotations.title`), and closed again, one server at
a time behind the agent. The status leaves a stdio server's env out, so the env is the one the
daemon gave the agent (the door's), else the one Claude Code reads: the folder's entry in
`~/.claude.json`, the folder's `.mcp.json`, the user's scope, read only when the server is read.
What was read is kept in `$PASEO_HOME/groupon/mcp-tool-titles.json` by server, with a fingerprint of
its command and arguments or URL (never its env or headers), when it was read and every tool it
listed. Tools rarely change: a server is read again when its fingerprint changes, when its status
lists a tool the last read did not, or after a week, and every server seen since the daemon started
is read again on that beat; a server that could not be read is left alone for an hour. The window
reads the titles with the plugin RPC `groupon-desk.mcp.tool-titles`, which answers from the file at
once, once per host every 5 minutes and only while an MCP row is on screen
(`packages/app/src/groupon/mcp-tool-titles.ts`). Until a server has been read, or from a host that
predates the RPC, its rows read as before: the name in words.

## The archive warning counts what is not committed yet

Archiving a worktree whose branch was fully pushed warned "Uncommitted changes (1971 added lines,
75 deleted lines)": upstream takes the flag from `git status` and the numbers from the branch's diff
against its base, so one stray untracked file showed the whole branch as uncommitted. When the
worktree is dirty, the warning asks its daemon for `git diff HEAD` plus untracked lines
(`groupon-desk.checkout.uncommitted-stat`, `packages/server/src/groupon/uncommitted-stat.ts`,
`packages/app/src/groupon/uncommitted-stat.ts`); a daemon that predates the read leaves the numbers
out. The stray file was the setup's own `.groupon/setup-state.json`, which the hand now keeps out of
git in every repository (engineering-development).

## The file viewer ends with a blame bar

A source file's view, read-only or editing, ends with a bar like VS Code's: who last changed the
line under the cursor and when, the commit's title and its change request (`#545`, read from a
squash's or a merge's subject), and on the right the file's authors. On a desktop each side opens a
card on hover: the commit's message, date, files and lines with Show commit, the change request's
page and Copy SHA; the authors' share of the file's lines. On a phone the same cards open as sheets
on a tap. A read-only view has no cursor, so it shows the file's last commit. The daemon runs
`git blame --porcelain` on the file on disk (`groupon-desk.git.blame`, `{ workspaceId, path }`, the
path inside the workspace only, `packages/server/src/groupon/file-blame.ts`); the card's body and
counts come from `groupon-desk.git.details` while it is open. A file outside git, outside the
workspace, or on a daemon that predates the read shows no bar
(`packages/app/src/groupon/file-blame-bar.tsx`).

## The desktop retries its startup sign-in

When the first read of this Mac's sign-in returns nothing (the network is still starting,
renewal failed, or the CLI's refresh lock was busy), the desktop gate retries every three
seconds until it restores a session or the person signs in. Reads never overlap. The web
and phone gates do not run this recovery. A closed gate cancels recovery, a late response
cannot replace a manual sign-in or a different Core, and recovery stops on the first sign-in,
so a later explicit sign-out stays signed out. The regression tests are in
`packages/app/src/groupon/session.test.ts`; the retry lifecycle lives in `startup-sign-in.ts`.

## Desktop device sign-in opens the browser

After the person starts device sign-in in the desktop window, the returned code is shown and
its verification link opens once in the system browser through the desktop opener. The manual
button remains available if opening fails or the browser tab is closed. Opening failure does
not stop approval polling. Browser and phone device sign-in still require the link's tap,
because Safari blocks scripted pop-ups. A cancelled flow opens no browser.

Under the button the card names the whole link without its scheme
(`sso.livingsocial.com/device?code=…`), selectable, for a person who approves on another device.
The page refuses a visit without the code ("Missing code. Copy the full link from your tool."), so
the line never names the bare page (`device-sign-in-model.ts`, `openLinkLine`).

## Retained chat rows discard obsolete heights

A history message replaced under the same id discards its measured height even when it is
outside the mounted range. The virtualizer uses a fresh estimate until the row mounts again.
Ids dropped from the loaded history lose their old sizes too, so a later fetch cannot restore
an obsolete measurement. Unchanged rows keep their measured estimates and the reading anchor
continues to handle scroll corrections. The browser regression covers both replacement in
place and removal followed by restoration under the same id.

## Existing checkouts keep their repository identity across Macs

The Repository field joins an older daemon's project without a remote key to the hub's
repository only when its checkout path and Mac both match. The chosen repository then keeps
its per-Mac project ids, so switching to another Mac uses that Mac's existing checkout or
opens the checkout already reported by the hub. Equal folder names alone never join projects;
conflicting reports and explicit repository subdirectories stay separate.

When a reported checkout cannot be opened, New workspace now offers "Choose existing folder
on <Mac>" beside the error. This uses the existing folder browser and repository checks;
it does not clone or accept a different repository. The notice is separate from the selection
hook so its failed-opening action can be tested in a real browser. The integration regression
also covers a plain folder on the source Mac, an unregistered checkout on the destination,
project registration and selecting the destination's Git project for a worktree.

## The sidebar shows one heading per repository

The sidebar uses the Repository field's verified identity to join duplicate project headings.
Multiple checkouts on the same Mac and a hub-identified legacy folder on another Mac remain
registered under their original project ids. Every workspace keeps its server and workspace
id and its own checkout path and kind. Only the sidebar section key changes to the repository
key; its Git checkout supplies the heading and icon ahead of a legacy non-Git folder.
Different remotes, unnamed folders and explicit repository subdirectories remain separate.
Mac load samples do not invalidate the identity selector used for this grouping.

Shared hub reads live in `repository-entries.ts`, without a dependency on rendered picker
components. The sidebar's React integration test uses the app's query provider, renders one
section for two same-Mac checkouts with all their rows, and verifies that a later chat status
change still re-renders only that chat row.

The manual order applies to the joined heading (ENC-15237, owner 2026-12-11: "I cannot change the
order independently of the computers"). Paseo orders each daemon project before the headings join,
so a heading was each computer's rows one after the other, and a drag moved a row only among its
own computer's. A drag stores the heading's order under the heading's key, and
`orderSidebarRepositories` (`groupon/sidebar-repositories-model.ts`, called by
`hooks/use-sidebar-workspaces-list.ts`) applies it to the joined rows and the project order to the
headings. A workspace the order does not name yet is put first, as in Paseo.

## The sidebar's order is the same in every window

The headings' order, each heading's order of its workspaces and the sort (Manual, Created, Last
prompt) are the person's, not the device's: every window, on any Mac or the phone, keeps them in
step through Core's per-person preferences, one value under `groupon_desk.sidebar_order`
(`GET /user/preferences`, `PUT /user/preferences/:key`, Core's `user` service, which only the
person reads and writes). Per entry the newer stamp wins (`groupon/sidebar-order-sync-model.ts`);
a drag or a sort picked stamps the window's entry and sends it a second later, and a failed send
is tried again after the back-off (`groupon/sidebar-order-sync.ts`, mounted behind the gate).
A window reads the value when the person signs in and when the window comes back to the foreground
or gets the focus, at most every 5 s; no timer reads Core, so a window left open beside another
takes the other's order when the person returns to it.

A device's first sync offers the orders it held before, stamped older than any edit, where Core
has none, and the sort only when the person picked one (Created is Paseo's default). Another person
signing in on the device starts with no stamps and never sends what the device held. The value
keeps the 100 most recently set headings and 150 workspaces each; the tail a bound cuts is the
workspaces gone longest. Pinned chats keep Paseo's order on each device: a pin lives on the
workspace's daemon.

## Closing a chat's tab asks first, and Cmd+Shift+T brings it back

Closing a root chat's tab archives the chat, which left its workspace in the sidebar with the chat's
title: an empty row that read as the chat still there. Now the window asks first in a dialog of its
own (`packages/app/src/groupon/close-chat-dialog.tsx`, Return to go on, Esc to stay; `confirmDialog`
is the system's alert on a Mac), naming what goes. With the workspace's last chat, when no terminal
tab holds it either, the workspace goes too (`packages/app/src/groupon/close-chat-flow.ts`). A
subagent's tab still closes without a word.

Cmd+Shift+T brings back the chat closed last, restoring its workspace first when that went along
(`packages/app/src/groupon/use-reopen-closed-chat.ts`). A worktree Desk removed comes back from its
branch, without what was not committed. The list lives in the window's memory, so a closed window
forgets it; History still has every chat. New terminal, upstream's Cmd+Shift+T, moved to Cmd+Shift+Y.

## An archived workspace stays archived when its request runs long

The daemon answers `archive_workspace_request` only after the worktree is off the disk, while the
record is archived and the window told within seconds. Measured 2026-11-06: 204 s for a
`groupon-monorepo` worktree whose record was archived after 25 s. The window gave up at the default
60 s and restored its row. The daemon sends its `remove` once, and that `remove` is already behind
the window's cursor, so the row stayed, through reloads too, until the daemon restarted.

The request now waits 10 minutes (`packages/client/src/daemon-client.ts`). A failed request restores
the row only while the archive is still pending (`packages/app/src/workspace/workspace-archive.ts`):
the `remove` clears pending, and after it the archive counts as done.

## Desk reliability and organization, 2026-11-05

- Mounted history rows keep their measured DOM size when equivalent history objects are refreshed.
  Only offscreen replacements receive an estimated height. The browser regression reproduces React
  error 185 before this fix and verifies that measurements settle afterward.
- Settings > Sidebar > Project sections stores named headings, their order and project assignments
  locally. Deleting a heading keeps every project and workspace. The project view and keyboard
  workspace navigation use the same section order.
- Plugin popovers have an explicit viewport-bounded width, so full account emails and separate
  wrapping usage lines remain readable.
- Schedules (Cron) uses the Groupon plugin's registered cron identities to group equal portable
  home-folder templates. Different instructions, permissions, cadence or targets stay separate.
  Its computer selector uses the CLI's shared placement and requires all old copies to acknowledge
  pause before activation on another Mac. Existing-chat schedules retain their own computer.

Shared cron edits update every copy while preserving each Mac's own folder (its home, or its
checkout of the cron's repository).

A cron may work in a repository (owner, 2026-11-11; `groupon cron new | edit --repository`): its
schedule targets the Mac's checkout with Paseo's own `isolation: "worktree"` and `archiveOnFinish:
false`, so each run gets a fresh worktree of the repository's default branch, registered under its
project and kept after the run. The fork adds `worktreeBranchPrefix` to a new-agent schedule's
config (protocol `schedule/types.ts`, `rpc-schemas.ts`; server `schedule/service.ts`,
`bootstrap.ts`): such a run's branch is `<prefix>/<YYYY-MM-DD>` (UTC, `-2` and on when taken), kept
after the first message instead of renamed from the prompt. Schedules (Cron) shows where each shared
cron works and offers a Repository picker (`groupon.cron-repositories`, `groupon.cron-repository`)
and, for a repository cron, only the computers holding a checkout of it. Deleting a shared
row pauses all copies and removes their registered definitions through the CLI, which retains logs
and writes the vault deletion tombstones. Failed operations remain visible as errors and refresh
the list, rather than silently leaving the old row in the cache.

## One relay frame is Groupon Desk's 8 MiB, not upstream's 32 MiB

Core's relay and the relay door in the groupon CLI accept frames of 8 MiB
(`PASEO_RELAY_MAX_FRAME_BYTES` in `groupon2/engineering-development`), while the fork still sized
against upstream Paseo's 32 MiB relay. A highlighted diff of up to about 23 MiB passed the
daemon's cap, closed its relay socket with 1009, and the window asked for it again at once, so a
work window on a fleet server reconnected every few seconds (ENC-12144, measured on pjakl-dev on
9 and 10 November 2026). Design: `_documentation/design/groupon-desk-relay-frame-limit-design.md`
in `groupon2/engineering-development`.

- `MAX_RELAY_WEBSOCKET_MESSAGE_BYTES` is 8 MiB (`packages/protocol/src/websocket-message-limit.ts`),
  so upstream's structured-diff cap becomes 5,240,552 B and the window refuses an outbound frame
  over the ceiling without closing its transport. A test in `checkout-git.test.ts` pins the figure;
  an upstream merge that resets the constant fails it.
- A file whose highlighted diff would cross the cap is a `too_large` placeholder and the files
  around it still show (`appendStructuredFile`, `packages/server/src/utils/checkout-git.ts`).
- The daemon never sends a relay or hub socket a JSON message over one frame
  (`packages/server/src/server/websocket/relay-frame-ceiling.ts`, called from
  `prepareJsonDelivery`): it logs `relay_outbound_frame_too_large` with the type, bytes, cwd and
  ids, and fails the message's request with `rpc_error`, code `relay_frame_too_large`, through
  `SessionDelivery.protocolFailure`; a message that answers no request closes that relay socket with
  1009 instead, so the window refetches.
- The reconnect back-off (1.5 s doubling to 30 s) starts over only after a connection stayed up
  30 s, not on every hello (`STABLE_CONNECTION_MS`, `packages/client/src/daemon-client.ts`), so a
  server that drops each connection at once is retried ever more slowly. The window cannot see the 1009: Core closes a daemon's clients with 1012 whatever ended its data
  socket.
- The too-large diff state reads "This workspace's changes are too large to show here. Open them on
  the machine, or narrow the comparison." (the owner's words, English only).

## The window backs off Core instead of asking again at once

On 2026-11-10 from 21:25:47 to about 21:48 UTC production Core answered every request with 429
"Rate exceeded" (all 240 request slots held, many by long-lived streams), and Groupon Desk's
clients asked again without waiting: about 100 requests a second of 429s, token refreshes first
(2,250 in 20 minutes; Cloud Run logs). Every Core call the window makes now waits by one helper,
`packages/app/src/groupon/core-backoff.ts`, with the numbers the `groupon` CLI's daemon uses:
attempt n waits `random() * min(60 s, 1 s * 2^n)`, at least a `Retry-After`, at most 300 s;
408, 429, 502, 503, 504 and an unreachable Core are retried, any other 4xx fails at once.

- Token refresh (`session.ts`): one in flight per window, and a 401 that arrives after it finished
  takes its token. A refresh Core could not serve keeps the current token while it is good and is
  not tried again before its back-off; a 429 no longer deletes the web build's session (it was read
  as a refusal, being under 500). A Mac that hands back the token it already had counts as a failed
  refresh, so the window does not ask the main process, and through it Core, on every request.
- Every request (`grouponSend`): per endpoint (method and path without the query), a retryable
  failure makes the next call fail here, without a request, until its back-off passes; then one
  request alone tries it. Five screens polling the overview send 2 requests a minute between them.
- Polls: the hub resync (`createHubResync`, never under 30 s, nudges held), Your Macs, the load
  card, the shared sidebar and the Share screen (`startCorePoll`), the shared chat (its interval
  gated), presence and the overview queries (`coreQueryRetry`, `coreQueryRetryDelay`,
  `coreRefetchInterval`), the device sign-in poll (a 429 no longer ends the sign-in) and the startup
  sign-in recovery (never under 3 s).
- The relay stream (`core-relay.ts`): each stream URL waits its back-off before it asks Core again.
  Every end counts as a failure, and a stream that stayed up 30 s starts the count over first, so a
  rollover or a redeploy reopens within a jittered second and a Core that refuses every stream is
  asked up to a minute apart. A close Paseo asked for on an open stream counts for nothing. A Mac's
  session Core refused with 403 (no Mac of the person's holds it, or its seat is revoked) is not asked
  about again for five minutes, twice as long after each refusal in a row, up to an hour; its sockets
  end here meanwhile (`RefusedRelaySessions`, ENC-14779: this window asked for one such session
  every 30 to 120 s on 8 December 2026). A ticket Core mints for it, a new sign-in or a sign-out
  ends the hold.
- Coming back to the window (the app returns to the foreground) starts every stream's back-off over
  and opens a stream that was waiting one out (`wakeCoreRelays`, called from `_layout.tsx`). The
  failures a phone counts while it sleeps or has no network held its first stream up to a minute
  after the person unlocked it, under "not connected, reconnecting…", because Paseo's client already
  counts a waiting stream as connecting and does not open another. Refused sessions stay held.

## The directory stays live when its demand blinks during the first load

Every screen that shows a host's directory holds a demand on it (the sidebar, projects, the agent
route), and a React commit runs every effect cleanup before every setup: when the host list
changes, the demand drops to zero and returns in one commit. At zero the directory releases its
subscriptions (agents, workspaces, `project.update`, script status); at the return it asked for a
refresh, but a refresh still loading stood in for it. That refresh had built the subscriptions
just released, so it either failed on the released snapshot or finished and marked the connection
satisfied, and nothing subscribed again until the connection changed. Measured on 2026-12-09: a
work window connected at 07:55 UTC never listed four workspaces the hand created at 08:32 to
08:38, and opening one showed "This workspace is not archived, but it is unavailable from the
host" until the daemon restarted at 09:24.

A release now counts (`packages/app/src/runtime/directory-sync/index.ts`,
`subscriptionReleases`): a demand refresh begun before a release does not mark the connection
satisfied, and when it settles with demand present it runs again (test: "stays live when demand
is released and re-acquired while the first refresh loads").

## A browser tab lives on the hand, and every window sees the same one

A workspace's Browser tab was an Electron webview inside one window with that window's profile
(`persist:paseo-browser`), so a second Mac or the phone's web build had no tab, no control and no
sign-in of it, and the agent's browser tools reached a window registered as host, so they failed
on a Mac whose window was closed. Since 2026-11-30 (the monorepo's
`_documentation/design/groupon-desk-browser-on-the-hand-design.md`, ENC-13734, ledger WW-110)
the browser is the daemon's, like a terminal; since 2026-12-01 (ENC-13897, the design's
amendment) the page of a tab on a Mac is a webview of the work window on that Mac, and only the
other windows see a stream of it:

- **The daemon** (`packages/server/src/browser/`): the tab registry at `<paseoHome>/browsers.json`
  (`daemon-browser-manager.ts`: a tab outlives a restart, its page opens again on first use; a
  listing never launches a browser; the cap of 24 tabs counts every workspace on the Mac, so a
  workspace's tabs close when it is archived or removed, and on start the stored tabs of workspaces
  archived or removed meanwhile close too, ENC-15260), the pages behind one runtime interface
  (`browser-runtime.ts`).
  On a Mac the runtime is the work window (`window-browser-runtime.ts`): the owner's window on this
  Mac registers as the page host (`browser.page_host.register.request`, answered by
  `browser-page-host-controller.ts` with an owned subscription), the daemon asks it to open, drive
  and close a page (`browser.page.command.request`: open, goto, back, forward, reload, title,
  evaluate, a protocol command, set_viewport, close), the window answers
  (`browser.page.command.response`) and reports what the page does (`browser.page.event`: navigated,
  domcontentloaded, load, close, crash, console, a protocol event, resized). The installed app's
  window is preferred over a development one; when the window leaves, every tab says "The work
  window closed; the tab opens again once a window on this Mac is back" and reopens in the next
  window; with no window the capability (`server_info.capabilities.browser`) says to open the work
  window. A window-hosted page lays itself out (the pane in responsive mode, the preset when fixed)
  and reports its size; the daemon never emulates device metrics or a user agent on it. On Linux the
  runtime is one headless Chromium through `playwright-core` (`playwright-runtime.ts`: Google Chrome
  when installed, else Playwright's Chromium under `PLAYWRIGHT_BROWSERS_PATH` or
  `<paseoHome>/browsers`, installed on first use) with one persistent profile at
  `<paseoHome>/browser-profile`. Either way each tab streams as JPEG frames from CDP's screencast to
  the windows that are not its host, one screencast per page shared by its viewers; remote input
  arrives as `browser.input` and becomes CDP trusted input (`input-mapping.ts`). The agent's
  seventeen browser commands run in-process: the Electron engine copied to `automation/` (its origin
  commit in each file's first line) over the page (`playwright-tab-contents.ts`), registered in
  `BrowserToolsBroker` as a resident host (`daemon-browser-host.ts`).
  `browser-session-controller.ts` answers a connection's `browser.*` requests, keeps its stream slots
  and paces frames by the viewer's acknowledgements (one frame in flight per viewer, the newest kept,
  1 s timeout, a socket over 4 MiB unsent waits). Owner only: a session without `daemon.manage`
  gets "Browser tabs are only available to this Mac's owner", because the pages carry the person's
  sign-ins, and may not host pages either. `PASEO_BROWSER_TOOLS_ENABLED` overrides
  `daemon.browserTools.enabled`, so the hand switches the agent's tools on. `server_info` carries
  `features.daemonBrowser`, `features.browserPageHost` and `capabilities.browser`.
- **The contract** (`packages/protocol`): `browser.list_tabs`, `browser.tabs.subscribe` answered by
  `browser.tabs.changed`, `browser.create_tab`, `browser.close_tab`, `browser.navigate`,
  `browser.set_viewport`, `browser.stream.subscribe` (a slot, like a terminal's),
  `browser.stream.ack`, `browser.stream.ended`, `browser.input`; the frame is binary opcode `0x20`
  (`binary-frames/browser.ts`); a tab names its page's host (`pageHostClientId`). The page host:
  `browser.page_host.register`, `browser.page.command.request` and `.response`, `browser.page.event`.
  Every field is additive and optional on both sides.
- **The client** (`packages/client`): `observeBrowserTabs`, `listBrowserTabs`, `createBrowserTab`,
  `closeBrowserTab`, `navigateBrowserTab`, `setBrowserTabViewport`, `sendBrowserInput`,
  `ackBrowserFrame`, `observeBrowserStream` (`browser-stream-router.ts` routes frames by slot);
  `registerBrowserPageHost`, `sendBrowserPageCommandResponse`, `sendBrowserPageEvent`.
- **The window** (`packages/app`): the daemon's tabs are a replica query pushed by
  `browser.tabs.changed` (`screens/workspace/browsers/`), opened and closed in every window by
  `reconcileWorkspaceTabs` as terminals are; the one availability decision is
  `desktop/browser/availability.ts` (`features.daemonBrowser` and the `daemon.manage` permission).
  The pane (`desktop/browser/remote/`) serves web, Electron and native alike: a toolbar (back,
  forward, reload or stop, the URL field, the device size menu, Open in your own browser,
  "On <Mac>") driving the tab through the daemon, and a surface. A tab whose page this window hosts
  (`pageHostClientId` is this window's client id) shows the webview itself
  (`hosted-browser-surface.tsx`: presented into the pane while the tab is on screen, parked in the
  resident host otherwise, native input); any other tab shows the stream
  (`remote-browser-surface`: the picture letterboxed and never upscaled, pointer, wheel, key and
  paste input mapped to the page's CSS pixels, each frame acknowledged after it is drawn). On a
  phone the pane keeps to what Hermes has: no window listener for Cmd+L
  (`url-field-shortcut.ts`), no `AbortSignal.throwIfAborted` in the client's
  `observeBrowserStream` (`throwIfSignalAborted`), and frames encoded with `btoa`, not Node's
  `Buffer` (`picture-uri.ts`); each of the three had crashed the tab or left it blank. The page
  host (`desktop/browser/host/page-host.ts`) is mounted by `runtime/host-runtime.ts` for the daemon
  on this Mac alone (`groupon/browser-host-placement.ts`), in an Electron window of the owner, when
  the daemon says `features.browserPageHost`: it makes each page as a resident webview
  (`resident-webviews.ts`, the profile `persist:paseo-browser`), registers the guest with the main
  process itself and waits for the answer, opens the page's protocol through the main process
  (`packages/desktop/src/features/browser-cdp/ipc.ts`: attach, send, detach, the events as
  `browser-cdp`) and answers the daemon's commands. Electron 44 can fire `did-attach` before the
  webview's `getWebContentsId()` answers, so the guest's id is asked again until it does; before
  this, the webview's own registration threw, the main process never learned the guest and the
  tab failed with "Browser tab … is not registered in this window" (the owner's window,
  2026-12-03 21:18 CET). The other order happens too: the id answers before the guest's
  `did-attach`, and only at that `did-attach` does Electron's main process start loading the
  webview's `src`. So `open` answers once the webview holds its first document (a URL, no load
  in progress); answering earlier let the `src` load overtake the daemon's first `goto`, and the
  tab stayed on about:blank (the owner's window, 2026-12-04). A resident webview has a white
  background (`PAGE_CANVAS_BACKGROUND`): Electron's guest is transparent, so a page that paints no
  background of its own showed the dark window through it (App Store Connect, the owner's window,
  2026-12-09). A daemon without
  `features.daemonBrowser` keeps the old Electron webview path, tagged `COMPAT(daemonBrowser)`,
  planned out on 2027-06-01; a window on such a daemon still registers as its browser automation
  host.
- **Where an agent's tab opens** (`browser-tools/broker.ts`, `selectHostForNewTab`): a window
  registered as an automation host (the COMPAT path) keeps its tabs in its own webview pane with its
  own sign-ins, and the daemon's tabs are invisible to it. So `browser_new_tab` opens in the window
  that shows the agent's workspace, or showed it last (`session.ts` keeps the workspace of the agent
  its heartbeats last focused, so a person on the workspace's browser tab still counts); among
  several, the installed app's window comes before a development one (`hostKind` "desktop app
  (development)", `groupon/browser-host-kind.ts`), then the visible one, then the one used last.
  With no window showing it, the daemon's own browser takes the tab, else the window used last.
  `browser_list_tabs` asks every host, the daemon and each window, so the tabs the person opened in
  a window's pane are the agent's too; a host that does not answer hides none of the others' tabs.
  Measured on 2026-11-30: the hand ran the daemon's browser (a local bundle of this branch) under a
  work window pinned before it (`a3cffc63`), and the agent's tabs went to the headless browser,
  signed out and seen by nobody, while the person's own tabs in the window's pane were never
  listed.
