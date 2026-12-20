import { describe, expect, it } from "vitest";
import { toChineseErrorMessage } from "./userMessage";

describe("user-facing error messages", () => {
  it("translates network failures", () => {
    expect(toChineseErrorMessage(new TypeError("fetch failed"))).toBe(
      "网络连接失败，请检查网络后重试。"
    );
  });

  it("translates timeouts and keeps Chinese service messages", () => {
    expect(toChineseErrorMessage(new Error("operation was aborted"))).toBe(
      "请求超时，请稍后重试。"
    );
    expect(toChineseErrorMessage(new Error("语音识别服务暂时不可用"))).toBe(
      "语音识别服务暂时不可用"
    );
  });

  it("replaces unknown English errors with a Chinese fallback", () => {
    expect(toChineseErrorMessage(new Error("internal server error"), "请重试")).toBe(
      "请重试"
    );
  });

  it("removes raw JSON, status codes, request IDs and upstream technical text", () => {
    const raw =
      '专属音色创建失败（500）：{"request_id":"7d3be87e-d0ae-95b8-9bef-11776b0536e3","code":"InternalError","message":"request asr failed, http code: 400"}';
    const result = toChineseErrorMessage(
      new Error(raw),
      "专属音色创建失败，请检查网络后重新录制。"
    );
    expect(result).toBe(
      "专属音色创建失败，请检查网络后重新录制。"
    );
    expect(result).not.toMatch(/[{}"]|request_id|500|400|InternalError/i);
  });

  it("does not expose HTTP status codes in ordinary Chinese failures", () => {
    expect(
      toChineseErrorMessage(
        new Error("同步失败：502"),
        "同步没有完成，请稍后重试。"
      )
    ).toBe("同步没有完成，请稍后重试。");
    expect(
      toChineseErrorMessage(
        new Error("智能识图暂未完成：视觉模型返回 500"),
        "智能识图暂时不可用。"
      )
    ).toBe("智能识图暂时不可用。");
  });

  it("keeps a clean Chinese message from a structured error", () => {
    expect(
      toChineseErrorMessage(
        '{"error":"语音识别服务暂时不可用"}'
      )
    ).toBe("语音识别服务暂时不可用");
  });
});
