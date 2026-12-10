// Added for Groupon Desk (fork of Paseo, Apache-2.0): the English copy of the Groupon screens.
// Kept outside Paseo's i18n resources on purpose: those files churn upstream, and a key added only
// in English would fail their parity test. Every other language shows this English text.

export const GROUPON_ABOUT = {
  updatesWithDesk: "Updates arrive with Groupon Desk",
} as const;

export const GROUPON_GATE = {
  title: "Groupon Desk",
  signInIntro:
    "Sign in with your Groupon account to reach your Macs, their workspaces and your saved history.",
  /** Only a build that offers a choice of Core (`environmentChoiceOffered`) says so. */
  signInIntroChoice:
    "Sign in with your Groupon account. Your Macs, their workspaces and your saved history come from the Core you choose below.",
  badLocalUrl:
    "Type a Core address such as http://localhost:4100 (plain http only on this machine).",
  codeIntro: "Approve this code on Groupon's sign-in page:",
  openPage: "Open the sign-in page",
  /** Under the button, the whole sign-in link without the scheme (`device-sign-in-model.ts`). */
  openLinkAt: (address: string) => `or open ${address} in any browser`,
  copyCode: "Tap the code to copy it",
  codeCopied: "Code copied",
  signIn: "Sign in with Groupon",
  /** Under the button when this tab goes to the SSO gateway and back (`sso-redirect.ts`). */
  redirectLine: "Sign in opens Groupon's page and brings you back.",
  /** The device code, for when Groupon's page refuses this address. */
  codeInstead: "Sign in with a code instead",
  /** The phone's way in for an account Groupon made with a password (`password-sign-in-model.ts`). */
  passwordInstead: "Sign in with email and password",
  passwordIntro:
    "For an account Groupon gave you with a password. Employees use Sign in with Groupon.",
  emailPlaceholder: "Email",
  passwordPlaceholder: "Password",
  passwordSignIn: "Sign in",
  passwordBack: "Back to Sign in with Groupon",
  passwordTwoFactor:
    "This account asks for a second factor, which this form cannot take. Use Sign in with Groupon.",
  waiting: "Waiting for approval",
  denied: "The sign-in was denied.",
  expired: "The code expired before it was approved. Try again.",
  signedInAs: "Signed in as",
  vaultIntro:
    "Type your vault passphrase once. The key is made on this device and kept in its keychain; it opens what your Macs sealed on the hub. The passphrase never leaves this device.",
  vaultIntroWeb:
    "Type your vault passphrase once. The key is made in this browser and kept here, encrypted under a key that never leaves the browser and no script can read; it opens what your Macs sealed on the hub. The passphrase never leaves this device.",
  /** The vault step on a phone: one sentence, the rest behind "Why?". */
  vaultIntroShort: "Type your vault passphrase once; it never leaves this device.",
  why: "Why?",
  passphrasePlaceholder: "Vault passphrase",
  openVault: "Open the vault",
  deriving: "Making the key (600,000 rounds)",
  signOut: "Sign out",
} as const;

const VAULT_KEPT_WHERE = {
  electron: "kept in this window",
  web: "kept in this browser, encrypted",
  native: "kept in its keychain",
} as const;

export const GROUPON_SETTINGS = {
  section: "Groupon",
  account: "Groupon account",
  signedInAs: "Signed in as",
  core: "Core",
  vault: "Vault key",
  vaultKept: "Kept in this device's keychain; type the passphrase again only after signing out.",
  vaultKeptWeb:
    "Kept in this browser, encrypted under a key that never leaves the browser (IndexedDB, no script can read it); type the passphrase again only after signing out or clearing this site's data.",
  vaultKeptWindow: "Kept in this window, read from this Mac's keychain when the window opens.",
  vaultMeasured: (
    ms: number,
    iterations: number,
    engine: string,
    runtime: "electron" | "web" | "native",
  ) =>
    `Made on this device in ${ms.toLocaleString("en-US")} ms (PBKDF2-SHA256, ${iterations.toLocaleString("en-US")} rounds, ${engine}); ${VAULT_KEPT_WHERE[runtime]}.`,
  signOut: "Sign out of Groupon",
  signOutThisWindow:
    "Signs out this window only. Groupon Desk and the groupon command line on this Mac stay signed in, and the window signs in with them again the next time it opens.",
  fromThisMac: "Through Groupon Desk on this Mac, the sign-in the groupon command line shares",
} as const;

export const GROUPON_MACHINES = {
  direct: "This Mac: direct to its daemon, the relay as fallback, at",
  title: "Your Macs on the hub",
  refresh: "Refresh",
  refreshing: "Refreshing",
  empty: "No Mac of yours is on the hub yet. Run groupon desk serve on a Mac to add it.",
  added: "Added as a host, through Core's relay",
  noOffer: "Its hand has not offered a connection yet",
  sealedElsewhere: "Its offer does not open with this vault",
  failed: "Could not add it",
  relayConnected: "reachable through the relay",
  relayNotConnected: "on the relay, not connected",
  noRelay: "not on the relay",
  relayAt: (endpoint: string) => `at ${endpoint}`,
  lastSeen: (when: string) => `last seen ${when}`,
} as const;

export const GROUPON_YOUR_MACS = {
  title: "Your Macs",
  noneConnected: "No Mac of yours is connected",
  loading: "Looking for your Macs",
  notInstalledTitle: "No Groupon Desk is connected yet",
  notInstalled:
    "You probably have no Groupon Desk installed and connected yet. Install it on your Mac, sign in with the same Groupon account, and the Mac appears here.",
  download: "Download Groupon Desk for Mac",
  noneServing:
    "Your Macs are signed in but none is serving: press Work window in Groupon Desk on one of them, or run groupon desk serve install there.",
  noHand:
    "Groupon Desk on this Mac is signed in but its work hand is not running: press Work window in Groupon Desk there.",
  noHandCommand: "Or run groupon desk serve install in a terminal on that Mac.",
  otherVault:
    "Groupon Desk on this Mac keeps a different vault: open the vault here with the passphrase that Mac uses.",
  failed: (message: string) => `Could not connect to it: ${message}`,
  connected: "Connected",
  connecting: "Connecting",
  notRunning: "Work hand not running",
  primary: "Primary",
  lastSeen: (ago: string) => `seen ${ago}`,
  refresh: "Refresh",
  refreshing: "Refreshing",
  loadFailed: (message: string) => `Could not read your Macs from the hub: ${message}`,
  autoRefresh: "Checked again every 15 seconds.",
  updated: (time: string) => `updated ${time}`,
  settings: "Settings",
} as const;

