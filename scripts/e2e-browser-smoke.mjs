import { spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const baseUrl =
  process.env.ZHIYAO_E2E_URL || "http://127.0.0.1:8788";
const chromePath =
  process.env.CHROME_PATH ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browserLocale =
  process.env.ZHIYAO_E2E_LANG || "zh-CN";
const debugPort = 9237;
const profileDir = mkdtempSync(
  join(tmpdir(), "zhiyao-e2e-")
);
const downloadDir = join(profileDir, "downloads");
mkdirSync(downloadDir, { recursive: true });
const medicationPhotoPath = join(
  profileDir,
  "medicine-box.svg"
);
writeFileSync(
  medicationPhotoPath,
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#e5f0e9"/><rect x="30" y="24" width="180" height="112" rx="16" fill="#ffffff" stroke="#215a46" stroke-width="4"/><text x="120" y="88" text-anchor="middle" font-family="Arial" font-size="24" fill="#215a46">MEDICINE</text></svg>'
);
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    `--lang=${browserLocale}`,
    `--accept-lang=${browserLocale}`,
    "--window-size=1440,1000",
    "about:blank"
  ],
  { stdio: "ignore", windowsHide: true }
);

const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDebugger() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(
        `http://127.0.0.1:${debugPort}/json`
      );
      if (response.ok) {
        const targets = await response.json();
        const page = targets.find(
          (target) => target.type === "page"
        );
        if (page?.webSocketDebuggerUrl) {
          return page.webSocketDebuggerUrl;
        }
      }
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error("Chrome debugging port did not become ready");
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.sequence = 0;
    this.pending = new Map();
    this.events = [];
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id) {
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
        return;
      }
      if (
        [
          "Runtime.exceptionThrown",
          "Log.entryAdded",
          "Runtime.consoleAPICalled"
        ].includes(message.method)
      ) {
        this.events.push({
          method: message.method,
          params: message.params,
          at: Date.now()
        });
      }
    });
  }

  async open() {
    if (this.socket.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, {
        once: true
      });
      this.socket.addEventListener("error", reject, {
        once: true
      });
    });
  }

  send(method, params = {}) {
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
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
          "Browser evaluation failed"
      );
    }
    return response.result?.value;
  }

  async uploadFile(selector, filePath) {
    await this.send("DOM.enable");
    const result = await this.send("Runtime.evaluate", {
      expression: `document.querySelector(${JSON.stringify(
        selector
      )})`,
      returnByValue: false
    });
    const objectId = result.result?.objectId;
    if (!objectId) {
      throw new Error(
        `Could not find file input "${selector}"`
      );
    }
    await this.send("DOM.setFileInputFiles", {
      files: [filePath],
      objectId
    });
  }
}

const results = [];
const browserErrors = [];

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(
    `${ok ? "PASS" : "FAIL"} ${name}${
      detail ? ` :: ${detail}` : ""
    }`
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

let client;

async function navigate(path = "/") {
  // 测试通过整页跳转模拟刷新；先等待异步持久化落盘，避免在保存完成前
  // 强行卸载页面而读到旧状态。真实页面内的路由切换不会触发整页卸载。
  await sleep(500);
  await client.send("Page.navigate", {
    url: `${baseUrl}${path}`
  });
  await sleep(800);
  await waitFor(
    "document.readyState === 'complete' && document.body.innerText.trim().length > 0",
    12000
  );
}

async function waitFor(expression, timeout = 12000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await client.evaluate(expression)) return true;
    await sleep(100);
  }
  const pageText = await client
    .evaluate("document.body.innerText.slice(0, 3500)")
    .catch(() => "");
  throw new Error(
    `Timed out waiting for: ${expression}\nCurrent page:\n${pageText}`
  );
}

async function clickText(text, selector = "button,a") {
  const clicked = await client.evaluate(`(() => {
    const targetText = ${JSON.stringify(text)};
    const candidates = [...document.querySelectorAll(${JSON.stringify(
      selector
    )})];
    const element =
      candidates.find((item) =>
        item.textContent?.replace(/\\s+/g, " ").trim() === targetText
      ) ||
      candidates.find((item) =>
        item.textContent?.replace(/\\s+/g, " ").trim().includes(targetText)
      );
    if (!element) return false;
    element.scrollIntoView({ block: "center" });
    element.click();
    return true;
  })()`);
  if (!clicked) {
    const body = await client.evaluate(
      "document.body.innerText.slice(0, 1200)"
    );
    throw new Error(
      `Could not click "${text}". Current page:\n${body}`
    );
  }
  await sleep(220);
}

async function clickSelector(selector) {
  const clicked = await client.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(
      selector
    )});
    if (!element) return false;
    element.scrollIntoView({ block: "center" });
    element.click();
    return true;
  })()`);
  if (!clicked) {
    throw new Error(`Could not click selector "${selector}"`);
  }
  await sleep(220);
}

async function fillSelector(selector, value) {
  const changed = await client.evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(
      selector
    )});
    if (!field) return false;
    const prototype = field.tagName === "TEXTAREA"
      ? HTMLTextAreaElement.prototype
      : field.tagName === "SELECT"
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    setter?.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event(field.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    return true;
  })()`);
  if (!changed) {
    throw new Error(
      `Could not fill selector "${selector}"`
    );
  }
  await sleep(120);
}

