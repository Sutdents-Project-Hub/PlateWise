// Shared styles load first so each page can refine them.
import "@fontsource-variable/figtree";
import "@fontsource-variable/gabarito";
import "./style.css";
import {
  Component,
  lazy,
  Suspense,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  FlaskConical,
  LayoutDashboard,
  Utensils,
  HeartHandshake,
  House,
  ChartNoAxesCombined,
  Plus,
  Settings2,
  Languages,
  Download,
  RotateCcw,
  CloudOff,
} from "lucide-react";
import {
  csv,
  day,
  demo,
  empty,
  ordered,
  space,
  type Meal,
  type Space,
} from "./core";
import { cn, Modal, type Page, type T } from "./ui";
import { Install, Update, usePage, useOfferHash } from "./shell";
import { Overview } from "./Overview";
import { Feedback, Logs, MealForm } from "./Meals";
import { recognise } from "./vision/client";
import {
  rescueDemo,
  restoreRescueReservations,
  validListingTotals,
} from "./rescue-core";
import { freezeTrials, reviewDemo } from "./review/findings";
import { homeDemo } from "./home-core";
import { clearNotes } from "./station/notes";
import { ImportLunches } from "./intake/ImportLunches";
const parts = {
  station: () => import("./Station"),
  forecast: () => import("./Plan"),
  rescue: () => import("./Rescue"),
  home: () => import("./Home"),
  lab: () => import("./Research"),
};
const Station = lazy(() =>
  parts.station().then((m) => ({ default: m.Station })),
);
const Plan = lazy(() => parts.forecast().then((m) => ({ default: m.Plan })));
const Rescue = lazy(() => parts.rescue().then((m) => ({ default: m.Rescue })));
const Home = lazy(() => parts.home().then((m) => ({ default: m.Home })));
const Research = lazy(parts.lab);

