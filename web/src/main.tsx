import { lazy, Suspense, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  FlaskConical,
  LayoutDashboard,
  ClipboardList,
  MessageSquareHeart,
  ChartNoAxesCombined,
  UtensilsCrossed,
  Plus,
  Database,
  Languages,
  Download,
  CloudOff,
} from "lucide-react";
import {
  csv,
  demo,
  empty,
  ordered,
  space,
  type Meal,
  type Space,
} from "./core";
import { cn, Modal, type T } from "./ui";
import { Overview } from "./Overview";
import { Feedback, Logs, MealForm } from "./Meals";
import { Plan } from "./Plan";
import { Dining } from "./Dining";
import "@fontsource-variable/manrope";
import "./style.css";
const Research = lazy(() => import("./Research"));
const key = (mode: string) => "platewise.v1." + mode;
function get(k: string) {
  try {
    return localStorage.getItem(key(k));
  } catch {
    return null;
  }
}
function put(k: string, value: string) {
  try {
    localStorage.setItem(key(k), value);
    return true;
  } catch {
    return false;
  }
}
function load(mode: string) {
  const raw = get(mode);
  try {
    const parsed =
      raw === null
        ? mode === "demo"
          ? demo()
          : empty()
        : space.parse(JSON.parse(raw));
    return { parsed, raw, broken: false };
  } catch {
    return { parsed: empty(), raw, broken: true };
  }
}
function download(name: string, value: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([value], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function App() {
  const [mode, switchMode] = useState(get("mode") === "live" ? "live" : "demo");
  const [en, english] = useState(get("lang") !== "zh");
  const t: T = (zh, english) => (en ? english : zh);
  const [page, go] = useState(0),
    [settings, open] = useState(false);
  const [form, edit] = useState<Meal | undefined | null>(null);
  const [store, setStore] = useState(() => load(mode));
  const [issue, report] = useState("");
  const [online, network] = useState(navigator.onLine);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-Hant";
  }, [en]);
  useEffect(() => {
    const change = () => network(navigator.onLine);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    return () => {
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, []);
  const navigate = (i: number) => {
    go(i);
    window.scrollTo(0, 0);
  };
  const data = store.parsed;
  const simulated = mode === "demo";
  const save = (next: Space) => {
    if (store.broken || store.raw !== get(mode)) {
      report(
        t(
          "另一個分頁已更新，請重新整理後再試。",
          "Data changed. Reload before editing.",
        ),
      );
      return false;
    }
    const clean = space.safeParse(next);
    if (!clean.success) return false;
    const parsed = {
      ...clean.data,
      meals: ordered(clean.data.meals),
      visits: ordered(clean.data.visits),
    };
    const raw = JSON.stringify(parsed);
    if (!put(mode, raw)) return false;
    setStore({ parsed, raw, broken: false });
    return true;
  };
  const nav = [
    t("總覽", "Overview"),
    t("午餐紀錄", "Lunch log"),
    t("回饋站", "Feedback"),
    t("供餐預測", "Forecast"),
    t("外食", "Dining out"),
    t("研究", "Lab"),
  ];
  const icons = [
    LayoutDashboard,
    ClipboardList,
    MessageSquareHeart,
    ChartNoAxesCombined,
    UtensilsCrossed,
    FlaskConical,
  ];
  const add = (m?: Meal) => edit(m);
  const props = { t, data, save, add };
  const title = [
    t("校園總覽", "Campus overview"),
    t("午餐紀錄", "Lunch log"),
    t("用餐回饋站", "Feedback station"),
    t("供餐預測", "Meal forecast"),
    t("外食日誌", "Dining journal"),
    t("公開資料實驗室", "Public data lab"),
  ];
  return (
    <>
      <header>
        <div className="shell top">
          <button className="brand" onClick={() => navigate(0)}>
            <img src="/leaf.svg" alt="" />
            PlateWise
          </button>
          <nav>
            {icons.map((Icon, i) => (
              <button
                key={i}
                aria-label={nav[i]}
                aria-current={i === page ? "page" : undefined}
                className={cn("navLink", i === page && "active")}
                onClick={() => navigate(i)}
              >
                <Icon />
                <span className="max-[380px]:hidden">{nav[i]}</span>
                <span className="min-[380px]:hidden">
                  {en
                    ? ["Home", "Log", "Vote", "Plan", "Dining", "Lab"][i]
                    : nav[i]}
                </span>
              </button>
            ))}
          </nav>
          <div className="tools">
            {!online && <CloudOff aria-label={t("離線", "Offline")} />}
            <button
              className="lang"
              onClick={() => {
                english(!en);
                put("lang", en ? "zh" : "en");
              }}
            >
              <Languages />
              {t("EN", "中文")}
            </button>
            <button
              className={cn("mode", !simulated && "live")}
              onClick={() => open(true)}
            >
              <Database />
              {page === 5
                ? t("資料設定", "Data settings")
                : simulated
                  ? t("示範資料", "Demo data")
                  : t("本機資料", "Local data")}
            </button>
          </div>
        </div>
      </header>
      <main className="shell" key={mode}>
        <div className="row heading">
          <h1>{title[page]}</h1>
          {page < 4 && page !== 2 && data.meals.length > 0 && !store.broken && (
            <button className="primary" onClick={() => add()}>
              <Plus />
              {t("記錄午餐", "Log lunch")}
            </button>
          )}
        </div>
        {issue && (
          <p role="alert" className="error">
            {issue}
          </p>
        )}
        {store.broken ? (
          <section className="card">
            <p className="error">
              {t(
                "資料格式異常，已停止寫入，請先備份。",
                "Invalid data. Writes paused. Back up the original.",
              )}
            </p>
            <button
              className="secondary"
              onClick={() => download("recovery.json", store.raw ?? "")}
            >
              {t("備份", "Back up")}
            </button>
          </section>
        ) : (
          [
            <Overview {...props} go={navigate} />,
            <Logs {...props} />,
            <Feedback {...props} />,
            <Plan {...props} />,
            <Dining {...props} />,
            <Suspense fallback={<p>{t("載入中", "Loading…")}</p>}>
              <Research t={t} />
            </Suspense>,
          ][page]
        )}
        <footer>
          {page === 5
            ? t(
                "公開資料 · 獨立評估",
                "Public datasets · Independent of your lunch log",
              )
            : simulated
              ? t(
                  "示範模式 · 數值皆為模擬，僅存於此瀏覽器",
                  "Demo mode · Simulated data on this browser only",
                )
              : t(
                  "本機模式 · 資料僅存於此瀏覽器，請定期匯出",
                  "Local mode · Saved in this browser only. Export regularly.",
                )}
        </footer>
      </main>
      {form !== null && (
        <MealForm {...props} initial={form} close={() => edit(null)} />
      )}
      {settings && (
        <Modal
          t={t}
          title={t("資料管理", "Data settings")}
          close={() => open(false)}
        >
          <p>
            {t(
              "兩種模式各自儲存，不會互相混用。請勿輸入個資。清除瀏覽器資料會一併移除紀錄。",
              "Modes are stored separately. Avoid personal details. Clearing this browser removes records.",
            )}
          </p>
          <div className="flex gap-3 my-5">
            {["demo", "live"].map((k) => (
              <button
                key={k}
                className="secondary"
                aria-pressed={mode === k}
                onClick={() => {
                  switchMode(k);
                  put("mode", k);
                  setStore(load(k));
                  report("");
                  navigate(0);
                  open(false);
                }}
              >
                {k === "demo"
                  ? t("示範資料", "Demo data")
                  : t("本機資料", "Local data")}
              </button>
            ))}
          </div>
          <h3>{t("匯出目前模式", "Export this mode")}</h3>
          <p className="mb-4">
            {t(
              "CSV 只含校園午餐。完整備份含外食紀錄和照片特徵，請妥善保管。",
              "CSV includes lunches only. Keep the full backup private. It includes visits and photo features.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={store.broken}
              className="secondary"
              onClick={() => download(mode + "-lunch.csv", csv(data, mode))}
            >
              <Download />
              CSV
            </button>
            <button
              disabled={store.broken}
              className="secondary"
              onClick={() =>
                download(
                  mode + "-platewise.json",
                  JSON.stringify({ version: 1, mode, data }),
                )
              }
            >
              <Download />
              JSON
            </button>
          </div>
          {!store.broken && (
            <label className="mt-5">
              {t(
                "從同模式備份復原到空白資料區",
                "Restore matching backup to empty storage",
              )}
              <input
                type="file"
                accept=".json"
                disabled={
                  !!(
                    data.meals.length ||
                    data.visits.length ||
                    data.samples.length ||
                    data.predictions.length
                  )
                }
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 7000000) throw Error();
                    const backup = JSON.parse(await file.text());
                    if (
                      backup.version !== 1 ||
                      backup.mode !== mode ||
                      !save(space.parse(backup.data))
                    )
                      throw Error();
                    open(false);
                    report("");
                  } catch {
                    report(
                      t(
                        "無法還原，請檢查檔案與模式。",
                        "Restore failed. Check file and mode.",
                      ),
                    );
                  }
                }}
              />
            </label>
          )}
          {issue && <p className="error">{issue}</p>}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
