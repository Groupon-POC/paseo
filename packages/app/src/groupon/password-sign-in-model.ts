// Added for Groupon Desk (fork of Paseo, Apache-2.0): the phone's email and password sign-in, without the screen.

/**
 * An account Groupon made with a password (App Review's demo account, desk-app-review@groupon.com)
 * cannot use the device code: Core approves a device sign-in only from a Google session
 * (`deviceAuthApprove.controller.ts`, "Approving a device sign-in requires a Google session").
 * The phone signs such an account in with Core's own password sign-in instead and keeps the
 * session exactly as an approved device code. Employees' accounts allow Google only, so Core
 * refuses them here with its own sentence.
 */

import { CoreError, type DeviceAuthPoll, type PasswordSignIn } from "./core-client";
import { GROUPON_GATE } from "./strings";

/** Core's answer as the approved poll `acceptApprovedPoll` takes; throws what the form shows. */
export function approvedPollOfPasswordSignIn(answer: PasswordSignIn): DeviceAuthPoll {
  if (answer.pendingTwoFactor) throw new CoreError(GROUPON_GATE.passwordTwoFactor, null);
  if (!answer.token || !answer.refreshTokenValue || !answer.expiresAt) {
    throw new CoreError("Core signed in without a session.", null);
  }
  return {
    status: "approved",
    accessToken: answer.token,
    refreshToken: answer.refreshTokenValue,
    accessTokenExpiresAt: answer.expiresAt,
  };
}

/** The button waits for an address with an @ and a password. */
export function passwordSignInReady(email: string, password: string): boolean {
  return /^\S+@\S+$/.test(email.trim()) && password.length > 0;
}
