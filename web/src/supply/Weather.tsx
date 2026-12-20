import { useState, useEffect, useRef } from "react";
import type { T } from "../ui";
const cities = [
  ["新竹", "Hsinchu", 24.8, 120.97],
  ["台北", "Taipei", 25.04, 121.56],
  ["新北", "New Taipei", 25.01, 121.46],
  ["桃園", "Taoyuan", 24.99, 121.3],
  ["台中", "Taichung", 24.15, 120.67],
  ["台南", "Tainan", 22.99, 120.2],
  ["高雄", "Kaohsiung", 22.63, 120.3],
  ["花蓮", "Hualien", 23.98, 121.61],
  ["東京", "Tokyo", 35.68, 139.69],
  ["倫敦", "London", 51.51, -0.13],
  ["紐約", "New York", 40.71, -74.01],
] as const;
export type Fields = { high: string; rain: string };
export function Weather({
  date,
  t,
  fields,
  change,
}: {
  date: string;
  t: T;
  fields: Fields;
  change: (f: Fields) => void;
}) {
  const [city, setCity] = useState(0),
    [status, setStatus] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function load() {
    setStatus("loading");
    try {
      const [, , lat, lon] = cities[city];
      const params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        daily: "temperature_2m_max,rain_sum",
        timezone: "auto",
        start_date: date,
        end_date: date,
      });
      const response = await fetch(
        "https://api.open-meteo.com/v1/forecast?" + params,
        {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) throw Error();
      const { daily, daily_units: u } = await response.json();
      const high = daily.temperature_2m_max[0],
        rain = daily.rain_sum[0];
      if (
        daily.time[0] !== date ||
        u.temperature_2m_max !== "°C" ||
        u.rain_sum !== "mm" ||
        !Number.isFinite(high) ||
        !Number.isFinite(rain) ||
        high < -60 ||
        high > 60 ||
        rain < 0 ||
        rain > 2000
      )
        throw Error();
      if (!active.current) return;
      change({ high: String(high), rain: String(rain) });
      setStatus("done");
    } catch {
      setStatus("failed");
    }
  }
  return (
    <details className="mt-4">
      <summary className="cursor-pointer min-h-10 py-2">
        {t("天氣（選填）", "Weather (optional)")}{" "}
        {fields.high &&
          fields.rain &&
          ` · ${fields.high} °C / ${fields.rain} mm`}
      </summary>
      <fieldset
        disabled={status === "loading"}
        className="grid sm:grid-cols-3 gap-3 mt-3"
      >
        <label>
          {t("城市", "City")}
          <select
            value={city}
            onChange={(e) => {
              setCity(+e.target.value);
              change({ high: "", rain: "" });
              setStatus("");
            }}
          >
            {cities.map(([zh, en], i) => (
              <option value={i} key={en}>
                {t(zh, en)}
              </option>
            ))}
          </select>
        </label>
        {(["high", "rain"] as const).map((k) => (
          <label key={k}>
            {k === "high" ? t("最高溫 °C", "High °C") : t("雨量 mm", "Rain mm")}
            <input
              type="number"
              step="any"
              value={fields[k]}
              onChange={(e) => {
                change({ ...fields, [k]: e.target.value });
                setStatus("");
              }}
            />
          </label>
        ))}
        <button className="secondary" disabled={!date} onClick={load}>
          {t("使用天氣預報", "Use weather forecast")}
        </button>
      </fieldset>
      <p role="status">
        {status === "failed"
          ? t(
              "無法取得預報，請手動輸入。",
              "Forecast unavailable. Enter both values manually.",
            )
          : status === "loading"
            ? t("載入中", "Loading")
            : status === "done"
              ? t("已填入預報", "Forecast filled")
              : ""}
      </p>
      <p>
        {t(
          "可離線輸入。按下按鈕才傳送城市座標與日期，不讀取裝置位置。限非商用。",
          "Enter offline or tap to send city coordinates and date. No device location. Noncommercial use only.",
        )}{" "}
        <a className="underline" href="https://open-meteo.com/">
          {t("天氣資料來自 Open-Meteo", "Weather data by Open-Meteo")}
        </a>{" "}
        ·{" "}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/4.0/"
        >
          CC BY 4.0
        </a>
      </p>
    </details>
  );
}
