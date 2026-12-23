import { spawn } from "node:child_process";
import {
  mkdtempSync,
  rmSync
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it
} from "vitest";

let baseUrl = "";
let serverProcess;
let runtimeDir = "";

async function freePort() {
  return await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port =
        typeof address === "object" && address
          ? address.port
          : 0;
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is starting.
    }
    await new Promise((resolve) =>
      setTimeout(resolve, 100)
    );
  }
  throw new Error("隔离测试服务启动超时");
}

async function api(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(options.body
        ? { "Content-Type": "application/json" }
        : {}),
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      `${path} ${response.status}: ${JSON.stringify(payload)}`
    );
  }
  return payload;
}

beforeAll(async () => {
  const port = await freePort();
  runtimeDir = mkdtempSync(
    join(tmpdir(), "zhiyao-household-api-")
  );
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(
    process.execPath,
    ["server/index.mjs"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        ZHIYAO_RUNTIME_DIR: runtimeDir
      },
      stdio: "ignore",
      windowsHide: true
    }
  );
  await waitForServer();
}, 20_000);

afterAll(() => {
  serverProcess?.kill();
  if (runtimeDir) {
    rmSync(runtimeDir, {
      recursive: true,
      force: true
    });
  }
});

describe("household API isolation and synchronization", () => {
  it("keeps every elder archive isolated while family and admin views aggregate the whole household", async () => {
    const elderA = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "elder_a",
        password: "secret123",
        displayName: "李阿姨",
        role: "elder",
        familyCode: "HOME88"
      })
    });
    const elderB = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "elder_b",
        password: "secret123",
        displayName: "刘叔叔",
        role: "elder",
        familyCode: "HOME88"
      })
    });

    expect(elderA.account.householdCode).toBe("HOME88");
    expect(elderB.account.householdCode).toBe("HOME88");
    expect(elderA.account.familyCode).not.toBe(
      elderB.account.familyCode
    );
    expect(elderB.snapshot.medications).toEqual([]);
    expect(
      elderB.snapshot.profile.healthProfileCompleted
    ).toBe(false);

    const family = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "family_a",
        password: "secret123",
        displayName: "刘女士",
        role: "family",
        familyCode: "HOME88"
      })
    });
    expect(family.accounts).toHaveLength(3);
    expect(
      family.accounts.find(
        (account) => account.role === "family"
      )?.linkedFamilyCodes
    ).toHaveLength(2);

    const mismatchedPushRole = await fetch(
      `${baseUrl}/api/push/subscribe`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${elderA.token}`
        },
        body: JSON.stringify({
          familyCode: elderA.account.familyCode,
          role: "family",
          subscription: {
            endpoint: "https://push.invalid/mismatch",
            keys: { p256dh: "x", auth: "y" }
          }
        })
      }
    );
    expect(mismatchedPushRole.status).toBe(403);

    await api("/api/push/subscribe", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${elderA.token}`
      },
      body: JSON.stringify({
        familyCode: elderA.account.familyCode,
        role: "elder",
        subscription: {
          endpoint: "https://push.invalid/elder-only",
          keys: { p256dh: "x", auth: "y" }
        }
      })
    });
    const elderOnlySos = await api("/api/sos", {
      method: "POST",
      body: JSON.stringify({
        familyCode: elderA.account.familyCode,
        alertId: "sos-elder-only-test",
        message: "测试老人端订阅不会计入家属设备"
      })
    });
    expect(elderOnlySos.delivered).toBe(0);
    expect(elderOnlySos.queued).toBe(0);

    await api("/api/push/subscribe", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${family.token}`
      },
      body: JSON.stringify({
        familyCode: elderA.account.familyCode,
        role: "family",
        subscription: {
          endpoint: "https://push.invalid/family-queued",
          keys: { p256dh: "x", auth: "y" }
        }
      })
    });
    const queuedSos = await api("/api/sos", {
      method: "POST",
      body: JSON.stringify({
        familyCode: elderA.account.familyCode,
        alertId: "sos-family-queued-test",
        message: "测试未确认送达时不会伪报已推送"
      })
    });
    expect(queuedSos.delivered).toBe(0);
    expect(queuedSos.queued).toBe(1);
    elderA.revision = queuedSos.revision;

    const updatedA = structuredClone(elderA.snapshot);
    updatedA.elderName = "李阿姨";
    updatedA.profile = {
      ...updatedA.profile,
      age: 71,
      conditions: ["高血压"],
      healthProfileCompleted: true
    };
    updatedA.medications = [
      {
        id: "med-a",
        name: "氨氯地平片",
        dosage: "1片",
        frequency: "每日 1 次",
        times: ["08:00"],
        status: "active"
      }
    ];
    await api("/api/sync", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${elderA.token}`,
        "If-Match": String(
          elderA.revision || 0
        )
      },
      body: JSON.stringify(updatedA)
    });

    const familyA = await api(
      `/api/family/${elderA.account.familyCode}`,
      {
        headers: {
          Authorization: `Bearer ${family.token}`
        }
      }
    );
    const familyB = await api(
      `/api/family/${elderB.account.familyCode}`,
      {
        headers: {
          Authorization: `Bearer ${family.token}`
        }
      }
    );
    expect(familyA.medications).toHaveLength(1);
    expect(familyA.profile.age).toBe(71);
    expect(familyB.medications).toEqual([]);
    expect(familyB.profile.age).toBe(0);

    const linkedElder = await api(
      "/api/auth/linked-account",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${family.token}`
        },
        body: JSON.stringify({
          username: "elder_c",
          password: "secret123",
          displayName: "王奶奶",
          role: "elder",
          familyCode: "HOME88"
        })
      }
    );
    expect(linkedElder.account.householdCode).toBe(
      "HOME88"
    );
    expect([
      elderA.account.familyCode,
      elderB.account.familyCode
    ]).not.toContain(linkedElder.account.familyCode);
    expect(linkedElder.accounts).toHaveLength(4);

    const linkedFamily = await api(
      "/api/auth/linked-account",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${elderA.token}`
        },
        body: JSON.stringify({
          username: "family_b",
          password: "secret123",
          displayName: "李先生",
          role: "family",
          familyCode: "HOME88"
        })
      }
    );
    expect(linkedFamily.accounts).toHaveLength(5);
    expect(
      linkedFamily.accounts.find(
        (account) => account.username === "family_b"
      )?.linkedFamilyCodes
    ).toHaveLength(3);

    const selected = await api(
      "/api/auth/select-elder",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${family.token}`
        },
        body: JSON.stringify({
          familyCode: elderB.account.familyCode
        })
      }
    );
    expect(selected.account.familyCode).toBe(
      elderB.account.familyCode
    );

    const admin = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "manage",
        password: "secret123",
        displayName: "管理员",
        role: "admin"
      })
    });
    const {
      overview,
      accounts: adminAccountRows
    } = await api(
      "/api/admin/overview",
      {
        headers: {
          Authorization: `Bearer ${admin.token}`
        }
      }
    );
    expect(overview.elderAccounts).toBe(3);
    expect(overview.familyAccounts).toBe(2);
    expect(overview.linkedFamilies).toBe(1);
    expect(overview.syncedFamilies).toBe(1);
    expect(overview.medicationRecords).toBe(1);
    expect(overview.completedHealthProfiles).toBe(1);
    expect(
      adminAccountRows.find(
        (account) => account.username === "manage"
      )?.online
    ).toBe(true);
    expect(
      adminAccountRows.find(
        (account) => account.username === "family_a"
      )?.online
    ).toBe(true);
  }, 15_000);

  it("keeps family alert handling separate from family chat messages", async () => {
    const elder = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "alert_elder",
        password: "secret123",
        displayName: "陈阿姨",
        role: "elder",
        familyCode: "ALRT22"
      })
    });
    const family = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: "alert_family",
        password: "secret123",
        displayName: "小陈",
        role: "family",
        familyCode: "ALRT22"
      })
    });
    const otherFamilyDevice = await api(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify({
          username: "alert_family_2",
          password: "secret123",
          displayName: "大陈",
          role: "family",
          familyCode: "ALRT22"
        })
      }
    );
    const familyCode = elder.account.familyCode;
    const createdAlert = await api("/api/family-alert", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${elder.token}`
      },
      body: JSON.stringify({
        id: "contact-request-1",
        familyCode,
        elderName: "陈阿姨",
        type: "contact",
        title: "老人请家人尽快回电话",
        message: "请尽快回个电话。"
      })
    });
    const alertId = createdAlert.alert.id;
    const streamController = new AbortController();
    const eventResponse = await fetch(
      `${baseUrl}/api/family/${familyCode}/events?token=${encodeURIComponent(
        otherFamilyDevice.token
      )}`,
      { signal: streamController.signal }
    );
    expect(eventResponse.ok).toBe(true);
    const eventReader = eventResponse.body.getReader();
    const eventDecoder = new TextDecoder();
    let eventBuffer = "";
    async function waitForEvent(type) {
      while (!eventBuffer.includes(`"type":"${type}"`)) {
        const chunk = await eventReader.read();
        if (chunk.done) {
          throw new Error(
            `SSE stream ended before ${type}`
          );
        }
        eventBuffer += eventDecoder.decode(
          chunk.value,
          { stream: true }
        );
      }
    }
    const elderStreamController = new AbortController();
    const elderEventResponse = await fetch(
      `${baseUrl}/api/auth/events?token=${encodeURIComponent(
        elder.token
      )}`,
      { signal: elderStreamController.signal }
    );
    expect(elderEventResponse.ok).toBe(true);
    const elderEventReader =
      elderEventResponse.body.getReader();
    const elderEventDecoder = new TextDecoder();
    let elderEventBuffer = "";
    async function waitForElderEvent(type) {
      while (
        !elderEventBuffer.includes(`"type":"${type}"`)
      ) {
        const chunk = await elderEventReader.read();
        if (chunk.done) {
          throw new Error(
            `Elder SSE stream ended before ${type}`
          );
        }
        elderEventBuffer += elderEventDecoder.decode(
          chunk.value,
          { stream: true }
        );
      }
    }

    try {
      await waitForEvent("connected");
      await waitForElderEvent("connected");
      const handled = await api(
        `/api/family/${familyCode}/alerts/${alertId}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${family.token}`
          },
          body: JSON.stringify({
            handled: true,
            handledBy: "小陈",
            acknowledgement: "contacted",
            handlingNote: "已经回电",
            reply: "已经联系并安排就医",
            sendMessage: true
          })
        }
      );
      expect(handled.alert).toMatchObject({
        id: alertId,
        acknowledgement: "contacted",
        handledBy: "小陈",
        handlingNote: "已经回电"
      });
      expect(handled.alert.handledAt).toBeTruthy();
      expect(handled.reply).toBeUndefined();
      await waitForEvent("update");
      await waitForElderEvent(
        "family-alert-updated"
      );
      const sentMessage = await api(
        `/api/family/${familyCode}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${family.token}`
          },
          body: JSON.stringify({
            message: "我现在过去看您",
            kind: "message",
            senderName: "小陈",
            direction: "family-to-elder"
          })
        }
      );
      expect(sentMessage.reply).toMatchObject({
        message: "我现在过去看您",
        source: "message-center",
        direction: "family-to-elder"
      });
    } finally {
      streamController.abort();
      elderStreamController.abort();
    }

    const familySnapshot = await api(
      `/api/family/${familyCode}`,
      {
        headers: {
          Authorization: `Bearer ${family.token}`
        }
      }
    );
    expect(
      familySnapshot.familyAlerts.find(
        (item) => item.id === alertId
      )
    ).toMatchObject({
      acknowledgement: "contacted",
      handledBy: "小陈"
    });
    expect(
      familySnapshot.familyReplies.some(
        (item) => item.alertId === alertId
      )
    ).toBe(false);
    expect(
      familySnapshot.familyReplies.find(
        (item) => item.message === "我现在过去看您"
      )
    ).toMatchObject({
      source: "message-center",
      direction: "family-to-elder"
    });
    const elderSnapshot = await api(
      `/api/family/${familyCode}`,
      {
        headers: {
          Authorization: `Bearer ${elder.token}`
        }
      }
    );
    expect(
      elderSnapshot.familyAlerts.find(
        (item) => item.id === alertId
      )
    ).toMatchObject({
      acknowledgement: "contacted",
      handledBy: "小陈",
      handlingNote: "已经回电"
    });
    expect(
      elderSnapshot.familyReplies.some(
        (item) => item.alertId === alertId
      )
    ).toBe(false);
    expect(
      elderSnapshot.familyReplies.find(
        (item) => item.message === "我现在过去看您"
      )
    ).toMatchObject({
      source: "message-center",
      direction: "family-to-elder"
    });
  }, 15_000);
});
