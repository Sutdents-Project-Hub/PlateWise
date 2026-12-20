import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { HandHeart, Plus } from "lucide-react";
import type { Partner, Space, Surplus } from "./core";
import {
  collect,
  compatible,
  matching,
  impact,
  safetyIssues,
  shortMinutes,
  taipeiInput,
  travelKph,
  bufferMinutes,
  type Candidate,
} from "./rescue-core";
import {
  Checks,
  ListingForm,
  PartnerForm,
  kindNames,
  readChecks,
  storageNames,
} from "./rescue/forms";
import { kg, learn, local, Modal, num, weight, type T, type View } from "./ui";
import "./rescue/rescue.css";

learn([
  ["竹巷食物站", "Bamboo Lane Pantry"],
  ["風門社區廚房", "Wind Gate Community Kitchen"],
  ["山燈關懷站", "Hill Lantern Shelter"],
  ["地瓜飯", "Sweet potato rice"],
  ["花生豆腐", "Peanut tofu"],
  ["滷高麗菜", "Braised cabbage"],
  ["烤南瓜", "Roasted squash"],
  ["花生", "Peanuts"],
  ["大豆", "Soy"],
]);

type Dialog =
  | { type: "list" }
  | { type: "partner"; partner?: Partner }
  | { type: "checks" | "collect" | "discard" | "note"; item: Surplus };
const stamp = (time: string | number) =>
  taipeiInput(typeof time === "string" ? Date.parse(time) : time).replace(
    "T",
    " ",
  );
const allergens = (item: Surplus, t: T) =>
  item.allergens.map((name) => local(name, t)).join(", ") ||
  t("無已知過敏原", "None identified");
const statusNames = (t: T) => ({
  open: t("待媒合", "Open"),
  reserved: t("已預留", "Reserved"),
  collected: t("已取件", "Collected"),
  discarded: t("已丟棄", "Discarded"),
});
const reasonName = (reason: string, t: T) =>
  ({
    checks: t("食安確認未完成", "Safety checks incomplete"),
    expired: t("已過食用期限", "Use-by reached"),
    time: t("製作時間無效", "Invalid made time"),
    storage: t("無法維持保存方式", "Storage unavailable"),
    allergens: t("須避開的過敏原", "Avoided allergens"),
    hours: t("預計抵達時未開放", "Closed at estimated arrival"),
    travel: t("無法在食用期限前抵達", "Cannot arrive before use-by"),
    capacity: t("剩餘容量不足", "Insufficient remaining capacity"),
  })[reason] ?? reason;

