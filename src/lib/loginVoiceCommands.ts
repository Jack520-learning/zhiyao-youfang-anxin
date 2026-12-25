import type { UserRole } from "../types";

export type LoginAssistantAction =
  | {
      type: "switch-mode";
      mode: "login" | "register";
    }
  | {
      type: "select-role";
      role: UserRole;
      switchToRegister?: boolean;
    }
  | {
      type: "focus-field";
      field: "displayName" | "username" | "password" | "familyCode";
    }
  | {
      type: "clear-fields";
    }
  | {
      type: "reset-password";
    }
  | {
      type: "submit-login";
    }
  | {
      type: "submit-register";
    }
  | {
      type: "account-status";
      hasAccount: boolean;
    }
  | {
      type: "help";
    };

export function normalizeLoginVoiceText(
  value: string
): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "")
    .replace(/登陆|登入|登路/g, "登录")
    .replace(/住册|驻册|注测|注策|注侧/g, "注册")
    .replace(/帐号|帐户|账户/g, "账号")
    .replace(/老人端|老年端/g, "老人")
    .replace(
      /老头|老太太|老先生|老大爷|老年人/g,
      "老人"
    )
    .replace(/家属端/g, "家属")
    .replace(/管理员端/g, "管理员");
}

export function parseLoginAssistantCommand(
  input: string
): LoginAssistantAction | undefined {
  const text = normalizeLoginVoiceText(input);
  if (!text) return undefined;

  if (
    /帮助|怎么登录|怎么注册|不会|教我|你能做什么|help|도와|어떻게/.test(
      text
    )
  ) {
    return { type: "help" };
  }
  if (/清空|重新填写|重置表单|clear|reset|지우|초기화/.test(text)) {
    return { type: "clear-fields" };
  }
  if (
    /忘记密码|忘了密码|找回密码|重置密码|重新设密码|改密码|forgotpassword|resetpassword|비밀번호.{0,4}(찾|재설정|변경)/.test(
      text
    )
  ) {
    return { type: "reset-password" };
  }
  if (
    /^(我|本人)?(没有账号|没账号|无账号|没有账户|还没有账号|没有注册)/.test(
      text
    )
  ) {
    return { type: "account-status", hasAccount: false };
  }
  if (
    /^(我|本人)?(有账号|已有账号|有账户|已经注册|有老人账号|有家属账号)/.test(
      text
    )
  ) {
    return { type: "account-status", hasAccount: true };
  }

  const role: UserRole | undefined = /管理员|后台/.test(text)
    ? "admin"
    : /家属/.test(text)
      ? "family"
      : /老人|长辈/.test(text)
        ? "elder"
        : undefined;
  if (role) {
    return {
      type: "select-role",
      role,
      switchToRegister:
        /注册|创建账号|新账号|register/.test(text) ||
        undefined
    };
  }

  if (/注册|创建账号|新账号|register|회원가입/.test(text)) {
    return { type: "switch-mode", mode: "register" };
  }
  if (
    /去登录|返回登录|切换到?登录|登录页|已有账号|loginpage|로그인화면/.test(
      text
    )
  ) {
    return { type: "switch-mode", mode: "login" };
  }

  if (
    /(填写|输入|定位|选中|光标).*(账号|用户名)|账号输入框/.test(
      text
    )
  ) {
    return { type: "focus-field", field: "username" };
  }
  if (/(填写|输入|定位|选中|光标).*密码|密码输入框/.test(text)) {
    return { type: "focus-field", field: "password" };
  }
  if (
    /(填写|输入|定位|选中|光标).*(称呼|姓名|名字)|称呼输入框/.test(
      text
    )
  ) {
    return { type: "focus-field", field: "displayName" };
  }
  if (
    /(填写|输入|定位|选中|光标).*(家庭码|连接码)|家庭连接码/.test(
      text
    )
  ) {
    return { type: "focus-field", field: "familyCode" };
  }

  if (
    /登录|提交|进入我的档案|signin|login|로그인/.test(text)
  ) {
    return { type: "submit-login" };
  }

  return undefined;
}

export function maskLoginUsername(username: string): string {
  const value = username.trim();
  if (!value) return "未填写";
  if (value.length <= 2) return `${value[0] || ""}*`;
  return `${value.slice(0, 2)}${"*".repeat(
    Math.min(4, value.length - 2)
  )}`;
}

export function extractLoginAssistantName(
  input: string
): string | undefined {
  const raw = input.trim();
  if (!raw || /密码|账号|验证码|password|account/.test(raw)) {
    return undefined;
  }
  const value = raw
    .replace(
      /^(我叫|我的名字是|我的姓名是|名字是|姓名是|称呼是|叫我|我是)/u,
      ""
    )
    .replace(/^[，,\s]+|[。！!，,\s]+$/g, "")
    .trim();
  if (
    value.length < 2 ||
    value.length > 24 ||
    !/^[\u4e00-\u9fa5A-Za-z·\s]+$/u.test(value)
  ) {
    return undefined;
  }
  return value;
}

export function parseLoginNameConfirmation(
  input: string
): "confirm" | "retry" | "cancel" | undefined {
  const text = normalizeLoginVoiceText(input);
  if (/^(取消|算了|不操作了|cancel|취소)$/.test(text)) {
    return "cancel";
  }
  if (
    /(不是|不对|错了|说错了|重新说|重说|改一下)|^(retry|wrong|아니|다시)$/.test(
      text
    )
  ) {
    return "retry";
  }
  if (
    /^(对|是|没错|正确|确认|就是)/.test(text) ||
    /^(yes|correct|ok|맞아|맞아요|확인)$/.test(text)
  ) {
    return "confirm";
  }
  return undefined;
}

export function isAccountSubmitAction(
  action: LoginAssistantAction
): boolean {
  return (
    action.type === "submit-login" ||
    action.type === "submit-register" ||
    action.type === "reset-password"
  );
}
