import { useEffect, useRef, useState } from "react";
import { learn, local, num, type T } from "../ui";
import { features, pixels, predictShare } from "../research/predict";
import { available, bytes } from "./assets";
import catalog from "./dishes.json";
import type { PickResult } from "./predict";

learn(catalog.names.map(([zh, en]) => [zh, en]));
type Props = { t: T; menu: string[]; onPick: (result: PickResult) => void };
type Result = PickResult & { candidates: string[]; supported: number };
type Status = "idle" | "loading" | "ready" | "failed";

function PhotoInput({
  t,
  label,
  file,
  disabled,
  change,
}: {
  t: T;
  label: string;
  file?: File;
  disabled: boolean;
  change: (file?: File) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setSrc(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [file]);
  return (
    <div className="min-w-0">
      <label>
        {label}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled}
          onChange={(e) => change(e.target.files?.[0])}
        />
      </label>
      {"capture" in HTMLInputElement.prototype && (
        <>
          <input
            hidden
            className="hidden"
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label={t("拍照", "Take photo") + " · " + label}
            onChange={(e) => change(e.target.files?.[0])}
          />
          <button
            type="button"
            className="link min-h-11"
            disabled={disabled}
            aria-label={t("拍照", "Take photo") + " · " + label}
            onClick={() => camera.current?.click()}
          >
            {t("拍照", "Take photo")}
          </button>
        </>
      )}
      {file && src && (
        <img
          src={src}
          alt={label}
          className="mt-2 h-28 w-full rounded-lg object-contain bg-white"
        />
      )}
    </div>
  );
}

export function PhotoAssist(props: Props) {
  return <Assistant key={JSON.stringify(props.menu)} {...props} />;
}

