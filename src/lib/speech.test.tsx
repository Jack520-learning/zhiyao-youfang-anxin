// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumeSpeechFallbackNotice,
  getSpeechStatus,
  pauseSpeaking,
  preloadSpeech,
  resumeSpeaking,
  speakText,
  stopSpeaking,
  testVoiceMode,
  useSpeechRecognition
} from "./speech";
import { configureLanguage } from "./i18n";
import {
  closeSharedPlaybackAudioContext,
  sharePlaybackAudioContext
} from "./playbackAudioContext";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

class FakeRecognition {
  static instances: FakeRecognition[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onend: (() => void) | null = null;
  starts = 0;

  constructor() {
    FakeRecognition.instances.push(this);
  }

  start() {
    this.starts += 1;
  }

  stop() {}
}

function Harness() {
  const speech = useSpeechRecognition(() => undefined);
  return (
    <>
      <button type="button" onClick={speech.start}>
        start
      </button>
      <button type="button" onClick={speech.stop}>
        stop
      </button>
    </>
  );
}

describe("useSpeechRecognition hold behavior", () => {
  beforeEach(() => {
    FakeRecognition.instances = [];
    Object.assign(window, { SpeechRecognition: FakeRecognition });
    document.body.innerHTML = '<div id="root"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = "";
    configureLanguage("zh-CN", "mandarin", "");
  });

  it("restarts after a transient end while still held, and stops after release", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<Harness />));
    const buttons = document.querySelectorAll("button");
    await act(async () => buttons[0].click());
    expect(FakeRecognition.instances[0].starts).toBe(1);

    await act(async () => {
      FakeRecognition.instances[0].onend?.();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(FakeRecognition.instances[0].starts).toBe(2);

    await act(async () => buttons[1].click());
    await act(async () => {
      FakeRecognition.instances[0].onend?.();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(FakeRecognition.instances[0].starts).toBe(2);
    await act(async () => root.unmount());
  });

  it("uses the matching browser-recognition locale for Cantonese", async () => {
    configureLanguage("zh-CN", "cantonese", "");
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<Harness />));
    const buttons = document.querySelectorAll("button");
    await act(async () => buttons[0].click());
    expect(FakeRecognition.instances.at(-1)?.lang).toBe("zh-HK");
    await act(async () => root.unmount());
  });
});

