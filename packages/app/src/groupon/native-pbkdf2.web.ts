// Added for Groupon Desk (fork of Paseo, Apache-2.0): the web build has no native PBKDF2; WebCrypto has one.
import type { NativePbkdf2Module } from "./native-pbkdf2";

export const nativePbkdf2: NativePbkdf2Module | null = null;
