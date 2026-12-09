// Added for Groupon Desk (fork of Paseo, Apache-2.0): the Groupon screens' text field, with a placeholder you can read on iOS.
import { withUnistyles } from "react-native-unistyles";
import { EditingTextInput } from "@/components/ui/text-input";
import type { Theme } from "@/styles/theme";

/**
 * `EditingTextInput` with SearchField's placeholder and selection colours. Without them iOS draws
 * the placeholder in its light-mode grey, which all but disappears on the dark surface. Placeholders
 * sit at `foregroundMuted`, no dimmer (docs/design.md, section 14).
 */
export const GrouponTextInput = withUnistyles(EditingTextInput, (theme: Theme) => ({
  placeholderTextColor: theme.colors.foregroundMuted,
  selectionColor: theme.colors.foreground,
}));
