import { randomBytes } from "node:crypto";

export function normalizeHouseholdCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function householdCodeOf(account) {
  return normalizeHouseholdCode(
    account?.householdCode || account?.familyCode
  );
}

export function accountDataCodes(account) {
  return Array.from(
    new Set(
      [
        account?.familyCode,
        ...(Array.isArray(account?.linkedFamilyCodes)
          ? account.linkedFamilyCodes
          : [])
      ]
        .map(normalizeHouseholdCode)
        .filter(Boolean)
    )
  );
}

export function householdMemberAccounts(accounts, householdCode) {
  const code = normalizeHouseholdCode(householdCode);
  if (!code) return [];
  return accounts.filter(
    (account) =>
      account?.role !== "admin" &&
      householdCodeOf(account) === code
  );
}

export function createEmptyFamilySnapshot(
  dataCode,
  elderName,
  now = new Date().toISOString()
) {
  return {
    version: 1,
    familyCode: normalizeHouseholdCode(dataCode),
    updatedAt: now,
    elderName: String(elderName || "").trim(),
    profile: {
      age: 0,
      conditions: [],
      allergies: [],
      timeZone: "Asia/Shanghai",
      visionPreference: "standard",
      healthProfileCompleted: false,
      healthProfilePromptSeen: false,
      voiceEnabled: true,
      sex: "unknown",
      updatedAt: now
    },
    consent: {
      shareMedicationSummary: true,
      shareMissedDose: true,
      shareHighRisk: true,
      shareEmergency: true,
      allowSosContact: true
    },
    medications: [],
    doseEvents: [],
    riskChecks: [],
    emergencyContacts: [],
    familyAlerts: [],
    discomfortRecords: [],
    medicationChanges: [],
    familyReplies: [],
    conversationGroups: [],
    conversations: []
  };
}

export function generateElderDataCode(
  accounts,
  families,
  randomBytesFn = randomBytes
) {
  const occupied = new Set(
    accounts.flatMap((account) => accountDataCodes(account))
  );
  for (const code of Object.keys(families || {})) {
    const normalized = normalizeHouseholdCode(code);
    if (normalized) occupied.add(normalized);
  }
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const code = randomBytesFn(4)
      .toString("hex")
      .toUpperCase();
    if (!occupied.has(code)) return code;
  }
  throw new Error("无法生成独立老人档案编号");
}

export function syncHouseholdLinks(accounts, householdCode) {
  const code = normalizeHouseholdCode(householdCode);
  const members = householdMemberAccounts(accounts, code);
  const elders = members
    .filter((account) => account.role === "elder")
    .sort((left, right) => {
      const leftTime = Date.parse(left.createdAt || "") || 0;
      const rightTime = Date.parse(right.createdAt || "") || 0;
      return leftTime - rightTime;
    });
  const dataCodes = Array.from(
    new Set(
      elders
        .map((account) =>
          normalizeHouseholdCode(account.familyCode)
        )
        .filter(Boolean)
    )
  );
  const primaryDataCode = dataCodes.includes(code)
    ? code
    : dataCodes[0] || "";

  for (const account of members) {
    account.householdCode = code;
    if (account.role === "elder") {
      account.linkedFamilyCodes = account.familyCode
        ? [normalizeHouseholdCode(account.familyCode)]
        : [];
      continue;
    }
    account.linkedFamilyCodes = [...dataCodes];
    if (
      !primaryDataCode ||
      !dataCodes.includes(
        normalizeHouseholdCode(account.familyCode)
      )
    ) {
      account.familyCode = primaryDataCode;
    } else {
      account.familyCode =
        normalizeHouseholdCode(account.familyCode);
    }
  }

  return {
    members,
    dataCodes,
    primaryDataCode
  };
}

