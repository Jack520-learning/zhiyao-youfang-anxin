// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_DISMISS_DURATION_MS,
  useAutoDismissValue
} from "./useAutoDismissValue";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function NoticeHarness() {
  const [notice, setNotice] = useAutoDismissValue(
    "",
    (value) => !value.trim()
  );
  return (
    <>
      <button
        type="button"
        onClick={() => setNotice("刚才记录为已经服用。")}
      >
        记录
      </button>
      <button
        type="button"
        onClick={() => setNotice("已发送给家人。")}
      >
        再次记录
      </button>
      {notice ? <div role="status">{notice}</div> : null}
    </>
  );
}

describe("useAutoDismissValue", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("hides short success feedback after four seconds and resets when replaced", () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(document.getElementById("root")!);
    act(() => root.render(<NoticeHarness />));

    const [firstButton, secondButton] = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    );
    act(() => firstButton.click());
    expect(document.body.textContent).toContain(
      "刚才记录为已经服用。"
    );

    act(() =>
      vi.advanceTimersByTime(
        AUTO_DISMISS_DURATION_MS - 1000
      )
    );
    act(() => secondButton.click());
    expect(document.body.textContent).toContain(
      "已发送给家人。"
    );

    act(() =>
      vi.advanceTimersByTime(
        AUTO_DISMISS_DURATION_MS - 1
      )
    );
    expect(document.body.textContent).toContain(
      "已发送给家人。"
    );
    act(() =>
      vi.advanceTimersByTime(1)
    );
    expect(document.body.textContent).not.toContain(
      "已发送给家人。"
    );
    act(() => root.unmount());
  });
});
