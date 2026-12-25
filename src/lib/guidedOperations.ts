import type { VoiceMode } from "./speech";
import { isInstructionalQuestion } from "./commandIntent";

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
      type: "set-answer-mode";
      mode: "quick" | "safety" | "detailed";
      label: string;
      stage: "confirm";
    }
  | {
      type: "set-composer-skill";
      skill: "auto" | "catalog" | "herbs";
      label: string;
      stage: "confirm";
    }
  | {
      type: "select-voice";
      stage: "choose";
    }
  | {
      type: "select-voice";
      voiceMode: VoiceMode;
      stage: "confirm";
    }
  | {
      type: "send-family-message";
      recipientName: string;
      recipientLabel: string;
      recipientAccountId?: string;
      message: string;
      kind: "message" | "callback" | "refill-request";
      stage: "await-message" | "confirm";
    };

export type GuidedOperationReply =
  | {
      kind: "choose";
      mode: "photo" | "manual";
    }
  | {
      kind: "choose-voice";
      voiceMode: VoiceMode;
    }
  | {
      kind: "confirm";
    }
  | {
      kind: "cancel";
    }
  | {
      kind: "reject";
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
  if (
    /拍照|拍张|拍个|拍一下|拍一张|拍药盒|拍包装|相机|相册|扫描|camera|photo|picture|scan|사진|카메라|스캔/.test(
      text
    )
  ) {
    return "photo";
  }
  if (
    /手动|输入药名|打字|填写|直接输入|manual|type|typing|keyboard|enter|input|직접|입력|수동/.test(
      text
    )
  ) {
    return "manual";
  }
  return undefined;
}

function isAddMedicationIntent(text: string): boolean {
  if (
    /(过敏史|不良反应|副作用|病历|健康资料|检查报告|用药记录)/.test(
      text
    )
  ) {
    return false;
  }
  const chinese =
    /(加药|加(?:一|个|一种|一个)?(?:药|药品|药物)|添加(?:一种|一个)?(?:药|药品|药物)|新增(?:一种|一个)?(?:药|药品|药物)|(?:录入|登记|补录).{0,18}(?:药|药品|药物)|(?:拍照|拍.{0,12}药盒).{0,18}(?:加|添|录|登记).{0,6}药)/;
  const english =
    /(?:(?:add|enter|record|register|input).{0,30}(?:medicine|medication|drug)|(?:photo|picture|camera|scan).{0,50}(?:add|enter|record|register).{0,20}(?:medicine|medication|drug))/;
  const korean =
    /(?:약.{0,20}(?:추가|등록|입력)|(?:사진|카메라|스캔).{0,30}약.{0,20}(?:추가|등록|입력))/;
  return chinese.test(text) || english.test(text) || korean.test(text);
}

function selectedVoiceMode(text: string): VoiceMode | undefined {
  const voiceModes: Array<{
    pattern: RegExp;
    voiceMode: VoiceMode;
  }> = [
    {
      pattern:
        /专属音色|专属声音|我的音色|我的声音|customvoice|myvoice|전용음성|나의음성/,
      voiceMode: "custom"
    },
    {
      pattern: /温和女声|温柔女声|warmfemale|warmvoice|warm|부드러운.*여성/,
      voiceMode: "warm"
    },
    {
      pattern: /沉稳男声|calmmale|차분한.*남성/,
      voiceMode: "calm"
    },
    {
      pattern:
        /清晰男声|男声|male|manvoice|선명한.*남성|남성.*음성/,
      voiceMode: "male"
    },
    {
      pattern:
        /明亮女声|清晰女声|brightfemale|clearfemale|밝은.*여성/,
      voiceMode: "clear"
    }
  ];
  return voiceModes.find((item) => item.pattern.test(text))
    ?.voiceMode;
}

function hasVoiceChangeVerb(text: string): boolean {
  return /(换|切换|更换|改|使用|选|用|change|switch|pick|use|바꿔|변경|선택|사용)/.test(
    text
  );
}

function isVoiceSwitchRequest(text: string): boolean {
  return (
    /(换|切换|更换|改|选|用).{0,10}(音色|声音|朗读|播报)|(音色|声音|朗读|播报).{0,10}(换|切换|更换|改|选|用)/.test(
      text
    ) ||
    /(change|switch|another|different).{0,16}(voice|sound)|(voice|sound).{0,16}(change|switch|another|different)/.test(
      text
    ) ||
    /(목소리|음색).{0,16}(바꿔|변경|골라|선택)|(다른|바꿔).{0,10}(목소리|음색)/.test(
      text
    )
  );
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

  if (isAddMedicationIntent(text)) {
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
  if (isInstructionalQuestion(text)) return undefined;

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

  const selectedVoice = selectedVoiceMode(text);
  if (selectedVoice && hasVoiceChangeVerb(text)) {
    return {
      type: "select-voice",
      voiceMode: selectedVoice,
      stage: "confirm"
    };
  }
  if (isVoiceSwitchRequest(text)) {
    return {
      type: "select-voice",
      stage: "choose"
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
    /^(?:(?:取消|算了|不了|不用|不用了|不需要|不需要了|先不|先不加了|不加了|先不发|先不发了|不发了|先不要|不要了|不打开|不执行|不确认|不用做|不做|不行|不好|不|别发|别发送|不要发|不要发送|不用发|不用发送|cancel|no|취소|아니))+$/.test(
      text
    )
  ) {
    return { kind: "cancel" };
  }

  if (
    /^(?:(?:不是|不是的|不对|不对的|不是这个|不是这条|错了|说错了|重新说|重说|重新输入|改一下|修改一下|改内容|修改内容|不是这样|not|wrong|incorrect|revise|edit|아니요|틀렸|다시))+$/.test(
      text
    )
  ) {
    return { kind: "reject" };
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
    operation.type === "select-voice" &&
    operation.stage === "choose"
  ) {
    const voiceMode = selectedVoiceMode(text);
    if (voiceMode) return { kind: "choose-voice", voiceMode };
    return undefined;
  }

  if (
    /^(?:(?:确认|确定|是的|是|对|好的|可以|继续|打开吧|开始吧|确认执行|我确定|没错|没问题|confirm|yes|ok|확인|예))+$/.test(
      text
    )
  ) {
    return { kind: "confirm" };
  }
  return undefined;
}
