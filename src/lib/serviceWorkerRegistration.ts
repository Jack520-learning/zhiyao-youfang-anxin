export function registerAppServiceWorker(
  buildId: string
): void {
  if (
    typeof window === "undefined" ||
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator)
  ) {
    return;
  }

  const register = () => {
    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(buildId)}`, {
        updateViaCache: "none"
      })
      .then((registration) => registration.update())
      .catch((error) => {
        console.warn(
          "Service worker registration failed",
          error
        );
      });
  };

  if (document.readyState === "complete") {
    register();
    return;
  }
  window.addEventListener("load", register, {
    once: true
  });
}