function Handover({
  t,
  item,
  partner,
}: {
  t: T;
  item: Surplus;
  partner: Partner;
}) {
  const [message, setMessage] = useState("");
  const lines = [
    local(item.food, t) + " · " + weight(item.collected ?? item.grams),
    t("過敏原", "Allergens") + " · " + allergens(item, t),
    t("保存", "Storage") + " · " + storageNames(t)[item.storage],
    t("食用期限（台灣）", "Use by (Taiwan time)") + " · " + stamp(item.useBy),
  ];
  const contact =
    t(
      "請透過學校既有聯絡管道核對過敏原與交接時間",
      "Use your school's existing contact channel to confirm allergens and handover timing",
    ) +
    " · " +
    local(partner.name, t);
  async function copy() {
    try {
      await navigator.clipboard.writeText([...lines, contact].join("\n"));
      setMessage(t("已複製。", "Copied."));
    } catch {
      setMessage(
        t(
          "無法自動複製。請從文字框選取內容。",
          "Clipboard unavailable. Select the text to copy it.",
        ),
      );
    }
  }
  return (
    <div className="rescue-form">
      <textarea
        rows={6}
        readOnly
        value={[...lines, contact].join("\n")}
        aria-label={t("交接備註", "Handover note")}
      />
      <div className="rescue-actions">
        <button className="primary" onClick={copy}>
          {t("複製備註", "Copy note")}
        </button>
        <button className="secondary" onClick={() => window.print()}>
          {t("列印標籤", "Print label")}
        </button>
      </div>
      <p role="status" className="rescue-muted">
        {message}
      </p>
      {createPortal(
        <section className="rescue-print">
          <h1>{lines[0]}</h1>
          {lines.slice(1).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>,
        document.body,
      )}
    </div>
  );
}

export function Rescue({ t, data, save }: View) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const plan = useMemo(() => matching(data, now), [data, now]);
  const totals = impact(data.surplus);
  const partnerFor = (item: Surplus) =>
    data.partners.find((partner) => partner.id === item.partner);
  const close = () => {
    setDialog(null);
    setError("");
  };
  const fail = (message: string) => {
    setError(message);
    setNotice("");
  };
  const open = (value: Dialog) => {
    setError("");
    setNotice("");
    setDialog(value);
  };
  function commit(next: Space, message: string) {
    if (!save(next)) {
      fail(
        t(
          "儲存失敗。請確認空間與資料狀態後再試。",
          "Could not save. Check available space and data, then try again.",
        ),
      );
      return;
    }
    close();
    setNow(Date.now());
    setNotice(message);
  }
  function replace(item: Surplus, rows: Surplus[], message: string) {
    commit(
      {
        ...data,
        surplus: data.surplus.flatMap((row) =>
          row.id === item.id ? rows : [row],
        ),
      },
      message,
    );
  }
  function reserve(item: Surplus, partner: Partner) {
    const current = matching(data, Date.now());
    if (
      !current.decisions
        .get(item.id)
        ?.choices.some((entry) => entry.partner.id === partner.id)
    ) {
      setNow(Date.now());
      fail(
        t(
          "現在無法預留。請重新檢查配對條件。",
          "Reservation no longer available. Check the current match conditions.",
        ),
      );
      return;
    }
    replace(
      item,
      [{ ...item, status: "reserved", partner: partner.id }],
      t(
        "已預留。請自行聯絡收取夥伴。",
        "Reserved. Contact the receiving partner yourself.",
      ),
    );
  }
  function updatePartner(partner: Partner) {
    const held = data.surplus.filter(
      (row) => row.status === "reserved" && row.partner === partner.id,
    );
    const conflicts = held.some((row) => {
      const result = compatible(row, partner);
      return !result.storage || result.allergens.length > 0;
    });
    if (
      conflicts ||
      held.reduce((total, row) => total + row.grams, 0) > partner.capacity
    ) {
      fail(
        t(
          "新條件與預留衝突。請先取消受影響的預留。",
          "These changes conflict with reservations. Undo the affected reservations first.",
        ),
      );
      return;
    }
    const exists = data.partners.some((row) => row.id === partner.id);
    commit(
      {
        ...data,
        partners: exists
          ? data.partners.map((row) => (row.id === partner.id ? partner : row))
          : [...data.partners, partner],
      },
      t("已儲存夥伴。", "Partner saved."),
    );
  }
  const issue = error ? (
    <p role="alert" className="error">
      {error}
    </p>
  ) : null;

  return (
    <div className="rescue">
      <section className="card rescue-intro">
        <div className="rescue-intro-body">
          <div className="rescue-icon" aria-hidden="true">
            <HandHeart size={22} />
          </div>
          <div>
            <h2>{t("未供應餘食", "Unserved food")}</h2>
            <p>
              {t(
                "僅在這部裝置上記錄。請自行聯絡附近夥伴，系統不會自動傳送。",
                "Records stay on this device. Contact nearby partners yourself. Nothing is sent automatically.",
              )}
            </p>
          </div>
        </div>
        <button className="primary" onClick={() => open({ type: "list" })}>
          <Plus size={16} />
          {t("新增餘食", "List food")}
        </button>
      </section>
      <section
        className="rescue-metrics"
        aria-label={t("交接統計", "Handover totals")}
      >
        <div className="card">
          <div className="rescue-muted">{t("已取件重量", "Collected")}</div>
          <strong>{kg(totals.collected)}</strong>
        </div>
        <div className="card">
          <div className="rescue-muted">
            {t("夥伴回報人數", "People reported")}
          </div>
          <strong>{num(totals.people)}</strong>
        </div>
        <div className="card">
          <div className="rescue-muted">{t("已丟棄重量", "Discarded")}</div>
          <strong>{kg(totals.discarded)}</strong>
        </div>
      </section>
      <p className="rescue-muted">
        {t(
          "回報人數可能重複。取件不代表已食用。",
          "Partner counts may repeat. Collection does not indicate consumption.",
        )}
      </p>
      {notice && (
        <p className="soft" role="status">
          {notice}
        </p>
      )}
      {!dialog && issue}
      <div className="rescue-board">
        <section
          className="rescue-list"
          aria-label={t("餘食清單", "Surplus list")}
        >
          <div className="rescue-section-heading">
            <h2>{t("餘食清單", "Surplus list")}</h2>
            <p className="rescue-muted">
              {t(
                "規則式最佳化優先分配最多重量，再比較適合度。預計行車 ",
                "Rule-based optimisation maximises weight, then suitability. Travel at ",
              )}
              {travelKph} {t("公里／小時，另加", "km/h plus")} {bufferMinutes}{" "}
              {t("分鐘緩衝。時刻為台灣時間。", "min buffer. Taiwan time.")}
            </p>
            {!plan.exact && (
              <p className="rescue-muted">
                {t(
                  "資料量超過完整搜尋上限，目前顯示找到的最佳可行方案。",
                  "Search limit reached. Showing the best feasible plan found.",
                )}
              </p>
            )}
          </div>
          {!data.surplus.length && (
            <p className="card">
              {t(
                "尚無餘食。可從午餐紀錄選菜或手動登記。",
                "No surplus yet. Select a dish from the lunch log or list it manually.",
              )}
            </p>
          )}
          {data.surplus.map((item) => {
            const partner = partnerFor(item);
            const decision = plan.decisions.get(item.id);
            const suggested = plan.assignment.get(item.id);
            const active = item.status === "open" || item.status === "reserved";
            const problems = active ? safetyIssues(item, now) : [];
            const timeLeft = Date.parse(item.useBy) - now;
            return (
              <article key={item.id} className="card rescue-item">
                <div className="rescue-item-head">
                  <div>
                    <h3>{local(item.food, t)}</h3>
                    <p className="rescue-muted">
                      {weight(item.collected ?? item.grams)} ·{" "}
                      {storageNames(t)[item.storage]}
                    </p>
                  </div>
                  <span className="tag">{statusNames(t)[item.status]}</span>
                </div>
                <p>
                  {t("食用期限", "Use by")} {stamp(item.useBy)}
                  <br />
                  {t("過敏原", "Allergens")} · {allergens(item, t)}
                </p>
                {partner && (
                  <p className="rescue-muted">{local(partner.name, t)}</p>
                )}
                {active && problems.length > 0 && (
                  <p className="error">
                    {problems
                      .map((reason) => reasonName(reason, t))
                      .join(" · ")}
                  </p>
                )}
                {active &&
                  timeLeft > 0 &&
                  timeLeft <= shortMinutes * 60_000 && (
                    <p className="rescue-warning">
                      {t(
                        "食用期限將至。",
                        "Less than 30 minutes until use-by.",
                      )}
                    </p>
                  )}
                {item.status === "open" && (
                  <>
                    {suggested && (
                      <div className="rescue-suggestion">
                        <strong>
                          {t("建議", "Suggested")} ·{" "}
                          {local(suggested.partner.name, t)}
                        </strong>
                        <CandidateDetails t={t} candidate={suggested} />
                        <button
                          className="primary"
                          onClick={() => reserve(item, suggested.partner)}
                        >
                          {t("預留給此夥伴", "Reserve for this partner")}
                        </button>
                      </div>
                    )}
                    {decision && !suggested && !problems.length && (
                      <p className="rescue-muted">
                        {decision.choices.length
                          ? t(
                              "共同方案將容量分配給其他餘食。",
                              "The joint plan allocates capacity to other items.",
                            )
                          : t(
                              "目前沒有符合條件的夥伴。",
                              "No eligible partner right now.",
                            )}
                      </p>
                    )}
                    {decision &&
                      (decision.choices.some((c) => c !== suggested) ||
                        decision.rejected.length > 0) && (
                        <details className="rescue-details">
                          <summary>
                            {t(
                              "查看其他夥伴及原因",
                              "Other partners and reasons",
                            )}
                          </summary>
                          {decision.choices
                            .filter((c) => c !== suggested)
                            .map((choice) => (
                              <div
                                className="rescue-option"
                                key={choice.partner.id}
                              >
                                <strong>{local(choice.partner.name, t)}</strong>
                                <CandidateDetails t={t} candidate={choice} />
                                <button
                                  className="secondary"
                                  onClick={() => reserve(item, choice.partner)}
                                >
                                  {t(
                                    "改為預留給此夥伴",
                                    "Reserve for this partner instead",
                                  )}
                                </button>
                              </div>
                            ))}
                          {decision.rejected.map(
                            ({ partner, reasons, allergens }) => (
                              <div className="rescue-option" key={partner.id}>
                                <strong>{local(partner.name, t)}</strong>
                                <p className="rescue-muted">
                                  {reasons
                                    .map((reason) => reasonName(reason, t))
                                    .join(" · ")}
                                  {allergens.length > 0 &&
                                    " (" +
                                      allergens
                                        .map((term) => local(term, t))
                                        .join(", ") +
                                      ")"}
                                </p>
                              </div>
                            ),
                          )}
                        </details>
                      )}
                  </>
                )}
                {active && (
                  <div className="rescue-actions">
                    {item.status === "open" &&
                      !problems.includes("expired") && (
                        <button
                          className="secondary"
                          onClick={() => open({ type: "checks", item })}
                        >
                          {t("更新食安確認", "Update safety checks")}
                        </button>
                      )}
                    {item.status === "reserved" && (
                      <>
                        {partner && !problems.length && (
                          <>
                            <button
                              className="primary"
                              onClick={() => open({ type: "collect", item })}
                            >
                              {t("記錄取件", "Record collection")}
                            </button>
                            <button
                              className="secondary"
                              onClick={() => open({ type: "note", item })}
                            >
                              {t("備註與標籤", "Note and label")}
                            </button>
                          </>
                        )}
                        <button
                          className="secondary"
                          onClick={() =>
                            replace(
                              item,
                              [{ ...item, status: "open", partner: null }],
                              t("已取消預留。", "Reservation undone."),
                            )
                          }
                        >
                          {t("取消預留", "Undo reservation")}
                        </button>
                      </>
                    )}
                    <button
                      className="secondary"
                      onClick={() => open({ type: "discard", item })}
                    >
                      {t("記錄丟棄", "Record discard")}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
        <section className="card rescue-partners">
          <h2>{t("收取夥伴", "Receiving partners")}</h2>
          {data.partners.some((p) => p.id.startsWith("rescue-")) && (
            <p className="rescue-muted">
              {t(
                "示範資料使用虛構的新竹地區夥伴及模擬交接。",
                "Demo records use fictional Hsinchu-area partners and simulated handovers.",
              )}
            </p>
          )}
          <p className="rescue-muted">
            {t(
              "請勿儲存受助者個資。聯絡方式請使用學校既有名冊。",
              "Keep beneficiary details out of PlateWise. Use your school's existing contact directory.",
            )}
          </p>
          <button
            className="secondary"
            onClick={() => open({ type: "partner" })}
          >
            <Plus size={16} />
            {t("新增夥伴", "Add partner")}
          </button>
          {!data.partners.length && (
            <p className="rescue-muted">
              {t("尚無夥伴。", "No partners yet.")}
            </p>
          )}
          {data.partners.map((partner) => {
            const locked = data.surplus.some(
              (item) => item.partner === partner.id,
            );
            return (
              <div className="rescue-option" key={partner.id}>
                <strong>{local(partner.name, t)}</strong>
                <p className="rescue-muted">
                  {kindNames(t)[partner.kind]} · {num(partner.km, 2)} km ·{" "}
                  {weight(partner.capacity)}
                  <br />
                  {partner.storage
                    .map((type) => storageNames(t)[type])
                    .join(", ")}{" "}
                  ·{" "}
                  {partner.open === partner.close
                    ? t("全天", "All day")
                    : partner.open + "–" + partner.close}
                </p>
                {!!partner.avoid.length && (
                  <p className="rescue-muted">
                    {t("避開", "Avoid")} ·{" "}
                    {partner.avoid.map((name) => local(name, t)).join(", ")}
                  </p>
                )}
                <div className="rescue-actions">
                  <button
                    className="link"
                    onClick={() => open({ type: "partner", partner })}
                  >
                    {t("編輯", "Edit")}
                  </button>
                  {!locked && (
                    <button
                      className="link"
                      onClick={() =>
                        commit(
                          {
                            ...data,
                            partners: data.partners.filter(
                              (p) => p.id !== partner.id,
                            ),
                          },
                          t("已移除夥伴。", "Partner removed."),
                        )
                      }
                    >
                      {t("移除", "Remove")}
                    </button>
                  )}
                  {locked && (
                    <span className="rescue-muted">
                      {t(
                        "已有交接紀錄，無法移除。",
                        "In use by a handover record.",
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>
      {dialog && (
        <Modal
          t={t}
          close={close}
          title={
            {
              list: t("新增餘食", "List food"),
              partner:
                dialog.type === "partner" && dialog.partner
                  ? t("編輯夥伴", "Edit partner")
                  : t("新增夥伴", "Add partner"),
              checks: t("更新食安確認", "Update safety checks"),
              collect: t("記錄取件", "Record collection"),
              note: t("備註與標籤", "Note and label"),
              discard: t("記錄丟棄", "Record discard"),
            }[dialog.type]
          }
        >
          {issue}
          {dialog.type === "list" && (
            <ListingForm
              t={t}
              data={data}
              add={(item) =>
                commit(
                  { ...data, surplus: [item, ...data.surplus] },
                  t("已登記餘食。", "Surplus listed."),
                )
              }
            />
          )}
          {dialog.type === "partner" && (
            <PartnerForm
              t={t}
              partner={dialog.partner}
              update={updatePartner}
            />
          )}
          {dialog.type === "checks" && (
            <form
              className="rescue-form"
              onSubmit={(e) => {
                e.preventDefault();
                replace(
                  dialog.item,
                  [
                    {
                      ...dialog.item,
                      checks: readChecks(new FormData(e.currentTarget)),
                    },
                  ],
                  t("已更新食安確認。", "Safety checks saved."),
                );
              }}
            >
              <Checks
                t={t}
                storage={dialog.item.storage}
                initial={dialog.item.checks}
              />
              <button className="primary">
                {t("儲存確認", "Save checks")}
              </button>
            </form>
          )}
          {dialog.type === "collect" && (
            <form
              className="rescue-form"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const people = String(form.get("people") ?? "").trim();
                const rows = collect(
                  dialog.item,
                  Date.now(),
                  Number(form.get("grams")),
                  people === "" ? null : Number(people),
                  crypto.randomUUID(),
                );
                if (!rows)
                  fail(
                    t(
                      "無法記錄取件。請檢查食用期限、食安確認及輸入的數字。",
                      "Cannot record collection. Check use-by, safety checks and amounts.",
                    ),
                  );
                else
                  replace(
                    dialog.item,
                    rows,
                    t("已記錄取件。", "Collection recorded."),
                  );
              }}
            >
              <p>
                {local(dialog.item.food, t)} ·{" "}
                {local(partnerFor(dialog.item)?.name ?? "", t)}
              </p>
              <label>
                {t("實際取件重量（克）", "Actual grams collected")}
                <input
                  required
                  name="grams"
                  type="number"
                  min={1}
                  max={dialog.item.grams}
                />
              </label>
              <label>
                {t(
                  "夥伴回報人數（選填）",
                  "People reported by partner (optional)",
                )}
                <input name="people" type="number" min={0} max={50000} />
              </label>
              <p className="rescue-muted">
                {t(
                  "部分取件後，剩下的重量會留成待媒合餘食，需重新確認食安。",
                  "After partial collection, the remainder stays open and requires fresh safety checks.",
                )}
              </p>
              <button className="primary">
                {t("確認取件", "Confirm collection")}
              </button>
            </form>
          )}
          {dialog.type === "discard" && (
            <div className="rescue-form">
              <p>
                {t(
                  "確認已丟棄這筆食物。",
                  "Confirm that this food was discarded.",
                )}{" "}
                {local(dialog.item.food, t)} · {weight(dialog.item.grams)}
              </p>
              <button
                className="primary"
                onClick={() =>
                  replace(
                    dialog.item,
                    [
                      {
                        ...dialog.item,
                        status: "discarded",
                        closed: new Date().toISOString(),
                      },
                    ],
                    t("已記錄丟棄。", "Discard recorded."),
                  )
                }
              >
                {t("確認丟棄", "Confirm discard")}
              </button>
            </div>
          )}
          {dialog.type === "note" && partnerFor(dialog.item) && (
            <Handover
              t={t}
              item={dialog.item}
              partner={partnerFor(dialog.item)!}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function CandidateDetails({ t, candidate }: { t: T; candidate: Candidate }) {
  return (
    <p className="rescue-muted rescue-score">
      {t("預計抵達", "Estimated arrival")} {stamp(candidate.eta)} ·{" "}
      {candidate.margin} {t("分鐘餘裕", "min to spare")}
      <br />
      {num(candidate.partner.km, 2)} km · {weight(candidate.available)}{" "}
      {t("可收取", "available")} · {weight(candidate.recent)}{" "}
      {t("近 7 天已收取", "collected in the last 7 days")}
      <br />
      {t("適合度", "Suitability")} {candidate.score}/100 · {t("時間", "Time")}{" "}
      {candidate.points.time} + {t("距離", "Distance")}{" "}
      {candidate.points.distance} + {t("容量", "Fit")} {candidate.points.fit} +{" "}
      {t("公平性", "Fairness")} {candidate.points.fairness}
    </p>
  );
}
