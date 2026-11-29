import { afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import type { VercelRequest } from "@vercel/node";
import { credentialsConfigured, issueSession, readSession, verifyWorkspaceAccess } from "./auth";

const keys = ["DMATCH_USERNAME", "DMATCH_PASSWORD", "DMATCH_SESSION_SECRET", "DMATCH_ACCESS_KEY_HASH"] as const;
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

function requestWithCookie(token: string) {
  return { headers: { cookie: `dmatch_session=${token}` } } as unknown as VercelRequest;
}

describe("workspace session security", () => {
  afterEach(() => {
    keys.forEach((key) => {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    });
    vi.useRealTimers();
  });

  it("requires all three server-side credentials", () => {
    delete process.env.DMATCH_USERNAME;
    delete process.env.DMATCH_PASSWORD;
    delete process.env.DMATCH_SESSION_SECRET;
    expect(credentialsConfigured()).toBe(false);
  });

  it("accepts a valid signed session for the configured workspace user", () => {
    process.env.DMATCH_USERNAME = "workspace-owner";
    process.env.DMATCH_PASSWORD = "a-private-password";
    process.env.DMATCH_SESSION_SECRET = "a-long-random-session-secret-value-123456";
    const session = issueSession("workspace-owner");
    expect(readSession(requestWithCookie(session.token))?.username).toBe("workspace-owner");
  });

  it("rejects a modified session signature", () => {
    process.env.DMATCH_USERNAME = "workspace-owner";
    process.env.DMATCH_SESSION_SECRET = "a-long-random-session-secret-value-123456";
    const session = issueSession("workspace-owner");
    const [payload, signature] = session.token.split(".");
    const altered = `${payload}.${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`;
    expect(readSession(requestWithCookie(altered))).toBeNull();
  });

  it("rejects expired sessions", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-30T00:00:00Z"));
    process.env.DMATCH_USERNAME = "workspace-owner";
    process.env.DMATCH_SESSION_SECRET = "a-long-random-session-secret-value-123456";
    const session = issueSession("workspace-owner");
    vi.advanceTimersByTime(8 * 60 * 60 * 1000 + 1000);
    expect(readSession(requestWithCookie(session.token))).toBeNull();
  });

  it("accepts a signed device account and preserves the workspace access grant", () => {
    process.env.DMATCH_SESSION_SECRET = "a-long-random-session-secret-value-123456";
    const session = issueSession("device-account", true);
    expect(readSession(requestWithCookie(session.token))).toMatchObject({ username: "device-account", accessGranted: true });
  });

  it("verifies the private workspace key on the server", () => {
    const sessionSecret = "a-long-random-session-secret-value-123456";
    process.env.DMATCH_SESSION_SECRET = sessionSecret;
    process.env.DMATCH_ACCESS_KEY_HASH = createHmac("sha256", sessionSecret).update("test-access-key").digest("hex");
    expect(verifyWorkspaceAccess("test-access-key")).toBe(true);
    expect(verifyWorkspaceAccess("wrong-access-key")).toBe(false);
  });
});
