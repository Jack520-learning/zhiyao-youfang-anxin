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

  it("keeps account actions visible but enables them only for the signed-in account", async () => {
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
    expect(
      document.querySelector(".account-switcher > p")
    ).toBeNull();
    const rows = Array.from(
      document.querySelectorAll(".account-switch-row")
    );
    expect(rows).toHaveLength(2);
    expect(
      document.querySelectorAll(
        ".account-delete-button"
      )
    ).toHaveLength(6);
    expect(
      document.querySelectorAll(
        ".account-switch-main"
      )
    ).toHaveLength(2);
    const activeRow = document.querySelector(
      ".account-switch-row.active"
    )!;
    const otherRow = rows.find(
      (row) => row !== activeRow
    )!;
    expect(
      activeRow.querySelector<HTMLButtonElement>(
        ".account-switch-main"
      )?.disabled
    ).toBe(false);
    expect(
      otherRow.querySelector<HTMLButtonElement>(
        ".account-switch-main"
      )?.disabled
    ).toBe(true);
    expect(
      Array.from(
        activeRow.querySelectorAll<HTMLButtonElement>(
          ".account-delete-button"
        )
      ).every((button) => !button.disabled)
    ).toBe(true);
    expect(
      Array.from(
        otherRow.querySelectorAll<HTMLButtonElement>(
          ".account-delete-button"
        )
      ).every((button) => button.disabled)
    ).toBe(true);
    expect(
      Array.from(
        otherRow.querySelectorAll<HTMLButtonElement>(
          ".account-delete-button"
        )
      ).every((button) =>
        button
          .getAttribute("aria-label")
          ?.includes("仅当前登录账号")
      )
    ).toBe(true);

    await act(async () => {
      activeRow
        .querySelector<HTMLButtonElement>(
          ".account-delete-button"
        )
        ?.click();
    });
    expect(document.body.textContent).toContain(
      "编辑当前登录账号"
    );
    await act(async () => root.unmount());
  });

  it("keeps other account rows and switch controls visible but disabled", async () => {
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

    const otherRow = Array.from(
      document.querySelectorAll(".account-switch-row")
    ).find(
      (row) => !row.classList.contains("active")
    )!;
    await act(async () => {
      otherRow
        .querySelector<HTMLButtonElement>(
          ".account-switch-main"
        )
        ?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(useAppStore.getState().sessionAccountId).toBe(
      "elder-current"
    );
    const activeRow = document.querySelector(
      ".account-switch-row.active"
    )!;
    expect(activeRow.textContent).toContain("本家老人");
    expect(
      Array.from(
        activeRow.querySelectorAll<HTMLButtonElement>(
          ".account-delete-button"
        )
      ).every((button) => !button.disabled)
    ).toBe(true);
    const disabledRow = Array.from(
      document.querySelectorAll(".account-switch-row")
    ).find((row) => row !== activeRow)!;
    expect(
      Array.from(
        disabledRow.querySelectorAll<HTMLButtonElement>(
          ".account-delete-button"
        )
      ).every((button) => button.disabled)
    ).toBe(true);
    expect(
      disabledRow.querySelector<HTMLButtonElement>(
        ".account-switch-main"
      )?.disabled
    ).toBe(true);
    await act(async () => root.unmount());
  });

  it("lists every elder and family account in the same household even when elder data keys differ", async () => {
    const elderA = account({
      id: "elder-a",
      username: "elder_a",
      displayName: "李阿姨",
      role: "elder",
      householdCode: "123321",
      familyCode: "ELDERA01",
      linkedFamilyCodes: ["ELDERA01"]
    });
    useAppStore.setState({
      ...createInitialState({
        role: "elder",
        familyCode: "ELDERA01"
      }),
      hydrated: true,
      sessionAccountId: elderA.id,
      accounts: [
        elderA,
        account({
          id: "elder-b",
          username: "elder_b",
          displayName: "刘叔叔",
          role: "elder",
          householdCode: "123321",
          familyCode: "ELDERB02",
          linkedFamilyCodes: ["ELDERB02"]
        }),
        account({
          id: "family-a",
          username: "family_a",
          displayName: "刘女士",
          role: "family",
          householdCode: "123321",
          familyCode: "ELDERA01",
          linkedFamilyCodes: [
            "ELDERA01",
            "ELDERB02"
          ]
        })
      ]
    });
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
    expect(text).toContain("李阿姨");
    expect(text).toContain("刘叔叔");
    expect(text).toContain("刘女士");
    expect(text).toContain("123321");
    expect(
      document.querySelectorAll(".account-switch-row")
    ).toHaveLength(3);
    await act(async () => root.unmount());
  });
});
