import { spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const baseUrl =
  process.env.ZHIYAO_E2E_URL || "http://127.0.0.1:8788";
const outputDir = resolve(
  process.argv[2] || "docs/screenshots"
);
const chromePath =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
mkdirSync(outputDir, { recursive: true });

const sleep = (ms) =>
  new Promise((resolvePromise) =>
    setTimeout(resolvePromise, ms)
  );

async function api(path, init = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { text };
  }
  if (!response.ok) {
    throw new Error(
      `API ${init.method || "GET"} ${path}: ${response.status} ${text.slice(
        0,
        300
      )}`
    );
  }
  return payload;
}

async function prepareDemoFamily() {
  const suffix = Date.now().toString().slice(-6);
  const familyCode = `C${suffix}`;
  const password = `Zy#${suffix}Aa`;
  const accounts = {
    elder: {
      role: "elder",
      username: `shot_elder_${suffix}`,
      displayName: "李阿姨",
      password,
      familyCode
    },
    family: {
      role: "family",
      username: `shot_family_${suffix}`,
      displayName: "刘女士",
      password,
      familyCode
    },
    admin: {
      role: "admin",
      username: `shot_admin_${suffix}`,
      displayName: "演示管理员",
      password,
      familyCode: ""
    }
  };

  const elderSession = await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(accounts.elder)
  });
  const database = JSON.parse(
    readFileSync(
      resolve("data/runtime/store.json"),
      "utf8"
    )
  );
  const templateSnapshot = Object.values(
    database.families || {}
  )
    .map((family) => family?.snapshot)
    .find(Boolean);
  if (!templateSnapshot) {
    throw new Error("没有可用的家庭快照模板");
  }

  const createdAt = new Date().toISOString();
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai"
  }).format(new Date());
  const medications = [
    {
      id: `shot-med-amlodipine-${suffix}`,
      name: "苯磺酸氨氯地平片",
      genericName: "氨氯地平",
      ingredients: ["氨氯地平"],
      dosage: "1片",
      strength: "5 mg",
      dosageForm: "片剂",
      category: "降压药",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "按处方服用",
      remainingDoses: 14,
      refillReminderDays: 3,
      startDate: dateKey,
      status: "active",
      reminderEnabled: true,
      source: {
        type: "prescription",
        title: "已确认处方",
        capturedAt: createdAt,
        confirmed: true
      },
      confidence: 0.98,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: `shot-med-atorvastatin-${suffix}`,
      name: "阿托伐他汀钙片",
      genericName: "阿托伐他汀",
      ingredients: ["阿托伐他汀钙"],
      dosage: "1片",
      strength: "20 mg",
      dosageForm: "片剂",
      category: "调脂药",
      frequency: "每日 1 次",
      times: ["20:00"],
      relation: "睡前",
      instructions: "按处方服用",
      remainingDoses: 9,
      refillReminderDays: 3,
      startDate: dateKey,
      status: "active",
      reminderEnabled: true,
      source: {
        type: "prescription",
        title: "已确认处方",
        capturedAt: createdAt,
        confirmed: true
      },
      confidence: 0.98,
      createdAt,
      updatedAt: createdAt
    },
    {
      id: `shot-med-aspirin-${suffix}`,
      name: "阿司匹林肠溶片",
      genericName: "阿司匹林",
      ingredients: ["阿司匹林"],
      dosage: "1片",
      strength: "100 mg",
      dosageForm: "肠溶片",
      category: "抗血小板药",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "整片吞服，不要掰开或嚼碎",
      remainingDoses: 12,
      refillReminderDays: 3,
      startDate: dateKey,
      status: "active",
      reminderEnabled: true,
      source: {
        type: "prescription",
        title: "已确认处方",
        capturedAt: createdAt,
        confirmed: true
      },
      confidence: 0.98,
      createdAt,
      updatedAt: createdAt
    }
  ];

  const snapshot = {
    ...structuredClone(templateSnapshot),
    version: 1,
    familyCode,
    updatedAt: createdAt,
    elderName: "李阿姨",
    profile: {
      age: 72,
      conditions: ["高血压", "高血脂"],
      allergies: ["青霉素"],
      timeZone: "Asia/Shanghai",
      visionPreference: "standard",
      healthProfileCompleted: true,
      healthProfilePromptSeen: true,
      voiceEnabled: true,
      updatedAt: createdAt,
      sex: "female",
      heightCm: 162,
      weightKg: 61,
      kidneyFunction: "normal",
      liverFunction: "normal",
      swallowingDifficulty: false,
      alcoholUse: "none",
      medicalRecordSummary:
        "高血压规律复诊，目前血压控制稳定。"
    },
    consent: {
      shareMedicationSummary: true,
      shareMissedDose: true,
      shareEmergency: true,
      shareHighRisk: true
    },
    medications,
    doseEvents: [],
    riskChecks: [],
    emergencyContacts: [],
    familyAlerts: [],
    discomfortRecords: [],
    medicationChanges: [],
    familyReplies: [],
    conversationGroups: [],
    conversations: [],
    conversationDeletedAt: "",
    activeConversationId: "",
    intakeDraft: null,
    preferences: {
      ...templateSnapshot.preferences,
      locale: "zh-CN",
      chineseDialect: "mandarin",
      customDialectName: "",
      activeLearnedDialectId: "",
      learnedDialects: [],
      customVoices: [],
      customVoiceId: "",
      customVoiceName: "",
      voiceMode: "warm",
      soundEnabled: true,
      remindersEnabled: true,
      fontScale: "standard",
      highContrast: false,
      assistantMemories: [],
      assistantMemoryTombstones: {}
    }
  };

  await api("/api/sync", {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${elderSession.token}`
    },
    body: JSON.stringify(snapshot)
  });

  await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(accounts.family)
  });
  await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(accounts.admin)
  });

  await api(`/api/family/${familyCode}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${elderSession.token}`
    },
    body: JSON.stringify({
      senderName: "李阿姨",
      message: "今晚八点的药我放在桌上了，您放心。",
      kind: "message",
      id: `shot-message-${suffix}`,
      direction: "elder-to-family",
      recipientName: "家属"
    })
  }).catch(() => undefined);

  return accounts;
}

function currentProjectAccounts() {
  const required = [
    "ZHIYAO_CAPTURE_ELDER_USERNAME",
    "ZHIYAO_CAPTURE_ELDER_PASSWORD",
    "ZHIYAO_CAPTURE_FAMILY_USERNAME",
    "ZHIYAO_CAPTURE_FAMILY_PASSWORD",
    "ZHIYAO_CAPTURE_ADMIN_USERNAME",
    "ZHIYAO_CAPTURE_ADMIN_PASSWORD"
  ];
  const missing = required.filter(
    (key) => !String(process.env[key] || "").trim()
  );
  if (missing.length) {
    throw new Error(
      `当前项目真实数据截图缺少环境变量：${missing.join(", ")}`
    );
  }
  return {
    elder: {
      role: "elder",
      username: process.env.ZHIYAO_CAPTURE_ELDER_USERNAME,
      displayName: "",
      password: process.env.ZHIYAO_CAPTURE_ELDER_PASSWORD,
      familyCode:
        process.env.ZHIYAO_CAPTURE_FAMILY_CODE || ""
    },
    family: {
      role: "family",
      username: process.env.ZHIYAO_CAPTURE_FAMILY_USERNAME,
      displayName: "",
      password: process.env.ZHIYAO_CAPTURE_FAMILY_PASSWORD,
      familyCode:
        process.env.ZHIYAO_CAPTURE_FAMILY_CODE || ""
    },
    admin: {
      role: "admin",
      username: process.env.ZHIYAO_CAPTURE_ADMIN_USERNAME,
      displayName: "",
      password: process.env.ZHIYAO_CAPTURE_ADMIN_PASSWORD,
      familyCode: ""
    }
  };
}

async function waitForDebugger(port) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(
        `http://127.0.0.1:${port}/json`
      );
      const targets = await response.json();
      const page = targets.find(
        (target) => target.type === "page"
      );
      if (page?.webSocketDebuggerUrl) {
        return page.webSocketDebuggerUrl;
      }
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome 调试端口未就绪");
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.sequence = 0;
    this.pending = new Map();
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(
          new Error(JSON.stringify(message.error))
        );
      } else {
        pending.resolve(message.result || {});
      }
    });
  }

  async open() {
    if (this.socket.readyState === WebSocket.OPEN) return;
    await new Promise((resolvePromise, reject) => {
      this.socket.addEventListener(
        "open",
        resolvePromise,
        { once: true }
      );
      this.socket.addEventListener("error", reject, {
        once: true
      });
    });
  }

  send(method, params = {}) {
    const id = ++this.sequence;
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, {
        resolve: resolvePromise,
        reject
      });
      this.socket.send(
        JSON.stringify({ id, method, params })
      );
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true
    });
    if (response.exceptionDetails) {
      throw new Error(
        response.exceptionDetails.text ||
          "浏览器脚本执行失败"
      );
    }
    return response.result?.value;
  }

  async viewport(width, height, mobile = false) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile
    });
    await sleep(350);
  }

  async screenshot(fileName) {
    await sleep(500);
    const result = await this.send(
      "Page.captureScreenshot",
      {
        format: "png",
        fromSurface: true,
        captureBeyondViewport: false
      }
    );
    const path = join(outputDir, fileName);
    writeFileSync(
      path,
      Buffer.from(result.data, "base64")
    );
    return path;
  }
}

