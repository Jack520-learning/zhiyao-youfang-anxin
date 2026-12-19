// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import type { LocalAccount } from "../types";
import { AccountSwitcher } from "./AccountSwitcher";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

function account(
  overrides: Partial<LocalAccount> &
    Pick<LocalAccount, "id" | "username" | "role">
): LocalAccount {
  return {
    displayName: overrides.username,
    familyCode: "HOME88",
    linkedFamilyCodes: ["HOME88"],
    serverAccountId: `server-${overrides.id}`,
    passwordHash: "",
    passwordSalt: "",
    createdAt: "2026-12-19T00:00:00.000Z",
    ...overrides
  };
}

describe("AccountSwitcher", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    const current = account({
      id: "elder-current",
      username: "elder_home",
      displayName: "本家老人",
      role: "elder"
    });
    useAppStore.setState({
      ...createInitialState({
        role: "elder",
        familyCode: "HOME88"
      }),
      hydrated: true,
      sessionAccountId: current.id,
      accounts: [
        current,
        account({
          id: "family-home",
          username: "family_home",
          displayName: "本家家属",
          role: "family"
        }),
        account({
          id: "elder-other",
          username: "elder_other",
          displayName: "别的家庭",
          role: "elder",
          familyCode: "OTHER9",
          linkedFamilyCodes: ["OTHER9"]
        }),
        account({
          id: "admin",
          username: "admin_account",
          displayName: "管理员",
          role: "admin",
          familyCode: "",
          linkedFamilyCodes: []
        }),
        account({
          id: "stale-local",
          username: "stale_account",
          displayName: "已失效账号",
          role: "family",
          serverAccountId: undefined
        })
      ]
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows only existing accounts in the active family and provides switch-only actions", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () =>
      root.render(
        <MemoryRouter>
          <AccountSwitcher
            open
            onClose={() => undefined}
          />
        </MemoryRouter>
      )
    );

    const text = document.body.textContent || "";
    expect(text).toContain("本家老人");
    expect(text).toContain("本家家属");
    expect(text).toContain("HOME88");
    expect(text).not.toContain("别的家庭");
    expect(text).not.toContain("admin_account");
    expect(text).not.toContain("已失效账号");
    expect(text).not.toContain("后台管理端");
    expect(text).not.toContain("编辑账号");
    expect(text).not.toContain("查看密码");
    expect(text).not.toContain("删除账号");
    expect(
      document.querySelector(".account-delete-button")
    ).toBeNull();
    expect(
      document.querySelectorAll(
        ".account-switch-main"
      )
    ).toHaveLength(2);
    await act(async () => root.unmount());
  });
});
