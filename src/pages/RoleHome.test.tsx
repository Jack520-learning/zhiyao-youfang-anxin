// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoleHome } from "./RoleHome";
import { useAppStore } from "../store/useAppStore";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("RoleHome", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("opens the daily medication task first for elders", async () => {
    useAppStore.setState({ role: "elder" });
    const root = createRoot(document.getElementById("root")!);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<RoleHome />} />
            <Route path="/today" element={<div>今日用药</div>} />
            <Route path="/chat" element={<div>问药识药</div>} />
          </Routes>
        </MemoryRouter>
      );
    });

    expect(document.body.textContent).toContain("今日用药");
    expect(document.body.textContent).not.toContain("问药识药");

    await act(async () => root.unmount());
  });
});
