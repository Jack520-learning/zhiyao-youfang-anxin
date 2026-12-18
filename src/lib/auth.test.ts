import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPasswordRecord,
  decryptPassword,
  encryptPassword,
  hashPassword,
  verifyPassword
} from "./auth";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("local account password records", () => {
  it("stores a salted digest and accepts only the original password", async () => {
    const record = await createPasswordRecord("safe-password");
    expect(record.passwordHash).not.toContain("safe-password");
    expect(record.passwordSalt.length).toBe(32);
    await expect(
      verifyPassword(
        "safe-password",
        record.passwordHash,
        record.passwordSalt
      )
    ).resolves.toBe(true);
    await expect(
      verifyPassword(
        "wrong-password",
        record.passwordHash,
        record.passwordSalt
      )
    ).resolves.toBe(false);
  });

  it("matches Web Crypto hashes when subtle crypto is unavailable on LAN HTTP", async () => {
    const salt = "00112233445566778899aabbccddeeff";
    const webDigest = await hashPassword("safe-password", salt);
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal("crypto", {
      getRandomValues: originalCrypto.getRandomValues.bind(originalCrypto)
    });

    expect(await hashPassword("safe-password", salt)).toBe(webDigest);
    const record = await createPasswordRecord("safe-password");
    expect(record.passwordSalt).toHaveLength(32);
    await expect(
      verifyPassword(
        "safe-password",
        record.passwordHash,
        record.passwordSalt
      )
    ).resolves.toBe(true);
  });

  it("encrypts and decrypts local passwords without subtle crypto", async () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal("crypto", {
      getRandomValues: originalCrypto.getRandomValues.bind(originalCrypto)
    });

    const encrypted = await encryptPassword(
      "mobile-secret-123",
      "family1"
    );
    expect(encrypted.startsWith("v2:")).toBe(true);
    expect(encrypted).not.toContain("mobile-secret-123");
    await expect(
      decryptPassword(encrypted, "family1")
    ).resolves.toBe("mobile-secret-123");

    vi.unstubAllGlobals();
    await expect(
      decryptPassword(encrypted, "family1")
    ).resolves.toBe("mobile-secret-123");
  });
});