export const GROUPON_HELP = {
  reportProblem: "Report a problem",
} as const;

/**
 * The green label after the name of the computer the window runs on, in every list of Macs (New
 * workspace's picker and its "On <Mac>" button, Add project, Your Macs, Start a ticket): set apart
 * from the grey caption under the name (owner, 2026-10-21).
 */
export const GROUPON_THIS_COMPUTER = "This computer";

export const GROUPON_MAC_PICKER = {
  title: "Run on",
  label: "Mac",
  tooltip: "The Mac this workspace and its agent run on",
  on: (mac: string) => `On ${mac}`,
  connecting: "connecting",
  noHand: "hand not running",
  otherVault: "different vault",
  failed: "could not connect",
  storedHost: "stored host",
  slow: "slow to answer",
  unknownMac: "a Mac",
} as const;

/** Every chooser of the Mac a project is added to: Add project, From GitHub, their host step. */
export const GROUPON_ADD_TO_MAC = {
  title: "Add project on which Mac?",
  githubTitle: "Clone on which Mac?",
  searchPlaceholder: "Search your Macs...",
  thisMac: "This Mac",
  noHandHere:
    "The hand on this Mac is not running. Press Work window in Groupon Desk, or run groupon desk serve install.",
  noHandCommand: "groupon desk serve install",
  noHandCommandLabel: "The command that starts the hand on this Mac",
  githubHint:
    "A repository clones on the Mac you choose; a Mac that already has it shows the path.",
  noMac: "No Mac of yours is on the hub yet",
  hasItAt: (mac: string, path: string) => `${mac} already has it at ${path}`,
} as const;

/** New workspace's Repository field: a project is a repository, the same one on every Mac. */
export const GROUPON_REPOSITORY_PICKER = {
  label: "Repository",
  title: "Repository",
  tooltip: "The repository to work in, the same on every Mac that has it",
  searchPlaceholder: "Search repositories",
  choose: "Choose a repository",
  empty: "No repository on your Macs yet: add one with Add project, or clone one From GitHub.",
  noMatch: "No repository matches.",
  onNoMac: "on none of your Macs",
  holds: (path: string) => `has it at ${path}`,
  missing: "not on this Mac",
  missingCloneable: "not here yet: choose it to clone it",
  notOn: (repository: string, mac: string) => `${repository} is not on ${mac} yet.`,
  folderNotOn: (folder: string, mac: string) =>
    `${folder} is a folder on another Mac. Choose a repository on ${mac}.`,
  cloneOn: (mac: string) => `Clone it on ${mac}`,
  alreadyOn: (mac: string) => `It is already on ${mac}`,
  chooseExisting: (mac: string) => `Choose existing folder on ${mac}`,
  adding: (path: string, mac: string) => `Opening ${path} on ${mac}`,
  refused: "the Mac refused it",
  addFailed: (path: string, mac: string, reason: string) =>
    `${path} on ${mac} did not open as a project: ${reason}`,
} as const;

export const GROUPON_ENVIRONMENT_BADGE = {
  hint: (label: string) =>
    label === "LOCAL"
      ? "This window is signed in to a local Core."
      : "This window is signed in to staging's Core.",
  openProd: "Open PROD",
  openProdLabel: "Open this page on production, in a new tab",
} as const;

export const GROUPON_TRAIN_ARCHIVED = {
  title: "Archived by a release train",
  intro:
    "Before 2026-10-20 a workspace could be matched to the release train's pull request (head staging) and was archived when the train merged. Listed here per Mac: every archived workspace on a shared trunk (staging, production, main, the default branch), and every one whose pull request's head was a trunk. Restore brings one back; a removed worktree on a trunk is recreated from the trunk's current head, any other from its branch.",
  restore: "Restore",
  reading: "Reading the archived workspaces",
  none: "None archived by a release train.",
  notConnected: "This Mac is not connected.",
} as const;

export const GROUPON_HISTORY = {
  title: "History",
  intro:
    "Saved on the hub, so it reads while your Macs sleep. Every message was sealed on the Mac and is opened here with your vault key.",
  open: "Open history",
  openHint: "Every workspace and chat on the hub, readable while your Macs sleep",
  loading: "Opening your history",
  empty: "Nothing on the hub yet. Chats your Macs run through Groupon Desk appear here.",
  noChats: "No chat in this workspace yet",
  retry: "Try again",
  sealedElsewhere: "This message does not open with your vault key.",
  thinking: "Thinking",
  result: "Result",
  resultError: "Result (failed)",
  asked: (tool: string) => `Asked to run ${tool}`,
  allowed: "Allowed",
  allowedAlways: "Allowed for this chat",
  denied: "Denied",
  withdrawn: "Withdrawn",
  notAllowed: (what: string) => `Not allowed: ${what}`,
  messages: (count: number) => `${count} ${count === 1 ? "message" : "messages"}`,
  waitingForMac: "Waiting for a Mac",
  waitingForMacHint:
    "History loads by itself as soon as one of your Macs connects. A Mac connects while Groupon Desk runs on it.",
} as const;

