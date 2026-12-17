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
      type: "submit-login";
    }
  | {
      type: "help";
    };

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
}

export function parseLoginAssistantCommand(
  input: string
): LoginAssistantAction | undefined {
  const text = normalize(input);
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
