import type { VoiceMode } from "./speech";

export type GuidedOperation =
  | {
      type: "add-medication";
      mode?: "photo" | "manual";
      stage: "choose" | "confirm";
    }
  | {
      type: "edit-health-profile";
      stage: "confirm";
    }
  | {
      type: "set-reminders";
      enabled: boolean;
      stage: "confirm";
    }
  | {
      type: "select-voice";
      voiceMode: VoiceMode;
      stage: "confirm";
    };

export type GuidedOperationReply =
  | {
      kind: "choose";
      mode: "photo" | "manual";
    }
  | {
      kind: "confirm";
    }
  | {
      kind: "cancel";
    }
  | undefined;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
}

function addMedicationMode(
  text: string
): "photo" | "manual" | undefined {
  if (/拍照|拍张照|拍个照|拍药盒|拍包装|相机|扫描|camera|photo|사진/.test(text)) {
    return "photo";
  }
  if (/手动|输入药名|打字|填写|manual|type|직접|입력/.test(text)) {
    return "manual";
  }
  return undefined;
}

export function parseGuidedOperation(
  input: string
): GuidedOperation | undefined {
  const text = normalize(input).replace(/加要/g, "加药");
  if (!text) return undefined;
  if (
    /(加药|吃药|用药)(后|之后|以后).*(不舒服|头晕|恶心|胸闷|副作用)/.test(
      text
    )
  ) {
    return undefined;
  }

  if (
    /(我要|我想|帮我|给我|请|现在|怎么|如何|这句话讲的是)?(加药|加一个?药|加个?药|添加(一种|一个)?药(?:品|物)?|新增(一种|一个)?药(?:品|物)?|录入(一种|一个)?药(?:品|物)?|拍照.*(?:加|添|录).*药|拍药盒.*(?:加|添|录)?.*药|addmedicine|새약추가|약추가)/.test(
      text
    )
  ) {
    const mode = addMedicationMode(text);
    return mode
      ? {
          type: "add-medication",
          mode,
          stage: "confirm"
        }
      : {
          type: "add-medication",
          stage: "choose"
        };
  }

  if (
    /(修改|编辑|更新|完善|改).*(健康资料|健康档案|病例摘要|病史)/.test(
      text
    )
  ) {
    return {
      type: "edit-health-profile",
      stage: "confirm"
    };
  }

  if (
    /(吃药提醒|服药提醒|用药提醒|提醒开关)/.test(text)
  ) {
    if (/关闭|关掉|不要|停用|off|꺼/.test(text)) {
      return {
        type: "set-reminders",
        enabled: false,
        stage: "confirm"
      };
    }
    if (/打开|开启|启用|恢复|on|켜/.test(text)) {
      return {
        type: "set-reminders",
        enabled: true,
        stage: "confirm"
      };
    }
  }

  const voiceModes: Array<{
    pattern: RegExp;
    voiceMode: VoiceMode;
  }> = [
    { pattern: /温和女声|温柔女声|warm/, voiceMode: "warm" },
    { pattern: /明亮女声|清晰女声|clear/, voiceMode: "clear" },
    { pattern: /清晰男声|male/, voiceMode: "male" },
    { pattern: /沉稳男声|calm/, voiceMode: "calm" },
    { pattern: /专属音色|我的音色|custom/, voiceMode: "custom" }
  ];
  const selectedVoice = voiceModes.find((item) =>
    item.pattern.test(text)
  );
  if (
    selectedVoice &&
    /(换|切换|使用|改成|选|用)/.test(text)
  ) {
    return {
      type: "select-voice",
      voiceMode: selectedVoice.voiceMode,
      stage: "confirm"
    };
  }

  return undefined;
}

export function parseGuidedOperationReply(
  input: string,
  operation: GuidedOperation
): GuidedOperationReply {
  const text = normalize(input);
  if (
    /^(取消|算了|不了|先不|先不加了|不加了|不要了|不打开|cancel|no|취소|아니)$/.test(
      text
    )
  ) {
    return { kind: "cancel" };
  }

  if (
    operation.type === "add-medication" &&
    operation.stage === "choose"
  ) {
    const mode = addMedicationMode(text);
    if (mode) return { kind: "choose", mode };
    return undefined;
  }

  if (
    /^(确认|确定|是的|是|对|好的|可以|继续|打开吧|开始吧|确认执行|我确定|confirm|yes|ok|확인|예)$/.test(
      text
    )
  ) {
    return { kind: "confirm" };
  }
  return undefined;
}
