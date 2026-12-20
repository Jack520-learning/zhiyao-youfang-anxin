// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceCloneRecorder } from "./VoiceCloneRecorder";
import { configureLanguage } from "../lib/i18n";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("VoiceCloneRecorder custom voice management", () => {
  beforeEach(() => {
    configureLanguage("zh-CN", "mandarin");
    document.body.innerHTML = '<div id="root"></div>';
  });

  afterEach(() => {
    configureLanguage("zh-CN", "mandarin");
    document.body.innerHTML = "";
  });

  it("shows multiple custom voices and renames one independently", async () => {
    const onRename = vi.fn();
    const customVoices = [
      {
        id: "qwen-audio-one",
        name: "我的专属音色 1",
        createdAt: "2026-12-14T10:00:00.000Z"
      },
      {
        id: "qwen-audio-two",
        name: "我的专属音色 2",
        createdAt: "2026-12-14T10:01:00.000Z"
      }
    ];
    const root = createRoot(document.getElementById("root")!);

    await act(async () => {
      root.render(
        <VoiceCloneRecorder
          onCreated={() => undefined}
          customVoices={customVoices}
          selectedVoiceId="qwen-audio-one"
          onSelect={() => undefined}
          onRename={onRename}
          onDelete={async () => undefined}
        />
      );
    });

    expect(
      [...document.querySelectorAll(".custom-voice-pick")].map((item) =>
        item.textContent?.trim()
      )
    ).toEqual(["我的专属音色 1使用中", "我的专属音色 2"]);

    const renameFirst = document.querySelector<HTMLButtonElement>(
      'button[aria-label="重命名音色 我的专属音色 1"]'
    );
    expect(renameFirst).not.toBeNull();
    await act(async () => renameFirst!.click());

    const input = document.querySelector<HTMLInputElement>(
      ".custom-voice-rename"
    );
    expect(input).not.toBeNull();
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set;
      valueSetter?.call(input, "外婆的声音");
      input!.dispatchEvent(new Event("input", { bubbles: true }));
    });

    const form = document.querySelector<HTMLFormElement>(".custom-voice-row");
    await act(async () => {
      form!.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });

    expect(onRename).toHaveBeenCalledWith("qwen-audio-one", "外婆的声音");
    await act(async () => root.unmount());
  });

  it("localizes automatic default names while preserving the canonical name when unchanged", async () => {
    configureLanguage("en-US", "mandarin");
    const onRename = vi.fn();
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <VoiceCloneRecorder
          onCreated={() => undefined}
          customVoices={[
            {
              id: "qwen-audio-one",
              name: "我的专属音色 1",
              createdAt: "2026-12-14T10:00:00.000Z"
            }
          ]}
          selectedVoiceId="qwen-audio-one"
          onSelect={() => undefined}
          onRename={onRename}
          onDelete={async () => undefined}
        />
      );
    });

    expect(
      document.querySelector(".custom-voice-pick span")?.textContent
    ).toBe("My Custom Voice 1");
    const renameButton = document.querySelector<HTMLButtonElement>(
      ".custom-voice-edit"
    );
    await act(async () => renameButton!.click());
    const input = document.querySelector<HTMLInputElement>(
      ".custom-voice-rename"
    );
    expect(input?.value).toBe("My Custom Voice 1");
    await act(async () => {
      document
        .querySelector<HTMLFormElement>(".custom-voice-row")!
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
    });
    expect(onRename).toHaveBeenCalledWith(
      "qwen-audio-one",
      "我的专属音色 1"
    );
    await act(async () => root.unmount());

    configureLanguage("ko-KR", "mandarin");
    const koreanRoot = createRoot(document.getElementById("root")!);
    await act(async () => {
      koreanRoot.render(
        <VoiceCloneRecorder
          onCreated={() => undefined}
          customVoices={[
            {
              id: "qwen-audio-two",
              name: "我的专属音色 2",
              createdAt: "2026-12-14T10:01:00.000Z"
            }
          ]}
          onSelect={() => undefined}
          onRename={() => undefined}
          onDelete={async () => undefined}
        />
      );
    });
    expect(
      document.querySelector(".custom-voice-pick span")?.textContent
    ).toBe("내 전용 음성 2");
    await act(async () => koreanRoot.unmount());
  });

  it("keeps the elder-side custom voice entry simple", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <VoiceCloneRecorder
          simple
          onCreated={() => undefined}
          customVoices={[
            {
              id: "qwen-audio-one",
              name: "我的专属音色 1",
              createdAt: "2026-12-14T10:00:00.000Z"
            }
          ]}
          selectedVoiceId="qwen-audio-one"
          onSelect={() => undefined}
          onRename={() => undefined}
          onDelete={async () => undefined}
        />
      );
    });
    expect(document.body.textContent).toContain(
      "朗读下面这句话"
    );
    expect(
      document.querySelector(".custom-voice-pick")
    ).not.toBeNull();
    expect(
      document.querySelector(".custom-voice-edit")
    ).toBeNull();
    expect(
      document.querySelector(".custom-voice-delete")
    ).toBeNull();
    await act(async () => root.unmount());
  });
});
