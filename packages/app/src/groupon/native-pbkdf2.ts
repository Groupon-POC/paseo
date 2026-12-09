// Added for Groupon Desk (fork of Paseo, Apache-2.0): the vault key's PBKDF2 through the platform's own crypto.
import { requireOptionalNativeModule } from "expo-modules-core";

/**
 * `modules/groupon-pbkdf2` (CommonCrypto on iOS). Bytes cross as base64. Android has no module yet,
 * so there this is null and the vault falls back to the pure-JS PBKDF2. The web build has
 * WebCrypto: `native-pbkdf2.web.ts`.
 */
export interface NativePbkdf2Module {
  deriveKeySha256(
    passwordBase64: string,
    saltBase64: string,
    iterations: number,
    length: number,
  ): Promise<string>;
}

export const nativePbkdf2: NativePbkdf2Module | null =
  requireOptionalNativeModule<NativePbkdf2Module>("GrouponPbkdf2");