function sameStringList(left, right) {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function snapshotHasHealthData(snapshot) {
  if (!snapshot) return false;
  const profile = snapshot.profile || {};
  return Boolean(
    Number(profile.age) > 0 ||
      (profile.conditions || []).length ||
      (profile.allergies || []).length ||
      (snapshot.medications || []).length ||
      (snapshot.doseEvents || []).length ||
      (snapshot.riskChecks || []).length ||
      (snapshot.emergencyContacts || []).length ||
      (snapshot.discomfortRecords || []).length ||
      (snapshot.medicationChanges || []).length ||
      (snapshot.familyAlerts || []).length ||
      (snapshot.familyReplies || []).length
  );
}

export function migrateHouseholdModel(
  database,
  {
    randomBytesFn = randomBytes,
    now = () => new Date().toISOString()
  } = {}
) {
  database.accounts ??= {};
  database.families ??= {};
  const accounts = Object.values(database.accounts);
  let changed = false;
  const markChanged = () => {
    changed = true;
  };

  for (const account of accounts) {
    if (account.role === "admin") {
      if (
        account.householdCode !== "" ||
        account.familyCode !== "" ||
        (account.linkedFamilyCodes || []).length
      ) {
        account.householdCode = "";
        account.familyCode = "";
        account.linkedFamilyCodes = [];
        markChanged();
      }
      continue;
    }
    const householdCode = householdCodeOf(account);
    if (
      householdCode &&
      account.householdCode !== householdCode
    ) {
      account.householdCode = householdCode;
      markChanged();
    }
  }

  const nonAdminAccounts = accounts.filter(
    (account) => account.role !== "admin"
  );
  const householdCodes = Array.from(
    new Set(
      nonAdminAccounts
        .map(householdCodeOf)
        .filter(Boolean)
    )
  );

  for (const householdCode of householdCodes) {
    const members = householdMemberAccounts(
      nonAdminAccounts,
      householdCode
    );
    const elders = members.filter(
      (account) => account.role === "elder"
    );
    const buckets = new Map();

    for (const elder of elders) {
      let dataCode = normalizeHouseholdCode(elder.familyCode);
      if (!dataCode) {
        dataCode = generateElderDataCode(
          accounts,
          database.families,
          randomBytesFn
        );
        elder.familyCode = dataCode;
        markChanged();
      }
      const bucket = buckets.get(dataCode) || [];
      bucket.push(elder);
      buckets.set(dataCode, bucket);
    }

    for (const [dataCode, sharedElders] of buckets) {
      if (sharedElders.length <= 1) continue;
      const ordered = [...sharedElders].sort((left, right) => {
        const leftTime = Date.parse(left.createdAt || "") || 0;
        const rightTime = Date.parse(right.createdAt || "") || 0;
        if (leftTime !== rightTime) return leftTime - rightTime;
        return String(left.username || "").localeCompare(
          String(right.username || ""),
          "zh-CN"
        );
      });
      const keeper = ordered[0];
      const keeperSnapshot =
        database.families[dataCode]?.snapshot;
      if (
        keeperSnapshot &&
        snapshotHasHealthData(keeperSnapshot)
      ) {
        if (
          keeperSnapshot.elderName !==
          (keeper.displayName || "")
        ) {
          keeperSnapshot.elderName =
            keeper.displayName || "";
          markChanged();
        }
        const profile = keeperSnapshot.profile;
        if (
          profile &&
          (Number(profile.age) > 0 ||
            (profile.conditions || []).length ||
            (profile.allergies || []).length)
        ) {
          profile.healthProfileCompleted = true;
          profile.healthProfilePromptSeen = true;
        }
      }
      for (const duplicate of ordered) {
        if (duplicate.id === keeper.id) continue;
        const isolatedCode = generateElderDataCode(
          accounts,
          database.families,
          randomBytesFn
        );
        duplicate.familyCode = isolatedCode;
        if (!database.families[isolatedCode]?.snapshot) {
          const timestamp = now();
          database.families[isolatedCode] = {
            snapshot: createEmptyFamilySnapshot(
              isolatedCode,
              duplicate.displayName,
              timestamp
            ),
            revision: 0,
            updatedAt: timestamp,
            subscriptions: []
          };
        }
        markChanged();
      }
    }

    const orderedElders = [...elders].sort((left, right) => {
      const leftTime = Date.parse(left.createdAt || "") || 0;
      const rightTime = Date.parse(right.createdAt || "") || 0;
      if (leftTime !== rightTime) return leftTime - rightTime;
      return String(left.username || "").localeCompare(
        String(right.username || ""),
        "zh-CN"
      );
    });
    const oldestElder = orderedElders[0];
    const primaryElder = elders.find(
      (account) =>
        normalizeHouseholdCode(account.familyCode) ===
        householdCode
    );
    if (
      oldestElder &&
      primaryElder &&
      oldestElder.id !== primaryElder.id
    ) {
      const oldestCode = normalizeHouseholdCode(
        oldestElder.familyCode
      );
      const primarySnapshot =
        database.families[householdCode]?.snapshot;
      const oldestSnapshot =
        database.families[oldestCode]?.snapshot;
      if (
        oldestCode &&
        snapshotHasHealthData(primarySnapshot) &&
        !snapshotHasHealthData(oldestSnapshot)
      ) {
        oldestElder.familyCode = householdCode;
        primaryElder.familyCode = oldestCode;
        primarySnapshot.familyCode = householdCode;
        primarySnapshot.elderName =
          oldestElder.displayName || "";
        if (primarySnapshot.profile) {
          const profile = primarySnapshot.profile;
          if (
            Number(profile.age) > 0 ||
            (profile.conditions || []).length ||
            (profile.allergies || []).length
          ) {
            profile.healthProfileCompleted = true;
            profile.healthProfilePromptSeen = true;
          }
        }
        const timestamp = now();
        database.families[oldestCode] = {
          ...(database.families[oldestCode] || {}),
          snapshot: createEmptyFamilySnapshot(
            oldestCode,
            primaryElder.displayName,
            timestamp
          ),
          revision:
            database.families[oldestCode]?.revision || 0,
          updatedAt: timestamp,
          subscriptions:
            database.families[oldestCode]?.subscriptions || []
        };
        markChanged();
      }
    }

    for (const elder of elders) {
      const dataCode = normalizeHouseholdCode(elder.familyCode);
      if (!database.families[dataCode]?.snapshot) {
        const timestamp = now();
        database.families[dataCode] = {
          ...(database.families[dataCode] || {}),
          snapshot: createEmptyFamilySnapshot(
            dataCode,
            elder.displayName,
            timestamp
          ),
          revision:
            database.families[dataCode]?.revision || 0,
          updatedAt:
            database.families[dataCode]?.updatedAt ||
            timestamp,
          subscriptions:
            database.families[dataCode]?.subscriptions || []
        };
        markChanged();
      }
    }

    const before = new Map(
      members.map((account) => [
        account.id,
        {
          householdCode: account.householdCode,
          familyCode: account.familyCode,
          linkedFamilyCodes: [
            ...(account.linkedFamilyCodes || [])
          ]
        }
      ])
    );
    syncHouseholdLinks(nonAdminAccounts, householdCode);
    for (const member of members) {
      const previous = before.get(member.id);
      if (
        previous.householdCode !== member.householdCode ||
        previous.familyCode !== member.familyCode ||
        !sameStringList(
          previous.linkedFamilyCodes,
          member.linkedFamilyCodes
        )
      ) {
        markChanged();
      }
    }
  }

  return changed;
}
