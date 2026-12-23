import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useState
} from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import {
  configureLanguage,
  refreshDomTranslations,
  startDomTranslationObserver,
  tr,
  type AppLocale
} from "./lib/i18n";
import {
  detectDeviceLocale,
  watchDeviceLocale
} from "./lib/deviceLocale";
import { useAppStore } from "./store/useAppStore";
import "./styles.css";

const buildId =
  (import.meta.env as ImportMetaEnv & { APP_BUILD_ID?: string })
    .APP_BUILD_ID || "dev";

const initialDeviceLocale = detectDeviceLocale();
configureLanguage(initialDeviceLocale, "mandarin", "");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const hadActiveController = Boolean(
      navigator.serviceWorker.controller
    );
    let reloadingForUpdate = false;
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => {
        if (
          !hadActiveController ||
          reloadingForUpdate
        ) {
          return;
        }
        reloadingForUpdate = true;
        window.location.reload();
      }
    );
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(buildId)}`, {
        updateViaCache: "none"
      })
      .then((registration) => registration.update())
      .catch((error) => {
        console.warn("Service worker registration failed", error);
      });
  });
}

function Root() {
  const hydrated = useAppStore((state) => state.hydrated);
  const storedLocale = useAppStore(
    (state) => state.preferences.locale
  );
  const storedDialect = useAppStore(
    (state) => state.preferences.chineseDialect ?? "mandarin"
  );
  const storedCustomDialectName = useAppStore(
    (state) => state.preferences.customDialectName ?? ""
  );
  const learnedDialects = useAppStore(
    (state) => state.preferences.learnedDialects ?? []
  );
  const activeLearnedDialectId = useAppStore(
    (state) => state.preferences.activeLearnedDialectId
  );
  const updatePreferences = useAppStore(
    (state) => state.updatePreferences
  );
  const [locale, setLocale] = useState<AppLocale>(
    initialDeviceLocale
  );
  const activeLearnedDialect = learnedDialects.find(
    (entry) => entry.id === activeLearnedDialectId
  );
  const dialect =
    locale === "zh-CN"
      ? activeLearnedDialect?.baseDialect ?? storedDialect
      : "mandarin";
  const customDialectName =
    locale === "zh-CN"
      ? activeLearnedDialect
        ? activeLearnedDialect.baseDialect === "custom"
          ? activeLearnedDialect.name
          : ""
        : storedCustomDialectName
      : "";
  const learnedDialectName =
    locale === "zh-CN" ? activeLearnedDialect?.name ?? "" : "";
  configureLanguage(
    locale,
    dialect,
    customDialectName,
    learnedDialectName
  );

  useEffect(() => watchDeviceLocale(setLocale), []);

  useEffect(() => {
    if (hydrated && storedLocale !== locale) {
      updatePreferences({ locale });
    }
  }, [hydrated, locale, storedLocale, updatePreferences]);

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.dialect =
      locale === "zh-CN" ? dialect : "";
    document.title = tr("智药有方 · 安心药伴");
    const description = document.querySelector(
      'meta[name="description"]'
    );
    if (description) {
      description.setAttribute(
        "content",
        tr(
          "帮老人看懂药、按时服药，遇到用药风险及时提醒家人。登录后继续使用上次保存的用药档案。"
        )
      );
    }
    const timer = window.setTimeout(refreshDomTranslations, 0);
    return () => window.clearTimeout(timer);
  }, [locale, dialect, customDialectName, learnedDialectName]);

  return (
    <App key={locale} />
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  </StrictMode>
);
startDomTranslationObserver();
