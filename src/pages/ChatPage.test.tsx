// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPage } from "./ChatPage";
import { useAppStore } from "../store/useAppStore";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

describe("ChatPage new conversation", () => {
  beforeEach(() => {
    Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });
    Object.assign(HTMLElement.prototype, { scrollTo: vi.fn() });
    document.body.innerHTML = '<div id="root"></div>';
    sessionStorage.clear();

    const createdAt = "2026-12-14T09:00:00.000Z";
    const conversation = {
      id: "conversation-with-message",
      title: "今天这些药怎么吃",
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "message-user",
          role: "user" as const,
          content: "今天这些药怎么吃？",
          createdAt
        }
      ]
    };
    useAppStore.setState({
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("keeps the welcome view when a new empty conversation is reopened", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    expect(document.querySelector(".ai-chat-stage.is-conversation")).not.toBeNull();
    const newConversationButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="开始新对话"]'
    );
    expect(newConversationButton).not.toBeNull();

    await act(async () => newConversationButton!.click());

    expect(document.querySelector(".ai-chat-stage.is-home")).not.toBeNull();
    expect(document.querySelector(".ai-chat-welcome h1")?.textContent).toBe(
      "有什么用药问题，直接问我"
    );

    const openNewConversation = document.querySelector<HTMLButtonElement>(
      ".ai-conversation-item.active .ai-conversation-open"
    );
    expect(openNewConversation).not.toBeNull();
    await act(async () => openNewConversation!.click());

    expect(document.querySelector(".ai-chat-stage.is-home")).not.toBeNull();
    expect(document.querySelector(".ai-chat-welcome h1")?.textContent).toBe(
      "有什么用药问题，直接问我"
    );

    await act(async () => root.unmount());
  });
});
