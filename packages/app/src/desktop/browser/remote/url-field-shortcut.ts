// Added for Groupon Desk (fork of Paseo, Apache-2.0): Cmd/Ctrl+L focuses the remote browser pane's address field, on the web only.
import { useEffect } from "react";
import { isWeb } from "@/constants/platform";
import { isUrlFieldShortcut } from "./remote-browser-input";

/**
 * Listens for the address-field shortcut while the pane is interactive. React Native has a global
 * `window` without addEventListener, so a phone listens to nothing here: calling it there crashed
 * the pane ("undefined is not a function").
 */
export function useUrlFieldShortcut(
  isInteractive: boolean | undefined,
  focusUrlField: () => void,
): void {
  useEffect(() => {
    if (!isInteractive || !isWeb) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isUrlFieldShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      focusUrlField();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [focusUrlField, isInteractive]);
}
