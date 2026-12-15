import { describe, expect, it } from "vitest";
import { splitElderSideNavigation } from "./sideNavOrder";

describe("elder side navigation order", () => {
  it("places 问药识药 before 我的", () => {
    const nav = [
      { to: "/today", label: "今日" },
      { to: "/medications", label: "用药" },
      { to: "/profile", label: "我的" }
    ];
    const { beforeAssistant, afterAssistant } =
      splitElderSideNavigation(nav);
    const orderedLabels = [
      ...beforeAssistant.map((item) => item.label),
      "问药识药",
      ...afterAssistant.map((item) => item.label)
    ];
    expect(orderedLabels).toEqual(["今日", "用药", "问药识药", "我的"]);
  });
});
