// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { useDialogFocus } from "./useDialogFocus";

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true
});

function TestDialog({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useDialogFocus<HTMLDivElement>(
    open,
    onClose
  );
  return (
    <>
      <button id="outside">外部按钮</button>
      {open ? (
        <div ref={ref} role="dialog" aria-modal="true">
          <button
            id="hidden"
            style={{ display: "none" }}
          >
            隐藏按钮
          </button>
          <button id="first">第一个</button>
          <button id="last">最后一个</button>
        </div>
      ) : null}
    </>
  );
}

describe("useDialogFocus", () => {
  it("focuses the dialog, traps Tab, closes on Escape and restores focus", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(
      document.getElementById("root")!
    );
    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <TestDialog open={false} onClose={onClose} />
      );
    });
    const outside =
      document.getElementById("outside")!;
    outside.focus();
    await act(async () => {
      root.render(
        <TestDialog open onClose={onClose} />
      );
    });
    expect(document.activeElement?.id).toBe("first");

    const dialog =
      document.querySelector<HTMLElement>(
        '[role="dialog"]'
      )!;
    const last =
      document.getElementById("last")!;
    last.focus();
    await act(async () => {
      dialog.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Tab",
          bubbles: true
        })
      );
    });
    expect(document.activeElement?.id).toBe("first");

    await act(async () => {
      dialog.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true
        })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.render(
        <TestDialog open={false} onClose={onClose} />
      );
    });
    expect(document.activeElement?.id).toBe("outside");
    await act(async () => root.unmount());
  });
});
