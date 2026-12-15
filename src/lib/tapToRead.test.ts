// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { configureLanguage } from "./i18n";
import {
  extractTapReadText,
  isTapToReadExcluded,
  tapToReadSpeechScenario
} from "./tapToRead";

afterEach(() => {
  configureLanguage("zh-CN", "mandarin", "");
  document.body.innerHTML = "";
});

describe("tap-to-read helpers", () => {
  it("reads the nearest meaningful text block", () => {
    document.body.innerHTML = `
      <p id="paragraph">今天 <strong>阿司匹林</strong> 怎么吃？</p>
      <button id="button"><span>查看详情</span></button>
      <button data-tap-read-toggle><span>点读</span></button>
      <input id="input" value="不能点读" />
      <div data-no-tap-read>不会朗读</div>
    `;
    const strong = document.querySelector("#paragraph strong")!;
    const button = document.querySelector("#button span")!;
    expect(extractTapReadText(strong)).toBe(
      "今天 阿司匹林 怎么吃？"
    );
    expect(extractTapReadText(button)).toBe("查看详情");
    expect(extractTapReadText(document.querySelector("#input"))).toBe(
      ""
    );
    expect(
      extractTapReadText(
        document.querySelector("[data-tap-read-toggle]")!
      )
    ).toBe("");
    expect(
      isTapToReadExcluded(
        document.querySelector("[data-no-tap-read]")!
      )
    ).toBe(true);
  });

  it("chooses speech language from the tapped text", () => {
    configureLanguage("en-US", "mandarin");
    expect(tapToReadSpeechScenario("How should I take aspirin?"))
      .toMatchObject({ locale: "en-US", dialect: "mandarin" });
    expect(tapToReadSpeechScenario("아스피린 복용법"))
      .toMatchObject({ locale: "ko-KR", dialect: "mandarin" });
    configureLanguage("zh-CN", "sichuan", "成都话");
    expect(tapToReadSpeechScenario("这个药怎么吃？"))
      .toMatchObject({
        locale: "zh-CN",
        dialect: "sichuan",
        customDialectName: "成都话"
      });
  });
});