describe("speech playback start", () => {
  afterEach(() => {
    stopSpeaking();
    closeSharedPlaybackAudioContext();
    configureLanguage("zh-CN", "mandarin", "");
    vi.unstubAllGlobals();
  });

  it("uses the exact fixed voice for each system voice mode", async () => {
    const expected = {
      warm: "longanhuan_v3.1",
      clear: "longxiaoxia_v3.1",
      male: "longanyang_v3.1",
      calm: "longcheng_v3.1"
    } as const;
    const requestedVoices: string[] = [];

    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          voiceMode: keyof typeof expected;
        };
        requestedVoices.push(expected[body.voiceMode]);
        return new Response(
          JSON.stringify({
            audioUrl: `https://audio.example/${body.voiceMode}.wav`,
            voice: expected[body.voiceMode]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );
    vi.stubGlobal("Audio", FakeAudio);

    for (const mode of ["warm", "clear", "male", "calm"] as const) {
      await expect(
        speakText(`固定音色测试-${mode}`, true, mode)
      ).resolves.toBe(true);
    }
    expect(requestedVoices).toEqual([
      expected.warm,
      expected.clear,
      expected.male,
      expected.calm
    ]);
  });

  it("keeps the clear male and calm male voices distinct at normal playback speed", async () => {
    const requestedModes: string[] = [];
    const audios: Array<{
      playbackRate: number;
      preservesPitch: boolean;
    }> = [];
    class FakeAudio {
      paused = false;
      currentTime = 0;
      playbackRate = 1;
      preservesPitch = true;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {
        audios.push(this);
      }
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          voiceMode: "male" | "calm";
        };
        requestedModes.push(body.voiceMode);
        return new Response(
          JSON.stringify({
            audioUrl: `https://audio.example/${body.voiceMode}.wav`,
            voice:
              body.voiceMode === "male"
                ? "longanyang_v3.1"
                : "longcheng_v3.1"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    await expect(
      speakText("清晰男声与沉稳男声区分测试", true, "male")
    ).resolves.toBe(true);
    await expect(
      speakText("沉稳男声正常语速测试", true, "calm")
    ).resolves.toBe(true);

    expect(requestedModes).toEqual(["male", "calm"]);
    expect(audios[0].playbackRate).toBe(1);
    expect(audios[1].playbackRate).toBe(1);
    expect(audios[1].preservesPitch).toBe(true);
  });

  it("previews every voice, including custom voices, in the active language scenario", async () => {
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as Record<
          string,
          unknown
        >;
        requests.push(body);
        return new Response(
          JSON.stringify({
            audioUrl: `https://audio.example/${String(body.locale)}-${String(body.voiceMode)}.wav`,
            voice:
              body.voiceMode === "custom"
                ? body.customVoiceId
                : "language-voice"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );
    vi.stubGlobal("Audio", FakeAudio);

    configureLanguage("en-US", "mandarin");
    await expect(
      testVoiceMode("custom", "qwen-audio-preview-en")
    ).resolves.toBe(true);
    const englishRequests = requests.filter(
      (request) => request.locale === "en-US"
    );
    expect(englishRequests[0]).toMatchObject({
      locale: "en-US",
      language: "en-US",
      voiceMode: "custom",
      customVoiceId: "qwen-audio-preview-en"
    });
    expect(
      englishRequests.map((request) => request.text).join("")
    ).toContain("personal health assistant");

    configureLanguage("ko-KR", "mandarin");
    await expect(testVoiceMode("warm")).resolves.toBe(true);
    const koreanRequests = requests.filter(
      (request) => request.locale === "ko-KR"
    );
    expect(koreanRequests[0]).toMatchObject({
      locale: "ko-KR",
      language: "ko-KR",
      voiceMode: "warm"
    });
    expect(
      koreanRequests.map((request) => request.text).join("")
    ).toContain("부드럽고 또렷한");

    configureLanguage("zh-CN", "sichuan");
    await expect(
      testVoiceMode("custom", "qwen-audio-preview-sc")
    ).resolves.toBe(true);
    const sichuanRequests = requests.filter(
      (request) =>
        request.customVoiceId === "qwen-audio-preview-sc"
    );
    expect(sichuanRequests[0]).toMatchObject({
      locale: "zh-CN",
      dialect: "sichuan",
      voiceMode: "custom",
      customVoiceId: "qwen-audio-preview-sc"
    });
    expect(
      sichuanRequests.map((request) => request.text).join("")
    ).toBe(
      "您好，这是您的专属健康助手。我会用您熟悉的声音，清楚、温和地为您朗读用药信息。"
    );
  });

  it("uses each message's input language for TTS independently of the interface language", async () => {
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as Record<
          string,
          unknown
        >;
        requests.push(body);
        return new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/per-message.wav",
            voice: "language-voice"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );
    vi.stubGlobal("Audio", FakeAudio);

    configureLanguage("zh-CN", "sichuan");
    await expect(
      speakText(
        "Hello, how should I take this medicine?",
        true,
        "warm",
        undefined,
        { locale: "en-US" }
      )
    ).resolves.toBe(true);
    const englishRequests = requests.filter(
      (request) => request.locale === "en-US"
    );
    expect(englishRequests[0]).toMatchObject({
      locale: "en-US",
      dialect: "mandarin",
      language: "en-US",
      dialectLabel: "English"
    });
    expect(
      englishRequests.map((request) => request.text).join(" ")
    ).toContain("how should I take");

    configureLanguage("en-US", "mandarin");
    await expect(
      speakText(
        "你好，这个药怎么吃？",
        true,
        "warm",
        undefined,
        {
          locale: "zh-CN",
          dialect: "sichuan",
          customDialectName: "成都话"
        }
      )
    ).resolves.toBe(true);
    const sichuanRequests = requests.filter(
      (request) => request.dialect === "sichuan"
    );
    expect(sichuanRequests[0]).toMatchObject({
      locale: "zh-CN",
      dialect: "sichuan",
      customDialectName: "成都话",
      language: "zh-CN",
      dialectLabel: "Sichuanese"
    });
  });

  it("does not play a mismatched voice returned by the service", async () => {
    let browserSpeechCalls = 0;
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/wrong.wav",
            voice: "wrong_female_voice"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );
    vi.stubGlobal("Audio", FakeAudio);
    Object.assign(window, {
      speechSynthesis: {
        cancel: () => undefined,
        speak: () => {
          browserSpeechCalls += 1;
        },
        getVoices: () => [],
        speaking: false,
        paused: false
      }
    });

    await expect(
      speakText("音色不匹配测试", true, "male")
    ).resolves.toBe(false);
    expect(browserSpeechCalls).toBe(0);
  });

  it("rejects an unregistered or mismatched custom voice", async () => {
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/wrong-custom.wav",
            voice: "qwen-audio-another-custom"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );
    vi.stubGlobal("Audio", FakeAudio);

    await expect(
      speakText(
        "专属音色校验",
        true,
        "custom",
        "qwen-audio-selected-custom"
      )
    ).resolves.toBe(false);
  });

  it("falls back to the default system voice when a custom voice has expired", async () => {
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          voiceMode?: string;
        };
        if (body.voiceMode === "custom") {
          return new Response(
            JSON.stringify({
              error: "专属音色失效",
              code: "CUSTOM_VOICE_INVALID"
            }),
            { status: 422, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/fallback-warm.wav",
            voice: "longanhuan_v3.1"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    await expect(
      speakText(
        "失效专属音色兜底",
        true,
        "custom",
        "qwen-audio-expired-test"
      )
    ).resolves.toBe(true);
    expect(consumeSpeechFallbackNotice()).toContain("已切换到温和女声");
  });

  it("aborts a pending speech request immediately when stopped", async () => {
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            requestSignal = init?.signal || undefined;
            requestSignal?.addEventListener(
              "abort",
              () =>
                reject(
                  new DOMException("语音朗读已停止", "AbortError")
                ),
              { once: true }
            );
          })
      )
    );

    const playback = speakText("停止朗读测试", true, "clear");
    expect(requestSignal).toBeDefined();
    expect(getSpeechStatus()).toBe("loading");
    stopSpeaking();

    await expect(playback).resolves.toBe(false);
    expect(requestSignal?.aborted).toBe(true);
    expect(getSpeechStatus()).toBe("idle");
  });

  it("handles an aborted background chunk prefetch without an unhandled rejection", async () => {
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    let prefetchedSignal: AbortSignal | undefined;
    let requestCount = 0;
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) => {
          requestCount += 1;
          if (requestCount === 1) {
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  audioUrl:
                    "https://audio.example/first-chunk.wav",
                  voice: "longanhuan_v3.1"
                }),
                {
                  status: 200,
                  headers: {
                    "Content-Type": "application/json"
                  }
                }
              )
            );
          }
          prefetchedSignal = init?.signal || undefined;
          return new Promise<Response>((_resolve, reject) => {
            prefetchedSignal?.addEventListener(
              "abort",
              () =>
                reject(
                  new DOMException(
                    "signal is aborted without reason",
                    "AbortError"
                  )
                ),
              { once: true }
            );
          });
        }
      )
    );
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    const nodeProcess = Reflect.get(
      globalThis,
      "process"
    ) as {
      on: (
        event: "unhandledRejection",
        listener: (reason: unknown) => void
      ) => void;
      off: (
        event: "unhandledRejection",
        listener: (reason: unknown) => void
      ) => void;
    };
    nodeProcess.on(
      "unhandledRejection",
      onUnhandled
    );
    try {
      await expect(
        speakText(
          "这是需要连续朗读的第一段内容，用来验证预取中止。".repeat(
            8
          ),
          true,
          "warm"
        )
      ).resolves.toBe(true);
      expect(prefetchedSignal).toBeDefined();
      stopSpeaking();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 0)
      );
      expect(unhandled).toHaveLength(0);
    } finally {
      nodeProcess.off(
        "unhandledRejection",
        onUnhandled
      );
      stopSpeaking();
    }
  });

  it("plays every chunk of a long answer through one audio element", async () => {
    const audios: FakeAudio[] = [];
    const requestedTexts: string[] = [];
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {
        audios.push(this);
      }
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          text?: string;
        };
        requestedTexts.push(body.text || "");
        return new Response(
          JSON.stringify({
            audioUrl: `https://audio.example/chunk-${requestedTexts.length}.wav`,
            voice: "longanhuan_v3.1"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );
    const states: string[] = [];
    const onChange = () => states.push(getSpeechStatus());
    window.addEventListener("speech-state-change", onChange);
    const text = [
      "这是需要连续朗读的第一段内容，用来检查长回答不会在分段时被误判为停止。".repeat(3),
      "这是第二段内容，应该在第一段结束后立即继续，不出现等待或丢失状态。".repeat(3),
      "这是最后一段内容，播放结束后才允许恢复空闲状态。".repeat(3)
    ].join("。");

    await expect(speakText(text, true, "warm")).resolves.toBe(true);
    expect(audios).toHaveLength(1);
    expect(getSpeechStatus()).toBe("speaking");
    expect(requestedTexts.length).toBeGreaterThan(1);
    const firstUrl = audios[0].src;

    states.length = 0;
    audios[0].onended?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(audios).toHaveLength(1);
    expect(audios[0].src).not.toBe(firstUrl);
    expect(states).not.toContain("idle");
    expect(getSpeechStatus()).toBe("speaking");
    let guard = 0;
    while (getSpeechStatus() !== "idle" && guard < 50) {
      audios[0].onended?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
      guard += 1;
    }
    expect(getSpeechStatus()).toBe("idle");
    expect(requestedTexts.join("")).toContain(
      "这是最后一段内容"
    );
    stopSpeaking();
    window.removeEventListener("speech-state-change", onChange);
  });

  it("lets a new answer take over without the previous answer ending the new playback", async () => {
    const audios: FakeAudio[] = [];
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {
        audios.push(this);
      }
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/switch.wav",
            voice: "longanhuan_v3.1"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(
      speakText(
        "旧回答内容很长，需要连续朗读，并准备切换到下一段回答。".repeat(8),
        true,
        "warm"
      )
    ).resolves.toBe(true);
    await expect(
      speakText("新的回答现在开始朗读。", true, "warm")
    ).resolves.toBe(true);
    expect(audios.length).toBeGreaterThanOrEqual(2);

    audios[0].onended?.();
    expect(getSpeechStatus()).toBe("speaking");
    audios[1].onended?.();
    expect(getSpeechStatus()).toBe("idle");
    stopSpeaking();
  });

  it("deduplicates background preparation for the same message and voice", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          audioUrl: "https://audio.example/prepared.wav",
          voice: "longanhuan_v3.1"
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await Promise.all([
      preloadSpeech("同一条回答朗读预取", "warm"),
      preloadSpeech("同一条回答朗读预取", "warm")
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses a short first audio chunk and reuses the same preloaded prefix for fast playback", async () => {
    const requestedTexts: string[] = [];
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          text?: string;
        };
        const text = body.text || "";
        requestedTexts.push(text);
        return new Response(
          JSON.stringify({
            audioUrl: `https://audio.example/chunk-${requestedTexts.length}.wav`,
            voice: "longanhuan_v3.1"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      })
    );
    const text =
      "这是专门检查朗读速度的首次分片内容，应该先播放一个很短的完整短语。" +
      "第二段会明显更长，用来确认后续语音仍然可以连续读取，不会把整段长回答重新塞回第一个请求里。" +
      "第三段继续补充说明，确保整个回答需要多个音频片段才能完整播放结束。";

    await preloadSpeech(text, "warm");
    const preloadedPrefix = requestedTexts[0];
    expect(preloadedPrefix.length).toBeLessThanOrEqual(28);
    expect(preloadedPrefix).toMatch(/[，。！？；,.!?;]$/);

    await expect(
      speakText(text, true, "warm")
    ).resolves.toBe(true);
    expect(requestedTexts[1]).not.toBe(preloadedPrefix);
    expect(
      requestedTexts.filter(
        (item) => item === preloadedPrefix
      )
    ).toHaveLength(1);
    stopSpeaking();
  });

  it("reads the general-knowledge notice only once", async () => {
    const spokenTexts: string[] = [];
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          text?: string;
        };
        spokenTexts.push(body.text || "");
        return new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/notice.wav",
            voice: "longanhuan_v3.1"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    await expect(
      speakText(
        "温馨提示：这个问题与健康用药无关，以下仅作一般常识参考。\n\n温馨提示：这个问题与健康用药无关，以下仅作一般常识参考。\n\n天空呈蓝色。",
        true,
        "warm"
      )
    ).resolves.toBe(true);
    const spokenText = spokenTexts.join("");
    expect(spokenText.match(/温馨提示/g)).toHaveLength(1);
    expect(spokenText).toContain("天空呈蓝色");
  });

  it("never substitutes an unregistered browser voice when cloud synthesis fails", async () => {
    let spoken = 0;
    class FakeUtterance {
      lang = "";
      rate = 1;
      pitch = 1;
      voice: { name?: string } | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    Object.assign(window, {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: {
        paused: false,
        cancel: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
        speak: (utterance: FakeUtterance) => {
          spoken += 1;
        },
        getVoices: () => [
          { lang: "zh-CN", name: "Microsoft Yunxi" },
          { lang: "zh-CN", name: "Microsoft Huihui" }
        ]
      }
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: "暂时不可用" }), {
          status: 502,
          headers: { "Content-Type": "application/json" }
        })
      )
    );

    await expect(
      speakText("禁用未知音色", true, "warm")
    ).resolves.toBe(false);
    expect(spoken).toBe(0);
    expect(getSpeechStatus()).toBe("idle");
  });

  it("sends language and dialect to TTS and isolates cached audio by scenario", async () => {
    const requests: Array<Record<string, unknown>> = [];
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    Object.assign(window, {
      speechSynthesis: {
        cancel: () => undefined,
        getVoices: () => []
      }
    });
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as Record<
          string,
          unknown
        >;
        requests.push(body);
        return new Response(
          JSON.stringify({
            audioUrl: `https://audio.example/${requests.length}.wav`,
            voice: `voice-${requests.length}`,
            voiceSource: "language",
            dialectVoiceConfigured: true
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      })
    );
    const text = "多场景朗读缓存隔离测试";

    configureLanguage("zh-CN", "sichuan", "成都话");
    await expect(speakText(text, true, "warm")).resolves.toBe(true);
    configureLanguage("zh-CN", "cantonese", "");
    await expect(speakText(text, true, "warm")).resolves.toBe(true);
    configureLanguage("en-US", "mandarin", "");
    await expect(speakText(text, true, "warm")).resolves.toBe(true);

    expect(requests).toHaveLength(3);
    expect(requests[0]).toMatchObject({
      locale: "zh-CN",
      dialect: "sichuan",
      customDialectName: "成都话",
      language: "zh-CN",
      dialectLabel: "Sichuanese"
    });
    expect(requests[1]).toMatchObject({
      locale: "zh-CN",
      dialect: "cantonese",
      language: "zh-HK",
      dialectLabel: "Cantonese"
    });
    expect(requests[2]).toMatchObject({
      locale: "en-US",
      dialect: "mandarin",
      language: "en-US",
      dialectLabel: "English"
    });
  });

  it("uses a compatible browser voice while keeping dialect wording when the dedicated dialect voice is unavailable", async () => {
    let spoken = 0;
    let spokenText = "";
    class FakeUtterance {
      lang = "";
      rate = 1;
      pitch = 1;
      voice: { name?: string } | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    Object.assign(window, {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: {
        paused: false,
        cancel: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
        speak: (utterance: FakeUtterance) => {
          spoken += 1;
          spokenText = utterance.text;
          utterance.onend?.();
        },
        getVoices: () => [
          { lang: "zh-CN", name: "Microsoft Xiaoxiao" }
        ]
      }
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: "方言音色尚未配置",
            code: "DIALECT_VOICE_UNAVAILABLE"
          }),
          {
            status: 422,
            headers: { "Content-Type": "application/json" }
          }
        )
      )
    );

    configureLanguage("zh-CN", "sichuan", "");
    await expect(
      speakText("莫慌哈，按医嘱服药。", true, "warm")
    ).resolves.toBe(true);
    expect(spoken).toBe(1);
    expect(spokenText).toContain("莫慌");
  });

  it("plays a server fallback voice when the selected fixed voice is temporarily unavailable", async () => {
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    const requests: Array<Record<string, unknown>> = [];
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || "{}")) as Record<
          string,
          unknown
        >;
        requests.push(body);
        return new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/fallback.wav",
            voice: "longanhuan_v3.1",
            requestedVoice: "longxiaoxia_v3.1",
            fallbackFromVoice: "longxiaoxia_v3.1",
            voiceSource: "fallback",
            dialectVoiceConfigured: true
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    configureLanguage("zh-CN", "mandarin", "");
    await expect(
      speakText("备用音色播放测试", true, "clear")
    ).resolves.toBe(true);
    expect(requests[0]).toMatchObject({ voiceMode: "clear" });
    expect(consumeSpeechFallbackNotice()).toBe("");
  });

  it("creates a fresh request instead of reusing an aborted request during rapid retries", async () => {
    let fetchCount = 0;
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.resolve();
      }
      pause() {
        this.paused = true;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        fetchCount += 1;
        if (fetchCount === 1) {
          return await new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () =>
                reject(
                  new DOMException("Aborted", "AbortError")
                ),
              { once: true }
            );
          });
        }
        return new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/retry.wav",
            voice: "longanhuan_v3.1",
            voiceSource: "language",
            dialectVoiceConfigured: true
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    const first = speakText("并发音色重试测试", true, "warm");
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = speakText("并发音色重试测试", true, "warm");

    await expect(second).resolves.toBe(true);
    await expect(first).resolves.toBe(false);
    expect(fetchCount).toBe(2);
  });

  it("handles pause/resume playback failures without throwing", async () => {
    let playCount = 0;
    class FakeAudio {
      paused = false;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        playCount += 1;
        if (playCount === 1) return Promise.resolve();
        this.paused = false;
        return Promise.reject(new Error("playback blocked"));
      }
      pause() {
        this.paused = true;
      }
    }
    vi.stubGlobal("Audio", FakeAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/pause.wav",
            voice: "longanhuan_v3.1",
            voiceSource: "language",
            dialectVoiceConfigured: true
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(
      speakText("暂停继续异常测试", true, "warm")
    ).resolves.toBe(true);
    expect(pauseSpeaking()).toBe(true);
    await expect(resumeSpeaking()).resolves.toBe(false);
  });

  it("clears a failed audio element so the next voice selection starts cleanly", async () => {
    class FailingAudio {
      paused = true;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.reject(new Error("audio device unavailable"));
      }
      pause() {}
    }
    vi.stubGlobal("Audio", FailingAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/failing.wav",
            voice: "longanhuan_v3.1"
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(
      speakText("播放失败后的状态恢复", true, "warm")
    ).resolves.toBe(false);
    expect(getSpeechStatus()).toBe("idle");
    expect(pauseSpeaking()).toBe(false);
  });

  it("lets login-page wake speech fall back to browser speech when autoplay blocks server audio", async () => {
    class BlockedAudio {
      paused = true;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        return Promise.reject(
          new DOMException(
            "playback requires user activation",
            "NotAllowedError"
          )
        );
      }
      pause() {}
    }
    class FakeUtterance {
      lang = "";
      rate = 1;
      pitch = 1;
      voice: { name?: string } | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    let spokenUtterance: FakeUtterance | undefined;
    Object.assign(window, {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: {
        paused: false,
        cancel: () => undefined,
        speak: (utterance: FakeUtterance) => {
          spokenUtterance = utterance;
        },
        getVoices: () => []
      }
    });
    vi.stubGlobal("Audio", BlockedAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/login.wav",
            voice: "longanhuan_v3.1"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
      )
    );

    await expect(
      speakText(
        "我在。请先选择登录身份。",
        true,
        "warm",
        undefined,
        {
          locale: "zh-CN",
          dialect: "mandarin",
          allowBrowserFallback: true,
          resolveBrowserFallbackOnStart: true
        }
      )
    ).resolves.toBe(true);
    expect(spokenUtterance?.text).toContain(
      "请先选择登录身份"
    );
    expect(getSpeechStatus()).toBe("speaking");
    spokenUtterance?.onend?.();
    expect(getSpeechStatus()).toBe("idle");
  });

  it("plays login wake speech through the running wake audio context without autoplay", async () => {
    let startedSources = 0;
    const finishCallbacks: Array<() => void> = [];
    let constructedAudio = 0;
    class FailingAudio {
      constructor() {
        constructedAudio += 1;
      }
      play() {
        return Promise.reject(
          new DOMException("autoplay blocked", "NotAllowedError")
        );
      }
      pause() {}
    }
    class FakeSource {
      buffer: unknown = null;
      onended: (() => void) | null = null;
      connect() {}
      disconnect() {}
      start() {
        startedSources += 1;
        finishCallbacks.push(() => this.onended?.());
      }
      stop() {}
    }
    const fakeContext = {
      state: "running",
      destination: {},
      createBufferSource: () => new FakeSource(),
      decodeAudioData: async () => ({ length: 1 }),
      suspend: async () => undefined,
      resume: async () => undefined,
      close: async () => undefined
    } as unknown as AudioContext;
    sharePlaybackAudioContext(fakeContext);
    vi.stubGlobal("Audio", FailingAudio);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/tts-audio")) {
          return new Response(new Uint8Array([1, 2, 3]), {
            status: 200,
            headers: { "Content-Type": "audio/mpeg" }
          });
        }
        return new Response(
          JSON.stringify({
            audioUrl: "https://audio.example/login.wav",
            voice: "longanhuan_v3.1"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      })
    );

    await expect(
      speakText(
        "我在。请先选择登录身份。",
        true,
        "warm",
        undefined,
        {
          locale: "zh-CN",
          dialect: "mandarin",
          preferSharedAudioContext: true
        }
      )
    ).resolves.toBe(true);
    expect(startedSources).toBe(1);
    expect(constructedAudio).toBe(0);
    expect(
      vi.mocked(fetch).mock.calls.some(([url]) =>
        String(url).startsWith("/api/tts-audio?url=")
      )
    ).toBe(true);
    expect(getSpeechStatus()).toBe("speaking");
    finishCallbacks[0]?.();
    expect(getSpeechStatus()).toBe("idle");
  });

  it("never rejects when the browser speech fallback itself throws", async () => {
    class FakeUtterance {
      lang = "";
      rate = 1;
      pitch = 1;
      voice: { name?: string } | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    Object.assign(window, {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: {
        paused: false,
        cancel: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
        speak: () => {
          throw new Error("browser speech synthesis crashed");
        },
        getVoices: () => []
      }
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: "服务暂时不可用" }), {
          status: 502,
          headers: { "Content-Type": "application/json" }
        })
      )
    );

    configureLanguage("en-US", "mandarin", "");
    await expect(
      speakText("English fallback failure", true, "warm")
    ).resolves.toBe(false);
    expect(getSpeechStatus()).toBe("idle");
  });
});