export const GROUPON_GITHUB = {
  title: "From GitHub",
  description:
    "Your organisations, teams and repositories on GitHub and on Groupon's GitHub Enterprise, cloned with gh",
  downloadsTo: "Clones to",
  hostSwitch: "GitHub host",
  searchPlaceholder: "Filter by name",
  reading: "Reading your GitHub access on this Mac",
  readingRepositories: "Reading the organisation's repositories",
  notSignedIn: "gh on this Mac is not signed in to",
  runThis: "Run this in a terminal on the Mac, then read again:",
  signInLabel: "The command that signs gh in",
  noLogin:
    "The platform found no GitHub account for your email. Ask for access below, then refresh.",
  noOrganisation: "You are in no GitHub organisation the platform knows.",
  noOrganisationHere: "You are in no organisation here. Type a name to find one.",
  notMember: "You are not in it yet",
  findOther: "Type a name to find any other organisation on",
  otherOrganisation: "Not yours · the repositories you can see there",
  askForAccess: "Ask for access",
  refresh: "Read again",
  allTeams: "All your teams",
  allTeamsHint: "Every repository your teams here reach, once each",
  noTeam: "You are on no team here.",
  teamUnread: "GitHub did not answer for this team's repositories",
  ssoTeam: "Single sign-on blocks this team's repositories",
  ssoBlocked: (command: string) =>
    `Single sign-on blocks this organisation: run ${command} and authorise it`,
  ssoCommandLabel: "The command that asks for single sign-on on this Mac",
  unreadTeams: "GitHub did not answer for:",
  noRepository: "No repository here.",
  folderLabel: "Clone into",
  landsAt: "It lands at",
  download: "Clone and add",
  modeSwitch: "Clone a new copy, or use the one already on the Mac",
  modeClone: "Clone a new copy",
  modeExisting: "Already on the Mac",
  addsFrom: "Adds from",
  existingHint: (repository: string, mac: string) =>
    `Go into the folder that holds ${repository} on ${mac}, wherever it is, and add it as it is: nothing is downloaded.`,
  existingMatch: (repository: string) => `This folder is ${repository}.`,
  existingOther: (other: string, repository: string) =>
    `This folder is a checkout of ${other}, not ${repository}.`,
  existingNotCheckout: (repository: string) =>
    `This folder is not a git checkout. Go into the folder that holds ${repository}.`,
  existingUnnamed:
    "This checkout does not say which repository it holds (a worktree, or an include in its config); it is checked once added.",
  existingOlderMac: (mac: string) =>
    `Groupon Desk on ${mac} is too old to tell which repository a folder holds: update it there, or clone a new copy.`,
  addExisting: "Add this folder",
  addingExisting: (path: string) => `Adding ${path} as a project`,
  notAdded: (path: string) => `${path} could not be added.`,
  addedOther: (other: string, repository: string) =>
    `That folder holds ${other}, not ${repository}; it was added as a project of its own.`,
} as const;

/** The eye at the right edge of a passphrase field (`secret-input.tsx`). */
export const GROUPON_SECRET_INPUT = {
  show: "Show passphrase",
  hide: "Hide passphrase",
} as const;

export const GROUPON_COPY = {
  copy: "Copy",
  copied: "Copied",
} as const;

export const GROUPON_PHONE = {
  title: "Your phone",
  tileDescription: "Groupon Desk on your phone, through Groupon's server",
  body: "On your phone, open the address below (or scan the code with its camera) and sign in with the same Google account you use here. This Mac then appears among the hosts on the phone: the connection goes through Groupon's server, so there is nothing to pair and no key to copy.",
  addressLabel: "Groupon Desk on the web",
  qrLabel: "QR code of Groupon Desk's web address",
  qrUnavailable: "The code could not be drawn; type the address instead.",
  /** Under the QR code: keep the web app on the home screen until a native app exists. */
  guideTitle: "Keep it on your home screen",
  guideIosTitle: "iPhone",
  guideIosSteps: [
    "Open the address above in Safari.",
    "Tap the Share button.",
    "Tap Add to Home Screen, then Add.",
    "From then on, open Groupon Desk from its icon.",
  ],
  guideAndroid: "Android: open the address in Chrome, tap the menu, then tap Install app.",
} as const;

export const GROUPON_INSTALL = {
  /** The Settings section that keeps the guide reachable once the card was dismissed. */
  section: "Home screen",
  iosTitle: "Add Groupon Desk to your home screen",
  iosIntro: "Open it like an app, full screen, from your home screen:",
  /** Step 1 carries the Share icon beside it. */
  iosSteps: ["Tap Share", "Tap Add to Home Screen", "Tap Add"],
  installTitle: "Install Groupon Desk",
  installIntro: "Put Groupon Desk on your home screen and open it like an app, full screen.",
  install: "Install",
  notNow: "Not now",
  keepsSignedIn: "Installed, it keeps you signed in.",
} as const;

export const GROUPON_TICKET = {
  button: "Start a ticket",
  title: "Start a ticket",
  on: "On",
  intro:
    "The Dark Factory, without a terminal: the branch name and the readiness check, then a worktree on that branch and the agent with the flow's order.",
  ticketLabel: "Ticket",
  ticketPlaceholder: "ENC-1234 or the ticket's Jira link",
  repositoryLabel: "Repository",
  noRepository: "No git project on this Mac yet: add one first (From GitHub downloads it).",
  agentLabel: "Agent",
  noAgent: "No agent is ready on this Mac.",
  modelLabel: "Model",
  noModel: "This agent offers no model.",
  effortLabel: "Effort",
  start: "Start",
  didNotFinish: "The start did not finish.",
  openComment: "Open the readiness comment",
  stepNaming: "Naming the branch",
  stepGrading: "Grading the assignment",
  stepStarting: "Starting the agent",
  retry: "Retry",
  keepsRunning:
    "Closing this does not stop it: the hand finishes on that Mac and the readiness verdict lands on the ticket.",
  handLog: "~/.local/state/groupon/hand/serve.log",
} as const;

