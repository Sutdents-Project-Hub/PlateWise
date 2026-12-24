import { useEffect, useRef, useState } from "react";
import { learn, local, num, type T } from "../ui";
import { features, pixels, predictShare } from "../research/predict";
import { predictPair, useModel, type PairResult } from "./client";
import { ModelPanel } from "./ModelPanel";
import catalog from "./dishes.json";
import type { PickResult } from "./predict";

learn(catalog.names.map(([zh, en]) => [zh, en]));
type Props = { t: T; menu: string[]; onPick: (result: PickResult) => void };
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

export const samples = [
  { id: 531, measured: 2 / 35 },
  { id: 456, measured: 33 / 66 },
  { id: 342, measured: 20 / 21 },
];

export async function loadSample(index: number, signal: AbortSignal) {
  const { id, measured } = samples[index];
  try {
    const photos = await Promise.all(
      ["before", "after"].map(async (side) => {
        const name = `${id}-${side}.jpg`;
        const response = await fetch(
          `${import.meta.env.BASE_URL}samples/${name}`,
          { signal, cache: "no-store" },
        );
        if (!response.ok) throw Error();
        const blob = await response.blob();
        if (!blob.size || blob.type !== "image/jpeg") throw Error();
        return new File([blob], name, { type: blob.type });
      }),
    );
    return { photos, measured, next: (index + 1) % samples.length };
  } catch {
    return {
      error: (t: T) =>
        t(
          "無法載入範例照片。請確認網路連線後再試，或選擇裝置上的照片。",
          "Sample photos unavailable. Check your connection and try again, or choose photos on this device.",
        ),
    };
  }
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
  const { status } = useModel();
  const ready = status === "ready";
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [busy, setBusy] = useState(false),
    [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState<PairResult>(),
    [selected, select] = useState<string | null>(null);
  const [before, after] = photos;
  const [sample, setSample] = useState<number>();
  const [next, setNext] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<{ error: (t: T) => string }>();

  async function showSample() {
    setLoading(true);
    setFailure(undefined);
    setInvalid(false);
    const controller = new AbortController();
    pending.current = controller;
    const loaded = await loadSample(next, controller.signal);
    if (controller.signal.aborted) return;
    pending.current = null;
    setLoading(false);
    if (loaded.error) {
      setFailure(loaded);
      return;
    }
    setPhotos(loaded.photos);
    setSample(loaded.measured);
    setNext(loaded.next);
    setResult(undefined);
    setGrams("");
  }
  const gramsInvalid = grams !== "" && !(+grams >= 0.01 && +grams <= 1e8);
  async function run(vision: boolean) {
    if (!before || !after) return;
    setInvalid(false);
    setBusy(true);
    setResult(undefined);
    select(null);
    const controller = new AbortController();
    pending.current = controller;
    try {
      const x = features(await pixels(before), await pixels(after));
      if (controller.signal.aborted) return;
      if (x[44] === 0) throw Error();
      const prediction = vision
        ? await predictPair([before, after], menu, controller.signal)
        : {
            share: predictShare(x),
            dish: null,
            low: null,
            high: null,
            candidates: [],
            supported: 0,
          };
      if (!controller.signal.aborted) {
        setResult(prediction);
        select(prediction.dish);
      }
    } catch {
      if (!controller.signal.aborted) setInvalid(true);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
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
      <button
        type="button"
        className="secondary"
        disabled={busy || loading}
        onClick={showSample}
      >
        {loading
          ? t("載入範例中…", "Loading sample…")
          : t("使用範例照片", "Use sample photos")}
      </button>
      {failure && (
        <p className="error" role="alert">
          {failure.error(t)}
        </p>
      )}
      {photos.map((file, i) => (
        <PhotoInput
          key={sample === undefined ? i : `sample-${next}-${i}`}
          t={t}
          label={
            i ? t("餐後照片", "After eating") : t("餐前照片", "Before eating")
          }
          file={file}
          disabled={busy || loading}
          change={(f) => {
            setSample(undefined);
            setFailure(undefined);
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
        disabled={busy || loading || !before || !after || gramsInvalid}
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
      <div className="grid gap-2 border-t border-[var(--line)] pt-3">
        <b>{t("菜名與剩食範圍", "Dish and leftover range")}</b>
        <small>
          {menu.length
            ? t(
                "只比對菜單中支援的品項。",
                "Matches supported menu items only.",
              )
            : t("比對 32 種常見食物。", "Matches 32 common foods.")}{" "}
        </small>
        <ModelPanel t={t} />
        {ready && (
          <button
            type="button"
            className="primary"
            disabled={busy || loading || !before || !after || gramsInvalid}
            onClick={() => run(true)}
          >
            {t("辨識並估算", "Identify and estimate")}
          </button>
        )}
        {busy && (
          <>
            <p role="status">{t("估算中…", "Estimating…")}</p>
            <button
              type="button"
              className="secondary"
              onClick={() => pending.current?.abort()}
            >
              {t("取消估算", "Cancel estimate")}
            </button>
          </>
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
          {sample !== undefined && (
            <p>
              {t("量測值", "Measured")} {num(sample * 100)}% ·{" "}
              {t("來源", "Source")}{" "}
              <a href="https://doi.org/10.17632/cchsk79jkt.1">LeFood-Set</a> (
              <a href="https://creativecommons.org/licenses/by/4.0/">
                CC BY 4.0
              </a>
              )
            </p>
          )}
          {result.low !== null && (
            <p>
              {t(
                "剩下 10% 到 90% 之間時，模型較不準，請自行確認。",
                "Check partial portions carefully because estimates are less accurate between 10% and 90% left.",
              )}
            </p>
          )}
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
            disabled={loading || gramsInvalid}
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