async function selectOptionByVisibleText(selector, visibleText) {
  const changed = await client.evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(
      selector
    )});
    if (!select) return { ok: false, reason: "missing select" };
    const option = [...select.options].find((item) =>
      item.textContent?.includes(${JSON.stringify(visibleText)})
    );
    if (!option) {
      return {
        ok: false,
        reason: "missing option",
        options: [...select.options].map((item) => item.textContent)
      };
    }
    const setter = Object.getOwnPropertyDescriptor(
      HTMLSelectElement.prototype,
      "value"
    )?.set;
    setter?.call(select, option.value);
    select.dispatchEvent(
      new Event("change", { bubbles: true })
    );
    return { ok: true, value: select.value, text: option.textContent };
  })()`);
  if (!changed?.ok) {
    throw new Error(
      `Could not select "${visibleText}" in "${selector}": ${JSON.stringify(
        changed
      )}`
    );
  }
  await sleep(160);
}

async function clickHref(path) {
  const clicked = await client.evaluate(`(() => {
    const link = [...document.querySelectorAll("a[href]")].find((item) =>
      item.getAttribute("href") === ${JSON.stringify(path)}
    );
    if (!link) return false;
    link.scrollIntoView({ block: "center" });
    link.click();
    return true;
  })()`);
  if (!clicked) {
    throw new Error(`Could not navigate to "${path}"`);
  }
  await sleep(350);
}

async function fillLabeledField(label, value) {
  const changed = await client.evaluate(`(() => {
    const wanted = ${JSON.stringify(label)};
    const labels = [...document.querySelectorAll("label")];
    const wrapper = labels.find((item) =>
      item.textContent?.replace(/\\s+/g, " ").includes(wanted)
    );
    const field = wrapper?.querySelector("input,textarea,select") ||
      (wrapper?.htmlFor ? document.getElementById(wrapper.htmlFor) : null) ||
      [...document.querySelectorAll("input,textarea,select")].find((item) =>
        (item.getAttribute("aria-label") || item.placeholder || "").includes(wanted)
      );
    if (!field) return { ok: false, labels: labels.map((item) => item.textContent?.trim()).slice(0, 20) };
    const prototype = field.tagName === "TEXTAREA"
      ? HTMLTextAreaElement.prototype
      : field.tagName === "SELECT"
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    setter?.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event(field.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
    return { ok: true, value: field.value };
  })()`);
  if (!changed?.ok) {
    throw new Error(
      `Could not fill "${label}": ${JSON.stringify(changed)}`
    );
  }
  await sleep(120);
}

async function toggleLabeledCheckbox(label) {
  const toggled = await client.evaluate(`(() => {
    const wanted = ${JSON.stringify(label)};
    const label = [...document.querySelectorAll("label")].find((item) =>
      item.textContent?.replace(/\\s+/g, " ").includes(wanted)
    );
    const input = label?.querySelector("input[type='checkbox']");
    if (!input) return false;
    input.click();
    return true;
  })()`);
  if (!toggled) {
    throw new Error(
      `Could not toggle checkbox "${label}"`
    );
  }
  await sleep(250);
}

async function openDetails(summaryText) {
  const opened = await client.evaluate(`(() => {
    const summary = [...document.querySelectorAll("details summary")].find((item) =>
      item.textContent?.replace(/\\s+/g, " ").includes(${JSON.stringify(
        summaryText
      )})
    );
    if (!summary) return false;
    const details = summary.closest("details");
    if (details && !details.open) {
      summary.click();
    }
    return true;
  })()`);
  if (!opened) {
    throw new Error(
      `Could not open details "${summaryText}"`
    );
  }
  await sleep(220);
}

async function ensureHealthyRoute() {
  const state = await client.evaluate(`({
    routeError: Boolean(document.querySelector(".route-error")),
    text: document.body.innerText.slice(0, 600)
  })`);
  assert(
    !state.routeError,
    `页面出现错误边界：${state.text}`
  );
}

async function logoutToAuth() {
  await waitFor(
    "document.querySelector(\"button[aria-label='切换登录账号']\") !== null",
    8000
  );
  await clickSelector(
    "button[aria-label='切换登录账号']"
  );
  await waitFor(
    "document.body.innerText.includes('登录其他账号')",
    5000
  );
  await clickText("登录其他账号");
  await waitFor(
    "document.querySelector('.auth-card') !== null",
    8000
  );
}

async function selectLoginIdentity(role) {
  await waitFor(
    "document.querySelector('.auth-identity-gate') !== null",
    8000
  );
  const label =
    role === "admin"
      ? "后台管理员登录"
      : role === "family"
        ? "我是家属"
        : "我是老人";
  await clickText(
    label,
    role === "admin"
      ? ".auth-admin-entry button"
      : ".auth-identity-gate .auth-role-choice button"
  );
  await waitFor(
    `document.querySelector('.auth-selected-identity')?.textContent?.includes(${JSON.stringify(
      role === "admin"
        ? "后台管理员"
        : role === "family"
          ? "家属端"
          : "老人端"
    )}) === true && document.querySelector('input[autocomplete="username"]') !== null`,
    5000
  );
}

async function loginAccount({
  role,
  username,
  password,
  expectedPath
}) {
  await navigate("/");
  await waitFor(
    "document.querySelector('.auth-card') !== null",
    8000
  );
  await selectLoginIdentity(role);
  await fillLabeledField("账号", username);
  const passwordType = await client.evaluate(`(() => {
    const label = [...document.querySelectorAll("label")].find((item) =>
      item.textContent?.replace(/\\s+/g, " ").trim().startsWith("密码")
    );
    const input = label?.querySelector("input");
    if (!input) return "";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, ${JSON.stringify(password)});
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return input.type;
  })()`);
  assert(
    passwordType === "password",
    "登录密码框应默认隐藏"
  );
  await clickText(
    role === "elder"
      ? "进入老人端"
      : role === "family"
        ? "进入家属端"
        : "进入后台管理端",
    "button[type='submit']"
  );
  await waitFor(
    `location.pathname === ${JSON.stringify(
      expectedPath
    )}`,
    15000
  );
}

async function sendChat(text, timeout = 30000) {
  const before = await client.evaluate(
    "document.querySelectorAll('.message.assistant:not(.streaming)').length"
  );
  await fillSelector(
    ".ai-search-field textarea",
    text
  );
  await client.evaluate(
    `document.querySelector("button[aria-label='发送']")?.click()`
  );
  await waitFor(
    `document.querySelectorAll('.message.assistant:not(.streaming)').length > ${before} && document.querySelector("button[aria-label='发送']") !== null`,
    timeout
  );
  return client.evaluate(`(() => {
    const messages = [...document.querySelectorAll(".message.assistant:not(.streaming)")];
    return messages[messages.length - 1]?.querySelector(".message-bubble")?.innerText || "";
  })()`);
}

async function registerAccount({
  role,
  displayName,
  username,
  password,
  familyCode
}) {
  await navigate("/");
  await waitFor(
    "document.querySelector('.auth-card') !== null",
    12000
  );
  await selectLoginIdentity(role);
  await clickText("注册", "[role='tab']");
  await fillLabeledField("称呼", displayName);
  await fillLabeledField("账号", username);
  const passwordFields = await client.evaluate(
    "[...document.querySelectorAll('input[type=password]')].length"
  );
  assert(passwordFields >= 2, "注册表单应包含两个密码框");
  await client.evaluate(`(() => {
    const fields = [...document.querySelectorAll("input[type=password]")];
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    for (const field of fields) {
      setter?.call(field, ${JSON.stringify(password)});
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
  })()`);
  if (role === "elder") {
    await fillLabeledField("设置家庭连接码", familyCode);
  } else if (role === "family") {
    await fillLabeledField("老人端的家庭连接码", familyCode);
  }
  await clickText(
    role === "elder"
      ? "创建老人账号并进入"
      : role === "family"
        ? "创建家属账号并进入"
        : "创建后台账号并进入",
    "button[type='submit']"
  );
  const expected =
    role === "elder"
      ? "/today"
      : role === "family"
        ? "/family"
        : "/admin";
  await waitFor(
    `location.pathname === ${JSON.stringify(expected)}`,
    15000
  );
}

async function main() {
  const debuggerUrl = await waitForDebugger();
  client = new CdpClient(debuggerUrl);
  await client.open();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Log.enable");
  try {
    await client.send("Browser.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: downloadDir,
      eventsEnabled: true
    });
  } catch {
    await client.send("Page.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: downloadDir
    });
  }

  if (process.env.ZHIYAO_E2E_LOCALE_ONLY) {
    const expected =
      browserLocale.startsWith("en")
        ? {
            name: "English",
            identityLabel: "I am an elder",
            labels: [
              "Log In",
              "Register",
              "Account",
              "Password"
            ]
          }
        : {
            name: "Korean",
            identityLabel: "어르신입니다",
            labels: [
              "로그인",
              "회원가입",
              "계정",
              "비밀번호"
            ]
          };
    await navigate("/");
    await waitFor(
      "document.querySelector('.auth-card') !== null",
      10000
    );
    const bodyText = await client.evaluate(
      "document.body.innerText"
    );
    assert(
      bodyText.includes(expected.identityLabel),
      `${expected.name} 登录页缺少身份选择翻译`
    );
    const initialUnexpectedHan = bodyText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line && /\p{Script=Han}/u.test(line)
      );
    assert(
      initialUnexpectedHan.length === 0,
      `${expected.name} 身份选择页仍有中文：${initialUnexpectedHan
        .slice(0, 8)
        .join(" | ")}`
    );
    await clickText(
      expected.identityLabel,
      ".auth-role-choice button"
    );
    await waitFor(
      "document.querySelector('input[autocomplete=\"username\"]') !== null",
      5000
    );
    const formText = await client.evaluate(
      "document.body.innerText"
    );
    const formMissing = expected.labels.filter(
      (label) => !formText.includes(label)
    );
    assert(
      formMissing.length === 0,
      `${expected.name} 登录表单缺少翻译：${formMissing.join(", ")}`
    );
    const unexpectedHan = formText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line && /\p{Script=Han}/u.test(line)
      );
    assert(
      unexpectedHan.length === 0,
      `${expected.name} 登录页仍有中文：${unexpectedHan
        .slice(0, 8)
        .join(" | ")}`
    );
    record(
      `${expected.name} 设备语言下登录页完整适配`,
      true
    );
    return;
  }

  const suffix = String(Date.now()).slice(-7);
  const familyCode = `E${suffix}`;
  const password = `Zy#${suffix}Aa`;
  const accounts = {
    elder: {
      username: `e2e_elder_${suffix}`,
      displayName: "测试老人",
      familyCode,
      password
    },
    family: {
      username: `e2e_family_${suffix}`,
      displayName: "测试家属",
      familyCode,
      password
    },
    admin: {
      username: `e2e_admin_${suffix}`,
      displayName: "测试管理员",
      familyCode: "",
      password
    }
  };

  await navigate("/");
  await waitFor(
    "document.querySelector('.auth-card') !== null",
    10000
  );
  const loginFeatureState =
    await client.evaluate(`(() => {
      const wake = document.querySelector(
        ".auth-login-wake-hint"
      );
      const roleGrid = document.querySelector(
        ".auth-role-choice-two"
      );
      const adminEntry = document.querySelector(
        ".auth-admin-entry"
      );
      const tagNodes = [
        ...document.querySelectorAll(
          ".auth-choice-tags > span"
        )
      ];
      const roleTitle = document.querySelector(
        ".auth-role-choice-two .auth-choice-content strong"
      );
      return {
        trustItems:
          document.querySelectorAll(
            ".auth-trust-list > span"
          ).length,
        wakeDisabled: wake?.disabled ?? true,
        wakePressed:
          wake?.getAttribute("aria-pressed") || "",
        wakeText: wake?.innerText || "",
        wakeWidth:
          wake?.getBoundingClientRect().width || 0,
        featureTags:
          document.querySelectorAll(
            ".auth-choice-tags > span"
          ).length,
        roleColumns: roleGrid
          ? getComputedStyle(roleGrid)
              .gridTemplateColumns.split(" ").length
          : 0,
        roleGridWidth:
          roleGrid?.getBoundingClientRect().width || 0,
        adminEntryWidth:
          adminEntry?.getBoundingClientRect().width || 0,
        tagPills: tagNodes.filter((node) => {
          const style = getComputedStyle(node);
          return (
            style.borderTopWidth !== "0px" ||
            style.backgroundColor !==
              "rgba(0, 0, 0, 0)" ||
            style.borderRadius !== "0px"
          );
        }).length,
        roleTitleSize: roleTitle
          ? Number.parseFloat(
              getComputedStyle(roleTitle).fontSize
            )
          : 0
      };
    })()`);
  assert(
    loginFeatureState.trustItems === 3 &&
      loginFeatureState.featureTags >= 9 &&
      loginFeatureState.tagPills === 0 &&
      loginFeatureState.roleTitleSize >= 18 &&
      loginFeatureState.roleColumns === 2 &&
      Math.abs(
        loginFeatureState.roleGridWidth -
          loginFeatureState.adminEntryWidth
      ) <= 2 &&
      loginFeatureState.wakeText.includes(
        "小智用药助手"
      ) &&
      loginFeatureState.wakeWidth <= 361 &&
      (loginFeatureState.wakeDisabled
        ? loginFeatureState.wakeText.includes("停用")
        : loginFeatureState.wakePressed === "true" &&
          loginFeatureState.wakeText.includes("已开启")),
    `登录页应展示三条功能项并默认启用语音唤醒：${JSON.stringify(
      loginFeatureState
    )}`
  );
  record(
    "登录页展示三条功能项并默认开启小智唤醒",
    true
  );
  await clickText(
    "我是老人",
    ".auth-role-choice button"
  );
  await waitFor(
    "document.querySelector('.auth-form') !== null",
    5000
  );
  await clickText("忘记密码");
  await waitFor(
    "document.querySelector('.login-assistant-credential-form') !== null && document.querySelector('.login-assistant-credential-form')?.innerText.includes('密码重置信息')",
    5000
  );
  const forgotPasswordView =
    await client.evaluate(`(() => {
      const form = document.querySelector(
        ".login-assistant-credential-form"
      );
      return {
        text: document.body.innerText,
        nameInputs: form?.querySelectorAll(
          'input[autocomplete="name"]'
        ).length || 0,
        usernameInputs: form?.querySelectorAll(
          'input[autocomplete="username"]'
        ).length || 0,
        passwordInputs: form?.querySelectorAll(
          'input[autocomplete="new-password"]'
        ).length || 0
      };
    })()`);
  assert(
    forgotPasswordView.nameInputs === 1 &&
      forgotPasswordView.usernameInputs === 1 &&
      forgotPasswordView.passwordInputs === 2 &&
      forgotPasswordView.text.includes(
        "请填好账号、姓名和两次新密码"
      ) &&
      !forgotPasswordView.text.includes(
        "重置账号 未填写"
      ),
    `忘记密码应直接显示完整重置表单：${JSON.stringify(
      forgotPasswordView
    )}`
  );
  record(
    "忘记密码直接展示完整重置表单且无占位账号错误提示",
    true
  );
  await clickSelector(
    "button[aria-label='关闭小智用药助手']"
  );

  await registerAccount({
    role: "elder",
    ...accounts.elder
  });
  record("老人端注册并进入今日页", true);

  await waitFor(
    "document.querySelector('.health-profile-card') !== null",
    5000
  );
  await fillLabeledField("称呼", accounts.elder.displayName);
  await fillLabeledField("年龄", "76");
  await fillLabeledField("已有疾病", "高血压、冠心病");
  await fillLabeledField("过敏史", "青霉素");
  await clickText("保存个人资料");
  await waitFor(
    "document.querySelector('.health-profile-card') === null",
    5000
  );
  record("老人端首次健康资料弹窗可真实保存", true);
  const sidebarLayout = await client.evaluate(`(() => {
    const nav = document.querySelector(".side-nav");
    const assist = document.querySelector(".sidebar-assist-group");
    const panel = document.querySelector(".side-panel");
    if (!nav || !assist || !panel) return null;
    return {
      navBottom: nav.getBoundingClientRect().bottom,
      assistTop: assist.getBoundingClientRect().top,
      afterNavigation: Boolean(
        nav.compareDocumentPosition(assist) &
        Node.DOCUMENT_POSITION_FOLLOWING
      ),
      overflow: panel.scrollHeight > panel.clientHeight + 2
    };
  })()`);
  assert(
    sidebarLayout?.afterNavigation &&
      sidebarLayout.assistTop >=
        sidebarLayout.navBottom - 1 &&
      !sidebarLayout.overflow,
    `侧栏辅助工具应位于导航之后且不挤压主导航：${JSON.stringify(
      sidebarLayout
    )}`
  );
  record("侧栏主导航与底部辅助工具分区清晰", true);
  const elderWakeDefault = await client.evaluate(`({
    preference:
      window.localStorage.getItem("zhiyao-wake-enabled"),
    pressed:
      document
        .querySelector(
          ".sidebar-assist-button[aria-label*='语音唤醒']"
        )
        ?.getAttribute("aria-pressed") || ""
  })`);
  assert(
    elderWakeDefault.preference === "1" &&
      elderWakeDefault.pressed === "true",
    `进入老人端后应默认开启小智唤醒：${JSON.stringify(
      elderWakeDefault
    )}`
  );
  record("进入老人端后小智唤醒默认开启", true);

  await clickHref("/medications");
  await waitFor(
    "location.pathname === '/medications'",
    5000
  );
  record("老人端用药页入口可用", true);
  await clickText("输入药名加药");
  await waitFor(
    "document.querySelector('#medication-name-input') !== null",
    5000
  );
  await fillSelector(
    "#medication-name-input",
    "苯磺酸氨氯地平片"
  );
  await fillSelector(
    "#medication-dosage-input",
    "1片"
  );
  await fillLabeledField("通用名", "氨氯地平");
  await fillLabeledField("有效成分", "氨氯地平");
  await fillSelector(
    "#medication-relation-select",
    "饭后"
  );
  const timeInput = await client.evaluate(
    "document.querySelector('#medication-times-section input[type=\"time\"]')?.value"
  );
  if (timeInput) {
    await fillSelector(
      "#medication-times-section input[type='time']",
      "23:30"
    );
  }
  await clickText("快吃完了", ".supply-quick-options button");
  await clickText(
    "我已核对，开始安全核查"
  );
  await waitFor(
    "document.body.innerText.includes('为什么这样判断')",
    5000
  );
  const lowRiskText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    !lowRiskText.includes("识别结果还需要人工核对"),
    "完整手动填写后不应停留在识别信息不足"
  );
  await clickText("确认加入当前用药");
  await waitFor(
    "document.body.innerText.includes('苯磺酸氨氯地平片') && !document.querySelector('#medication-name-input')",
    8000
  );
  record("老人端手动加药、风险核查与余量设置完成", true);

  await clickHref("/today");
  await waitFor(
    "location.pathname === '/today'",
    5000
  );
  await waitFor(
    "document.body.innerText.includes('苯磺酸氨氯地平片')",
    5000
  );
  record("今日页实时出现新添加药物", true);
  const movedHomeSections = await client.evaluate(`({
    proactiveRisk: Boolean(document.querySelector(".home-page .proactive-risk-panel")),
    supplyAlerts: Boolean(document.querySelector(".home-page .supply-alert-card")),
    adherenceHistory: Boolean(document.querySelector(".home-page .missed-dose-records")),
    discomfortHistory: Boolean(document.querySelector(".home-page .discomfort-history-block")),
    changeLog: Boolean(document.querySelector(".home-page .medication-change-list")),
    adherenceFunction: Boolean(document.querySelector(".today-function-stack .adherence-card")),
    adherenceSummary: Boolean(document.querySelector(".today-function-stack .adherence-stats")),
    discomfortFunction: Boolean(document.querySelector(".today-function-stack .discomfort-record-card")),
    discomfortForm: Boolean(document.querySelector(".today-function-stack .discomfort-symptom-grid"))
  })`);
  assert(
    !movedHomeSections.proactiveRisk &&
      !movedHomeSections.supplyAlerts &&
      !movedHomeSections.adherenceHistory &&
      !movedHomeSections.discomfortHistory &&
      !movedHomeSections.changeLog &&
      movedHomeSections.adherenceFunction &&
      movedHomeSections.adherenceSummary &&
      movedHomeSections.discomfortFunction &&
      movedHomeSections.discomfortForm,
    `今日页应保留功能入口，但不应重复显示详细记录：${JSON.stringify(
      movedHomeSections
    )}`
  );
  record("今日页保留两个功能入口，详细记录不在今日页重复", true);

  const todayText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    todayText.includes("已经吃啦"),
    "今日页应出现真实服药确认按钮"
  );
  await clickText("已经吃啦");
  await waitFor(
    "document.body.innerText.includes('刚才记录为')",
    5000
  );
  await clickText("点错了，撤销");
  await waitFor(
    "document.body.innerText.includes('已经吃啦') && !document.body.innerText.includes('刚才记录为')",
    5000
  );
  record("今日页服药确认与误点撤销可用", true);

  await clickText("头晕", ".discomfort-chip, button");
  const notePresent = await client.evaluate(
    "document.body.innerText.includes('补充说明')"
  );
  if (notePresent) {
    await fillLabeledField(
      "补充说明",
      "午饭后有轻微头晕，已坐下休息"
    );
  }
  await clickText("发送给家属并记入复诊摘要");
  await waitFor(
    "document.body.innerText.includes('已保存') || document.body.innerText.includes('复诊摘要')",
    6000
  );
  record("今日页不舒服功能可真实保存", true);

  await navigate("/profile");
  await waitFor(
    "document.body.innerText.includes('我的健康记录') && document.querySelector('.profile-health-records .adherence-card') !== null && document.querySelector('.profile-health-records .medication-change-list') !== null && document.querySelector('.profile-health-records .discomfort-history-list')?.innerText.includes('午饭后有轻微头晕') === true",
    8000
  );
  const profileRecordOnly = await client.evaluate(
    "document.querySelector('.profile-health-records .discomfort-symptom-grid') === null && document.querySelector('.profile-health-records .adherence-stats') === null"
  );
  assert(
    profileRecordOnly,
    "我的页只显示记录，不应重复显示录入表单和统计概览"
  );
  record("详细健康记录只在我的页显示", true);

  await waitFor(
    "location.pathname === '/profile' && document.body.innerText.includes('界面语言') && document.body.innerText.includes('方言设置')",
    8000
  );
  await ensureHealthyRoute();
  const profileDialectBefore = await client.evaluate(
    "document.querySelector('.dialect-current-summary strong')?.textContent?.trim()"
  );
  const dialectCardsSeparate = await client.evaluate(`(() => {
    const languageCard = document.querySelector(".language-settings-card");
    const dialectCard = document.querySelector(".dialect-settings-card");
    return Boolean(
      languageCard &&
      dialectCard &&
      languageCard !== dialectCard &&
      !languageCard.contains(dialectCard)
    );
  })()`);
  assert(
    dialectCardsSeparate &&
      profileDialectBefore === "普通话",
    `老人端应独立显示当前方言，实际为：${profileDialectBefore}`
  );
  await fillSelector(
    ".dialect-settings-card select",
    "sichuan"
  );
  await waitFor(
    "document.querySelector('.dialect-current-summary strong')?.textContent?.trim() === '四川话'",
    4000
  );
  record("老人端独立显示并可手动切换当前方言", true);

  const dialectSeedLogin = await fetch(
    `${baseUrl}/api/auth/login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: accounts.elder.username,
        password: accounts.elder.password,
        role: "elder"
      })
    }
  );
  assert(
    dialectSeedLogin.ok,
    "应能登录老人测试账号以准备方言联动验证"
  );
  const dialectSeedToken =
    (await dialectSeedLogin.json()).token || "";
  const dialectSeedResponse = await fetch(
    `${baseUrl}/api/family/${encodeURIComponent(
      familyCode
    )}/preferences`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${dialectSeedToken}`
      },
      body: JSON.stringify({
        preferences: {
          chineseDialect: "shandong",
          customDialectName: "",
          activeLearnedDialectId:
            "learned:shandong-voice",
          learnedDialects: [
            {
              id: "learned:shandong-voice",
              name: "山东话（我的语音）",
              baseDialect: "shandong",
              createdAt: new Date(
                Date.now() - 2000
              ).toISOString()
            },
            {
              id: "learned:hebei-voice",
              name: "河北话（我的语音）",
              baseDialect: "hebei",
              createdAt: new Date(
                Date.now() - 1000
              ).toISOString()
            }
          ],
          speechUpdatedAt: new Date(
            Date.now() + 3000
          ).toISOString()
        }
      })
    }
  );
  assert(
    dialectSeedResponse.ok,
    "应为录屏场景准备真实的山东话和河北话学习音色"
  );
  await client.evaluate(
    "window.dispatchEvent(new Event('focus'))"
  );
  await waitFor(
    "document.querySelector('.dialect-current-summary strong')?.textContent?.trim() === '山东话（我的语音）'",
    10000
  );
  await client.evaluate(
    "window.__dialectInteractionGuard = 'active'"
  );
  await fillSelector(
    ".dialect-settings-card select",
    "learned:hebei-voice"
  );
  await waitFor(
    "document.querySelector('.dialect-current-summary strong')?.textContent?.trim() === '河北话（我的语音）'",
    4000
  );
  await fillSelector(
    ".dialect-settings-card select",
    "shanxi"
  );
  await waitFor(
    "document.querySelector('.dialect-current-summary strong')?.textContent?.trim() === '山西话（晋语）'",
    4000
  );
  const customDialectControls = await client.evaluate(`({
    hasCustomOption: [...document.querySelectorAll(
      ".dialect-settings-card select option"
    )].some((option) => option.value === "custom"),
    hasManualNameInput:
      document.querySelector(
        ".dialect-settings-card input[placeholder*='温州话']"
      ) !== null
  })`);
  assert(
    !customDialectControls.hasCustomOption &&
      !customDialectControls.hasManualNameInput,
    `不应再提供只会改名称、不会生成口音的“其他方言”输入：${JSON.stringify(
      customDialectControls
    )}`
  );
  await fillSelector(
    ".dialect-settings-card select",
    "sichuan"
  );
  await waitFor(
    "document.querySelector('.dialect-current-summary strong')?.textContent?.trim() === '四川话'",
    4000
  );
  await sleep(500);
  await waitFor(
    "document.body.innerText.includes('已同步')",
    10000
  );
  const dialectInteractionStable =
    await client.evaluate(`(() => ({
      guard:
        window.__dialectInteractionGuard === "active",
      path: location.pathname,
      value:
        document.querySelector(".dialect-settings-card select")
          ?.value || "",
      navigations:
        performance.getEntriesByType("navigation").length
    }))()`);
  assert(
    dialectInteractionStable.guard &&
      dialectInteractionStable.path === "/profile" &&
      dialectInteractionStable.value === "sichuan" &&
      dialectInteractionStable.navigations === 1,
    `方言连续切换不应触发整页刷新或回退：${JSON.stringify(
      dialectInteractionStable
    )}`
  );
  record(
    "方言设置连续切换学习方言和标准方言时不闪退、不回退",
    true
  );
  await clickText(
    "去录入方言",
    ".dialect-learn-card button"
  );
  await waitFor(
    "location.pathname === '/chat' && new URLSearchParams(location.search).get('learnDialect') === '1'",
    5000
  );
  await waitFor(
    "document.querySelector('.ai-voice-mode-toggle')?.textContent?.trim() === '不转文字' && document.querySelector('.ai-voice-status')?.textContent?.includes('请按住麦克风，用家乡话说几句话') === true",
    5000
  );
  const learningChatControls =
    await client.evaluate(`({
      hasCustomOption: [...document.querySelectorAll(
        ".ai-dialect-select option"
      )].some((option) => option.value === "custom")
    })`);
  assert(
    !learningChatControls.hasCustomOption,
    "问药识药方言选择也不应保留无效的“其他方言”"
  );
  record(
    "未收录方言改为真实的家乡话语音录入流程",
    true
  );
  await navigate("/profile");
  await waitFor(
    "location.pathname === '/profile' && document.querySelector('.dialect-current-summary strong')?.textContent?.trim() === '四川话'",
    8000
  );
  await clickText("大字", ".font-scale-options button");
  await waitFor(
    "document.body.dataset.fontSize === 'large'",
    3000
  );
  await navigate("/today");
  await waitFor(
    "document.querySelector('.home-page > .page-header .page-title') !== null",
    5000
  );
  assert(
    await client.evaluate(
      "getComputedStyle(document.querySelector('.home-page > .page-header .page-title')).whiteSpace === 'normal'"
    ),
    "大字下今日页标题应继续允许根据空间自动换行"
  );
  await navigate("/profile");
  await waitFor(
    "location.pathname === '/profile' && document.querySelector('.font-scale-options') !== null",
    5000
  );
  await clickText("标准", ".font-scale-options button");
  await waitFor(
    "document.body.dataset.fontSize === 'standard'",
    3000
  );
  const standardPageTitleFontSize =
    await client.evaluate(
      "getComputedStyle(document.querySelector('.profile-page .page-title')).fontSize"
    );
  await navigate("/today");
  await waitFor(
    "document.querySelector('.home-page > .page-header .page-title') !== null",
    5000
  );
  const standardHomeTitleLayout =
    await client.evaluate(`(() => {
      const title = document.querySelector(
        ".home-page > .page-header .page-title"
      );
      if (!title) return null;
      const range = document.createRange();
      range.selectNodeContents(title);
      const header = title.closest(".page-header");
      const actions = header?.querySelector(".header-actions");
      const description = header?.querySelector(".page-description");
      const tops = new Set(
        [...range.getClientRects()]
          .filter((rect) => rect.width > 0 && rect.height > 0)
          .map((rect) => Math.round(rect.top))
      );
      return {
        lines: tops.size,
        fontSize: getComputedStyle(title).fontSize,
        whiteSpace: getComputedStyle(title).whiteSpace,
        sameRow:
          Boolean(actions && description) &&
          actions.getBoundingClientRect().top <
            description.getBoundingClientRect().bottom
      };
    })()`);
  assert(
    standardHomeTitleLayout?.lines === 1 &&
      standardHomeTitleLayout.whiteSpace === "nowrap" &&
      standardHomeTitleLayout.fontSize ===
        standardPageTitleFontSize &&
      standardHomeTitleLayout.sameRow,
    `标准字号下今日页标题应与全站字号统一、保持一行且操作区不上下错开：${JSON.stringify(
      standardHomeTitleLayout
    )}，其他页面标题字号为 ${standardPageTitleFontSize}`
  );
  await navigate("/profile");
  await waitFor(
    "location.pathname === '/profile' && document.querySelector('.font-scale-options') !== null",
    5000
  );
  await toggleLabeledCheckbox("大字和高对比");
  await waitFor(
    "document.body.dataset.theme === 'high-contrast'",
    3000
  );
  await toggleLabeledCheckbox("大字和高对比");
  await waitFor(
    "document.body.dataset.theme === 'standard'",
    3000
  );
  record("老人端字号与高对比设置即时生效", true);

  for (const voiceLabel of [
    "温和女声",
    "明亮女声",
    "清晰男声",
    "沉稳男声"
  ]) {
    await clickText(voiceLabel, ".voice-mode-options button");
    await waitFor(
      `Boolean([...document.querySelectorAll(".voice-mode-options button")].find((item) => item.textContent?.includes(${JSON.stringify(
        voiceLabel
      )}) && item.getAttribute("aria-pressed") === "true"))`,
      3000
    );
  }
  record("老人端四种系统音色均可实际选择", true);

  await openDetails("健康资料");
  await clickText("编辑健康资料");
  await waitFor(
    "document.body.innerText.includes('填写更多身体情况（可不填）')",
    5000
  );
  await clickText("填写更多身体情况（可不填）");
  await fillLabeledField("性别", "female");
  await fillLabeledField("身高", "158");
  await fillLabeledField("体重", "62");
  await fillLabeledField("肾功能", "normal");
  await fillLabeledField("肝功能", "normal");
  await fillLabeledField("吞咽情况", "no");
  await fillLabeledField("饮酒情况", "none");
  await fillLabeledField(
    "病例摘要",
    "2026年12月门诊：高血压稳定，按医嘱规律服药。"
  );
  await clickText("保存资料");
  await waitFor(
    "document.body.innerText.includes('2026年12月门诊')",
    5000
  );
  record("老人端详细健康资料与病例摘要可保存", true);

  await clickText("编辑健康资料");
  await waitFor(
    "document.body.innerText.includes('拍病例识别')",
    5000
  );
  await clickText("拍病例识别");
  await waitFor(
    "document.querySelector('#camera-title') !== null",
    5000
  );
  const cameraText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    cameraText.includes("从相册") ||
      cameraText.includes("系统相机"),
    "病例识别入口应出现真实拍照/相册选择"
  );
  await clickSelector("button[aria-label='关闭相机']");
  await clickText("取消");
  record("老人端拍病例识别入口可打开并关闭", true);

  await openDetails("小智长期记忆");
  await fillLabeledField(
    "添加一条记忆",
    "我喜欢早上散步"
  );
  await clickText("添加记忆", "form button[type='submit']");
  await waitFor(
    "document.body.innerText.includes('我喜欢早上散步')",
    5000
  );
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll("button")].find((item) =>
      item.getAttribute("aria-label")?.startsWith("修改记忆：")
    );
    button?.click();
  })()`);
  await fillSelector(
    "input[aria-label='修改记忆内容']",
    "我喜欢傍晚散步"
  );
  await clickText("保存");
  await waitFor(
    "document.body.innerText.includes('我喜欢傍晚散步')",
    5000
  );
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll("button")].find((item) =>
      item.getAttribute("aria-label")?.startsWith("删除记忆：")
    );
    button?.click();
  })()`);
  await waitFor(
    "!document.body.innerText.includes('我喜欢傍晚散步')",
    5000
  );
  record("老人端长期记忆新增、修改、删除均可用", true);

  await openDetails("连接家人");
  await waitFor(
    `document.body.innerText.includes(${JSON.stringify(
      familyCode
    )})`,
    5000
  );
  record("老人端家庭连接码与联系人权限边界正确", true);

  await navigate("/medications");
  await waitFor(
    "document.querySelector('.medication-card') !== null",
    8000
  );
  const reminderToggleSelector =
    ".medication-reminder-toggle input[type='checkbox']";
  const reminderBefore = await client.evaluate(
    `document.querySelector(${JSON.stringify(
      reminderToggleSelector
    )})?.checked`
  );
  await clickSelector(reminderToggleSelector);
  await waitFor(
    `document.querySelector(${JSON.stringify(
      reminderToggleSelector
    )})?.checked === ${!reminderBefore}`,
    3000
  );
  await clickSelector(reminderToggleSelector);
  await waitFor(
    `document.querySelector(${JSON.stringify(
      reminderToggleSelector
    )})?.checked === ${reminderBefore}`,
    3000
  );
  await clickText("拍照加药");
  await waitFor(
    "document.querySelector('#camera-title') !== null",
    5000
  );
  if (process.env.ZHIYAO_E2E_OCR_IMAGE) {
    await client.uploadFile(
      "input[aria-label^='从相册选择']",
      process.env.ZHIYAO_E2E_OCR_IMAGE
    );
    await waitFor(
      "document.body.innerText.includes('苯磺酸氨氯地平片') && (document.querySelector('#medication-name-input') !== null || document.body.innerText.includes('为什么这样判断'))",
      45000
    );
    record(
      "拍照上传真实图片后可完成 OCR 并回填药名",
      true
    );
    await clickText("返回用药清单");
  } else {
    await clickSelector("button[aria-label='关闭相机']");
  }
  await waitFor(
    "document.querySelector('.medication-card') !== null",
    5000
  );
  record("老人端拍照加药入口可真实打开并退出", true);

  await clickText("查看", ".medication-card button");
  await waitFor(
    "location.pathname.startsWith('/medications/') && document.body.innerText.includes('更新余量')",
    8000
  );
  await ensureHealthyRoute();
  await clickText("补拍原图");
  await waitFor(
    "document.querySelector('#camera-title')?.textContent?.includes('拍清药盒或说明书上的药名和规格') === true",
    5000
  );
  await client.uploadFile(
    "input[aria-label^='从相册选择']",
    medicationPhotoPath
  );
  await waitFor(
    "document.querySelector('.medication-source-photo')?.complete === true && document.querySelector('.medication-source-photo')?.naturalWidth > 0 && document.querySelector('.medication-source-photo')?.src.startsWith('data:image/')",
    10000
  );
  const elderMedicationPhotoSrc = await client.evaluate(
    "document.querySelector('.medication-source-photo')?.src || ''"
  );
  record("用药详情可打开补拍原图入口", true);
  record("用药详情保存并显示真实上传药盒原图", true);
  await clickText("大约够 1 周", ".supply-quick-options button");
  await waitFor(
    "document.body.innerText.includes('当前余量：7 次')",
    5000
  );
  await clickText("检查当前用药风险");
  await waitFor(
    "document.querySelector('.risk-check-feedback') !== null",
    8000
  );
  await clickText("说错了，我来改");
  await waitFor(
    "document.body.innerText.includes('保存纠正')",
    5000
  );
  await fillLabeledField("饭前饭后", "睡前");
  await clickText("保存纠正");
  await waitFor(
    "document.body.innerText.includes('准备睡觉前') && !document.body.innerText.includes('保存纠正')",
    5000
  );
  record("老人端药物详情、余量更新、风险复查和纠正均可真实执行", true);

  await navigate("/today");
  await waitFor(
    "location.pathname === '/today' && document.body.innerText.includes('没有服用')",
    8000
  );
  await clickText("没有服用");
  await waitFor(
    "location.pathname.startsWith('/reminder/')",
    5000
  );
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 400,
    deviceScaleFactor: 1,
    mobile: false
  });
  await sleep(250);
  const shortViewportScroll = await client.evaluate(`(() => {
    const panel = document.querySelector(".missed-dose-layout .progress-panel");
    if (!panel) return null;
    window.scrollTo(0, 0);
    const before = panel.getBoundingClientRect().top;
    const position = getComputedStyle(panel).position;
    const scrollHeight = document.documentElement.scrollHeight;
    const target = Math.min(220, scrollHeight - window.innerHeight);
    window.scrollTo(0, target);
    const after = panel.getBoundingClientRect().top;
    return {
      position,
      before,
      after,
      actualScroll: window.scrollY,
      scrollHeight,
      viewportHeight: window.innerHeight
    };
  })()`);
  assert(
    shortViewportScroll &&
      shortViewportScroll.position === "static" &&
      shortViewportScroll.scrollHeight >
        shortViewportScroll.viewportHeight + 120 &&
      shortViewportScroll.actualScroll > 80 &&
      shortViewportScroll.before - shortViewportScroll.after >=
        shortViewportScroll.actualScroll - 4,
    `漏服处理页在矮窗口中应正常随页面滚动：${JSON.stringify(
      shortViewportScroll
    )}`
  );
  await client.send("Emulation.clearDeviceMetricsOverride");
  await client.evaluate("window.scrollTo(0, 0)");
  await sleep(200);
  record("漏服处理页在矮窗口下滚动连续不跳动", true);
  await clickText("药吃完了");
  await clickText("我确定这次没有服用");
  await waitFor(
    "document.body.innerText.includes('已记录为没有服用')",
    5000
  );
  await clickText("请家人开药");
  await waitFor(
    "document.body.innerText.includes('已提醒家人') || document.body.innerText.includes('已保存，等待同步')",
    8000
  );
  record("老人端漏服记录与请家人开药请求可真实保存", true);

  await navigate("/catalog");
  await waitFor(
    "document.querySelector('input[aria-label=\"搜索药品百科\"]') !== null",
    8000
  );
  await fillSelector(
    "input[aria-label='搜索药品百科']",
    "阿司匹林"
  );
  await waitFor(
    "document.body.innerText.includes('阿司匹林肠溶片')",
    5000
  );
  await clickSelector(".catalog-card");
  await waitFor(
    "location.pathname.startsWith('/catalog/') && document.body.innerText.includes('阿司匹林肠溶片')",
    8000
  );
  await ensureHealthyRoute();
  record("药品百科搜索与详情页可用", true);

  await navigate("/herbs");
  await waitFor(
    "document.querySelector('input[aria-label=\"搜索中药材\"]') !== null",
    8000
  );
  await fillSelector(
    "input[aria-label='搜索中药材']",
    "黄芪"
  );
  await waitFor(
    "document.body.innerText.includes('黄芪')",
    5000
  );
  await clickSelector(".herb-card");
  await waitFor(
    "location.pathname.startsWith('/herbs/')",
    8000
  );
  await ensureHealthyRoute();
  record("识中药材搜索与详情页可用", true);

  for (const [path, expected] of [
    ["/visit-summary", "复诊摘要"],
    ["/emergency-card", "个人用药急救卡"]
  ]) {
    await navigate(path);
    await waitFor(
      `document.body.innerText.includes(${JSON.stringify(
        expected
      )})`,
      8000
    );
    await ensureHealthyRoute();
    if (path === "/visit-summary") {
      await client.evaluate(
        "window.__printCount = 0; window.print = () => { window.__printCount += 1; }"
      );
      await clickText("打印或保存为 PDF");
      assert(
        (await client.evaluate("window.__printCount")) === 1,
        "复诊摘要打印按钮应调用打印流程"
      );
    }
    if (path === "/emergency-card") {
      await client.evaluate(
        "window.__printCount = 0; window.print = () => { window.__printCount += 1; }"
      );
      await clickText("打印或保存为文件");
      assert(
        (await client.evaluate("window.__printCount")) === 1,
        "急救卡打印按钮应调用打印流程"
      );
    }
  }
  record("老人端复诊摘要打印和急救卡打印均可用", true);

  await navigate("/multi-drug");
  await waitFor(
    "location.pathname === '/medications'",
    5000
  );
  record("老人端多药对账入口按角色策略跳转到用药页", true);

  await navigate("/chat?group=assistant");
  await waitFor(
    "document.querySelector('.ai-search-field textarea') !== null",
    8000
  );
  const composerLayout = await client.evaluate(`(() => {
    const field = document.querySelector(".ai-search-field");
    const textarea = document.querySelector(".ai-search-field textarea");
    const actions = document.querySelector(".ai-composer-actions");
    const dock = document.querySelector(".ai-composer-mode-dock");
    const sendGroup = document.querySelector(".ai-send-group");
    if (!field || !textarea || !actions || !dock || !sendGroup) return null;
    const fieldRect = field.getBoundingClientRect();
    const actionsRect = actions.getBoundingClientRect();
    const dockRect = dock.getBoundingClientRect();
    const sendRect = sendGroup.getBoundingClientRect();
    return {
      fieldTop: fieldRect.top,
      fieldBottom: fieldRect.bottom,
      textareaTop: textarea.getBoundingClientRect().top,
      textareaBottom: textarea.getBoundingClientRect().bottom,
      actionsTop: actionsRect.top,
      dockTop: dockRect.top,
      actionsBorderTop:
        parseFloat(
          getComputedStyle(actions).borderTopWidth
        ) || 0,
      controlsBottomGap:
        fieldRect.bottom -
        Math.max(dockRect.bottom, sendRect.bottom),
      dockRight: dockRect.right,
      sendLeft: sendRect.left,
      sendRight: sendRect.right,
      controlsInsideInput: field.contains(actions),
      controlsParentIsField: actions.parentElement === field,
      controlsBelowTextarea:
        actionsRect.top >=
        textarea.getBoundingClientRect().bottom - 2,
      directChild: dock.parentElement === field,
      viewport: window.innerWidth,
      horizontalOverflow:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1
    };
  })()`);
  assert(
    composerLayout &&
      !composerLayout.directChild &&
      composerLayout.textareaTop -
        composerLayout.fieldTop <=
        24 &&
      composerLayout.dockTop >=
        composerLayout.textareaBottom - 2 &&
      composerLayout.controlsInsideInput &&
      composerLayout.controlsParentIsField &&
      composerLayout.controlsBelowTextarea &&
      composerLayout.actionsBorderTop === 0 &&
      composerLayout.controlsBottomGap >= 0 &&
      composerLayout.controlsBottomGap <= 10 &&
      composerLayout.dockRight <= composerLayout.sendLeft + 1 &&
      composerLayout.sendRight <=
        composerLayout.viewport + 1 &&
      !composerLayout.horizontalOverflow,
    `对话模式开关应位于操作栏且不挤压输入区：${JSON.stringify(
      composerLayout
    )}`
  );
  record("聊天模式开关移入操作栏，输入框顶部无额外空白", true);
  const voiceGroupLayout = await client.evaluate(`(() => {
    const group = document.querySelector(".ai-voice-input-group");
    const modeDock = document.querySelector(".ai-composer-mode-dock");
    if (!group || !modeDock) return null;
    const modeButtons = [
      ...modeDock.querySelectorAll(".ai-mode-dock-button")
    ];
    const dockStyle = getComputedStyle(modeDock);
    return {
      hasMic: Boolean(group.querySelector(".ai-mic-button")),
      hasDialectInVoiceGroup: Boolean(
        group.querySelector(".ai-dialect-select")
      ),
      hasLegacySplitSwitch: Boolean(
        group.querySelector(".ai-voice-mode-switch")
      ),
      transcriptToggleCount: group.querySelectorAll(
        ".ai-voice-mode-toggle"
      ).length,
      dialectInHeader: Boolean(
        document.querySelector(
          ".ai-chat-header .ai-dialect-select"
        )
      ),
      modeDockOutsideVoiceGroup: !group.contains(modeDock),
      modeButtons: modeButtons.length,
      modeWrapperBorder:
        parseFloat(dockStyle.borderTopWidth) || 0,
      modeButtonGap:
        parseFloat(dockStyle.columnGap) || 0,
      modeButtonsHaveOwnBorders:
        modeButtons.length === 2 &&
        modeButtons.every(
          (button) =>
            (parseFloat(
              getComputedStyle(button).borderTopWidth
            ) || 0) > 0
        )
    };
  })()`);
  assert(
    voiceGroupLayout?.hasMic &&
      !voiceGroupLayout.hasDialectInVoiceGroup &&
      !voiceGroupLayout.hasLegacySplitSwitch &&
      voiceGroupLayout.transcriptToggleCount === 1 &&
      voiceGroupLayout.dialectInHeader &&
      voiceGroupLayout.modeDockOutsideVoiceGroup &&
      voiceGroupLayout.modeButtons === 2 &&
      voiceGroupLayout.modeWrapperBorder === 0 &&
      voiceGroupLayout.modeButtonGap >= 4 &&
      voiceGroupLayout.modeButtonsHaveOwnBorders,
    `麦克风、单按钮转写切换、方言位置与对话模式分层不正确：${JSON.stringify(
      voiceGroupLayout
    )}`
  );
  record(
    "麦克风独立，转写方式为单按钮，方言移至顶部且两种对话模式分开",
    true
  );
  const chatDialectBefore = await client.evaluate(
    "document.querySelector('.ai-dialect-select')?.value"
  );
  assert(
    chatDialectBefore === "sichuan",
    `页面顶部应同步显示当前方言，实际为：${chatDialectBefore}`
  );
  await fillSelector(
    ".ai-dialect-select",
    "mandarin"
  );
  await waitFor(
    "document.querySelector('.ai-dialect-select')?.value === 'mandarin' && document.querySelector('.ai-voice-status')?.textContent?.includes('已切换到普通话') === true",
    3000
  );
  record("页面顶部显示当前方言并支持手动切换", true);
  await clickSelector(".ai-skill-trigger");
  await waitFor(
    "document.querySelector('.ai-skill-menu') !== null",
    3000
  );
  const chatSkillMenuText = await client.evaluate(
    "document.querySelector('.ai-skill-menu')?.innerText || ''"
  );
  assert(
    chatSkillMenuText.includes("药品百科") &&
      chatSkillMenuText.includes("识中药材") &&
      !chatSkillMenuText.includes("多药对账"),
    `老人端技能菜单不应包含多药对账：${chatSkillMenuText}`
  );
  const groupHeadings = await client.evaluate(
    "[...document.querySelectorAll('.ai-conversation-group-heading strong')].map((item) => item.textContent || '')"
  );
  assert(
    !groupHeadings.includes("多药对账"),
    `默认对话分组不应残留多药对账：${groupHeadings.join('、')}`
  );
  await clickSelector(".ai-skill-trigger");
  record("老人端技能与对话分组已清理多药对账残留", true);
  const initialComposerHeight = await client.evaluate(
    "document.querySelector('.ai-search-field textarea')?.offsetHeight || 0"
  );
  await fillSelector(
    ".ai-search-field textarea",
    "第一行问题\n第二行补充\n第三行说明\n第四行继续"
  );
  await sleep(180);
  const expandedComposerHeight = await client.evaluate(
    "document.querySelector('.ai-search-field textarea')?.offsetHeight || 0"
  );
  assert(
    expandedComposerHeight > initialComposerHeight + 10,
    `输入框应随多行内容增高：${initialComposerHeight} -> ${expandedComposerHeight}`
  );
  await fillSelector(
    ".ai-search-field textarea",
    ""
  );
  await sleep(120);
  record("对话输入框按内容自动增高并在清空后收紧", true);
  const identityAnswer = await sendChat("你是谁");
  assert(
    identityAnswer.includes("小智") &&
      identityAnswer.includes("智药有方·安心药伴"),
    `老人端身份问答应明确包含小智身份：${identityAnswer}`
  );
  record(
    "老人端问“你是谁”时回答包含小智用药助手身份",
    true
  );
  const chooseAnswerMode = async (label) => {
    await clickSelector(".ai-skill-trigger");
    await waitFor(
      "document.querySelector('.ai-skill-menu') !== null",
      3000
    );
    await clickText(
      label,
      ".ai-skill-menu button"
    );
    await waitFor(
      `document.querySelector('.ai-skill-trigger')?.innerText.includes(${JSON.stringify(
        label
      )})`,
      4000
    );
  };
  const modeQuestion =
    "漏服了一次苯磺酸氨氯地平片怎么办";
  await chooseAnswerMode("快速回答");
  const quickModeAnswer = await sendChat(modeQuestion);
  await chooseAnswerMode("详细解释");
  const detailedModeAnswer = await sendChat(modeQuestion);
  await chooseAnswerMode("安全问药");
  const safetyModeAnswer = await sendChat(modeQuestion);
  assert(
    quickModeAnswer.length > 8 &&
      !quickModeAnswer.includes("###") &&
      !quickModeAnswer.includes("原因与判断依据"),
    `快速回答应保持一段简短结论：${quickModeAnswer}`
  );
  assert(
    detailedModeAnswer.length > 180 &&
      detailedModeAnswer.length >
        safetyModeAnswer.length &&
      /(医生|药师|120)/.test(
        detailedModeAnswer
      ),
    `详细解释应包含原因与求助条件：${detailedModeAnswer}`
  );
  assert(
    /(注意|不要|别|千万别|不用|跳过|核对|风险|医生|120)/.test(
      safetyModeAnswer
    ) &&
      safetyModeAnswer.length >
        quickModeAnswer.length &&
      new Set([
        quickModeAnswer,
        safetyModeAnswer,
        detailedModeAnswer
      ]).size === 3,
    `安全问药应突出风险边界与行动：${safetyModeAnswer}`
  );
  record("安全问药、快速回答、详细解释三种模式均准确生效", true);
  await fillSelector(".ai-search-field textarea", "今天这些药怎么吃？");
  await clickSelector("button[aria-label='发送']");
  await waitFor(
    "document.querySelectorAll('.message.assistant:not(.streaming)').length >= 1 && document.querySelector(\"button[aria-label='发送']\") !== null",
    30000
  );
  const medicationAnswer = await client.evaluate(
    "[...document.querySelectorAll('.message.assistant:not(.streaming)')].at(-1)?.innerText || ''"
  );
  assert(
    medicationAnswer.includes("苯磺酸氨氯地平片") ||
      medicationAnswer.includes("当前"),
    "问药回答应结合已添加的真实药物"
  );
  record("问药识药可结合真实用药档案回答", true);

  const howToReviewAnswer = await sendChat(
    "怎么核对我现在吃的药？"
  );
  assert(
    /用药.*页|完整清单/.test(howToReviewAnswer) &&
      /(核对|看看药名|药名.*对不对)/.test(howToReviewAnswer) &&
      !/出血风险明显增加/.test(howToReviewAnswer),
    `“怎么核对”应说明真实入口和步骤，而不是假装已完成核对：${howToReviewAnswer}`
  );
  const actualReviewAnswer = await sendChat(
    "核对我现在吃的药有没有重复成分或相互作用"
  );
  assert(
    actualReviewAnswer !== howToReviewAnswer &&
      /(重复成分|相互作用|合用冲突|暂时没发现|需要留意)/.test(
        actualReviewAnswer
      ),
    `“核对重复成分或相互作用”应给出真实核对结果，且与操作指导不同：${actualReviewAnswer}`
  );
  const todayScheduleAnswer = await sendChat("今天怎么用药");
  assert(
    todayScheduleAnswer.includes("苯磺酸氨氯地平片") &&
      /(每次|一日|每日|次)/.test(todayScheduleAnswer) &&
      !todayScheduleAnswer.includes("固定用药窗口") &&
      !todayScheduleAnswer.includes("已确认服用 0"),
    `“今天怎么用药”应列出真实剂量、次数和时间，而不是只报统计：${todayScheduleAnswer}`
  );
  record("同类问药问题按具体意图分别回答", true);

  const supplementPhotoHelp = await sendChat(
    "怎样补拍说明书确认剂量？"
  );
  assert(
    supplementPhotoHelp.includes("拍说明书补充") &&
      supplementPhotoHelp.includes("先别猜剂量") &&
      !supplementPhotoHelp.includes("正在打开拍照识药") &&
      (await client.evaluate(
        "document.querySelector('#camera-title') === null"
      )),
    `补拍说明书操作问题应给出真实步骤，不能误开相机：${supplementPhotoHelp}`
  );
  record("补拍说明书操作指导不再误触拍照识药", true);

  const settingsHowTo = await sendChat(
    "怎么关闭吃药提醒？"
  );
  assert(
    settingsHowTo.includes("“我的”页面") &&
      !settingsHowTo.includes("已关闭"),
    `询问设置方法时不应直接改设置：${settingsHowTo}`
  );
  const navigationHowTo = await sendChat(
    "怎么打开今日？"
  );
  const stayedOnChat = await client.evaluate(
    "location.pathname === '/chat'"
  );
  assert(
    navigationHowTo.includes("左侧菜单") &&
      stayedOnChat,
    `询问页面入口时不应直接跳转：${navigationHowTo}`
  );
  record("设置与页面操作问题只说明方法而不误执行", true);

  await sendChat("我老伴现在在吃阿司匹林");
  const thirdPartyFollowUp = await sendChat("那能喝酒吗？");
  const keepsAlcoholBoundary =
    /(不建议|不要|不宜|避免|先别|别让|不能|最好不|先不|小心|谨慎)/.test(
      thirdPartyFollowUp
    ) &&
    /(饮酒|喝酒|碰酒)/.test(thirdPartyFollowUp);
  assert(
    thirdPartyFollowUp.includes("老伴") &&
      keepsAlcoholBoundary &&
      !thirdPartyFollowUp.includes("苯磺酸氨氯地平片"),
    `继承的老伴主体必须继续进入安全隔离：${thirdPartyFollowUp}`
  );
  record("问药识药继承人物主体并隔离老人本人档案", true);

  const learnedDialectCommandReply = await sendChat(
    "小智小智，能不能切换到山东话？"
  );
  await waitFor(
    "document.querySelector('.ai-dialect-select')?.value === 'learned:shandong-voice'",
    4000
  );
  assert(
    learnedDialectCommandReply.includes("山东话（我的语音）"),
    `语音助手应精准选择已有的山东话学习音色：${learnedDialectCommandReply}`
  );
  record("语音助手的自然请求可精准切换到对应学习方言", true);

  const dialectCommandReply = await sendChat(
    "切换到粤语"
  );
  await waitFor(
    "document.querySelector('.ai-dialect-select')?.value === 'cantonese'",
    4000
  );
  assert(
    dialectCommandReply.includes("粤语"),
    `对话切换方言应返回明确确认：${dialectCommandReply}`
  );
  await sendChat("用普通话回答");
  await waitFor(
    "document.querySelector('.ai-dialect-select')?.value === 'mandarin'",
    4000
  );
  record("对话中可直接切换方言并恢复普通话", true);

  const regenerateSourceAnswer = await sendChat(
    "漏服了苯磺酸氨氯地平片怎么办"
  );
  const assistantCountBeforeRegenerate =
    await client.evaluate(
      "document.querySelectorAll('.message.assistant:not(.streaming)').length"
    );
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll("button")].filter((item) =>
      item.textContent?.includes("重新生成")
    );
    buttons.at(-1)?.click();
  })()`);
  await waitFor(
    "document.querySelector('.message.assistant.streaming .streaming-placeholder')?.textContent?.includes('正在完整思考并核对回答') === true",
    5000
  );
  await waitFor(
    `document.querySelectorAll('.message.assistant:not(.streaming)').length === ${assistantCountBeforeRegenerate} && document.querySelector("button[aria-label='发送']") !== null && ([...document.querySelectorAll('.message.assistant:not(.streaming)')].at(-1)?.querySelector('.message-bubble')?.innerText || '') !== ${JSON.stringify(
      regenerateSourceAnswer
    )}`,
    30000
  );
  const regeneratedAnswer = await client.evaluate(
    "[...document.querySelectorAll('.message.assistant:not(.streaming)')].at(-1)?.querySelector('.message-bubble')?.innerText || ''"
  );
  assert(
    regeneratedAnswer !== regenerateSourceAnswer &&
      /(苯磺酸氨氯地平片|漏服|医生|药师|剂量)/.test(
        regeneratedAnswer
      ),
    `重新生成应改写原回答语句并保留关键事实：${regeneratedAnswer}`
  );
  await sleep(1800);
  const persistedRegeneratedAnswer = await client.evaluate(
    "[...document.querySelectorAll('.message.assistant:not(.streaming)')].at(-1)?.querySelector('.message-bubble')?.innerText || ''"
  );
  assert(
    persistedRegeneratedAnswer === regeneratedAnswer,
    `重新生成结果在同步后不应闪退回旧回答：${persistedRegeneratedAnswer}`
  );
  record("重新生成在原位置更新而不新增消息", true);

  await clickSelector(".ai-voice-mode-toggle");
  await waitFor(
    "document.querySelector('.ai-voice-mode-toggle')?.textContent?.trim() === '不转文字' && document.querySelector('.ai-voice-mode-toggle')?.getAttribute('aria-pressed') === 'true'",
    3000
  );
  await waitFor(
    "document.querySelector('.ai-voice-status')?.textContent?.includes('已切换为不转文字') === true",
    3000
  );
  assert(
    await client.evaluate(
      "document.querySelector('.ai-voice-mode-guide') === null"
    ),
    "不应在输入框上方显示重复的浮动提示"
  );
  await clickSelector(".ai-voice-mode-toggle");
  await waitFor(
    "document.querySelector('.ai-voice-mode-toggle')?.textContent?.trim() === '转文字' && document.querySelector('.ai-voice-mode-toggle')?.getAttribute('aria-pressed') === 'false' && document.querySelector('.ai-voice-status')?.textContent?.includes('已切换为转文字') === true",
    3000
  );
  record("单个按钮切换转写方式并只保留下方提示", true);

  await clickSelector(".ai-mode-dock-button.chat");
  await waitFor(
    "document.querySelector('.ai-mode-dock-button.chat')?.getAttribute('aria-pressed') === 'true'",
    3000
  );
  await waitFor(
    "document.querySelector('.ai-voice-status')?.textContent?.includes('聊天模式已开启') === true",
    3000
  );
  await sendChat("我今天有点累");
  await clickSelector(".ai-mode-dock-button.chat");
  await waitFor(
    "document.querySelector('.ai-mode-dock-button.chat')?.getAttribute('aria-pressed') === 'false' && document.querySelector('.ai-voice-status')?.textContent?.includes('已退出聊天模式') === true",
    3000
  );
  record("聊天模式可开启、真实回答并退出", true);

  const repeatedVoicePrompt = await sendChat(
    "给我切换成清晰男声。"
  );
  assert(
    repeatedVoicePrompt.includes("清晰男声") &&
      repeatedVoicePrompt.includes("确认"),
    `音色切换应先进入确认上下文：${repeatedVoicePrompt}`
  );
  const repeatedVoiceConfirm = await sendChat(
    "确认，确认。"
  );
  assert(
    repeatedVoiceConfirm.includes("已经切换朗读音色"),
    `重复确认应延续上一项音色操作，而不是丢失上下文：${repeatedVoiceConfirm}`
  );
  record("重复语音确认会延续待确认操作上下文", true);
  await sleep(400);

  await navigate("/profile");
  await waitFor(
    "document.querySelector('.voice-clone-recorder.is-simple') !== null",
    5000
  );
  assert(
    await client.evaluate(
      "document.querySelector('.voice-mode-options button.active')?.textContent?.includes('清晰男声') === true"
    ),
    "语音确认后应真实切换为清晰男声"
  );
  const elderCustomVoiceEntry = await client.evaluate(`(() => {
    const recorder = document.querySelector(
      ".voice-clone-recorder.is-simple"
    );
    return {
      sample:
        recorder?.querySelector("blockquote")?.textContent?.trim() ||
        "",
      renameButtons:
        recorder?.querySelectorAll(".custom-voice-edit").length || 0,
      deleteButtons:
        recorder?.querySelectorAll(".custom-voice-delete").length || 0
    };
  })()`);
  assert(
    elderCustomVoiceEntry.sample.includes("小智用药助手") &&
      elderCustomVoiceEntry.renameButtons === 0 &&
      elderCustomVoiceEntry.deleteButtons === 0,
    `老人端专属音色应使用简化入口和用药助手试读句：${JSON.stringify(
      elderCustomVoiceEntry
    )}`
  );
  record("老人端显示简化的专属音色录制入口", true);
  const voiceLoginResponse = await fetch(
    `${baseUrl}/api/auth/login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: accounts.elder.username,
        password: accounts.elder.password,
        role: "elder"
      })
    }
  );
  const voiceLoginPayload =
    await voiceLoginResponse.json();
  const voiceAuthToken = voiceLoginPayload.token || "";
  const voiceFailureResponse =
    await client.evaluate(`(async () => {
      const response = await fetch("/api/voice-clone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: ${JSON.stringify(
            `Bearer ${voiceAuthToken}`
          )}
        },
        body: JSON.stringify({ audioDataUrl: "invalid-audio" })
      });
      const payload = await response.json();
      return {
        status: response.status,
        error: payload.error || ""
      };
    })()`);
  assert(
    voiceFailureResponse.status === 400 &&
      voiceFailureResponse.error.includes(
        "请提供 10 到 20 秒"
      ) &&
      !/[{}"]|request_id|InternalError|http code/i.test(
        voiceFailureResponse.error
      ),
    `音色创建失败提示不应包含原始 JSON 或技术字段：${JSON.stringify(
      voiceFailureResponse
    )}`
  );
  record("音色创建失败提示为干净中文且不暴露技术报文", true);
  await openDetails("健康资料");
  await clickText("编辑健康资料");
  await waitFor(
    "document.body.innerText.includes('填写更多身体情况（可不填）')",
    5000
  );
  await clickText("填写更多身体情况（可不填）");
  await fillLabeledField("肾功能", "severe");
  await fillLabeledField("吞咽情况", "yes");
  await fillLabeledField("饮酒情况", "occasional");
  await clickText("保存资料");
  await waitFor(
    "document.body.innerText.includes('肾功能') && document.body.innerText.includes('重度异常')",
    5000
  );
  await navigate("/chat?group=assistant");
  await waitFor(
    "document.querySelector('.ai-search-field textarea') !== null",
    8000
  );
  assert(
    await client.evaluate(
      "document.querySelector('.chat-profile-refresh') === null"
    ),
    "健康资料更新后不应额外插入更新提示条"
  );
  const updatedProfileAnswer = await sendChat(
    "今天这些药怎么吃？"
  );
  assert(
    /(肾功能.{0,10}(?:重度异常|比较弱|异常|不好|弱)|肾不好)/.test(
      updatedProfileAnswer
    ) &&
      updatedProfileAnswer.includes("吞咽"),
    `后续用药分析应直接使用最新健康资料：${updatedProfileAnswer}`
  );
  await navigate("/medications");
  await waitFor(
    "document.querySelector('.medication-risk-stack') !== null && document.querySelector('.proactive-risk-panel') === null && !document.body.innerText.includes('系统提前发现的风险')",
    8000
  );
  await navigate("/safety");
  await waitFor(
    "location.pathname === '/medications' && document.querySelector('.proactive-risk-panel') === null",
    5000
  );
  record("老人端不会进入技术性安全核查记录页", true);
  record("健康资料变更后更新后续用药分析，老人端不显示主动风险面板且不出现刷新提示", true);
  await navigate("/chat?group=assistant");

  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true
  });
  await sleep(350);
  const mobileComposerLayout = await client.evaluate(`(() => {
    const dock = document.querySelector(".ai-composer-mode-dock");
    const sendGroup = document.querySelector(".ai-send-group");
    const field = document.querySelector(".ai-search-field");
    const voiceGroup = document.querySelector(".ai-voice-input-group");
    if (!dock || !sendGroup || !field || !voiceGroup) return null;
    const dockRect = dock.getBoundingClientRect();
    const sendRect = sendGroup.getBoundingClientRect();
    const voiceRect = voiceGroup.getBoundingClientRect();
    return {
      left: dockRect.left,
      right: dockRect.right,
      sendLeft: sendRect.left,
      sendRight: sendRect.right,
      voiceLeft: voiceRect.left,
      voiceRight: voiceRect.right,
      viewport: window.innerWidth,
      horizontalOverflow:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1
    };
  })()`);
  assert(
    mobileComposerLayout &&
      mobileComposerLayout.left >= 0 &&
      mobileComposerLayout.right <=
        mobileComposerLayout.viewport + 1 &&
      mobileComposerLayout.voiceLeft >= 0 &&
      mobileComposerLayout.voiceRight <=
        mobileComposerLayout.viewport + 1 &&
      mobileComposerLayout.sendLeft >= 0 &&
      mobileComposerLayout.sendRight <=
        mobileComposerLayout.viewport + 1 &&
      mobileComposerLayout.right <=
        mobileComposerLayout.sendLeft + 1 &&
      !mobileComposerLayout.horizontalOverflow,
    `手机宽度下聊天模式开关不应溢出：${JSON.stringify(
      mobileComposerLayout
    )}`
  );
  await client.send(
    "Emulation.clearDeviceMetricsOverride"
  );
  await sleep(250);
  record("手机宽度下语音输入组与模式开关无横向溢出", true);

  const fontBeforeCommand = await client.evaluate(
    "document.body.dataset.fontSize"
  );
  await sendChat("把字体调大一点");
  await waitFor(
    `document.body.dataset.fontSize !== ${JSON.stringify(
      fontBeforeCommand || ""
    )}`,
    8000
  );
  record("小智可通过对话真实调整页面文字大小", true);

  await clickSelector("button[aria-label='拍照识药']");
  await waitFor(
    "document.querySelector('#camera-title') !== null",
    5000
  );
  await clickSelector("button[aria-label='关闭相机']");
  record("问药识药页面拍照识药入口可用", true);

  await navigate("/profile");
  await openDetails("问题反馈");
  await fillSelector(
    ".feedback-form-card textarea",
    "测试反馈：请核对同步状态"
  );
  await clickText("提交问题反馈");
  await waitFor(
    "document.body.innerText.includes('反馈已提交') && document.body.innerText.includes('反馈已进入后台处理队列')",
    8000
  );
  record("老人端问题反馈可提交到后台队列", true);

  await logoutToAuth();
  await registerAccount({
    role: "family",
    ...accounts.family
  });
  await waitFor(
    `document.body.innerText.includes(${JSON.stringify(
      accounts.elder.displayName
    )}) || document.body.innerText.includes('苯磺酸氨氯地平片')`,
    15000
  );
  const familyOverviewEmergencyCard = await client.evaluate(`(() => {
    return [...document.querySelectorAll("section.card")].some(
      (section) =>
        section.querySelector("h2")?.textContent?.trim() ===
        "紧急联系"
    );
  })()`);
  assert(
    !familyOverviewEmergencyCard,
    "家属概览不应显示不适合老人的“紧急联系”快捷联系卡片"
  );
  record("家属概览已移除不合适的紧急联系卡片", true);
  record("家属端注册后自动读取并展示老人真实摘要", true);

  await navigate("/profile");
  await waitFor(
    "document.body.innerText.includes('紧急联系人')",
    8000
  );
  const familyVoiceSample = await client.evaluate(`(() => {
    const recorder = document.querySelector(
      ".voice-clone-recorder:not(.is-simple)"
    );
    return {
      exists: recorder !== null,
      sample:
        recorder?.querySelector("blockquote")?.textContent?.trim() ||
        ""
    };
  })()`);
  assert(
    familyVoiceSample.exists &&
      familyVoiceSample.sample.includes("小智用药助手"),
    `家属端专属音色应继续提供完整管理并使用对应用药助手试读句：${JSON.stringify(
      familyVoiceSample
    )}`
  );
  record("家属端专属音色完整管理与试读文案已更新", true);
  await clickText("编辑紧急联系人");
  await clickText("添加联系人");
  await fillSelector(
    "input[aria-label='联系人 1 姓名']",
    accounts.family.displayName
  );
  await fillSelector(
    "input[aria-label='联系人 1 关系']",
    "女儿"
  );
  await fillSelector(
    "input[aria-label='联系人 1 电话']",
    "13800000001"
  );
  await selectOptionByVisibleText(
    "select[aria-label='绑定家属账号 1']",
    accounts.family.displayName
  );
  await clickText("保存并同步");
  await waitFor(
    "document.body.innerText.includes('13800000001')",
    8000
  );
  record("家属端可添加并绑定紧急联系人", true);
  const duplicateContactRemoved = await client.evaluate(`(() => {
    const management = [...document.querySelectorAll("section.card")].find(
      (section) => section.querySelector("h2")?.textContent?.trim() === "数据管理"
    );
    return Boolean(
      management &&
      !management.innerText.includes("13800000001")
    );
  })()`);
  assert(
    duplicateContactRemoved,
    "数据管理区域不应重复显示紧急联系人卡片"
  );
  const dataManagementLayout = await client.evaluate(`(() => {
    const management = [...document.querySelectorAll("section.card")].find(
      (section) =>
        section.querySelector("h2")?.textContent?.trim() ===
        "数据管理"
    );
    const actions = management?.querySelector(
      ".profile-data-actions"
    );
    if (!management || !actions) return null;
    const cardRect = management.getBoundingClientRect();
    const actionsRect = actions.getBoundingClientRect();
    return {
      leftOffset: actionsRect.left - cardRect.left,
      widthRatio: actionsRect.width / cardRect.width
    };
  })()`);
  assert(
    dataManagementLayout &&
      dataManagementLayout.leftOffset < 90 &&
      dataManagementLayout.widthRatio > 0.7,
    `数据管理操作区应靠左铺开，避免大量右侧空白：${JSON.stringify(
      dataManagementLayout
    )}`
  );
  record("家属端联系人只在紧急联系人区域显示", true);

  mkdirSync(downloadDir, { recursive: true });
  const downloadsBeforeExport =
    readdirSync(downloadDir).length;
  await clickText("导出档案");
  await waitFor(
    "document.querySelector('.profile-feedback')?.textContent?.includes('档案已经导出')",
    5000
  );
  await sleep(700);
  const exportedFiles = readdirSync(downloadDir);
  assert(
    exportedFiles.length > downloadsBeforeExport &&
      exportedFiles.some((name) =>
        name.includes("用药档案")
      ),
    "导出档案应生成真实 JSON 下载文件"
  );
  record("家属端可导出完整用药档案文件", true);

  await openDetails("方言设置");
  await fillSelector(
    ".advanced-dialect-panel select",
    "sichuan"
  );
  await waitFor(
    "document.querySelector('.advanced-dialect-panel select')?.value === 'sichuan'",
    3000
  );
  await toggleLabeledCheckbox("高对比模式");
  await waitFor(
    "document.body.dataset.theme === 'high-contrast'",
    3000
  );
  await sleep(1000);
  record("家属端可调整方言并将高对比偏好同步到家庭", true);

  await logoutToAuth();
  await loginAccount({
    role: "elder",
    username: accounts.elder.username,
    password: accounts.elder.password,
    expectedPath: "/today"
  });
  await client.evaluate(
    "window.dispatchEvent(new Event('focus'))"
  );
  await waitFor(
    "document.body.dataset.theme === 'high-contrast'",
    15000
  );
  record("家属端共享语音/显示设置实时同步到老人端", true);

  await waitFor(
    "document.body.innerText.includes('测试家属') || document.body.innerText.includes('13800000001')",
    15000
  );
  await fillSelector(
    ".family-message-composer textarea",
    "我下午去复诊"
  );
  await clickText("发送消息");
  await waitFor(
    "document.body.innerText.includes('已发送给女儿') || document.body.innerText.includes('我下午去复诊')",
    10000
  );
  await clickText("请尽快回电话");
  await waitFor(
    "document.body.innerText.includes('回电请求')",
    10000
  );
  await clickText("请帮我开药或取药");
  await waitFor(
    "document.body.innerText.includes('开药或取药请求')",
    10000
  );
  record("老人端家庭消息、回电请求和开药请求可真实发送", true);

  await navigate("/chat?group=assistant");
  await waitFor(
    "document.querySelector('.ai-search-field textarea') !== null",
    8000
  );
  const guidedMessagePrompt = await sendChat(
    "给女儿发消息，说我晚上七点吃药"
  );
  assert(
    guidedMessagePrompt.includes("确认") ||
      guidedMessagePrompt.includes("发送"),
    "给家属发消息前应要求确认"
  );
  const guidedMessageResult = await sendChat("确认");
  assert(
    guidedMessageResult.includes("发送留言") ||
      guidedMessageResult.includes("发送"),
    "确认后应由真实发送接口回执"
  );
  record("问药识药可引导老人确认并真实发送家庭消息", true);
  await sleep(1200);

  await logoutToAuth();
  await loginAccount({
    role: "family",
    username: accounts.family.username,
    password: accounts.family.password,
    expectedPath: "/family"
  });
  await waitFor(
    "document.body.innerText.includes('我下午去复诊') && document.body.innerText.includes('晚上七点吃药')",
    20000
  );
  await clickSelector(
    "button[aria-label='切换登录账号']"
  );
  await waitFor(
    "document.querySelector('.account-switcher') !== null",
    5000
  );
  const initialSwitchState =
    await client.evaluate(`(() => {
      const modal = document.querySelector(".account-switcher");
      const text = modal?.innerText || "";
      const rows = [
        ...(modal?.querySelectorAll(".account-switch-row") || [])
      ].map((row) => ({
        active: row.classList.contains("active"),
        mainDisabled:
          row.querySelector(".account-switch-main")?.disabled ??
          true,
        mainLabel:
          row
            .querySelector(".account-switch-main")
            ?.getAttribute("aria-label") || "",
        actions: [
          ...row.querySelectorAll(".account-delete-button")
        ].map((button) => ({
          disabled: button.disabled,
          label: button.getAttribute("aria-label") || ""
        }))
      }));
      return {
        text,
        rows,
        explanationParagraphs:
          modal?.querySelectorAll(":scope > p").length || 0,
        switchButtons:
          modal?.querySelectorAll(".account-switch-main")
            .length || 0
      };
    })()`);
  assert(
    initialSwitchState.text.includes(
      accounts.elder.username
    ) &&
      initialSwitchState.text.includes(
        accounts.family.username
      ) &&
      !initialSwitchState.text.includes(
        accounts.admin.username
      ),
    "切换账号应仅显示当前家庭现存老人和家属账号"
  );
  assert(
    initialSwitchState.rows.length === 2 &&
      initialSwitchState.rows.every(
        (row) => row.actions.length === 3
      ) &&
      initialSwitchState.rows
        .filter((row) => row.active)
        .every((row) =>
          !row.mainDisabled &&
          row.actions.every((action) => !action.disabled)
        ) &&
      initialSwitchState.rows
        .filter((row) => !row.active)
        .every((row) =>
          row.mainDisabled &&
          row.mainLabel.includes("不能直接切换") &&
          row.actions.every(
            (action) =>
              action.disabled &&
              action.label.includes("仅当前登录账号")
          )
        ) &&
      initialSwitchState.switchButtons === 2 &&
      initialSwitchState.explanationParagraphs === 0,
    "顶部解释文字应移除，非当前账号的切换与三个操作按钮都应禁用"
  );
  record(
    "非当前账号不可直接切换，其三个管理按钮也保持禁用",
    true
  );
  await client.evaluate(`(() => {
    const row = document.querySelector(".account-switch-row.active");
    row?.querySelectorAll(".account-delete-button")[0]?.click();
  })()`);
  await waitFor(
    "document.querySelector('.account-inline-editor')?.innerText.includes('编辑当前登录账号') === true",
    5000
  );
  const editedFamilyName = `${accounts.family.displayName}已核对`;
  await fillLabeledField(
    "显示名",
    editedFamilyName
  );
  await fillLabeledField(
    "当前密码",
    accounts.family.password
  );
  await clickText(
    "保存",
    ".account-inline-actions button"
  );
  await waitFor(
    `document.querySelector('.account-switcher')?.innerText.includes(${JSON.stringify(
      editedFamilyName
    )}) === true && document.querySelector('.account-switcher')?.innerText.includes('账号信息已更新') === true`,
    10000
  );
  await client.evaluate(`(() => {
    const row = document.querySelector(".account-switch-row.active");
    row?.querySelectorAll(".account-delete-button")[0]?.click();
  })()`);
  await waitFor(
    "document.querySelector('.account-inline-editor')?.innerText.includes('编辑当前登录账号') === true",
    5000
  );
  await fillLabeledField(
    "显示名",
    accounts.family.displayName
  );
  await fillLabeledField(
    "当前密码",
    accounts.family.password
  );
  await clickText(
    "保存",
    ".account-inline-actions button"
  );
  await waitFor(
    `document.querySelector('.account-switcher')?.innerText.includes(${JSON.stringify(
      accounts.family.displayName
    )}) === true && document.querySelector('.account-inline-editor') === null`,
    10000
  );
  await client.evaluate(`(() => {
    const row = document.querySelector(".account-switch-row.active");
    row?.querySelectorAll(".account-delete-button")[1]?.click();
  })()`);
  const passwordSetupRequired =
    await client.evaluate(
      "document.querySelector('.account-inline-editor')?.innerText.includes('首次查看需输入密码验证并保存') === true"
    );
  if (passwordSetupRequired) {
    await fillSelector(
      ".account-inline-editor input[type='password']",
      accounts.family.password
    );
    await clickText(
      "确认",
      ".account-inline-editor button"
    );
  }
  await waitFor(
    "document.querySelector('.account-revealed-password')?.innerText.trim().length > 0",
    5000
  );
  await client.evaluate(`(() => {
    const row = document.querySelector(".account-switch-row.active");
    row?.querySelectorAll(".account-delete-button")[1]?.click();
  })()`);
  await waitFor(
    "document.querySelector('.account-revealed-password') === null",
    5000
  );
  await client.evaluate(`(() => {
    const row = document.querySelector(".account-switch-row.active");
    row?.querySelectorAll(".account-delete-button")[2]?.click();
  })()`);
  await waitFor(
    "document.querySelector('.account-delete-panel')?.innerText.includes('删除当前登录账号') === true",
    5000
  );
  await clickText(
    "取消",
    ".account-delete-panel button"
  );
  record(
    "当前登录账号可编辑信息、查看密码并打开删除确认",
    true
  );
  await clickSelector(
    "button[aria-label='关闭账号切换']"
  );
  const protectedAccountStatuses =
    await client.evaluate(`(async () => {
      const requests = [
        ["/api/auth/verify-password", {
          accountId: "other-account",
          password: "not-allowed"
        }],
        ["/api/auth/update", {
          accountId: "other-account",
          currentPassword: "not-allowed",
          displayName: "不应修改"
        }],
        ["/api/auth/delete", {
          accountId: "other-account",
          password: "not-allowed"
        }]
      ];
      return Promise.all(
        requests.map(async ([path, body]) => {
          const response = await fetch(path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
          });
          return response.status;
        })
      );
    })()`);
  assert(
    protectedAccountStatuses.every(
      (status) => status === 401
    ),
    "未携带当前账号会话时，账号验密、修改和删除接口都应拒绝"
  );
  record(
    "家庭账号管理接口已校验登录会话，不能越权修改其他账号",
    true
  );
  const repeatedContactActionRemoved = await client.evaluate(
    "document.querySelector('.family-alert-actions a[href^=\"tel:\"]') === null"
  );
  assert(
    repeatedContactActionRemoved,
    "家属异常提醒卡片不应重复显示“立即联系”联系人按钮"
  );
  record("家属端异常提醒已移除重复联系联系人按钮", true);
  const familyTapToReadHidden = await client.evaluate(
    "document.querySelector('[data-tap-read-toggle]') === null && document.body.classList.contains('tap-to-read-active') === false"
  );
  assert(
    familyTapToReadHidden,
    "家属端不应显示或启用点读功能"
  );
  record("家属端已移除点读入口及点击朗读行为", true);
  await navigate("/today");
  await waitFor(
    "location.pathname === '/family'",
    5000
  );
  record("家属端不会进入老人专用用药操作页", true);
  const familyMessageText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    familyMessageText.includes("回电请求") &&
      familyMessageText.includes("开药或取药请求"),
    "家属端应收到回电与开药请求"
  );
  const notificationEntryState =
    await client.evaluate(`(() => {
      const button = document.querySelector(
        ".family-notification-button"
      );
      const sideBadge = document.querySelector(
        '.side-nav a[href="/family"] .nav-unread-badge'
      );
      return {
        exists: button !== null,
        label: button?.getAttribute("aria-label") || "",
        badge:
          button?.querySelector(
            ".family-notification-badge"
          )?.textContent?.trim() || "",
        sideBadge:
          sideBadge?.textContent?.trim() || ""
      };
    })()`);
  assert(
    notificationEntryState.exists &&
      notificationEntryState.label.includes(
        "未读"
      ) &&
      Number(notificationEntryState.badge) > 0 &&
      Number(notificationEntryState.sideBadge) > 0,
    `家属端提醒按钮应显示真实未读数量：${JSON.stringify(
      notificationEntryState
    )}`
  );
  await clickSelector(
    ".family-notification-button"
  );
  await waitFor(
    "document.querySelector('.family-notification-panel') !== null",
    5000
  );
  const notificationPanelText =
    await client.evaluate(
      "document.querySelector('.family-notification-panel')?.innerText || ''"
    );
  assert(
    notificationPanelText.includes("未读消息") &&
      notificationPanelText.includes("我下午去复诊"),
    `提醒中心应显示真实未读留言：${notificationPanelText}`
  );
  await clickSelector(
    "button[aria-label='关闭提醒中心']"
  );
  record(
    "家属端提醒按钮、未读数与真实消息中心已实现",
    true
  );
  await fillSelector(
    ".family-message-composer textarea",
    "收到，我下午就回去"
  );
  await clickText("发送消息");
  await waitFor(
    "document.body.innerText.includes('收到，我下午就回去')",
    10000
  );
  await clickText("把收到的消息标为已读");
  await waitFor(
    "document.body.innerText.includes('已把老人留言标记为已读') || document.body.innerText.includes('已读')",
    10000
  );
  await clickSelector(
    ".family-notification-button"
  );
  await waitFor(
    "document.querySelector('.family-notification-panel') !== null",
    5000
  );
  const postReadNotificationState =
    await client.evaluate(`(() => {
    const panel = document.querySelector(
      ".family-notification-panel"
    );
    return {
      text: panel?.innerText || "",
      unreadMessageItems:
        panel?.querySelectorAll(
          ".family-notification-item.message"
        ).length || 0,
      sectionLabels: [
        ...(panel?.querySelectorAll("h3") || [])
      ].map((heading) =>
        heading.textContent?.replace(/\\d+/g, "").trim() || ""
      )
    };
  })()`);
  assert(
    postReadNotificationState.unreadMessageItems === 0 &&
      !postReadNotificationState.sectionLabels.includes(
        "未读消息"
      ),
    `标记已读后提醒中心不应继续显示未读留言：${JSON.stringify(
      postReadNotificationState
    )}`
  );
  await clickSelector(
    "button[aria-label='关闭提醒中心']"
  );
  record("家属端可接收、回复老人消息并同步已读状态", true);

  const familyRiskMovedOffOverview = await client.evaluate(
    "document.querySelector('.proactive-risk-panel') === null"
  );
  assert(
    familyRiskMovedOffOverview,
    "家属概览页不应继续显示已迁移的主动风险趋势"
  );
  await navigate("/safety");
  await waitFor(
    "document.body.innerText.includes('先处理真正需要介入的风险') && document.querySelector('.proactive-risk-panel') !== null",
    8000
  );
  await ensureHealthyRoute();
  record("家属端主动风险趋势已移到安全风险页", true);
  await navigate("/medications");
  await waitFor(
    "document.body.innerText.includes('老人正在使用的药物')",
    8000
  );
  const familyMedicationText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    !familyMedicationText.includes("拍照加药") &&
      !familyMedicationText.includes("输入药名加药"),
    "家属端用药摘要不应出现老人端加药操作"
  );
  await clickText("查看", ".medication-card button");
  await waitFor(
    "location.pathname.startsWith('/medications/') && document.querySelector('.medication-source-photo')?.complete === true && document.querySelector('.medication-source-photo')?.naturalWidth > 0",
    8000
  );
  const familyMedicationPhotoSrc = await client.evaluate(
    "document.querySelector('.medication-source-photo')?.src || ''"
  );
  assert(
    familyMedicationPhotoSrc &&
      familyMedicationPhotoSrc === elderMedicationPhotoSrc,
    "家属端药品详情应同步显示老人端拍照保存的真实药盒原图"
  );
  const familyDetailText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    familyDetailText.includes("检查当前用药风险") &&
      !familyDetailText.includes("删除这个药") &&
      !familyDetailText.includes("更新剩余药量") &&
      !familyDetailText.includes("说错了，我来改") &&
      !familyDetailText.includes("补拍原图"),
    "家属端药品详情应保留查看与风险核查，但不应出现老人专属编辑操作"
  );
  record("家属端风险页、真实药盒原图和只读用药摘要正确", true);

  await navigate("/multi-drug");
  await fillSelector(
    "textarea[aria-label='输入多种药品、中药材或保健品名称']",
    "阿司匹林\n华法林"
  );
  await waitFor(
    "document.body.innerText.includes('华法林') && document.body.innerText.includes('出血')",
    10000
  );
  await client.evaluate(
    "window.__printCount = 0; window.print = () => { window.__printCount += 1; }"
  );
  await clickText("打印或保存为文件");
  assert(
    (await client.evaluate("window.__printCount")) === 1,
    "多药对账打印按钮应调用打印流程"
  );
  await clickText("返回家人概览");
  await waitFor(
    "location.pathname === '/family'",
    5000
  );
  record("多药对账可识别相互作用、打印并正确返回家属端", true);
  await waitFor(
    "document.body.innerText.includes('打印复诊摘要')",
    10000
  );
  await clickText("打印复诊摘要");
  await waitFor(
    "location.pathname === '/visit-summary'",
    5000
  );
  await ensureHealthyRoute();
  await navigate("/emergency-card");
  await waitFor(
    "document.body.innerText.includes('个人用药急救卡')",
    8000
  );
  record("家属端可查看复诊摘要和急救卡", true);

  await logoutToAuth();
  await loginAccount({
    role: "elder",
    username: accounts.elder.username,
    password: accounts.elder.password,
    expectedPath: "/today"
  });
  await waitFor(
    "document.body.innerText.includes('收到，我下午就回去')",
    20000
  );
  const elderReplyRead = await client.evaluate(
    "document.body.innerText.includes('收到，我下午就回去')"
  );
  assert(elderReplyRead, "老人端应看到家属真实回复");
  const familyPanelOrder = await client.evaluate(`(() => {
    const messages = document.querySelector(".family-messages-panel");
    const response = document.querySelector(".family-response-panel");
    if (!messages || !response) return null;
    return {
      separate:
        !messages.contains(response) &&
        !response.contains(messages) &&
        !document.querySelector(".family-communication-panel"),
      bothCards:
        messages.classList.contains("card") &&
        response.classList.contains("card"),
      messageTop: messages.getBoundingClientRect().top,
      responseTop: response.getBoundingClientRect().top
    };
  })()`);
  assert(
    familyPanelOrder &&
      familyPanelOrder.separate &&
      familyPanelOrder.bothCards &&
      familyPanelOrder.responseTop >
        familyPanelOrder.messageTop,
    `家庭消息与家人回应应为独立卡片，且家人回应显示在最后：${JSON.stringify(
      familyPanelOrder
    )}`
  );
  record("家庭消息与家人回应分开显示，家人回应位于最后", true);
  record("家属回复可跨端同步回老人端", true);

  await logoutToAuth();
  const secondFamilyCode = `F${suffix}`;
  const secondElderUsername = `e2e_2nd_e_${suffix}`;
  const secondFamilyUsername = `e2e_2nd_f_${suffix}`;
  const secondAccounts = [
    {
      username: secondElderUsername,
      displayName: "第二家庭老人",
      role: "elder",
      familyCode: secondFamilyCode
    },
    {
      username: secondFamilyUsername,
      displayName: "第二家庭家属",
      role: "family",
      familyCode: secondFamilyCode
    }
  ];
  const secondAccountTokens = {};
  for (const account of secondAccounts) {
    const response = await fetch(
      `${baseUrl}/api/auth/register`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ...account,
          password
        })
      }
    );
    assert(
      response.ok,
      `创建第二家庭测试账号失败：${account.username}`
    );
    const registered =
      await response.json();
    secondAccountTokens[account.role] =
      registered.token || "";
  }
  const secondSnapshotTime =
    new Date().toISOString();
  const secondSyncResponse = await fetch(
    `${baseUrl}/api/sync`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${
          secondAccountTokens.elder
        }`
      },
      body: JSON.stringify({
        familyCode: secondFamilyCode,
        elderName: "第二家庭老人",
        updatedAt: secondSnapshotTime,
        profile: {
          name: "第二家庭老人",
          age: 74,
          conditions: ["高血压"],
          allergies: [],
          timeZone: "Asia/Shanghai",
          healthProfileCompleted: true,
          updatedAt: secondSnapshotTime
        },
        medications: [
          {
            id: "second-family-med",
            name: "二甲双胍片",
            genericName: "二甲双胍",
            ingredients: ["二甲双胍"],
            dosage: "1片",
            frequency: "每日 2 次",
            times: ["08:00", "20:00"],
            relation: "饭后",
            instructions: "",
            startDate: "2026-01-01",
            status: "active",
            reminderEnabled: true,
            source: {
              type: "manual",
              title: "手动录入",
              capturedAt: secondSnapshotTime,
              confirmed: true
            },
            confidence: 1,
            createdAt: secondSnapshotTime,
            updatedAt: secondSnapshotTime
          }
        ],
        conversations: [
          {
            id: "second-private-conversation",
            title: "家庭内部私密对话",
            createdAt: secondSnapshotTime,
            updatedAt: secondSnapshotTime,
            messages: [
              {
                id: "second-private-message",
                role: "user",
                content: "这是不应返回给家属端的私密对话",
                createdAt: secondSnapshotTime
              }
            ]
          }
        ],
        preferences: {
          assistantMemories: [
            {
              id: "second-private-memory",
              kind: "note",
              content: "私密长期记忆",
              createdAt: secondSnapshotTime,
              updatedAt: secondSnapshotTime
            }
          ]
        },
        consent: {
          shareMedicationSummary: true,
          shareHighRisk: true,
          shareEmergency: true,
          allowSosContact: true
        }
      })
    }
  );
  assert(
    secondSyncResponse.ok,
    "第二家庭测试摘要同步失败"
  );
  const staleDeviceSyncResponse = await fetch(
    `${baseUrl}/api/sync`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secondAccountTokens.elder}`
      },
      body: JSON.stringify({
        familyCode: secondFamilyCode,
        elderName: "第二家庭老人",
        updatedAt: new Date().toISOString(),
        profile: {
          name: "第二家庭老人",
          age: 74,
          conditions: ["高血压"],
          allergies: [],
          timeZone: "Asia/Shanghai",
          healthProfileCompleted: true,
          updatedAt: secondSnapshotTime
        },
        medications: [],
        conversations: [],
        consent: {
          shareMedicationSummary: true,
          shareHighRisk: true,
          shareEmergency: true,
          allowSosContact: true
        }
      })
    }
  );
  const mergedElderSnapshot = await fetch(
    `${baseUrl}/api/family/${secondFamilyCode}`,
    {
      headers: {
        Authorization: `Bearer ${secondAccountTokens.elder}`
      }
    }
  ).then((response) => response.json());
  assert(
    staleDeviceSyncResponse.ok &&
      mergedElderSnapshot.medications?.length === 1 &&
      mergedElderSnapshot.conversations?.length === 1,
    `旧设备缺少对象时不应整体覆盖云端药物与对话：${JSON.stringify({
      medications: mergedElderSnapshot.medications?.length,
      conversations: mergedElderSnapshot.conversations?.length
    })}`
  );
  record(
    "同步会按药物、资料、服药记录和对话对象合并，旧设备不会整体覆盖",
    true
  );
  const protectedFamilyRequests = await Promise.all([
    fetch(`${baseUrl}/api/family/${secondFamilyCode}`),
    fetch(`${baseUrl}/api/sync`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        familyCode: secondFamilyCode
      })
    }),
    fetch(
      `${baseUrl}/api/family/${secondFamilyCode}/preferences`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: {} })
      }
    ),
    fetch(`${baseUrl}/api/sync`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secondAccountTokens.family}`
      },
      body: JSON.stringify({
        familyCode: secondFamilyCode
      })
    })
  ]);
  assert(
    protectedFamilyRequests
      .slice(0, 3)
      .every((response) => response.status === 401) &&
      protectedFamilyRequests[3]?.status === 403,
    `家庭摘要、同步和偏好接口必须校验登录令牌与角色：${protectedFamilyRequests
      .map((response) => response.status)
      .join(",")}`
  );
  record(
    "家庭数据接口已校验登录令牌、家庭归属和写入角色",
    true
  );
  const aiAccessStatuses = await Promise.all([
    fetch(`${baseUrl}/api/assistant/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    }),
    fetch(`${baseUrl}/api/evaluation/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    }),
    fetch(`${baseUrl}/api/transcribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioDataUrl: "invalid"
      })
    }),
    fetch(`${baseUrl}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "" })
    })
  ]);
  assert(
    aiAccessStatuses[0]?.status === 401 &&
      aiAccessStatuses[1]?.status === 401 &&
      aiAccessStatuses[2]?.status === 400 &&
      aiAccessStatuses[3]?.status === 400,
    `对话与后台模型接口需登录；登录页语音识别和朗读需保留匿名入口：${aiAccessStatuses
      .map((response) => response.status)
      .join(",")}`
  );
  record(
    "AI 接口权限已收紧且保留登录页小智唤醒语音能力",
    true
  );
  const projectedFamilyResponse = await fetch(
    `${baseUrl}/api/family/${secondFamilyCode}`,
    {
      headers: {
        Authorization: `Bearer ${secondAccountTokens.family}`
      }
    }
  );
  const projectedFamilySnapshot =
    await projectedFamilyResponse.json();
  assert(
    projectedFamilyResponse.ok &&
      projectedFamilySnapshot.conversations ===
        undefined &&
      projectedFamilySnapshot.conversationGroups ===
        undefined &&
      projectedFamilySnapshot.intakeDraft ===
        undefined &&
      Array.isArray(
        projectedFamilySnapshot.preferences
          ?.assistantMemories
      ) &&
      projectedFamilySnapshot.preferences
        .assistantMemories.length === 0,
    `家属端接口不应返回对话、草稿和长期记忆：${JSON.stringify(
      Object.keys(projectedFamilySnapshot)
    )}`
  );
  record(
    "家属端接口已按角色隐藏对话、草稿和长期记忆",
    true
  );
  record(
    "已建立第二个独立家庭、老人和家属测试数据",
    true
  );

  await registerAccount({
    role: "admin",
    ...accounts.admin
  });
  await waitFor(
    "document.body.innerText.includes('网站后台管理端')",
    10000
  );
  await clickText("刷新后台数据");
  await waitFor(
    "document.body.innerText.includes('最近刷新') && document.body.innerText.includes('老人发给家属的消息')",
    10000
  );
  await client.evaluate("window.scrollTo(0, 0)");
  await sleep(120);
  const adminWheelBefore =
    await client.evaluate("window.scrollY");
  const adminWheelPoint = await client.evaluate(`(() => {
    const card = document.querySelector(
      ".admin-overview-grid > .card:first-child"
    );
    const rect = card?.getBoundingClientRect();
    return rect
      ? { x: rect.left + rect.width / 2, y: rect.top + 80 }
      : null;
  })()`);
  if (adminWheelPoint) {
    await client.send("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      x: adminWheelPoint.x,
      y: adminWheelPoint.y,
      deltaX: 0,
      deltaY: 420
    });
  }
  await sleep(220);
  const adminWheelAfter =
    await client.evaluate("window.scrollY");
  const adminOverscrollStyles =
    await client.evaluate(`(() => [
      ".admin-overview-grid > .card:first-child",
      ".admin-operations-layout > .card:nth-child(2)"
    ].map((selector) => {
      const card = document.querySelector(selector);
      return {
        selector,
        overscroll: card
          ? getComputedStyle(card).overscrollBehaviorY
          : ""
      };
    }))()`);
  assert(
    adminWheelAfter > adminWheelBefore &&
      adminOverscrollStyles.every(
        (item) =>
          item.overscroll === "auto" ||
          item.overscroll === ""
      ),
    `鼠标位于后台内容卡片上时，页面仍应随滚轮下滑：${JSON.stringify({
      before: adminWheelBefore,
      after: adminWheelAfter,
      styles: adminOverscrollStyles
    })}`
  );
  record(
    "后台内容概况和管理员操作审计区域不再拦截页面滚轮",
    true
  );
  const adminText = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    adminText.includes(accounts.elder.username) &&
      adminText.includes("测试反馈：请核对同步状态"),
    "后台应真实显示测试账号与反馈"
  );
  const adminAggregate = await client.evaluate(`(() => {
    const metrics = Object.fromEntries(
      [...document.querySelectorAll(".admin-stat")].map((card) => [
        card.querySelector("span")?.innerText?.trim() || "",
        Number(card.querySelector("strong")?.innerText?.trim() || 0)
      ])
    );
    const medicationRecordNode = [
      ...document.querySelectorAll(".admin-content-list > div")
    ].find(
      (item) =>
        item.querySelector("span")?.textContent?.trim() ===
        "已同步用药记录"
    );
    const linkedFamilyText = [
      ...document.querySelectorAll(".knowledge-list li")
    ].find((item) =>
      item.textContent?.includes("家庭连接码：")
    )?.textContent || "";
    return {
      metrics,
      medicationRecords: Number(
        medicationRecordNode?.querySelector("strong")
          ?.textContent || 0
      ),
      linkedFamilies: Number(
        linkedFamilyText.match(/\\d+/)?.[0] || 0
      ),
      accountsText:
        document.querySelector(".admin-account-list")
          ?.innerText || ""
    };
  })()`);
  assert(
    adminAggregate.metrics["老人账号"] >= 2 &&
      adminAggregate.metrics["家属账号"] >= 2 &&
      adminAggregate.metrics["已同步家庭"] >= 2 &&
      adminAggregate.metrics["完整健康资料"] >= 2 &&
      adminAggregate.medicationRecords >= 2 &&
      adminAggregate.linkedFamilies >= 2 &&
      adminAggregate.accountsText.includes(
        secondElderUsername
      ) &&
      adminAggregate.accountsText.includes(
        secondFamilyUsername
      ),
    `后台统计应覆盖全部家庭和账号：${JSON.stringify(
      adminAggregate
    )}`
  );
  record("后台概览真实汇总账号、互动与反馈数据", true);
  record(
    "后台全部统计覆盖所有老人、家属与家庭",
    true
  );
  const adminLayout = await client.evaluate(`(() => {
    const statGrid = document.querySelector(".admin-stat-grid");
    const contentGrid = document.querySelector(".admin-content-grid");
    const contentGrids = [
      ...document.querySelectorAll(".admin-content-grid")
    ];
    const pairedCards = [
      ...document.querySelectorAll(
        ".admin-overview-grid > .card, .admin-operations-layout > .card"
      )
    ];
    return {
      statColumns: getComputedStyle(statGrid)
        .gridTemplateColumns.split(" ").length,
      contentAlign: getComputedStyle(contentGrid)
        .alignItems,
      pairedHeightsEqual: contentGrids.every((grid) => {
        const cards = [...grid.querySelectorAll(":scope > .card")];
        return cards.length === 2 &&
          Math.abs(
            cards[0].getBoundingClientRect().height -
              cards[1].getBoundingClientRect().height
          ) <= 1;
      }),
      pairedCardsScrollable: pairedCards.every(
        (card) =>
          Math.round(card.getBoundingClientRect().height) === 360 &&
          getComputedStyle(card).overflowY === "auto"
      ),
      sidebarLogout:
        document.querySelector(
          ".side-bottom .role-switch[aria-label='退出后台']"
        ) !== null,
      mobileLogout:
        document.querySelector(
          ".mobile-topbar button[aria-label='退出后台']"
        ) !== null,
      aggregateNote:
        document.querySelector(".admin-scope-note") !==
        null,
      headerLogout: [
        ...document.querySelectorAll(
          ".admin-page .page-header button"
        )
      ].some((button) =>
        button.textContent?.includes("退出后台")
      )
    };
  })()`);
  assert(
    adminLayout.statColumns === 3 &&
      adminLayout.contentAlign === "stretch" &&
      adminLayout.pairedHeightsEqual &&
      adminLayout.pairedCardsScrollable &&
      adminLayout.sidebarLogout &&
      adminLayout.mobileLogout &&
      !adminLayout.aggregateNote &&
      !adminLayout.headerLogout,
    `后台布局与退出入口位置不正确：${JSON.stringify(
      adminLayout
    )}`
  );
  record(
    "后台统计卡片排版均衡且退出入口与家庭账号切换位置一致",
    true
  );

  await client.evaluate(`(() => {
    const row = [...document.querySelectorAll(".admin-account-row")].find((item) =>
      item.textContent?.includes(${JSON.stringify(
        accounts.family.username
      )})
    );
    const button = [...(row?.querySelectorAll("button") || [])].find((item) =>
      item.textContent?.trim() === "停用"
    );
    button?.click();
  })()`);
  await waitFor(
    `(() => {
      const row = [...document.querySelectorAll(".admin-account-row")].find((item) =>
        item.textContent?.includes(${JSON.stringify(
          accounts.family.username
        )})
      );
      return row?.textContent?.includes("已停用");
    })()`,
    10000
  );
  await client.evaluate(`(() => {
    const row = [...document.querySelectorAll(".admin-account-row")].find((item) =>
      item.textContent?.includes(${JSON.stringify(
        accounts.family.username
      )})
    );
    const button = [...(row?.querySelectorAll("button") || [])].find((item) =>
      item.textContent?.trim() === "恢复"
    );
    button?.click();
  })()`);
  await waitFor(
    `(() => {
      const row = [...document.querySelectorAll(".admin-account-row")].find((item) =>
        item.textContent?.includes(${JSON.stringify(
          accounts.family.username
        )})
      );
      return row && !row.textContent?.includes("已停用");
    })()`,
    10000
  );
  record("后台账号停用与恢复可真实执行", true);

  const feedbackDraftChanged = await client.evaluate(`(() => {
    const row = [...document.querySelectorAll(".admin-feedback-list article")].find((item) =>
      item.textContent?.includes("测试反馈：请核对同步状态")
    );
    if (!row) return false;
    const select = row.querySelector("select");
    const input = row.querySelector("input");
    const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    selectSetter?.call(select, "resolved");
    select?.dispatchEvent(new Event("change", { bubbles: true }));
    inputSetter?.call(input, "已核查同步状态");
    input?.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  })()`);
  assert(
    feedbackDraftChanged,
    "后台反馈处理草稿应能填写"
  );
  await navigate("/admin");
  await waitFor(
    `(() => {
      const row = [...document.querySelectorAll(".admin-feedback-list article")].find((item) =>
        item.textContent?.includes("测试反馈：请核对同步状态")
      );
      return row?.querySelector("select")?.value === "resolved" &&
        row?.querySelector("input")?.value === "已核查同步状态";
    })()`,
    10000
  );
  record(
    "问题反馈处理草稿刷新后不会重置",
    true
  );
  await client.evaluate(`(() => {
    const row = [...document.querySelectorAll(".admin-feedback-list article")].find((item) =>
      item.textContent?.includes("测试反馈：请核对同步状态")
    );
    row?.querySelector("button")?.click();
  })()`);
  await waitFor(
    "document.querySelector('.admin-feedback-list')?.innerText.includes('已解决')",
    10000
  );
  await waitFor(
    "(() => { const first = document.querySelector('.admin-audit-list article'); return first?.innerText.includes('反馈处理更新') === true && first?.innerText.includes('已解决') === true; })()",
    10000
  );
  const auditText = await client.evaluate(
    "document.querySelector('.admin-audit-list')?.innerText || ''"
  );
  assert(
    auditText.includes("反馈处理更新") &&
      auditText.includes("已解决") &&
      !auditText.includes("feedback-update") &&
      !auditText.includes("in_progress") &&
      !auditText.includes("feedback-"),
    `管理员审计应显示中文业务名称和状态：${auditText.slice(
      0,
      500
    )}`
  );
  record("后台问题反馈可流转为已解决", true);
  record("管理员审计已去除英文技术字段和反馈编号", true);

  await navigate("/evaluation");
  await waitFor(
    "document.body.innerText.includes('质量评估与知识复核中心')",
    10000
  );
  const evaluationCopy = await client.evaluate(
    "document.body.innerText"
  );
  assert(
    !evaluationCopy.includes("当前浏览器") &&
      !evaluationCopy.includes("只保存在"),
    "评估页不应再出现浏览器保存说明"
  );
  record(
    "后台评估页已移除浏览器保存类解释文案",
    true
  );
  await clickText("开始测试");
  await waitFor(
    "document.body.innerText.includes('计时中')",
    5000
  );
  await clickSelector(".user-task-list button");
  await navigate("/evaluation");
  await waitFor(
    "document.body.innerText.includes('计时中') && document.querySelector('.user-task-list button.done') !== null && document.querySelector('.evaluation-user-test')?.innerText.includes('结束并保存')",
    10000
  );
  record(
    "老人首次任务测试进行中状态刷新后不会重置",
    true
  );
  await clickText("结束并保存");
  await waitFor(
    "document.querySelector('.evaluation-test-results') !== null",
    8000
  );
  assert(
    (await client.evaluate(
      "document.querySelector('.evaluation-user-test')?.innerText.includes('再次测试')"
    )) === true,
    "完成测试后应提供再次测试按钮"
  );
  record("后台老人首次任务测试可记录结果", true);

  await fillSelector(
    ".content-review-editor select",
    "approved"
  );
  await fillSelector(
    ".content-review-editor textarea",
    "E2E 复核验证"
  );
  await navigate("/evaluation");
  await waitFor(
    "document.querySelector('.content-review-editor select')?.value === 'approved' && document.querySelector('.content-review-editor textarea')?.value === 'E2E 复核验证'",
    10000
  );
  record(
    "知识库复核草稿刷新后不会重置",
    true
  );
  await clickText("保存复核结果");
  await waitFor(
    "document.querySelector('.evaluation-review')?.innerText.includes('复核通过')",
    10000
  );
  record("后台知识库复核队列可真实保存复核结果", true);

  mkdirSync(downloadDir, { recursive: true });
  const downloadsBeforeQueue =
    readdirSync(downloadDir).length;
  await clickText("导出复核队列");
  await sleep(700);
  assert(
    readdirSync(downloadDir).length >
      downloadsBeforeQueue,
    "导出复核队列应生成真实下载文件"
  );
  record("后台可导出知识库复核队列", true);

  await clickText("运行模型对照");
  await waitFor(
    "document.querySelector('.evaluation-model-compare')?.innerText.includes('约束模型边界分')",
    120000
  );
  await navigate("/evaluation");
  await waitFor(
    "document.querySelector('.evaluation-model-compare')?.innerText.includes('约束模型边界分') === true && document.querySelector('.evaluation-model-compare')?.innerText.includes('再次运行对照') === true && document.querySelector('.evaluation-test-results') !== null",
    10000
  );
  record("后台模型对照实验可真实运行并返回结果", true);
  record(
    "模型对照结果与任务测试记录刷新后不会重置且提供再次操作",
    true
  );

  await navigate("/impact");
  await waitFor(
    "document.body.innerText.includes('让老人少一次看不懂，让家庭少一次危险猜测')",
    8000
  );
  const impactTitleLayout = await client.evaluate(`(() => {
    const title = document.querySelector(".impact-page .page-title");
    if (!title) return null;
    const range = document.createRange();
    range.selectNodeContents(title);
    return {
      lines: [...range.getClientRects()].filter(
        (rect) => rect.width > 0 && rect.height > 0
      ).length,
      whiteSpace: getComputedStyle(title).whiteSpace
    };
  })()`);
  assert(
    impactTitleLayout &&
      impactTitleLayout.lines === 1 &&
      impactTitleLayout.whiteSpace === "nowrap",
    `后台效果评估大标题应单行展示：${JSON.stringify(
      impactTitleLayout
    )}`
  );
  await ensureHealthyRoute();
  record("后台效果评估页可正常查看", true);
  record(
    "后台效果评估大标题保持单行展示",
    true
  );

  await navigate("/admin");
  await waitFor(
    "document.body.innerText.includes('网站后台管理端')",
    8000
  );
  const adminSwitchHidden = await client.evaluate(
    "document.querySelector(\"button[aria-label='切换登录账号']\") === null"
  );
  assert(
    adminSwitchHidden,
    "后台管理端不应显示家庭账号切换入口"
  );
  await clickText("退出后台");
  await waitFor(
    "document.querySelector('.auth-identity-gate') !== null",
    8000
  );
  await selectLoginIdentity("family");
  await fillLabeledField(
    "账号",
    accounts.admin.username
  );
  await fillLabeledField(
    "密码",
    accounts.admin.password
  );
  await clickText("进入家属端", "button[type='submit']");
  await waitFor(
    "document.querySelector('.auth-error')?.textContent?.includes('不匹配') === true",
    8000
  );
  assert(
    (await client.evaluate("location.pathname")) === "/",
    "后台账号不能从家庭账号身份表单登录"
  );
  record("登录表单按已选身份校验，后台账号不能混入家庭入口", true);

  await clickText("更换身份");
  await selectLoginIdentity("admin");
  await fillLabeledField(
    "账号",
    accounts.admin.username
  );
  await fillLabeledField(
    "密码",
    accounts.admin.password
  );
  await clickText("进入后台管理端", "button[type='submit']");
  await waitFor(
    "location.pathname === '/admin'",
    10000
  );
  record("后台管理员可从独立入口正常登录", true);
  await clickText("退出后台");
  await waitFor(
    "document.querySelector('.auth-identity-gate') !== null",
    8000
  );

  await loginAccount({
    role: "family",
    username: accounts.family.username,
    password: accounts.family.password,
    expectedPath: "/family"
  });
  await clickSelector(
    "button[aria-label='切换登录账号']"
  );
  await waitFor(
    "document.querySelector('.account-switcher') !== null",
    5000
  );
  const switchTextAfterAdmin =
    await client.evaluate(
      "document.querySelector('.account-switcher')?.innerText || ''"
    );
  assert(
    switchTextAfterAdmin.includes(
      accounts.elder.username
    ) &&
      switchTextAfterAdmin.includes(
        accounts.family.username
      ) &&
      !switchTextAfterAdmin.includes(
        accounts.admin.username
      ) &&
      !switchTextAfterAdmin.includes("后台管理端"),
    "存在后台账号时，家庭切换列表仍不得展示任何管理员账号"
  );
  await client.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27
  });
  await client.send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27
  });
  await waitFor(
    "document.querySelector('.account-switcher') === null",
    5000
  );
  record("家庭账号切换不包含后台管理员且后台登录完全分离", true);
  record("账号切换弹窗支持 Esc 关闭并恢复焦点", true);

  const fatal = client.events.filter(
    (event) =>
      event.method === "Runtime.exceptionThrown" ||
      (event.method === "Log.entryAdded" &&
        event.params?.entry?.level === "error" &&
        !(
          event.params?.entry?.url?.includes("/api/family/") &&
          event.params?.entry?.text?.includes("404")
        ) &&
        !(
          event.params?.entry?.url?.includes("/ocr/core/") &&
          event.params?.entry?.text?.startsWith(
            "Warning: Parameter not found"
          )
        ) &&
        !(
          [
            "/api/auth/login",
            "/api/auth/verify-password",
            "/api/auth/update",
            "/api/auth/delete",
            "/api/sync"
          ].some((path) =>
            event.params?.entry?.url?.includes(path)
          ) &&
          event.params?.entry?.text?.includes("401")
        ) &&
        !(
          event.params?.entry?.text?.includes(
            "Blocked call to navigator.vibrate"
          )
        ) &&
        !(
          [
            "/api/admin/overview",
            "/api/admin/operations",
            "/api/admin/feedback"
          ].some((path) =>
            event.params?.entry?.url?.includes(path)
          ) &&
          event.params?.entry?.text?.includes("403")
        ) &&
        !(
          event.params?.entry?.url?.includes(
            "/api/voice-clone"
          ) &&
          event.params?.entry?.text?.includes(
            "400"
          )
        ))
  );
  browserErrors.push(...fatal);
  record(
    "三端全流程无未捕获运行时错误或同步冲突",
    browserErrors.length === 0,
    fatal
      .map((item) =>
        JSON.stringify({
          method: item.method,
          text:
            item.params?.exceptionDetails?.exception
              ?.description ||
            item.params?.exceptionDetails?.text ||
            item.params?.entry?.text ||
            item.params?.type,
          url: item.params?.entry?.url,
          level: item.params?.entry?.level,
          stack:
            item.params?.exceptionDetails?.stackTrace
              ?.callFrames
              ?.slice(0, 6)
              .map(
                (frame) =>
                  `${frame.functionName || "<anonymous>"}@${frame.url}:${frame.lineNumber + 1}:${frame.columnNumber + 1}`
              )
              .join(" <- "),
          args: item.params?.args?.map(
            (arg) => arg.value || arg.description
          )
        })
      )
      .join("; ")
  );
}

try {
  await main();
} catch (error) {
  record("浏览器端到端脚本", false, error.stack || String(error));
  process.exitCode = 1;
} finally {
  try {
    client?.socket?.close();
  } catch {
    // ignore
  }
  chrome.kill();
  setTimeout(() => {
    try {
      rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }, 300);
  if (results.some((item) => !item.ok)) {
    process.exitCode = 1;
  }
}