export const GROUPON_TICKET_BRANCH = {
  label: "Ticket",
  optional:
    "Optional: a Jira ticket names the branch; without one the workspace starts on your own branch and the ticket can come later in the chat.",
  placeholder: "ENC-1234 or the ticket's Jira link",
  naming: "Asking groupon ticket name for the branch",
  branch: "Branch",
  startTicket: "Start a ticket",
} as const;

export const GROUPON_PULL_REQUEST = {
  title: "This branch has no ticket",
  intro:
    "A pull request here follows the company standard: its branch is named for a Jira ticket and its title starts with the ticket's key. Give the ticket this work belongs to; the branch is renamed for it and the pull request opens with groupon ticket pr. Nothing opens without one.",
  branchLabel: "Branch",
  ticketLabel: "Ticket",
  ticketPlaceholder: "ENC-1234 or the ticket's Jira link",
  myTasks: "Your open tickets",
  loadingTasks: "Reading your open tickets...",
  noTasks: "No open ticket is assigned to you.",
  createInJira: "Create a ticket in Jira",
  createHint: "No ticket yet? Create it in Jira yourself, then paste its key here.",
  notAKey: "Type a Jira key (ENC-1234) or paste the ticket's link.",
  open: "Rename the branch and open the pull request",
  cancel: "Cancel",
  opened: "Pull request opened",
  alreadyOpen: "The pull request was already open; the branch is pushed",
  notOpened: "The pull request was not opened. Try Create PR again.",
  stillNoTicket: (branch: string) =>
    `${branch} still carries no ticket, so no pull request was opened.`,
} as const;

export const GROUPON_REPOSITORY = {
  openFile: "The file on GitHub",
  overridesPresent:
    "This Mac overrides some of these values in this checkout's .groupon/desk.toml; each is marked below.",
  overridden: "Overridden on this Mac:",
  lifecycleTitle: "Worktree lifecycle hooks",
  setup: "Setup",
  teardown: "Teardown",
  none: "None",
  notSet: "Not set in the file",
  scriptsTitle: "Scripts",
  noScripts: "The file names no run script.",
  defaultScript: "default",
  metadataTitle: "Metadata generation",
  branchNames: "Branch names",
  branchNamesStandard: "The company standard: groupon ticket name decides.",
  commitMessages: "Commit messages",
  pullRequests: "Pull requests",
  improveDefault:
    "Not set in the file: Improve this repository sends the window's default prompt ([prompts] improve_repository replaces it).",
  gitTitle: "Git",
  targetBranch: "Target branch",
  envRequired: "Variables a script needs (names only)",
  overrideTitle: "Override on this Mac",
  overrideHint:
    "Optional. The work window's own sections of .groupon/desk.toml in this checkout ([worktree], [scripts.<name>]): a change applies on this Mac only, is marked as an override above, and becomes the repository's default only through a pull request.",
} as const;

export const GROUPON_PREFERENCES = {
  /** Settings > General: the section of Groupon Desk's own switches. */
  section: "Groupon Desk",
  remindWorktreeScripts:
    "Remind me to set up worktree scripts for projects without a repository file",
  remindWorktreeScriptsHint:
    "Off by default. A repository's .groupon/desk.toml is everyone's setup; turn this on to see the reminder card for a project that has none.",
  showMyTasks: "Show My tasks on New workspace",
  showMyTasksHint: "Your Jira tasks under the composer, each with Take.",
  changesSessionDefault: "Changes show the session's edits",
  changesSessionDefaultHint:
    "Changes opens on what this chat's sessions changed, per repository, instead of all the branch's changes.",
  localInPlaceOnTrunk: "Keep Local in the checkout on a shared branch",
  localInPlaceOnTrunkHint:
    "Off by default: Local on staging, main or another shared branch becomes a worktree on a branch of its own. Turn this on to work in the checkout itself.",
} as const;

export const GROUPON_ENCORE = {
  title: "Encore",
  caption:
    "The Encore apps this repository's .groupon/desk.toml names, with their latest rollouts.",
  refresh: "Refresh",
  noRollout: "no rollout reported yet",
  openRollout: "Open on Encore Cloud",
  member: "You are a member",
  invited: "Invited: accept the invitation Encore Cloud emailed you",
  notMember: "You are not a member",
  requestWaiting: "Your request for access waits for a decision",
  decidedBy: "by",
  unknown: "Encore Cloud could not say whether you are a member",
  notHandedOut: "The platform does not hand out access to this app",
  askForAccess: "Ask for access",
  askUnknownHint:
    "Nobody could say whether you are already a member: this files a request for developer access, and the app's stakeholder decides.",
  askHint: "Files a request for developer access; the app's stakeholder decides.",
  filed:
    "Request filed: the app's stakeholder decides, then Encore Cloud emails you an invitation.",
  trainTitle: "Release train",
  noTrain: "No release train is open.",
  trainInto: "Open pull requests into",
  checks: {
    passing: "checks passing",
    failing: "checks failing",
    pending: "checks running",
    none: "no checks",
  },
  fileProblems: "Left out of the repository file:",
  environmentNote: "Read on",
} as const;

/** Sharing a workspace with a colleague (monorepo design section 13). */
export const GROUPON_SHARE = {
  menu: "Share…",
  title: "Share",
  intro:
    "A colleague you share this workspace with reads its chats on their own device. With write, they may also send the agent a prompt and allow or deny what it asks. The agent keeps running on your Mac, under your subscription. Every message is sealed: the hub cannot read it.",
  notOnHub:
    "This workspace is not on the hub yet. Your Mac adds every workspace to the hub within half a minute, and this page updates by itself once it has.",
  emailLabel: "Colleague's email",
  emailPlaceholder: "name@groupon.com",
  badEmail: "Type a whole email address.",
  read: "Read",
  write: "Read and write",
  share: "Share",
  sharing: "Sharing",
  shared: (email: string, role: string) =>
    `Shared with ${email} (${role}). Your Mac hands over the key as soon as its Groupon Desk runs.`,
  whoHasAccess: "Who has access",
  nobody: "Nobody else yet.",
  keyWaiting: "key not handed over yet",
  revoke: "Remove access",
  revoked: (email: string) =>
    `Access removed for ${email}. Their open view updates on its next refresh.`,
  sharedWith: (count: number) => `Shared with ${count} ${count === 1 ? "colleague" : "colleagues"}`,
  sharedWithMe: "Shared with me",
  sharedWithMeEmpty: "Nothing shared with you yet.",
  by: (name: string) => `by ${name}`,
  waitingForKey: "waiting for the owner's Mac",
  canWrite: "you may write",
  canRead: "read only",
  composerPlaceholder: "Write to the agent on the owner's Mac",
  send: "Send",
  sent: "Sent. It reaches the agent when the owner's Mac takes it.",
  allow: "Allow",
  deny: "Deny",
  answered: "Answer sent to the owner's Mac.",
  wrote: (name: string) => `${name} wrote`,
} as const;

