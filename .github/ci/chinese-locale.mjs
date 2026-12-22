const chineseLanguages = Object.freeze(["zh-CN", "zh"]);

if (globalThis.navigator) {
  Object.defineProperties(globalThis.navigator, {
    language: {
      configurable: true,
      enumerable: true,
      value: "zh-CN"
    },
    languages: {
      configurable: true,
      enumerable: true,
      value: chineseLanguages
    }
  });
} else {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    enumerable: true,
    value: {
      language: "zh-CN",
      languages: chineseLanguages
    }
  });
}
