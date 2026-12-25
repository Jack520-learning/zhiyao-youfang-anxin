// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureLanguage } from "./i18n";
import {
  useQwenSpeechRecognition,
  type QwenSpeechMetadata
} from "./qwenSpeech";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static emitAudio = false;
  state: RecordingState = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor() {
    FakeMediaRecorder.instances.push(this);
  }

  start() {
    this.state = "recording";
    if (FakeMediaRecorder.emitAudio) {
      this.ondataavailable?.({
        data: new Blob(["recorded voice"], { type: "audio/webm" })
      } as BlobEvent);
    }
  }

  stop() {
    this.state = "inactive";
    this.onstop?.();
  }

  static isTypeSupported() {
    return true;
  }
}

function Harness({
  detectDialect = false,
  credentialMode = false,
  autoLanguage = true,
  context = "",
  speechStartFrames,
  silenceStopMs,
  onResult
}: {
  detectDialect?: boolean;
  credentialMode?: boolean;
  autoLanguage?: boolean;
  context?: string;
  speechStartFrames?: number;
  silenceStopMs?: number;
  onResult?: (text: string, metadata?: QwenSpeechMetadata) => void;
}) {
  const speech = useQwenSpeechRecognition(
    (text, metadata) => onResult?.(text, metadata),
    {
      detectDialect,
      credentialMode,
      autoLanguage,
      context,
      speechStartFrames,
      silenceStopMs
    }
  );
  return (
    <>
      <button type="button" onClick={speech.start}>
        start
      </button>
      <button type="button" onClick={speech.stop}>
        stop
      </button>
      <button type="button" onClick={speech.cancel}>
        cancel
      </button>
      <output>{speech.listening ? "held" : "released"}</output>
      <span id="speech-starting">
        {speech.starting ? "starting" : "idle"}
      </span>
      <span id="speech-error">{speech.error}</span>
    </>
  );
}

