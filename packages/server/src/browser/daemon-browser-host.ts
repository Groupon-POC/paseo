// Added for Groupon Desk (fork of Paseo, Apache-2.0): the daemon's own browser as a host of the agent's browser tools: every automation command runs in-process against the manager's pages, with no window involved.
import type { Logger } from "pino";
import type {
  BrowserAutomationCommand,
  BrowserAutomationExecuteRequest,
} from "@getpaseo/protocol/browser-automation/rpc-schemas";
import { BROWSER_AUTOMATION_COMMAND_NAMES } from "@getpaseo/protocol/browser-automation/rpc-schemas";
import type { BrowserHostClient, BrowserToolsBroker } from "../server/browser-tools/broker.js";
import {
  browserToolsFailure,
  type BrowserToolsResponsePayload,
} from "../server/browser-tools/errors.js";
import {
  BrowserTabClosedError,
  executeAutomationCommand,
  type BrowserRegistry,
} from "./automation/service.js";
import { BlockedBrowserUrlError, sanitizedErrorMessage } from "./browser-url.js";
import { BrowserTabNotFoundError, type DaemonBrowserManager } from "./daemon-browser-manager.js";

export const DAEMON_BROWSER_HOST_ID = "daemon-browser";
export const DAEMON_BROWSER_HOST_KIND = "daemon browser";

export interface DaemonBrowserHostOptions {
  manager: DaemonBrowserManager;
  broker: Pick<BrowserToolsBroker, "receiveResponse">;
  logger: Logger;
}

export function createDaemonBrowserHost(options: DaemonBrowserHostOptions): BrowserHostClient {
  return {
    id: DAEMON_BROWSER_HOST_ID,
    hostKind: DAEMON_BROWSER_HOST_KIND,
    supportedCommands: [...BROWSER_AUTOMATION_COMMAND_NAMES],
    resident: true,
    sendBrowserAutomationRequest: async (request) => {
      const payload = await executeDaemonBrowserCommand(request, options.manager).catch(
        (error: unknown) => {
          options.logger.warn(
            { error: sanitizedErrorMessage(error), command: request.command.command },
            "daemon_browser_command_failed",
          );
          return browserToolsFailure({
            requestId: request.requestId,
            code: "browser_unknown_error",
            message: error instanceof Error ? error.message : String(error),
          });
        },
      );
      options.broker.receiveResponse({ type: "browser.automation.execute.response", payload }, [
        DAEMON_BROWSER_HOST_ID,
      ]);
    },
  };
}

function createRegistry(manager: DaemonBrowserManager): BrowserRegistry {
  return {
    listRegisteredBrowserIds: () => [],
    listRegisteredBrowserIdsForWorkspace: (workspaceId) =>
      manager.listTabs(workspaceId).map((tab) => tab.id),
    getTabContents: (browserId) => manager.getTabContents(browserId),
    getBrowserWorkspaceId: (browserId) => manager.getBrowserWorkspaceId(browserId),
    getWorkspaceActiveBrowserId: (workspaceId) => manager.getWorkspaceActiveBrowserId(workspaceId),
  };
}

function commandBrowserId(command: BrowserAutomationCommand): string | null {
  return command.command === "list_tabs" || command.command === "new_tab"
    ? null
    : command.args.browserId;
}

export async function executeDaemonBrowserCommand(
  request: BrowserAutomationExecuteRequest,
  manager: DaemonBrowserManager,
): Promise<BrowserToolsResponsePayload> {
  const { requestId, command } = request;
  switch (command.command) {
    case "list_tabs": {
      if (!request.workspaceId) {
        return browserToolsFailure({
          requestId,
          code: "browser_unsupported",
          message: "browser_list_tabs needs a workspace.",
        });
      }
      const activeBrowserId = manager.getWorkspaceActiveBrowserId(request.workspaceId);
      return {
        requestId,
        ok: true,
        result: {
          command: "list_tabs",
          tabs: manager.listTabs(request.workspaceId).map((tab) => ({
            browserId: tab.id,
            workspaceId: tab.workspaceId,
            url: tab.url,
            title: tab.title,
            isActive: tab.id === activeBrowserId,
            isLoading: tab.isLoading,
            canGoBack: tab.canGoBack,
            canGoForward: tab.canGoForward,
          })),
        },
      };
    }
    case "new_tab": {
      if (!request.workspaceId) {
        return browserToolsFailure({
          requestId,
          code: "browser_unsupported",
          message: "browser_new_tab needs a workspace.",
        });
      }
      try {
        const tab = await manager.createTab({
          workspaceId: request.workspaceId,
          ...(request.cwd ? { cwd: request.cwd } : {}),
          ...(command.args.url ? { url: command.args.url } : {}),
        });
        return {
          requestId,
          ok: true,
          result: {
            command: "new_tab",
            browserId: tab.id,
            workspaceId: tab.workspaceId,
            url: tab.url,
          },
        };
      } catch (error) {
        if (error instanceof BlockedBrowserUrlError) {
          return browserToolsFailure({ requestId, code: "browser_denied", message: error.message });
        }
        throw error;
      }
    }
    case "close_tab": {
      try {
        await manager.closeTab(command.args.browserId);
      } catch (error) {
        if (error instanceof BrowserTabNotFoundError) {
          return tabNotFound(requestId, command.args.browserId);
        }
        throw error;
      }
      return {
        requestId,
        ok: true,
        result: { command: "close_tab", browserId: command.args.browserId },
      };
    }
    case "resize": {
      try {
        await manager.setViewport(command.args.browserId, {
          mode: "fixed",
          width: command.args.width,
          height: command.args.height,
        });
      } catch (error) {
        if (error instanceof BrowserTabNotFoundError) {
          return tabNotFound(requestId, command.args.browserId);
        }
        throw error;
      }
      return {
        requestId,
        ok: true,
        result: {
          command: "resize",
          browserId: command.args.browserId,
          width: command.args.width,
          height: command.args.height,
        },
      };
    }
    default:
      return executeEngineCommand(request, manager);
  }
}

/** Every other command runs in the copied engine, against a page opened first when needed. */
async function executeEngineCommand(
  request: BrowserAutomationExecuteRequest,
  manager: DaemonBrowserManager,
): Promise<BrowserToolsResponsePayload> {
  const { requestId, command } = request;
  const browserId = commandBrowserId(command);
  if (browserId) {
    const prepared = await manager.prepareTab(browserId);
    if (!prepared && !manager.getTab(browserId)) return tabNotFound(requestId, browserId);
  }
  try {
    return await executeAutomationCommand(request, createRegistry(manager));
  } catch (error) {
    if (error instanceof BrowserTabClosedError) {
      return browserToolsFailure({
        requestId,
        code: "browser_tab_closed",
        message: error.message,
        retryable: true,
      });
    }
    if (error instanceof BlockedBrowserUrlError) {
      return browserToolsFailure({ requestId, code: "browser_denied", message: error.message });
    }
    throw error;
  }
}

function tabNotFound(requestId: string, browserId: string): BrowserToolsResponsePayload {
  return browserToolsFailure({
    requestId,
    code: "browser_tab_not_found",
    message: `Browser tab ${browserId} was not found. Call browser_list_tabs and use one of the returned browserId values.`,
  });
}