export const GROUPON_PRESENCE = {
  shareChip: "Share",
  shareChipLabel: "Share this workspace with a colleague",
  rowLabel: (count: number) =>
    `${count} ${count === 1 ? "person" : "people"} in this session now. Open Share.`,
  you: "you",
  owner: "owner",
  canWrite: "may write",
  canRead: "reads",
  hand: (label: string, connected: boolean) =>
    `${label}, runs the agent${connected ? ", connected through Groupon" : ", not connected through Groupon right now"}`,
  section: "People in this session now",
  nobodyElse: "Only you right now.",
  person: (name: string, facts: string[]) => [name, ...facts].join(" · "),
} as const;

export const GROUPON_TASKS = {
  title: "My tasks",
  /** Beside the title while a fresh read runs behind the rows kept on this device. */
  updating: "Updating",
  caption:
    "From Jira, read by the platform for you. Every change to the filters or columns is kept as your default.",
  assigneeMine: "Current user",
  assigneeAnyone: "Anyone",
  type: "Type",
  status: "Status",
  anyTime: "Any time",
  lastDays: "Last {n} days",
  moreFilters: "More filters (JQL)",
  moreFiltersPlaceholder: "labels = cli ORDER BY priority DESC",
  clearFilters: "Clear filters",
  columns: "Columns",
  columnsTitle: "Columns",
  columnsSearch: "Search Jira's fields",
  columnsSearchClear: "Clear the search",
  restoreDefaults: "Restore defaults",
  take: "Take",
  previous: "Previous",
  next: "Next",
  loading: "Reading your tasks from Jira",
  noTasks: "No task matches these filters.",
  signedOut: "Sign in to see your Jira tasks: run groupon login on this Mac.",
  notSaved: "Your default could not be saved:",
  fieldsLoading: "Reading Jira's fields",
} as const;

/** The home page's Your access: the Encore apps and the GitHub organisations the person is in. */
export const GROUPON_ACCESS = {
  title: "Your access",
  readOn: "Read on",
  refresh: "Read again",
  notConnected: "No Mac is connected: Your access is read by the Groupon plugin on one of them.",
  encoreTitle: "Encore apps",
  encoreCaption: "Every Encore app the platform hands out, and where you stand on each.",
  encoreEmpty: "The platform hands out no Encore app.",
  encoreCount: (member: number, total: number) =>
    `You are a member of ${member} of ${total} ${total === 1 ? "app" : "apps"}.`,
  githubTitle: "GitHub",
  githubCaption: "The organisations and teams you are in, on github.com and on GitHub Enterprise.",
  notSignedIn: "Not signed in",
  signInHint: "gh on this Mac is not signed in here. Run this in a terminal, then read again:",
  signInLabel: "The command that signs gh in",
  signedInAs: "Signed in as",
  noOrganisation: "You are in no organisation here.",
  notMember: "not in it yet",
  membershipUnknown: "GitHub would not say",
  noTeam: "no team",
  otherOrganisations: (count: number) =>
    `${count.toLocaleString("en-US")} other ${count === 1 ? "organisation" : "organisations"} here, whose visible repositories you can clone (From GitHub).`,
  askWhere: "Where to ask for access:",
  askWhereLink: "the admin's GitHub onboarding page",
  enterprise: "GitHub Enterprise",
} as const;

/** The Standards page and its home tile: the engineering standards of the repository you work in. */
export const GROUPON_STANDARDS = {
  title: "Standards",
  tileDescription:
    "How to name a branch, title a pull request and run the flow, from the repository",
  intro:
    "The engineering standards of the repository you work in, read from the repository itself: how to name a branch, how to title and open a pull request, the flow.",
  project: "Repository",
  noProject: "Add a project first: the standards are read from a repository on one of your Macs.",
  readFrom: "Read from",
  pulledVersion: "pulled, version",
  sourceNote: "this repository's own files, where the standards are written",
  none: "This repository carries no engineering standards yet.",
  noneHint:
    "Pull the standards to read them here (groupon standards pull writes them into .standards/), or bring them in for good with groupon standards adopt, which prints the prompt to give your agent.",
  adoptLabel: "The command that brings the standards in",
  pull: "Pull the standards",
  pullAgain: "Pull again",
  pulling: "Pulling the standards",
  refresh: "Read again",
  documents: "Documents",
  allDocuments: (count: number) => `All ${count} documents`,
  fewerDocuments: "Only the open one",
  reading: "Reading the standards",
  since: "since",
  sectionTitle: "Engineering standards",
} as const;

/**
 * Improve this repository: one built-in prompt that tunes a repository so a newcomer, a person or
 * an agent, finds their way in it. A repository may replace it with its own text in
 * `.groupon/desk.toml`, `[prompts] improve_repository`.
 */