// Saved records live in storage, so a page failure only needs a reload.
class Guard extends Component<{ t: T; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { t, children } = this.props;
    if (!this.state.failed) return children;
    return (
      <section className="card" role="alert">
        <p className="mb-3">
          {t(
            "此頁面無法開啟，已儲存的紀錄不受影響。",
            "This page did not open. Your saved records are safe.",
          )}
        </p>
        <button className="secondary" onClick={() => location.reload()}>
          {t("重新載入", "Reload")}
        </button>
      </section>
    );
  }
}
const key = (mode: string) => "platewise.v1." + mode;
const demoIntroKey = "demo.introDismissed";
// Raise this when demo() changes, so saved demo records are flagged as old.
const demoVersion = "2";
const demoVersionKey = "demo.version";
const lunchPages = ["station", "log", "feedback"] as const;
const freshDemo = (): Space => ({
  ...demo(),
  ...rescueDemo(),
  ...homeDemo(),
  ...reviewDemo(),
});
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
          ? freshDemo()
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
  const [page, go] = usePage();
  const [eventDay, setEventDay] = useState(false);
  const [atNext, setAtNext] = useState(false);
  const [introDismissed, setIntroDismissed] = useState(
    () => get(demoIntroKey) === "1",
  );
  const [settings, open] = useState(false);
  const [form, edit] = useState<Meal | undefined | null>(null);
  const [store, setStore] = useState(() => load(mode));
  const [issue, report] = useState("");
  const [epoch, restart] = useState(0);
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
  // Fetch the other pages early, so a later visit works without a network.
  useEffect(() => {
    for (const part of Object.values(parts)) part().catch(() => {});
  }, []);
  // A jump opens Forecast on an event day, and Overview at what to try next.
  const navigate = (i: Page, jump = false) => {
    const forecastEventDay = i === "forecast" && jump;
    setAtNext(i === "overview" && jump);
    // Pressing Forecast again keeps what was typed there.
    if (i !== page && forecastEventDay !== eventDay)
      setEventDay(forecastEventDay);
    go(i);
    report("");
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
    const clean = space.safeParse(freezeTrials(next));
    if (!clean.success) return false;
    // Lunch edits and restored backups must still cover food already listed.
    if (!validListingTotals(clean.data)) return false;
    const parsed = {
      ...clean.data,
      meals: ordered(clean.data.meals),
      visits: ordered(clean.data.visits),
    };
    const raw = JSON.stringify(parsed);
    if (!put(mode, raw)) return false;
    if (simulated && store.raw === null) put(demoVersionKey, demoVersion);
    setStore({ parsed, raw, broken: false });
    // Ask the browser not to evict real records when space runs low.
    if (!simulated) void navigator.storage?.persist?.().catch(() => {});
    return true;
  };
  const nav = [
    ["overview", t("總覽", "Overview"), t("總覽", "Overview"), LayoutDashboard],
    ["station", t("剩食", "Leftovers"), t("剩食", "Waste"), Utensils],
    [
      "forecast",
      t("供餐預測", "Forecast"),
      t("預測", "Plan"),
      ChartNoAxesCombined,
    ],
    ["rescue", t("餘食媒合", "Rescue"), t("媒合", "Rescue"), HeartHandshake],
    ["home", t("家庭外食", "Household"), t("家庭", "Home"), House],
    ["lab", t("研究", "Lab"), t("研究", "Lab"), FlaskConical],
  ] as const;
  const resetDemo = () => {
    const raw = JSON.stringify(space.parse(freshDemo()));
    if (!put("demo", raw)) return report(t("儲存失敗", "Save failed"));
    put(demoVersionKey, demoVersion);
    clearNotes(true);
    setIntroDismissed(false);
    put(demoIntroKey, "0");
    setStore(load("demo"));
    restart(epoch + 1);
    navigate("overview");
    open(false);
  };
  const savedDemo = simulated && store.raw !== null;
  const oldDemo = savedDemo && get(demoVersionKey) !== demoVersion;
  // Saved demo lunches keep their dates, so yesterday's surplus has expired.
  const pastDemo = savedDemo && !!data.meals[0] && data.meals[0].date < day();
  // Demo food also expires within hours of opening or resetting the demo.
  const waiting = data.surplus.filter((item) => item.status === "open");
  const spoiltDemo =
    simulated &&
    page === "rescue" &&
    waiting.length > 0 &&
    waiting.every((item) => Date.parse(item.useBy) <= Date.now());
  const inLunch = lunchPages.some((id) => id === page);
  const add = (m?: Meal) => edit(m);
  const props = { t, data, simulated, save, add };
  const title: Record<Page, string> = {
    overview: t("校園總覽", "Campus overview"),
    log: t("午餐紀錄", "Lunch log"),
    station: t("剩食登記", "Leftover log"),
    feedback: t("用餐回饋站", "Feedback station"),
    forecast: t("供餐預測", "Meal forecast"),
    rescue: t("餘食媒合", "Surplus rescue"),
    home: t("家庭與外食", "Household and dining out"),
    lab: t("公開資料實驗室", "Public data lab"),
  };
  return (
    <>
      <header>
        <div className="shell top">
          <button className="brand" onClick={() => navigate("overview")}>
            <img src="/plate.svg" alt="" />
            PlateWise
          </button>
          <nav>
            {nav.map(([id, label, short, Icon]) => {
              const active = id === page || (id === "station" && inLunch);
              return (
                <button
                  key={id}
                  aria-current={id === page ? "page" : active || undefined}
                  data-page={id}
                  className={cn("navLink", active && "active")}
                  onClick={() => navigate(id)}
                >
                  <Icon />
                  <span className="max-[380px]:hidden">{label}</span>
                  <span className="min-[380px]:hidden">{short}</span>
                </button>
              );
            })}
          </nav>
          <div className="tools">
            {!online && <CloudOff aria-label={t("離線", "Offline")} />}
            <button
              className={cn("lang labButton", page === "lab" && "active")}
              aria-label={t("公開資料實驗室", "Public data lab")}
              aria-current={page === "lab" ? "page" : undefined}
              onClick={() => navigate("lab")}
            >
              <FlaskConical />
            </button>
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
              aria-label={
                t("設定", "Settings") +
                " · " +
                (simulated
                  ? t("示範資料", "Demo data")
                  : t("本機資料", "Local data"))
              }
              onClick={() => open(true)}
            >
              <Settings2 aria-hidden="true" />
              <span className="max-[760px]:hidden">
                {simulated
                  ? t("示範資料", "Demo data")
                  : t("本機資料", "Local data")}
              </span>
              {simulated && (
                <span className="min-[761px]:hidden">{t("示範", "Demo")}</span>
              )}
            </button>
          </div>
        </div>
      </header>
      <main className="shell" key={mode + epoch}>
        <div className="row heading">
          <h1>{title[page]}</h1>
          {["overview", "log", "forecast"].includes(page) &&
            data.meals.length > 0 &&
            !store.broken && (
              <button className="primary" onClick={() => add()}>
                <Plus />
                {t("記錄午餐", "Log lunch")}
              </button>
            )}
        </div>
        <Update t={t} />
        {(oldDemo || pastDemo || spoiltDemo) && (
          <div className="hint row flex-wrap" role="status">
            {oldDemo
              ? t(
                  "這份示範資料來自舊版，數字可能與說明不符。重設會清除示範模式的修改。",
                  "This demo data is from an older version, so its numbers may not match the text. Resetting clears changes made in demo mode.",
                )
              : pastDemo
                ? t(
                    "這份示範資料是之前存的，餘食可能已過期。重設會換成今天的日期，並清除示範模式的修改。",
                    "This demo was saved on an earlier day, so its surplus food may have expired. Resetting moves it to today and clears changes made in demo mode.",
                  )
                : t(
                    "示範餘食的食用期限已過。重設會從現在重新計時，並清除示範模式的修改。",
                    "The demo food is past its use-by time. Resetting starts the clock again and clears changes made in demo mode.",
                  )}
            <button className="secondary" onClick={resetDemo}>
              {t("重設示範資料", "Reset demo data")}
            </button>
          </div>
        )}
        {issue && (
          <p role="alert" className="error">
            {issue}
          </p>
        )}
        {inLunch && (
          <div className="segments">
            {lunchPages.map((id) => (
              <button
                key={id}
                aria-label={title[id]}
                aria-pressed={page === id}
                onClick={() => navigate(id)}
              >
                {
                  {
                    log: t("紀錄", "Log"),
                    station: t("剩食", "Leftovers"),
                    feedback: t("回饋", "Feedback"),
                  }[id]
                }
              </button>
            ))}
          </div>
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
          <Guard key={page} t={t}>
            <Suspense fallback={<p>{t("載入中", "Loading…")}</p>}>
              {
                {
                  overview: (
                    <Overview
                      {...props}
                      go={navigate}
                      atNext={atNext}
                      arrived={() => setAtNext(false)}
                      dismissIntro={
                        introDismissed
                          ? undefined
                          : () => {
                              setIntroDismissed(true);
                              put(demoIntroKey, "1");
                            }
                      }
                    />
                  ),
                  log: <Logs {...props} />,
                  station: (
                    <Station {...props} recognise={recognise} go={navigate} />
                  ),
                  feedback: <Feedback {...props} />,
                  forecast: (
                    <Plan
                      key={String(eventDay)}
                      {...props}
                      eventDay={eventDay}
                    />
                  ),
                  rescue: (
                    <Rescue
                      {...props}
                      prepareOffer={() =>
                        // A fresh demo gets new deadlines on every load until saved.
                        !simulated || store.raw !== null || save(data)
                      }
                    />
                  ),
                  home: <Home {...props} />,
                  lab: <Research t={t} />,
                }[page]
              }
            </Suspense>
          </Guard>
        )}
        <footer>
          {page === "lab"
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
        <Modal t={t} title={t("設定", "Settings")} close={() => open(false)}>
          <Install t={t} />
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
                  navigate("overview");
                  open(false);
                }}
              >
                {k === "demo"
                  ? t("示範資料", "Demo data")
                  : t("本機資料", "Local data")}
              </button>
            ))}
          </div>
          {simulated && (
            <button className="secondary mb-5" onClick={resetDemo}>
              <RotateCcw />
              {t("重設示範資料", "Reset demo data")}
            </button>
          )}
          <ImportLunches {...props} />
          <h3 className="mt-6">{t("匯出目前模式", "Export this mode")}</h3>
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
                  JSON.stringify({ version: 2, mode, data }),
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
                    data.predictions.length ||
                    data.partners.length ||
                    data.surplus.length ||
                    data.waste.length ||
                    data.pantry.length ||
                    data.clear.length ||
                    data.readings.length ||
                    data.trials.length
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
                      ![1, 2].includes(backup.version) ||
                      backup.mode !== mode
                    )
                      throw Error();
                    const restored = restoreRescueReservations(
                      space.parse(backup.data),
                    );
                    if (!save(restored.data)) throw Error();
                    // Scale warnings here belong to the records just replaced.
                    clearNotes(simulated);
                    open(false);
                    report(
                      restored.released
                        ? t(
                            `已還原。${restored.released} 筆餘食預留已失效，改回待媒合，請重新確認。`,
                            `Restored. ${restored.released} surplus ${restored.released === 1 ? "reservation is" : "reservations are"} no longer valid and back to open. Review before handover.`,
                          )
                        : "",
                    );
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
const PartnerView = lazy(() =>
  import("./share/Views").then((m) => ({ default: m.PartnerView })),
);
function Entry() {
  const hash = useOfferHash();
  if (!hash) return <App />;
  return (
    <Guard t={(_, en) => en}>
      <Suspense fallback={<p>PlateWise…</p>}>
        <PartnerView key={hash} hash={hash} />
      </Suspense>
    </Guard>
  );
}
createRoot(document.getElementById("root")!).render(<Entry />);
