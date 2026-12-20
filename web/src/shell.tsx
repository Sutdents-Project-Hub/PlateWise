import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Download, RefreshCw } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Page, T } from "./ui";

const pages: Page[] = [
  "overview",
  "log",
  "station",
  "feedback",
  "forecast",
  "rescue",
  "home",
  "lab",
];
const current = () =>
  pages.find((page) => page === location.hash.slice(1)) ?? "overview";
const listen = (change: () => void) => {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
};
// A reload closes any open sheet, so drop the history step it left behind.
if (history.state?.sheet) history.back();
// The address keeps the page, so the phone's back button stays in the app.
export function usePage() {
  const page = useSyncExternalStore(listen, current);
  return [
    page,
    (next: Page) => {
      const open = () => {
        if (next !== current()) location.hash = next;
        window.scrollTo(0, 0);
      };
      if (!history.state?.sheet) return open();
      // Leave the sheet's history step first.
      window.addEventListener("popstate", open, { once: true });
      history.back();
    },
  ] as const;
}

type Offer = Event & { prompt: () => Promise<unknown> };
let offer: Offer | null = null;
const watchers = new Set<() => void>();
const announce = (next: Offer | null) => {
  offer = next;
  watchers.forEach((watch) => watch());
};
// The browser may make its offer before the first render.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  announce(event as Offer);
});
window.addEventListener("appinstalled", () => announce(null));
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
// iPadOS reports a Mac with a touch screen.
const apple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function Install({ t }: { t: T }) {
  const ready = useSyncExternalStore(
    (watch) => {
      watchers.add(watch);
      return () => watchers.delete(watch);
    },
    () => offer,
  );
  if (standalone() || (!ready && !apple)) return null;
  return (
    <div className="soft mb-5">
      <h3>{t("安裝到主畫面", "Install PlateWise")}</h3>
      <p>
        {t(
          "可離線開啟。有些瀏覽器會清除久未使用的網站資料，安裝能降低風險，仍請定期匯出。",
          "It opens offline. Some browsers clear data from sites you rarely open. Installing lowers that risk. Keep exporting backups.",
        )}
      </p>
      {ready ? (
        <button
          className="primary mt-3"
          onClick={() => {
            announce(null);
            void ready.prompt().catch(() => {});
          }}
        >
          <Download />
          {t("安裝", "Install")}
        </button>
      ) : (
        <p className="mt-2 font-bold">
          {t(
            "點分享按鈕，再選「加入主畫面」。安裝後的資料與瀏覽器分開，請先匯出 JSON 再還原。",
            "Tap Share, then Add to Home Screen. The installed app keeps its own records, so export JSON first and restore it there.",
          )}
        </p>
      )}
    </div>
  );
}

export function Update({ t }: { t: T }) {
  const [registration, register] = useState<ServiceWorkerRegistration>();
  const agreed = useRef(false);
  const [replaced, replace] = useState(false);
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_, found) => register(found),
    // Another tab may have updated while something is being typed here.
    onNeedReload: () => {
      if (agreed.current) location.reload();
      else replace(true);
    },
  });
  // Installed apps stay open for days. Look again each time one returns.
  useEffect(() => {
    if (!registration) return;
    const check = () => {
      if (document.visibilityState === "visible" && navigator.onLine)
        registration.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [registration]);
  if (!ready) return null;
  return (
    <div className="hint row flex-wrap" role="status">
      {t(
        "新版已就緒，請先儲存正在填寫的內容。",
        "A new version is ready. Save what you are typing first.",
      )}
      <button
        className="secondary"
        onClick={() => {
          if (replaced) return location.reload();
          agreed.current = true;
          void updateServiceWorker(true);
        }}
      >
        <RefreshCw />
        {t("更新", "Update")}
      </button>
    </div>
  );
}
