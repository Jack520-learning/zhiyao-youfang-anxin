import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AccountRequestError,
  completeServerAssistantLogin,
  createServerLinkedAccount,
  loginServerAccount,
  prepareServerAssistantLogin,
  resetServerAccountPassword,
  switchServerAccount,
  updateServerAccount
} from "./accountApi";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("account service client", () => {
  it("logs in through the server account endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          token: "session-token",
          account: {
            id: "account-1",
            username: "family1",
            displayName: "家属一",
            role: "family",
            familyCode: "ABC123",
            linkedFamilyCodes: ["ABC123"],
            createdAt: "2026-01-01T00:00:00.000Z"
          },
          accounts: []
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const session = await loginServerAccount(
      "family1",
      "secret123",
      "family"
    );

    expect(session.token).toBe("session-token");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          username: "family1",
          password: "secret123",
          role: "family"
        })
      })
    );
  });

  it("uses the active session token when creating a linked account", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          account: {
            id: "account-2",
            username: "family2",
            displayName: "家属二",
            role: "family",
            familyCode: "ABC123",
            linkedFamilyCodes: ["ABC123"],
            createdAt: "2026-01-01T00:00:00.000Z"
          },
          accounts: []
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await createServerLinkedAccount("session-token", {
      username: "family2",
      password: "secret123",
      displayName: "家属二",
      role: "family",
      familyCode: "ABC123"
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/linked-account",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer session-token"
        })
      })
    );
  });

  it("preserves an authoritative login rejection from the server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "账号或密码不正确" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        })
      )
    );

    await expect(
      loginServerAccount(
        "deleted-account",
        "secret123",
        "elder"
      )
    ).rejects.toEqual(
      expect.objectContaining<Partial<AccountRequestError>>({
        name: "AccountRequestError",
        status: 401,
        message: "账号或密码不正确"
      })
    );
  });

  it("stops waiting and explains the network check when a login request hangs", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          })
      )
    );

    const login = loginServerAccount(
      "a_dmin",
      "secret123",
      "elder"
    );
    const expectation = expect(login).rejects.toThrow(
      "请检查手机与电脑是否连接同一个 Wi‑Fi／热点"
    );
    await vi.advanceTimersByTimeAsync(12000);
    await expectation;
  });

  it("switches to another linked family account without accepting an administrator password", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          token: "family-session",
          account: {
            id: "family-2",
            username: "family2",
            displayName: "家属二",
            role: "family",
            familyCode: "ABC123",
            linkedFamilyCodes: ["ABC123"],
            createdAt: "2026-01-01T00:00:00.000Z"
          },
          accounts: []
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await switchServerAccount("current-session", {
      accountId: "family-2",
      username: "family2"
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/switch",
      expect.objectContaining({
        body: JSON.stringify({
          accountId: "family-2",
          username: "family2"
        })
      })
    );
  });

  it("uses the current session token when editing the signed-in account", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await updateServerAccount({
      token: "own-session",
      accountId: "own-account",
      currentPassword: "secret123",
      displayName: "新显示名"
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/update",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer own-session"
        }),
        body: JSON.stringify({
          accountId: "own-account",
          currentPassword: "secret123",
          displayName: "新显示名"
        })
      })
    );
  });

  it("prepares and completes assistant login through real backend endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ticket: "assistant-ticket",
            passwordMasked: "••••••••",
            resolvedAt: "2026-12-17T10:00:00.000Z",
            account: {
              id: "server-a-dmin",
              username: "a_dmin",
              displayName: "李阿姨",
              role: "elder",
              familyCode: "123321",
              linkedFamilyCodes: ["123321"],
              createdAt: "2026-01-01T00:00:00.000Z"
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: "real-session",
            account: {
              id: "server-a-dmin",
              username: "a_dmin",
              displayName: "李阿姨",
              role: "elder",
              familyCode: "123321",
              linkedFamilyCodes: ["123321"],
              createdAt: "2026-01-01T00:00:00.000Z"
            },
            accounts: [],
            autoFilled: {
              username: "a_dmin",
              passwordMasked: "••••••••"
            },
            matchedAt: "2026-12-17T10:00:01.000Z"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const prepared = await prepareServerAssistantLogin({
      displayName: "李阿姨",
      role: "elder"
    });
    expect(prepared.ticket).toBe("assistant-ticket");
    expect(prepared.account.username).toBe("a_dmin");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/auth/assistant-lookup",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          displayName: "李阿姨",
          role: "elder"
        })
      })
    );

    const session = await completeServerAssistantLogin(
      prepared.ticket
    );
    expect(session.token).toBe("real-session");
    expect(session.autoFilled.username).toBe("a_dmin");
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/auth/assistant-login",
      expect.objectContaining({
        body: JSON.stringify({ ticket: "assistant-ticket" })
      })
    );
  });

  it("resets a password through the backend with the confirmed identity", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          username: "a_dmin",
          displayName: "李阿姨",
          resetAt: "2026-12-17T10:02:00.000Z"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await resetServerAccountPassword({
      username: "a_dmin",
      displayName: "李阿姨",
      newPassword: "newpass123",
      role: "elder"
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/reset-password",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          username: "a_dmin",
          displayName: "李阿姨",
          newPassword: "newpass123",
          role: "elder"
        })
      })
    );
  });
});