describe("useQwenSpeechRecognition hold behavior", () => {
  beforeEach(() => {
    FakeMediaRecorder.instances = [];
    FakeMediaRecorder.emitAudio = false;
    Object.assign(window, { MediaRecorder: FakeMediaRecorder });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop: () => undefined }]
        })
      }
    });
    document.body.innerHTML = '<div id="root"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = "";
    configureLanguage("zh-CN", "mandarin", "");
    vi.unstubAllGlobals();
  });

  it("keeps recording beyond the old two-second cutoff and stops on release", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<Harness />));
    const buttons = document.querySelectorAll("button");

    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(FakeMediaRecorder.instances[0].state).toBe("recording");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    });
    expect(FakeMediaRecorder.instances[0].state).toBe("recording");
    expect(document.querySelector("output")?.textContent).toBe("held");

    await act(async () => buttons[1].click());
    expect(FakeMediaRecorder.instances[0].state).toBe("inactive");
    expect(document.querySelector("output")?.textContent).toBe("released");
    await act(async () => root.unmount());
  });

  it("does not end the first recording because of a brief noise spike", async () => {
    FakeMediaRecorder.emitAudio = true;
    let amplitude = 128;
    class FakeAnalyser {
      fftSize = 1024;
      getByteTimeDomainData(samples: Uint8Array) {
        samples.fill(amplitude);
      }
    }
    class FakeAudioContext {
      state = "running";
      createMediaStreamSource() {
        return {
          connect: () => undefined
        };
      }
      createAnalyser() {
        return new FakeAnalyser();
      }
      resume() {
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ text: "登录" }), {
          status: 200,
          headers: {
            "Content-Type": "application/json"
          }
        })
      )
    );
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <Harness silenceStopMs={350} />
      );
    });
    const buttons =
      document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) =>
        setTimeout(resolve, 30)
      );
    });

    amplitude = 150;
    await act(async () => {
      await new Promise((resolve) =>
        setTimeout(resolve, 160)
      );
    });
    amplitude = 128;
    await act(async () => {
      await new Promise((resolve) =>
        setTimeout(resolve, 600)
      );
    });
    expect(
      FakeMediaRecorder.instances[0].state
    ).toBe("recording");

    amplitude = 150;
    await act(async () => {
      await new Promise((resolve) =>
        setTimeout(resolve, 520)
      );
    });
    amplitude = 128;
    await act(async () => {
      await new Promise((resolve) =>
        setTimeout(resolve, 480)
      );
    });
    expect(
      FakeMediaRecorder.instances[0].state
    ).toBe("inactive");
    await act(async () => root.unmount());
  });

  it("asks the speech service to detect the spoken language while keeping the dialect hint", async () => {
    FakeMediaRecorder.emitAudio = true;
    configureLanguage("zh-CN", "sichuan", "成都话");
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        requests.push(
          JSON.parse(String(init?.body || "{}")) as Record<string, unknown>
        );
        return new Response(JSON.stringify({ text: "氨氯地平" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<Harness />));
    const buttons = document.querySelectorAll("button");

    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 360));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      locale: "zh-CN",
      dialect: "sichuan",
      customDialectName: "成都话",
      autoLanguage: true
    });
    await act(async () => root.unmount());
  });

  it("requests dialect detection for no-transcript voice input and forwards the detected dialect", async () => {
    FakeMediaRecorder.emitAudio = true;
    const results: Array<{
      text: string;
      metadata?: QwenSpeechMetadata;
    }> = [];
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        requests.push(
          JSON.parse(String(init?.body || "{}")) as Record<string, unknown>
        );
        return new Response(
          JSON.stringify({
            text: "这个药怎么吃",
            detectedDialect: "四川话"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <Harness
          detectDialect
          onResult={(text, metadata) =>
            results.push({ text, metadata })
          }
        />
      );
    });
    const buttons = document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 360));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(requests[0]).toMatchObject({
      autoLanguage: true,
      detectDialect: true
    });
    expect(results.at(-1)?.text).toBe("这个药怎么吃");
    expect(results.at(-1)?.metadata).toMatchObject({
      detectedDialect: "四川话",
      audioMimeType: "audio/webm"
    });
    expect(results.at(-1)?.metadata?.audioDataUrl).toMatch(
      /^data:audio\/webm;base64,/
    );
    expect(results.at(-1)?.metadata?.audioDurationMs).toBeGreaterThanOrEqual(
      0
    );
    await act(async () => root.unmount());
  });

  it("passes credential dictation mode for account, password and family code input", async () => {
    FakeMediaRecorder.emitAudio = true;
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        requests.push(
          JSON.parse(String(init?.body || "{}")) as Record<string, unknown>
        );
        return new Response(JSON.stringify({ text: "A B C 1 2 3" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(<Harness credentialMode />);
    });
    const buttons = document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 360));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      autoLanguage: true,
      credentialMode: true
    });
    await act(async () => root.unmount());
  });

  it("sends scenario vocabulary and can force Chinese for short login replies", async () => {
    FakeMediaRecorder.emitAudio = true;
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        requests.push(
          JSON.parse(String(init?.body || "{}")) as Record<string, unknown>
        );
        return new Response(JSON.stringify({ text: "有账号" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <Harness
          autoLanguage={false}
          context="有账号、没有账号、登录、注册"
        />
      );
    });
    const buttons = document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 360));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(requests[0]).toMatchObject({
      autoLanguage: false,
      context: "有账号、没有账号、登录、注册"
    });
    await act(async () => root.unmount());
  });

  it("reports an empty recording without calling speech recognition", async () => {
    FakeMediaRecorder.emitAudio = true;
    const results: QwenSpeechMetadata[] = [];
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <Harness
          detectDialect
          onResult={(_text, metadata) => {
            if (metadata) results.push(metadata);
          }}
        />
      );
    });
    const buttons = document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(results.at(-1)).toMatchObject({
      emptyAudio: true,
      audioMimeType: "audio/webm"
    });
    expect(results.at(-1)?.audioDurationMs).toBeLessThan(300);
    await act(async () => root.unmount());
  });

  it("returns control to continuous listening when the service returns no text", async () => {
    FakeMediaRecorder.emitAudio = true;
    const results: QwenSpeechMetadata[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ text: "" }), {
          status: 200,
          headers: {
            "Content-Type": "application/json"
          }
        })
      )
    );
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <Harness
          onResult={(_text, metadata) => {
            if (metadata) results.push(metadata);
          }}
        />
      );
    });
    const buttons =
      document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) =>
        setTimeout(resolve, 360)
      );
    });
    expect(
      document.getElementById("speech-starting")
        ?.textContent
    ).toBe("idle");
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) =>
        setTimeout(resolve, 30)
      );
    });

    expect(results.at(-1)).toMatchObject({
      emptyAudio: true
    });
    expect(
      document.getElementById("speech-error")
        ?.textContent
    ).toContain("没有识别到说话内容");
    expect(
      document.querySelector("output")?.textContent
    ).toBe("released");
    await act(async () => root.unmount());
  });

  it("drops a pending transcription after cancellation and accepts the next recording", async () => {
    FakeMediaRecorder.emitAudio = true;
    const results: string[] = [];
    let resolveRequest: ((response: Response) => void) | undefined;
    let requestSignal: AbortSignal | undefined;
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) => {
        requestSignal = init?.signal || undefined;
        return (
        new Promise<Response>((resolve) => {
          resolveRequest = resolve;
        })
        );
      }
    );
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <Harness
          detectDialect
          onResult={(text) => results.push(text)}
        />
      );
    });
    const buttons = document.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 360));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 80));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttons[2].click();
      resolveRequest?.(
        new Response(JSON.stringify({ text: "不应返回的旧话" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
      );
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(results).toEqual([]);
    expect(requestSignal?.aborted).toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ text: "下一句正常语音" }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
      )
    );
    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 360));
    });
    await act(async () => {
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 80));
    });
    expect(results).toEqual(["下一句正常语音"]);
    await act(async () => root.unmount());
  });

  it("does not let a delayed old recorder callback stop the next recording stream", async () => {
    class DelayedMediaRecorder extends FakeMediaRecorder {
      stop() {
        this.state = "inactive";
      }
    }
    Object.assign(window, {
      MediaRecorder: DelayedMediaRecorder
    });
    const streams = [
      { stopped: false },
      { stopped: false }
    ];
    let streamIndex = 0;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          const index = streamIndex;
          streamIndex += 1;
          return {
            getTracks: () => [
              {
                stop: () => {
                  streams[index].stopped = true;
                }
              }
            ]
          };
        }
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<Harness />));
    const buttons = document.querySelectorAll("button");

    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    const oldRecorder =
      FakeMediaRecorder.instances[0];
    await act(async () => buttons[2].click());
    expect(streams[0].stopped).toBe(true);

    await act(async () => {
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(FakeMediaRecorder.instances).toHaveLength(2);
    expect(document.querySelector("output")?.textContent).toBe(
      "held"
    );

    await act(async () => {
      oldRecorder.onstop?.();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(streams[1].stopped).toBe(false);
    expect(document.querySelector("output")?.textContent).toBe(
      "held"
    );
    await act(async () => root.unmount());
  });
});