function Assistant({ t, menu, onPick }: Props) {
  const [photos, setPhotos] = useState<(File | undefined)[]>([
    undefined,
    undefined,
  ]);
  const [grams, setGrams] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [cached, setCached] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [device, setDevice] = useState("");
  const [busy, setBusy] = useState(false),
    [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<Result>(),
    [selected, select] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null);
  const [before, after] = photos;
  const pending = useRef<File[] | null>(null);
  const gramsInvalid = grams !== "" && !(+grams >= 0.01 && +grams <= 1e8);
  const loading = status === "loading",
    ready = status === "ready";
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    available()
      .then(setCached)
      .catch(() => setCached(false));
    return () => {
      worker.current?.terminate();
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  function stop(failed = false) {
    worker.current?.terminate();
    worker.current = null;
    pending.current = null;
    setStatus(failed ? "failed" : "idle");
    available()
      .then(setCached)
      .catch(() => setCached(false));
    setBusy(false);
  }
  function load(wasmOnly = false) {
    setProgress(0);
    setStatus("loading");
    try {
      const w = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onerror = () => {
        if (worker.current === w) stop(true);
      };
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return;
        if (data.error) {
          if (data.retryOnCpu && !wasmOnly) {
            w.terminate();
            load(true);
          } else stop(true);
          return;
        }
        if (data.progress !== undefined)
          setProgress(Math.min(100, data.progress));
        if (data.ready) {
          setDevice(data.ready);
          setStatus("ready");
          setCached(true);
          if (pending.current) w.postMessage({ photos: pending.current, menu });
        }
        if (data.result) {
          pending.current = null;
          setDevice(data.device);
          setBusy(false);
          setResult(data.result);
          select(data.result.dish);
        }
      };
      w.postMessage({ load: true, wasmOnly });
    } catch {
      stop(true);
    }
  }
  async function run(vision: boolean) {
    if (!before || !after) return;
    setInvalid(false);
    setBusy(true);
    setResult(undefined);
    select(null);
    try {
      const x = features(await pixels(before), await pixels(after));
      if (x[44] === 0) throw Error();
      if (vision) {
        if (!worker.current) return;
        pending.current = [before, after];
        worker.current.postMessage({ photos, menu });
        return;
      }
      setResult({
        share: predictShare(x),
        dish: null,
        low: null,
        high: null,
        candidates: [],
        supported: 0,
      });
    } catch {
      setInvalid(true);
    }
    setBusy(false);
  }
  const size = Math.ceil(bytes / 1e6);
  const unsure = t("不確定", "Not sure");
  return (
    <div className="soft grid gap-3 min-w-0">
      <h3>{t("試算一道菜", "Try a single dish")}</h3>
      <p>
        {t(
          "用同一角度拍餐前和餐後照。照片只在這台裝置處理，請避開人臉。",
          "Take both photos from the same angle. Keep faces out. Photos stay on this device.",
        )}
      </p>
      {photos.map((file, i) => (
        <PhotoInput
          key={i}
          t={t}
          label={
            i ? t("餐後照片", "After eating") : t("餐前照片", "Before eating")
          }
          file={file}
          disabled={busy}
          change={(f) => {
            const bad =
              f &&
              (f.size > 12000000 ||
                !["image/jpeg", "image/png", "image/webp"].includes(f.type));
            setPhotos(
              photos.map((p, k) => (i === k ? (bad ? undefined : f) : p)),
            );
            setResult(undefined);
            setInvalid(!!bad);
          }}
        />
      ))}
      <label>
        {t("餐前食物淨重（g，選填）", "Starting food weight (g, optional)")}
        <input
          type="number"
          min="0.01"
          max="100000000"
          step="any"
          aria-invalid={gramsInvalid}
          value={grams}
          onChange={(e) => setGrams(e.target.value)}
        />
      </label>
      {gramsInvalid && (
        <p className="error" role="alert">
          {t(
            "請輸入 0.01 到 100,000,000 g 或留白。",
            "Enter 0.01 to 100,000,000 g or leave blank.",
          )}
        </p>
      )}
      <button
        type="button"
        className="secondary"
        disabled={busy || !before || !after || gramsInvalid}
        onClick={() => run(false)}
      >
        {t("用顏色估算剩食", "Estimate by colour")}
      </button>
      {invalid && (
        <p role="alert" className="error">
          {t(
            "請選兩張不同的 JPEG、PNG 或 WebP 照片，每張不超過 12 MB。",
            "Choose two different JPEG, PNG or WebP images up to 12 MB each.",
          )}
        </p>
      )}
      <div className="grid gap-2 border-t border-[#cbd6cb] pt-3">
        <b>{t("菜名與剩食範圍", "Dish and leftover range")}</b>
        <small>
          {menu.length
            ? t(
                "只比對菜單中支援的品項。",
                "Matches supported menu items only.",
              )
            : t("比對 32 種常見食物。", "Matches 32 common foods.")}{" "}
          {ready
            ? device.toUpperCase()
            : t(
                "首次從 Hugging Face 與 jsDelivr 下載，之後可離線使用。",
                "Downloads from Hugging Face and jsDelivr once for offline use.",
              )}
        </small>
        {!online && !cached && !ready && (
          <p role="status">
            {t(
              "目前離線，仍可用顏色估算。",
              "Offline. You can still estimate by colour.",
            )}
          </p>
        )}
        {status === "failed" && (
          <p className="error" role="alert">
            {t(
              "模型無法使用。請檢查網路、儲存空間或照片大小後重試。",
              "Model unavailable. Check your connection, storage or photo size and retry.",
            )}
          </p>
        )}
        {loading ? (
          <label aria-live="polite">
            {t("載入中", "Loading")} {progress}%
            <progress className="w-full" max={100} value={progress} />
          </label>
        ) : ready ? (
          <button
            type="button"
            className="primary"
            disabled={busy || !before || !after || gramsInvalid}
            onClick={() => run(true)}
          >
            {t("辨識並估算", "Identify and estimate")}
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            disabled={busy || (!online && !cached)}
            onClick={() => load()}
          >
            {cached
              ? t("載入已快取模型", "Load cached model")
              : t(`下載模型（${size} MB）`, `Download model (${size} MB)`)}
          </button>
        )}
        {busy && <p role="status">{t("估算中…", "Estimating…")}</p>}
        {(loading || (busy && ready)) && (
          <button type="button" className="secondary" onClick={() => stop()}>
            {t("取消", "Cancel")}
          </button>
        )}
      </div>
      {result && result.share !== null && (
        <div className="grid gap-3">
          <output className="font-bold">
            {result.low === null
              ? t("顏色估算", "Colour estimate")
              : t("影像估算", "CLIP estimate")}{" "}
            ·{" "}
            {t(
              `剩下 ${num(100 * result.share)}%`,
              `${num(100 * result.share)}% left`,
            )}
            {grams && !gramsInvalid
              ? " · " + num(+grams * result.share) + " g"
              : ""}
            {result.low !== null && result.high !== null && (
              <span className="block">
                {t("估計範圍", "Estimated range")} {num(result.low * 100)}% –{" "}
                {num(result.high * 100)}%
              </span>
            )}
          </output>
          {result.low !== null && (
            <>
              <p>
                {t("辨識結果", "Suggestion")} ·{" "}
                {result.dish ? local(result.dish, t) : unsure}
                {menu.length > 0 && ` (${result.supported}/${menu.length})`}
              </p>
              <label>
                {t("確認菜名", "Review dish")}
                <select
                  value={selected ?? ""}
                  onChange={(e) => select(e.target.value || null)}
                >
                  <option value="">{unsure}</option>
                  {result.candidates.map((name) => (
                    <option key={name} value={name}>
                      {local(name, t)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <small>
            {t(
              "僅供參考，紀錄請用秤重值。",
              "For reference only. Use a scale for records.",
            )}
          </small>
          <button
            type="button"
            className="primary"
            disabled={gramsInvalid}
            onClick={() =>
              onPick({
                dish: selected,
                share: result.share,
                low: result.low,
                high: result.high,
              })
            }
          >
            {t("確認估算", "Confirm estimate")}
          </button>
        </div>
      )}
    </div>
  );
}