export const GROUPON_IMPROVE = {
  title: "Improve this repository",
  tileDescription: "Tune a repository so a newcomer and an agent are at home in it in five minutes",
  menuItem: "Improve this repository",
  intro:
    "An agent reads the repository, brings in the standards, sets up .groupon/desk.toml and a short Start here, then opens one pull request. It never merges.",
  repositoryLabel: "Repository",
  macLabel: "Mac",
  previewLabel: "What the agent will do",
  noRepository:
    "No repository on your Macs yet: add one with Add project, or clone one From GitHub.",
  chooseRepository: "Choose the repository to improve.",
  notOnAnyMac: (repository: string) =>
    `${repository} is on none of your Macs: clone it From GitHub first.`,
  noMacServing: (repository: string, macs: string) =>
    `No Mac that holds ${repository} is serving (${macs}): press Work window in Groupon Desk there, or run groupon desk serve install.`,
  noAgent: "No agent is ready on this Mac: set one up under Setup providers.",
  readingPrompt: "Reading the repository's own prompt",
  promptFromRepository:
    "The repository's own prompt, from .groupon/desk.toml ([prompts] improve_repository):",
  promptDefault: "The window's default prompt (the repository sets none in .groupon/desk.toml):",
  noAnswer: "the Groupon plugin on that Mac did not answer",
  promptUnread: (problem: string) =>
    `The repository's file could not be read (${problem}); the window's default prompt is used.`,
  where: (worktree: string, mac: string) =>
    `A new worktree, ${worktree}, on ${mac}, cut from the repository's default branch.`,
  agent: (agent: string, model: string) => `The agent: ${agent}, ${model}.`,
  showFullPrompt: "Show the whole prompt",
  hideFullPrompt: "Hide the whole prompt",
  start: "Start",
  starting: "Creating the worktree and starting the agent",
  createFailed: "The workspace was not created.",
  workspaceTitle: "Improve this repository",
  /** The default's steps, one line each, shown as the preview. */
  steps: [
    "Read the README, AGENTS.md or CLAUDE.md, the scripts and .groupon/desk.toml",
    "Bring in the engineering standards: groupon standards adopt, then groupon standards pull",
    "Add or fix .groupon/desk.toml: setup, run scripts, prompts, target branch, Encore apps",
    "One command to set up, one to run, one to validate, and a short Start here",
    "A short header on every source file that has none",
    "One pull request by the repository's own convention, with what it could not decide; never merged",
  ],
  defaultPrompt: [
    "Improve this repository so that a newcomer, a person or an agent, can work in it within their first five minutes. Work only in this worktree. Never merge anything and never push to the target branch.",
    "",
    "1. Read before you change anything: the README, AGENTS.md or CLAUDE.md, the package manifests and their scripts (package.json, Makefile, scripts/), the CI workflows, and .groupon/desk.toml if it exists. Note what a newcomer has to know and what is missing or wrong.",
    "2. Bring in the engineering standards. Run `groupon standards adopt` in this folder: off a terminal it prints the adoption prompt (`--out <file>` writes it to a file instead). Follow that prompt as written; the standards are copied whole and never edited in the copy. Then run `groupon standards pull` so the copy is current.",
    "3. Add or fix .groupon/desk.toml: [scripts] setup (what a fresh worktree needs: install, generated files), the run scripts as [scripts.run.<id>], [prompts] (create_pr, fix_errors, code_review, commit_messages, and improve_repository if this repository wants its own version of this prompt), [git] target_branch, and an [encore.apps.<id>] table for each Encore app the repository deploys. Name only commands that exist here. Never put a secret in the file, only the names of the variables a script needs.",
    '4. Make the first five minutes easy: one command to set up, one to run, one to validate, each named in the README and in AGENTS.md; a short "Start here" at the top of the README; AGENTS.md as the one entry point for agents, with CLAUDE.md only pointing at it.',
    "5. Write a short header at the top of every source file that has none: one line on what the file is for, then what it owns and what must not be broken, only where there is something to say.",
    "6. Run the validate command you named until it passes.",
    "7. Open one pull request following this repository's own convention (its branch name, title and template). Say what changed and list what you could not decide and why. Never merge it.",
    "",
    "A step that does not fit this repository is skipped and named in the pull request, never forced.",
  ].join("\n"),
} as const;

/** What put a user message into the chat (`message-origin-model.ts`): another agent, a schedule, a wake-up. */
export const GROUPON_ORIGIN = {
  anotherAgent: "another agent",
  fromAgent: (name: string) => `from ${name}`,
  schedule: (name: string | null) => (name ? `schedule ${name}` : "schedule"),
  agentBadge: "agent",
  scheduleBadge: "schedule",
  wakeupBadge: "wake-up",
  label: (header: string) => `Not written by you: ${header}`,
  wakeup: "wake-up fired",
  wakeupAt: (time: string) => `tick fired ${time}`,
  showPrompt: "Show the prompt",
  hidePrompt: "Hide the prompt",
} as const;

export const GROUPON_AUTHOR = {
  /** A message whose writer the window cannot name. */
  someone: "Someone",
  /** A colleague's message whose writer's name the window does not have. */
  colleague: "A colleague",
  /** A message from another agent whose workspace title the window does not have. */
  anotherAgent: "Another agent",
  chip: (name: string, device: string | null) => (device ? `${name} · ${device}` : name),
  chipLabel: (chip: string) => `Written by ${chip}`,
  agentChipLabel: (chip: string) => `Sent by another agent: ${chip}`,
  legendTitle: "In the chat",
  you: "you",
  colleagueLegend: "colleague",
  anotherAgentLegend: "another agent",
  agent: "this agent",
} as const;

/**
 * The sidebar's Connected computers, above the subscriptions' limits (owner, 2026-10-21): each
 * of the person's Macs, a green dot while its hand reports, and on expanding one its CPU and RAM.
 */
