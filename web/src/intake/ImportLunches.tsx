import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { weight, type View } from "../ui";
import {
  decode,
  MAX_BYTES,
  preparedPerDiner,
  readLunches,
  template,
  type Text,
  type Unit,
} from "./parse";
import "./intake.css";

const SHOWN = 20;

// Meals arrive newest first.
function period(meals: { date: string }[], t: View["t"]) {
  const first = meals[meals.length - 1].date;
  const last = meals[0].date;
  return first === last
    ? first
    : t(`${first} 至 ${last}`, `${first} to ${last}`);
}

export function ImportLunches({
  t,
  data,
  simulated,
  save,
}: Pick<View, "t" | "data" | "simulated" | "save">) {
  // name is set when the text came from a file rather than the paste box.
  const [source, setSource] = useState({ text: "", name: "" });
  const [unit, setUnit] = useState<Unit>();
  const [status, setStatus] = useState<Text | null>(null);
  const [error, setError] = useState<Text | null>(null);
  const result = useMemo(
    () =>
      source.text.trim() && !simulated
        ? readLunches(source.text, {
            existing: data.meals.map((m) => m.date),
            unit,
          })
        : null,
    [source.text, unit, data.meals, simulated],
  );

  const perDiner = preparedPerDiner(
    result?.status === "ready" ? result.meals : [],
  );

  function load(text: string, name = "") {
    setSource({ text, name });
    setUnit(undefined);
    setStatus(null);
    setError(null);
  }

  async function open(file: File) {
    load("");
    if (file.size > MAX_BYTES)
      return setError([
        "檔案超過 5 MB，請分批匯入。",
        "The file is over 5 MB. Import in parts.",
      ]);
    let text: string | null = null;
    try {
      text = decode(await file.arrayBuffer());
    } catch {
      // Reported below.
    }
    if (text === null)
      return setError([
        "無法讀取檔案。請另存為 CSV (UTF-8) 再試，或直接貼上儲存格。",
        "Could not read the file. Save it as CSV (UTF-8), or paste the cells instead.",
      ]);
    load(text, file.name);
  }

  function downloadTemplate() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([template(t)], { type: "text/csv;charset=utf-8" }),
    );
    link.download = "platewise-template.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function submit() {
    if (result?.status !== "ready" || !result.meals.length) return;
    const count = result.meals.length;
    if (!save({ ...data, meals: [...result.meals, ...data.meals] }))
      return setError([
        "匯入失敗，沒有寫入任何資料。可能是另一個分頁已更新，或裝置儲存空間不足。請重新整理後再試。",
        "Import failed and nothing was saved. Another tab may have changed the data, or storage is full. Reload and try again.",
      ]);
    load("");
    setStatus([
      `已匯入 ${count} 餐。`,
      `Imported ${count} ${count === 1 ? "lunch" : "lunches"}.`,
    ]);
  }

  return (
    <section className="intake">
      <h3>{t("匯入以前的午餐紀錄", "Import past lunches")}</h3>
      <p>
        {t(
          "一列一道菜，同一天合併為一餐。已有紀錄的日期不會覆蓋。",
          "One row per dish. Rows with the same date form one lunch. Saved dates are never overwritten.",
        )}
      </p>
      <button type="button" className="secondary" onClick={downloadTemplate}>
        <Download />
        {t("下載範本", "Download template")}
      </button>
      {simulated ? (
        <p className="hint">
          {t(
            "示範模式不能匯入，避免模擬與真實資料混在一起。請先切換到本機資料。",
            "Import is off in demo mode, so real and simulated records stay apart. Switch to Local data first.",
          )}
        </p>
      ) : (
        <>
          <label>
            {t("選擇 CSV 檔", "Choose a CSV file")}
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void open(file);
              }}
            />
          </label>
          {source.name && (
            <p className="intakeFile">
              {t("已讀取", "Loaded")} {source.name}
            </p>
          )}
          <label>
            {t(
              "或貼上 Excel、Google 試算表的儲存格（含欄名）",
              "Or paste cells from Excel or Google Sheets, with column names",
            )}
            <textarea
              rows={5}
              wrap="off"
              spellCheck={false}
              value={source.name ? "" : source.text}
              onChange={(e) => load(e.target.value)}
            />
          </label>
          {result &&
            (result.status === "unit" ||
              (result.status === "ready" && result.unitNeeded)) && (
              <label>
                {t("重量單位", "Weight unit")}
                <select
                  value={unit ?? ""}
                  onChange={(e) =>
                    setUnit((e.target.value || undefined) as Unit | undefined)
                  }
                >
                  <option value="">{t("請選擇", "Choose one")}</option>
                  <option value="kg">{t("公斤 (kg)", "Kilograms (kg)")}</option>
                  <option value="g">{t("公克 (g)", "Grams (g)")}</option>
                </select>
              </label>
            )}
          {result?.status === "unit" && (
            <p role="status">
              {t(
                "欄名沒有寫單位，請先選擇。",
                "The column names give no unit. Choose one to continue.",
              )}
            </p>
          )}
          {result?.status === "error" && (
            <p role="alert" className="error">
              {t(...result.error)}
            </p>
          )}
          {result?.status === "ready" && (
            <div className="soft intakePreview">
              <div role="status">
                <strong>
                  {t(
                    `可匯入 ${result.meals.length} 餐`,
                    `Ready to import: ${result.meals.length}`,
                  )}
                </strong>
                {result.meals.length > 0 && (
                  <p>
                    {period(result.meals, t)}
                    {t(
                      ` · ${result.dishes} 種菜色 · 待秤重 ${result.pending} 餐`,
                      ` · Dishes: ${result.dishes} · Awaiting weighing: ${result.pending}`,
                    )}
                    <br />
                    {t("每人備餐量約 ", "Prepared per diner: about ")}
                    {weight(perDiner.median)}
                  </p>
                )}
                {perDiner.odd > 0 && (
                  <p className="error">
                    {t(
                      `${perDiner.odd} 餐的每人備餐量少於 20 g 或超過 3 kg，請確認重量單位與人數。`,
                      `Lunches with under 20 g or over 3 kg prepared per diner: ${perDiner.odd}. Check the weight unit and diner count.`,
                    )}
                  </p>
                )}
                {result.skipped > 0 && (
                  <p>
                    {t(
                      `${result.skipped} 餐的日期已有紀錄，略過不覆蓋。`,
                      `Skipped, date already saved: ${result.skipped}`,
                    )}
                  </p>
                )}
                {result.failed > 0 && (
                  <p>
                    {t(
                      `${result.failed} 餐有錯，整餐不匯入。`,
                      `Left out because of errors: ${result.failed}`,
                    )}
                  </p>
                )}
                {result.ignored.length > 0 && (
                  <p>
                    {t("未使用的欄位：", "Unused columns: ")}
                    {result.ignored.join(", ")}
                  </p>
                )}
              </div>
              {result.examples && (
                <p className="error">
                  {t(
                    "內容含範本的範例列，匯入真實資料前請刪除。",
                    "The template's example rows are included. Remove them before importing real records.",
                  )}
                </p>
              )}
              {result.problems.length > 0 && (
                <>
                  <ul className="intakeProblems">
                    {result.problems.slice(0, SHOWN).map(({ row, reasons }) => (
                      <li key={row}>
                        {t(`第 ${row} 列`, `Row ${row}`)}
                        {t("：", ": ")}
                        {reasons
                          .map((reason) => t(...reason))
                          .join(t("；", "; "))}
                      </li>
                    ))}
                  </ul>
                  {result.problems.length > SHOWN && (
                    <p>
                      {t(
                        `另有 ${result.problems.length - SHOWN} 列有問題。`,
                        `More rows with problems: ${result.problems.length - SHOWN}`,
                      )}
                    </p>
                  )}
                </>
              )}
              <button
                type="button"
                className="primary"
                disabled={!result.meals.length}
                onClick={submit}
              >
                {t(
                  `匯入 ${result.meals.length} 餐`,
                  `Import ${result.meals.length} ${result.meals.length === 1 ? "lunch" : "lunches"}`,
                )}
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="error">
              {t(...error)}
            </p>
          )}
          <p role="status">{status && t(...status)}</p>
        </>
      )}
    </section>
  );
}
