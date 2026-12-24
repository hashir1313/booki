import { describe, expect, test } from "bun:test";
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
} from "../auth";

describe("auth utilities", () => {
  const SECRET = "test-secret-key-at-least-32-chars-long-1234";

  test("hashPassword and verifyPassword work with random salts", () => {
    const hash1 = hashPassword("super-secret-pass");
    const hash2 = hashPassword("super-secret-pass");

    expect(hash1).not.toBe(hash2);
    expect(verifyPassword("super-secret-pass", hash1)).toBe(true);
    expect(verifyPassword("super-secret-pass", hash2)).toBe(true);
    expect(verifyPassword("wrong-pass", hash1)).toBe(false);
    expect(verifyPassword("super-secret-pass", "malformed-hash")).toBe(false);
  });

  test("createSessionToken and verifySessionToken round-trip and reject tampering or expiry", () => {
    const token = createSessionToken(
      { userId: 1, username: "admin" },
      SECRET,
      3600
    );
    const verified = verifySessionToken(token, SECRET);

    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe(1);
    expect(verified?.username).toBe("admin");

    // Wrong secret rejected
    expect(verifySessionToken(token, "wrong-secret-key-1234567890")).toBeNull();

    // Tampered token rejected
    const [payload, sig] = token.split(".");
    expect(verifySessionToken(`${payload}x.${sig}`, SECRET)).toBeNull();

    // Expired token rejected
    const expired = createSessionToken(
      { userId: 1, username: "admin" },
      SECRET,
      -10
    );
    expect(verifySessionToken(expired, SECRET)).toBeNull();
  });
});