export const GROUPON_COMPUTERS = {
  heading: "Connected computers",
  /** The green label after this computer's name; WW-85's `GROUPON_THIS_COMPUTER` says the same. */
  thisComputer: "This computer",
  online: "online",
  offline: "offline",
  cpu: "CPU",
  memory: "RAM",
  cpuCores: (cores: number) => `CPU · ${cores} ${cores === 1 ? "core" : "cores"}`,
  memoryOf: (amount: string) => `RAM · ${amount}`,
  diskOf: (amount: string) => `Disk · ${amount}`,
  amountOf: (used: string, total: string) => `${used} / ${total}`,
  download: "Download",
  upload: "Upload",
  disk: "Disk",
  network: "Network, down and up",
  up: (uptime: string) => `up ${uptime}`,
  loadAverage: (averages: string) => `load ${averages}`,
  seen: (ago: string) => `Offline, last seen ${ago}`,
  /** Online through the window's connection, but no fresh reading: just started, or a hand older than the readings. */
  noLoad:
    "Online; no CPU and RAM reading yet: an older hand sends none (groupon update), and neither does one whose load sharing is off (Settings > What this Mac shares; on a Linux server ~/.config/groupon/sharing.json).",
  expand: (name: string) => `Show the load of ${name}`,
  collapse: (name: string) => `Hide the load of ${name}`,
  /** The heading folds the computers to one line, and unfolds them (owner, 2026-10-28). */
  foldPanel: "Fold the computers to one line",
  unfoldPanel: "Show the computers",
  /** The folded first line: "3 online", "2 online, 1 offline". */
  onlineCount: (online: number, offline: number) =>
    offline > 0 ? `${online} online, ${offline} offline` : `${online} online`,
} as const;

/**
 * A workspace whose computer is not connected (owner, 2026-10-29: "say the computer is not
 * connected to the server", not a host name and a folder path).
 */
export const GROUPON_COMPUTER_NOTICE = {
  title: (name: string) => `${name} is not connected`,
  /** The home page's line for a Mac the window cannot reach (`screens/open-project-screen.tsx`). */
  homeLine: (name: string) => `${name} is not connected, reconnecting…`,
  description: (name: string) =>
    `This workspace runs on ${name}, which is not connected to Groupon Desk right now: it may be asleep, offline, or Groupon Desk is not running on it. It reconnects by itself; to keep working now, start a new workspace on a connected computer.`,
} as const;

/** The sidebar's subscriptions, folded on their own (owner, 2026-10-29). */
export const GROUPON_USAGE_FOLD = {
  heading: "Subscriptions",
  fold: "Fold the subscriptions to one line",
  unfold: "Show every subscription",
} as const;

/** On a phone the sidebar footer's sections sit behind one icon (owner, 2026-12-08). */
export const GROUPON_PHONE_STATUS = {
  title: "Computers and usage",
} as const;

/** The sidebar's update row, above Connected computers (owner, 2026-10-29). */
export const GROUPON_DESK_UPDATE = {
  available: (what: string) => `Update available: ${what}`,
  action: "Download and update",
  starting: "Updating: Groupon Desk restarts when the new version is in place.",
} as const;

/** The tools a Mac's hand looks for (the hub's `missingTools`), and what the window says when one is not found. */
export type MissingTool = "gh" | "git" | "claude" | "codex";

export const GROUPON_MISSING_TOOLS = {
  label: (tool: MissingTool) => `${tool} missing`,
  /** One sentence per tool: what to run on that Mac. */
  fix: {
    gh: "Install it on that Mac: brew install gh, then gh auth login",
    git: "Install it on that Mac: xcode-select --install",
    claude:
      "Install it on that Mac: npm install -g @anthropic-ai/claude-code, then claude to sign in",
    codex: "Install it on that Mac: npm install -g @openai/codex",
  },
  /** With several tools missing, each sentence starts with its tool. */
  fixOf: (tool: MissingTool, sentence: string) => `${tool}: ${sentence}`,
} as const;

export const GROUPON_CHATS = {
  newChat: "New chat",
  noProject: "No project",
  moveToProject: "Move to project",
  moving: "Moving…",
  moveFailed: "The chat could not be moved",
  startFailed: "The chat could not be started",
  noHost: "No Mac is connected",
  slowFallback: (slowMac: string, openedMac: string) =>
    `${slowMac} is slow to answer, New chat opened on ${openedMac}`,
  slow: (mac: string) => `${mac} is slow to answer. Try again in a moment.`,
} as const;

export const GROUPON_CHAT_DISPLAY = {
  label: "Show in chat",
  options: {
    all: "All",
    live: "Live",
    output: "Output only",
  },
  hint: "All shows every tool call and thought; Live only what runs now and what failed; Output only the agent's messages. History keeps every row.",
  /** The warning sign beside Live in the composer's menu: Live keeps the failed tool calls while it is lit. */
  showFailed: "Show failed tool calls in Live",
  hideFailed: "Hide failed tool calls in Live",
  descriptions: "Title shell calls by what they do",
  descriptionsHint:
    "A shell call shows the description the agent wrote instead of the raw command, as Claude Code in VS Code does.",
} as const;

export const GROUPON_SESSION_CHANGES = {
  /** The Changes views' comparison of what the workspace's sessions changed. */
  label: "Session",
  description: "What this workspace's sessions changed",
  empty: "The session has not changed any files yet",
} as const;

/** The Changes views' two scopes and their three parts, in the comparison menu. */
export const GROUPON_CHANGES_SCOPES = {
  session: "Session",
  worktree: "Worktree",
  all: "All",
  committed: "Committed",
  uncommitted: "Uncommitted",
  none: "None",
  sessionAll: "Everything this workspace's sessions changed since they started, committed or not",
  sessionCommitted: "The sessions' own commits",
  sessionUncommitted: "What the sessions changed and have not committed yet",
  worktreeAll: "The branch against its base with what is not committed: what a pull request shows",
  worktreeUncommitted: "Changes in the worktree that are not committed yet",
} as const;

export const GROUPON_DIFF_VIEWER = {
  /** The button after a file's path in the diff viewer. */
  openFile: "Open the whole file",
  /** The diff tab's view mode, on the left of its toolbar: every changed file or the one picked in the panel. */
  viewMode: "View mode",
  allFiles: "All files",
  selectedFile: "Selected file",
  selectedFileOnly: "Selected file only",
} as const;

