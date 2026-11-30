// Added for Groupon Desk (fork of Paseo, Apache-2.0): a development window names itself, so the daemon never opens an agent's new tab there while the installed app's window shows the workspace.
import { isDev } from "@/constants/platform";

/** The daemon's broker reads the "(development)" suffix (`isDevelopmentBrowserHostKind`). */
export function browserHostKind(development: boolean = isDev): string {
  return development ? "desktop app (development)" : "desktop app";
}