async function waitFor(
  client,
  expression,
  timeout = 15000
) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (await client.evaluate(expression)) return;
    } catch {
      // Page may be navigating.
    }
    await sleep(100);
  }
  throw new Error(`等待页面超时：${expression}`);
}

async function launchBrowser(port) {
  const profileDir = mkdtempSync(
    join(tmpdir(), "zhiyao-shot-")
  );
  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--hide-scrollbars",
      `--lang=zh-CN`,
      `${baseUrl}/`
    ],
    { stdio: "ignore", windowsHide: true }
  );
  const client = new CdpClient(
    await waitForDebugger(port)
  );
  await client.open();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Browser.grantPermissions", {
    origin: baseUrl,
    permissions: ["audioCapture", "notifications"]
  });
  return {
    client,
    close() {
      client.socket.close();
      chrome.kill();
      const cleanup = setTimeout(() => {
        try {
          rmSync(profileDir, {
            recursive: true,
            force: true
          });
        } catch {
          // Chrome can hold profile files briefly after exit.
        }
      }, 800);
      cleanup.unref?.();
    }
  };
}

async function login(client, account) {
  await client.send("Page.navigate", {
    url: `${baseUrl}/`
  });
  await waitFor(
    client,
    "document.querySelector('.auth-card') !== null"
  );
  if (account.role === "elder") {
    await client.evaluate(
      "localStorage.setItem('zhiyao-wake-enabled', '0')"
    );
  }
  const label =
    account.role === "admin"
      ? "后台管理员登录"
      : account.role === "family"
        ? "我是家属"
        : "我是老人";
  const selector =
    account.role === "admin"
      ? ".auth-admin-entry button"
      : ".auth-identity-gate .auth-role-choice button";
  await client.evaluate(`(() => {
    const element = [...document.querySelectorAll(${JSON.stringify(
      selector
    )})].find((item) =>
      item.textContent?.includes(${JSON.stringify(label)})
    );
    if (!element) throw new Error("找不到登录身份");
    element.click();
  })()`);
  await waitFor(
    client,
    "document.querySelector('input[autocomplete=\"username\"]') !== null"
  );
  await client.evaluate(`(() => {
    const field = document.querySelector(
      'input[autocomplete="username"]'
    );
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    setter?.call(field, ${JSON.stringify(
      account.username
    )});
    field.dispatchEvent(
      new Event("input", { bubbles: true })
    );
    const password = document.querySelector(
      "input[type='password']"
    );
    setter?.call(password, ${JSON.stringify(
      account.password
    )});
    password.dispatchEvent(
      new Event("input", { bubbles: true })
    );
  })()`);
  const submitText =
    account.role === "admin"
      ? "进入后台管理端"
      : account.role === "family"
        ? "进入家属端"
        : "进入老人端";
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll(
      "button[type='submit']"
    )].find((item) =>
      item.textContent?.includes(${JSON.stringify(
        submitText
      )})
    );
    if (!button) throw new Error("找不到登录按钮");
    button.click();
  })()`);
  const expected =
    account.role === "admin"
      ? "/admin"
      : account.role === "family"
        ? "/family"
        : "/today";
  await waitFor(
    client,
    `location.pathname === ${JSON.stringify(expected)}`,
    20000
  );
}

async function navigate(client, path) {
  await client.evaluate(`(() => {
    history.pushState({}, "", ${JSON.stringify(path)});
    window.dispatchEvent(new PopStateEvent("popstate"));
  })()`);
  await waitFor(
    client,
    `location.pathname === ${JSON.stringify(
      path.split("?")[0]
    )}`
  );
}

async function sendChat(client, text) {
  const before = await client.evaluate(
    "document.querySelectorAll('.message.assistant:not(.streaming)').length"
  );
  await client.evaluate(`(() => {
    const field = document.querySelector(
      ".ai-search-field textarea"
    );
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    setter?.call(field, ${JSON.stringify(text)});
    field.dispatchEvent(
      new Event("input", { bubbles: true })
    );
    document.querySelector(
      "button[aria-label='发送']"
    )?.click();
  })()`);
  await waitFor(
    client,
    `document.querySelectorAll('.message.assistant:not(.streaming)').length > ${before} && document.querySelector("button[aria-label='发送']") !== null`,
    45000
  );
}

async function main() {
  const accounts =
    process.env.ZHIYAO_CAPTURE_CURRENT === "1"
      ? currentProjectAccounts()
      : await prepareDemoFamily();
  const shots = [];

  const elderBrowser = await launchBrowser(9311);
  try {
    const { client } = elderBrowser;
    await login(client, accounts.elder);
    await client.evaluate(`(() => {
      document
        .querySelector(".speech-playback-dock button")
        ?.click();
    })()`);
    await sleep(250);

    await client.viewport(1600, 800);
    await navigate(client, "/today");
    await waitFor(
      client,
      "document.querySelector('.home-page') !== null"
    );
    shots.push(
      await client.screenshot("elder-today.png")
    );

    await client.viewport(390, 844, true);
    shots.push(
      await client.screenshot("elder-today-mobile.png")
    );

    await client.viewport(1440, 900);
    await navigate(client, "/chat?group=assistant");
    await waitFor(
      client,
      "document.querySelector('.ai-search-field textarea') !== null"
    );
    shots.push(
      await client.screenshot("elder-ask-desktop.png")
    );

    await client.viewport(390, 844, true);
    shots.push(
      await client.screenshot("elder-ask-mobile.png")
    );

    await client.viewport(1440, 900);
    await navigate(client, "/chat?group=assistant");
    await waitFor(
      client,
      "document.querySelector('.ai-search-field textarea') !== null"
    );
    if (process.env.ZHIYAO_CAPTURE_CURRENT === "1") {
      await client.evaluate(`(() => {
        document
          .querySelector(
            '.ai-composer-leading button[aria-label="开始新对话"]'
          )
          ?.click();
      })()`);
      await sleep(500);
    }
    await client.evaluate(`(() => {
      document
        .querySelector("button[aria-label='关闭自动朗读']")
        ?.click();
    })()`);
    await sleep(300);
    await sendChat(
      client,
      "漏服了苯磺酸氨氯地平片怎么办？"
    );
    await sleep(1200);
    shots.push(
      await client.screenshot("elder-chat-answer.png")
    );
  } finally {
    elderBrowser.close();
  }

  const familyBrowser = await launchBrowser(9312);
  try {
    const { client } = familyBrowser;
    await client.viewport(1600, 900);
    await login(client, accounts.family);
    await waitFor(
      client,
      "document.querySelector('.family-page') !== null || document.querySelector('main') !== null"
    );
    shots.push(
      await client.screenshot("family-overview.png")
    );
  } finally {
    familyBrowser.close();
  }

  const adminBrowser = await launchBrowser(9313);
  try {
    const { client } = adminBrowser;
    await client.viewport(1440, 925);
    await login(client, accounts.admin);
    await waitFor(
      client,
      "document.querySelector('.admin-page') !== null || document.querySelector('main') !== null"
    );
    shots.push(
      await client.screenshot("admin-overview.png")
    );

    await client.viewport(1920, 934);
    await navigate(client, "/evaluation");
    await waitFor(
      client,
      "document.querySelector('.evaluation-page') !== null || document.querySelector('main') !== null"
    );
    shots.push(
      await client.screenshot("evaluation-center.png")
    );
  } finally {
    adminBrowser.close();
  }

  console.log(
    JSON.stringify(
      {
        familyCode: accounts.elder.familyCode,
        shots
      },
      null,
      2
    )
  );
}

await main();