export const GROUPON_USAGE_LIMIT = {
  title: (limit: string) => `You've hit your ${limit} limit`,
  resetsIn: (left: string, at: string) => `Resets in ${left}, at ${at}.`,
  resetsAt: (at: string) => `Resets at ${at}.`,
  reset: (at: string) => `It reset at ${at}.`,
} as const;

export const GROUPON_MONITORS = {
  /** The pill above the composer that counts the agent's Monitor watches. */
  one: "monitor",
  many: "monitors",
  oneCommand: "command",
  manyCommands: "commands",
  panelTitle: "Running in the background",
  runningFor: (time: string) => `running for ${time}`,
  untilStopped: "until stopped",
  minutesLeft: (minutes: number) => `${minutes} min left`,
  secondsLeft: (seconds: number) => `${seconds} s left`,
  stop: (name: string) => `Stop ${name}`,
  stopTooltip: "Stop it",
  notRunning: "That is no longer running on its Mac.",
} as const;

export const GROUPON_STREAM_WIDTH = {
  /** The handles at the agent output's edges. */
  handleLabel: "Drag to widen the agent's output; double-click for the default width",
} as const;

export const GROUPON_REVIEW_CARD = {
  /** The card a review sent from the diff becomes in the chat. */
  title: "Code review",
  comments: (count: number) => (count === 1 ? "1 comment" : `${count} comments`),
  session: "Session",
  all: "All changes",
  uncommitted: "Uncommitted",
  committed: (baseRef: string | null) => (baseRef ? `Committed since ${baseRef}` : "Committed"),
  oldLine: "old",
  openHint: "Open the diff at this line",
  more: (count: number) => `Show ${count} more`,
  fewer: "Show fewer",
} as const;

export const GROUPON_SESSION_ID = {
  /** A session's menu in the sidebar. */
  copy: "Copy session ID",
  copied: "Session ID",
  copyFailed: "Could not copy the session ID",
} as const;

/** The chat's git timeline: an agent's commits and pushes as nodes on a rail. */
export const GROUPON_GIT_TIMELINE = {
  commit: "Commit",
  committing: (subject: string | null) => (subject ? `Committing: ${subject}` : "Committing…"),
  commitFailed: (problem: string | null) =>
    problem ? `Commit failed: ${problem}` : "Commit failed",
  files: (count: number) => (count === 1 ? "1 file" : `${count} files`),
  pushed: (target: string | null) => (target ? `Pushed to ${target}` : "Pushed"),
  pushing: (target: string | null) => (target ? `Pushing to ${target}…` : "Pushing…"),
  upToDate: (target: string | null) => (target ? `${target} is up to date` : "Nothing to push"),
  pushFailed: (problem: string | null) => (problem ? `Push failed: ${problem}` : "Push failed"),
  newBranch: "new branch",
  showCommand: "Show the command",
  hideCommand: "Hide the command",
  reading: "Reading from git…",
  unreadable: "Could not read this from git",
  noSha: "Git's output here does not name the commit",
  nothingPushed: "Git's output here does not list the pushed commits",
  stillRunning: "Still running in the background",
  newBranchPushed: "A new branch on the remote; git lists no commits for it",
  failedNoReason: "Git gave no reason",
  binary: "binary",
  commitsPushed: (count: number) =>
    count === 1 ? "1 commit went out" : `${count} commits went out`,
  moreFiles: (count: number) => (count === 1 ? "and 1 more file" : `and ${count} more files`),
} as const;

export const GROUPON_BLAME = {
  loading: "Loading blame…",
  unavailable: "Blame unavailable",
  newFile: "Not committed yet · new file",
  you: "You",
  notCommitted: "Not committed yet",
  notCommittedLines: "You (not committed)",
  notCommittedNote: "This line has changes that are not in a commit.",
  showChanges: "Show changes",
  showCommit: "Show commit",
  changeRequest: (prefix: string, number: number) => `${prefix}${number}`,
  copySha: "Copy SHA",
  copied: "Copied",
  files: (count: number) => (count === 1 ? "1 file" : `${count} files`),
  authors: (count: number) => (count === 1 ? "1 author" : `${count} authors`),
  authorsTitle: "Who wrote this file",
  authorsNote: (lines: number) => `By lines, across ${lines === 1 ? "1 line" : `${lines} lines`}`,
  commitAccessibility: "Commit of the current line",
  authorsAccessibility: "Authors of this file",
} as const;

export const GROUPON_CLOSE_CHAT = {
  title: "Archive this chat?",
  runningTitle: "Stop and archive this chat?",
  confirm: "Archive",
  runningConfirm: "Stop and archive",
  cancel: "Cancel",
  running: "The agent is still running and will stop.",
  chatAndSession: "The chat and its session move to the archive and leave the sidebar.",
  chatAndSessionAndWorktree:
    "The chat and its session move to the archive and leave the sidebar, and the worktree is removed.",
  chatOnly: "The chat moves to the archive. Its session stays in the sidebar.",
  bringBack: "You can bring the chat back from History.",
  bringBackNotChanges: "You can bring the chat back from History, but not what is listed below.",
  nothingClosed: "No closed chat to bring back",
  hostDisconnected: "The chat's host is not connected",
  reopenFailed: "Could not bring the chat back",
} as const;

/** The Switch on each Groupon subscriptions card of the Usage modal (`usage-subscription-switch.tsx`). */
export const GROUPON_USAGE_SWITCH = {
  inUse: "In use",
  inUseNote: (machine: string) => `Claude Code on ${machine} runs on this subscription`,
  switchAction: "Switch",
  switchLabel: (machine: string, email: string) => `Switch ${machine} to ${email}`,
  switching: "Switching",
  switchingNote: (machine: string) => `Groupon Desk on ${machine} is switching to it`,
  signInAgain: "Sign in again",
  couldNotSwitch: (email: string) => `Could not switch to ${email}.`,
} as const;
