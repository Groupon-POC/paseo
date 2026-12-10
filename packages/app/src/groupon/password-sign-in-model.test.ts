// Added for Groupon Desk (fork of Paseo, Apache-2.0): the phone's email and password sign-in, without the screen.
import { describe, expect, it } from "vitest";
import { CoreError } from "./core-client";
import { approvedPollOfPasswordSignIn, passwordSignInReady } from "./password-sign-in-model";
import { GROUPON_GATE } from "./strings";

describe("approvedPollOfPasswordSignIn", () => {
  it("turns Core's minted session into the approved poll the gate already accepts", () => {
    expect(
      approvedPollOfPasswordSignIn({
        pendingTwoFactor: false,
        token: "access",
        refreshTokenValue: "refresh",
        expiresAt: "2026-12-10T14:00:00.000Z",
      }),
    ).toEqual({
      status: "approved",
      accessToken: "access",
      refreshToken: "refresh",
      accessTokenExpiresAt: "2026-12-10T14:00:00.000Z",
    });
  });

  it("refuses an account behind two-factor authentication, which this form cannot finish", () => {
    let caught: unknown = null;
    try {
      approvedPollOfPasswordSignIn({ pendingTwoFactor: true, challengeToken: "challenge" });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(CoreError);
    expect((caught as CoreError).message).toBe(GROUPON_GATE.passwordTwoFactor);
    expect((caught as CoreError).retryable).toBe(false);
  });

  it("refuses an answer without a refresh token, so the phone never keeps a session it cannot renew", () => {
    expect(() =>
      approvedPollOfPasswordSignIn({
        pendingTwoFactor: false,
        token: "access",
        expiresAt: "2026-12-10T14:00:00.000Z",
      }),
    ).toThrow(CoreError);
  });
});

describe("passwordSignInReady", () => {
  it("waits for an address with an @ and a password", () => {
    expect(passwordSignInReady("", "")).toBe(false);
    expect(passwordSignInReady("desk-app-review@groupon.com", "")).toBe(false);
    expect(passwordSignInReady("desk-app-review", "secret")).toBe(false);
    expect(passwordSignInReady("  desk-app-review@groupon.com ", "secret")).toBe(true);
  });
});
