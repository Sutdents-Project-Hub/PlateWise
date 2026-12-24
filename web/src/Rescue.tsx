import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ClipboardPaste,
  Flame,
  HandHeart,
  MapPin,
  Package,
  Plus,
  Refrigerator,
  ShieldCheck,
  Snowflake,
  Store,
  Trash2,
  TriangleAlert,
  Truck,
  UsersRound,
} from "lucide-react";
import type { Partner, Space, Surplus } from "./core";
import {
  avoidUnconfirmed,
  collect,
  compatible,
  correctCollection,
  remainingCapacity,
  reserveListing,
  splitId,
  taipeiDay,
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
  allergenLabel,
  Checks,
  ListingForm,
  PartnerForm,
  kindNames,
  readChecks,
  storageNames,
} from "./rescue/forms";
import {
  kg,
  local,
  Modal,
  niceDate,
  num,
  weight,
  type T,
  type View,
} from "./ui";
import { Food, Scene } from "./pictures";
import "./rescue/rescue.css";

import {
  LinkActions,
  offerMessage,
  PasteReply,
  ReplyView,
} from "./share/Views";
import {
  checkReply,
  decodeReply,
  encodeOffer,
  type Reply,
} from "./share/links";

type Dialog =
  | { type: "ask"; hash: string; partner: Partner; item: Surplus }
  | { type: "paste" }
  | { type: "reply"; reply: Reply | null }
  | { type: "list" }
  | { type: "partner"; partner?: Partner }
  | {
      type:
        | "checks"
        | "collect"
        | "discard"
        | "note"
        | "edit"
        | "remove"
        | "correct";
      item: Surplus;
    }
  | { type: "manual"; item: Surplus; partner: Partner };
const storageIcons = {
  hot: Flame,
  chilled: Refrigerator,
  frozen: Snowflake,
  ambient: Package,
};
const stamp = (time: string | number) =>
  taipeiInput(typeof time === "string" ? Date.parse(time) : time).replace(
    "T",
    " ",
  );
/** Taiwan time. Says so on a device set to another time zone. */
const when = (time: string | number, now: number, t: T) => {
  const [date, clock] = stamp(time).split(" ");
  if (new Date(now).getTimezoneOffset() !== -480)
    return `${niceDate(date, t)} ${clock}${t("（台灣時間）", " (Taiwan time)")}`;
  return `${date === taipeiDay(now) ? t("今天", "Today") : niceDate(date, t)} ${clock}`;
};
const allergens = (item: Surplus, t: T) =>
  item.allergens.map((name) => allergenLabel(name, t)).join(", ") ||
  (item.declared
    ? t("無已知過敏原", "None identified")
    : t("未確認", "Unconfirmed"));
const avoidList = (partner: Partner, t: T) =>
  partner.avoid.map((name) => allergenLabel(name, t)).join(", ") ||
  (partner.declared
    ? t("無", "None")
    : t("未確認，請編輯夥伴", "Unconfirmed. Edit this partner"));
const statusNames = (t: T) => ({
  open: t("待媒合", "Open"),
  reserved: t("已預留", "Reserved"),
  collected: t("已取件", "Collected"),
  discarded: t("已丟棄", "Discarded"),
});
const reasonName = (reason: string, t: T) =>
  ({
    declared: t("過敏原清單未確認", "Allergen list unconfirmed"),
    manual: t(
      "其他或舊過敏原文字，須人工核對",
      "Manual review needed for other or older allergen entries",
    ),
    window: t("食用期限超過保存上限", "Use-by exceeds the storage limit"),
    "source-date": t(
      "製作時間與午餐來源不符",
      "Preparation date does not match the lunch source",
    ),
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

export function Rescue({
  t,
  data,
  save,
  simulated,
  prepareOffer,
}: View & { prepareOffer: () => boolean }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [now, setNow] = useState(Date.now);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // The button that opened the dialog, then its card, then the list heading.
  const pressed = useRef<HTMLElement | null>(null);
  const opener = useRef<(HTMLElement | null)[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (dialog || !opener.current.length) return;
    [...opener.current, heading.current]
      .find((element) => element?.isConnected)
      ?.focus();
    opener.current = [];
  }, [dialog]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    function receive() {
      if (!location.hash.startsWith("#reply=")) return;
      const reply = decodeReply(location.hash);
      // Consume the link before Modal pushes its own history entry.
      history.replaceState(null, "", "#rescue");
      setError("");
      setNotice("");
      setNow(Date.now());
      setDialog({ type: "reply", reply });
    }
    receive();
    window.addEventListener("hashchange", receive);
    return () => window.removeEventListener("hashchange", receive);
  }, []);
  const plan = useMemo(() => matching(data, now), [data, now]);
  const totals = impact(data.surplus);
  const room = (partner: Partner) =>
    Math.max(0, remainingCapacity(data.surplus, partner, now));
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
    opener.current = [pressed.current, pressed.current?.closest("article")].map(
      (element) => element ?? null,
    );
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
    // Without a dialog the pressed button may vanish, so stay on its card.
    const card = pressed.current?.closest("article");
    if (!dialog)
      requestAnimationFrame(() => {
        if (!pressed.current?.isConnected)
          (card?.isConnected ? card : heading.current)?.focus();
      });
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
  function reserve(item: Surplus, partner: Partner, reviewed = false) {
    const next = reserveListing(data, item, partner, Date.now(), reviewed);
    if (!next) {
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
      [next],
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
    if (conflicts || remainingCapacity(data.surplus, partner, Date.now()) < 0) {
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

  const isActive = (item: Surplus) =>
    item.status === "open" || item.status === "reserved";
  const active = data.surplus.filter(isActive);
  const finished = data.surplus.filter((item) => !isActive(item));
  function ask(
    item: Surplus,
    partner: Partner,
    className: "primary" | "secondary",
  ) {
    return (
      <button
        className={className}
        onClick={() => {
          const hash = encodeOffer(
            item,
            partner,
            simulated,
            t("zh", "en") === "zh" ? "zh" : "en",
          );
          if (!hash || !prepareOffer())
            return fail(
              t(
                "無法建立連結，請檢查資料或重新整理。",
                "Cannot create link. Check the listing or reload.",
              ),
            );
          open({ type: "ask", hash, item, partner });
        }}
      >
        {t("傳給夥伴詢問", "Ask this partner")}
      </button>
    );
  }
  function listing(item: Surplus) {
    const partner = partnerFor(item);
    const Keep = storageIcons[item.storage];
    const decision = plan.decisions.get(item.id);
    const suggested = plan.assignment.get(item.id);
    const active = isActive(item);
    const problems = active ? safetyIssues(item, now) : [];
    const timeLeft = Date.parse(item.useBy) - now;
    const expired = problems.includes("expired");
    type Choice =
      "collect" | "note" | "checks" | "edit" | "undo" | "discard" | "remove";
    const choices: Choice[] =
      item.status === "reserved"
        ? [
            ...(partner && !problems.length
              ? (["collect", "note"] as const)
              : []),
            "undo",
            "discard",
          ]
        : [
            ...(expired ? [] : (["checks"] as const)),
            "edit",
            "discard",
            "remove",
          ];
    // Show only what moves this item forward. The rest sits under More actions.
    const main: Choice[] = expired
      ? ["discard"]
      : item.status === "reserved"
        ? problems.length
          ? ["undo"]
          : choices.filter((c) => c === "collect" || c === "note")
        : problems.length
          ? problems.every((x) => x === "checks")
            ? ["checks"]
            : ["edit"]
          : [];
    const names: Record<Choice, string> = {
      collect: t("記錄取件", "Record collection"),
      note: t("備註與標籤", "Note and label"),
      checks: t("更新食安確認", "Update safety checks"),
      edit: t("編輯登記", "Edit listing"),
      undo: t("取消預留", "Undo reservation"),
      discard: t("記錄丟棄", "Record discard"),
      remove: t("登記錯誤，移除", "Remove mistaken listing"),
    };
    const action = (choice: Choice) => (
      <button
        key={choice}
        className={choice === main[0] ? "primary" : "secondary"}
        onClick={() =>
          choice === "undo"
            ? replace(
                item,
                [{ ...item, status: "open", partner: null }],
                t("已取消預留。", "Reservation undone."),
              )
            : open({ type: choice, item })
        }
      >
        {names[choice]}
      </button>
    );
    return (
      <article key={item.id} tabIndex={-1} className="card rescue-item">
        <div className="rescue-item-head">
          <Food name={item.food} />
          <div className="grow">
            <h3>{local(item.food, t)}</h3>
            <p className="rescue-facts">
              <b>{weight(item.collected ?? item.grams)}</b>
              <span>
                <Keep aria-hidden="true" />
                {storageNames(t)[item.storage]}
              </span>
            </p>
          </div>
          <span className={"tag status " + item.status}>
            {statusNames(t)[item.status]}
          </span>
        </div>
        <p className="rescue-facts">
          <span>
            {t("食用期限", "Use by")} <b>{when(item.useBy, now, t)}</b>
          </span>
          <span className={item.allergens.length ? "tag allergy" : ""}>
            {item.allergens.length > 0 && <TriangleAlert aria-hidden="true" />}
            {t("過敏原", "Allergens")} · {allergens(item, t)}
          </span>
        </p>
        {partner && <p className="rescue-muted">{local(partner.name, t)}</p>}
        {active && problems.length > 0 && (
          <p className="error">
            {problems.map((reason) => reasonName(reason, t)).join(" · ")}
          </p>
        )}
        {active && timeLeft > 0 && timeLeft <= shortMinutes * 60_000 && (
          <p className="rescue-warning">
            {t("食用期限將至。", "Less than 30 minutes until use-by.")}
          </p>
        )}
        {item.status === "open" && (
          <>
            {suggested && (
              <div className="rescue-suggestion">
                <div className="rescue-partner-head">
                  <span className="avatar" aria-hidden="true">
                    <Store />
                  </span>
                  <div>
                    <small>{t("建議夥伴", "Suggested partner")}</small>
                    <strong>{local(suggested.partner.name, t)}</strong>
                  </div>
                </div>
                <Trip t={t} now={now} useBy={item.useBy} trip={suggested} />
                <CandidateDetails t={t} candidate={suggested} />
                <div className="rescue-actions">
                  {ask(item, suggested.partner, "primary")}
                  <button
                    className="secondary"
                    onClick={() => reserve(item, suggested.partner)}
                  >
                    {t("手動預留", "Reserve manually")}
                  </button>
                </div>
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
                    {t("查看其他夥伴及原因", "Other partners and reasons")}
                  </summary>
                  {decision.choices
                    .filter((c) => c !== suggested)
                    .map((choice) => (
                      <div className="rescue-option" key={choice.partner.id}>
                        <strong>{local(choice.partner.name, t)}</strong>
                        <Trip
                          t={t}
                          now={now}
                          useBy={item.useBy}
                          trip={choice}
                        />
                        <CandidateDetails t={t} candidate={choice} />
                        <div className="rescue-actions">
                          {ask(item, choice.partner, "secondary")}
                          <button
                            className="link"
                            onClick={() => reserve(item, choice.partner)}
                          >
                            {t("手動預留", "Reserve manually")}
                          </button>
                        </div>
                      </div>
                    ))}
                  {decision.rejected.map(({ partner, reasons, allergens }) => (
                    <div className="rescue-option" key={partner.id}>
                      <strong>{local(partner.name, t)}</strong>
                      <p className="rescue-muted">
                        {reasons
                          .map((reason) =>
                            reason === "manual" && avoidUnconfirmed(partner)
                              ? t(
                                  "夥伴的避開清單未確認，須人工核對",
                                  "Partner's avoid list is unconfirmed. Manual review needed",
                                )
                              : reasonName(reason, t),
                          )
                          .join(" · ")}
                        {allergens.length > 0 &&
                          " (" +
                            allergens
                              .map((term) => allergenLabel(term, t))
                              .join(", ") +
                            ")"}
                      </p>
                      {reasons.length === 1 && reasons[0] === "manual" && (
                        <button
                          className="secondary"
                          onClick={() =>
                            open({ type: "manual", item, partner })
                          }
                        >
                          {t("人工核對後預留", "Review allergens manually")}
                        </button>
                      )}
                    </div>
                  ))}
                </details>
              )}
          </>
        )}
        {active && (
          <>
            {main.length > 0 && (
              <div className="rescue-actions">{main.map(action)}</div>
            )}
            <details className="rescue-more">
              <summary>{t("更多動作", "More actions")}</summary>
              <div className="rescue-actions rescue-item-actions">
                {choices.filter((c) => !main.includes(c)).map(action)}
              </div>
            </details>
          </>
        )}
        {item.status === "collected" &&
          item.closed &&
          taipeiDay(Date.parse(item.closed)) === taipeiDay(now) && (
            <button
              className="secondary justify-self-start"
              onClick={() => open({ type: "correct", item })}
            >
              {t("更正取件重量", "Correct collected weight")}
            </button>
          )}
      </article>
    );
  }

  return (
    <div
      className="rescue"
      onClickCapture={(e) => {
        // Safari does not focus a clicked button, so remember it here.
        const button = (e.target as Element).closest("button");
        if (e.currentTarget.contains(button)) pressed.current = button;
      }}
    >
      <section className="card rescue-intro">
        <dl className="rescue-metrics">
          <div>
            <HandHeart aria-hidden="true" />
            <dt>{t("已取件", "Collected")}</dt>
            <dd>{kg(totals.collected)}</dd>
          </div>
          <div>
            <UsersRound aria-hidden="true" />
            <dt>{t("回報人數", "People reported")}</dt>
            <dd>{num(totals.people)}</dd>
          </div>
          <div>
            <Trash2 aria-hidden="true" />
            <dt>{t("已丟棄", "Discarded")}</dt>
            <dd>{kg(totals.discarded)}</dd>
          </div>
        </dl>
        <button className="primary" onClick={() => open({ type: "list" })}>
          <Plus size={16} />
          {t("新增餘食", "List food")}
        </button>
        <p className="rescue-rule">
          <ShieldCheck aria-hidden="true" />
          {t(
            "只登記沒有上桌、經人員確認的食物，並先確認當地學校規定允許。",
            "List only food that was never served and was checked by staff. Confirm your local school rules allow it first.",
          )}
        </p>
      </section>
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
            <h2 ref={heading} tabIndex={-1}>
              {t("餘食清單", "Surplus list")}
            </h2>
            <p className="rescue-muted">
              {t(
                "請自行聯絡夥伴，系統不會傳送任何資料。",
                "Contact partners yourself. Nothing is sent for you.",
              )}
            </p>
            <button
              className="secondary mt-2"
              onClick={() => open({ type: "paste" })}
            >
              <ClipboardPaste aria-hidden="true" />
              {t("貼上夥伴回覆", "Paste a reply")}
            </button>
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
            <div className="card blank">
              <span className="sceneTile">
                <Scene name="share" />
              </span>
              <p>
                {t(
                  "尚無餘食。可從午餐紀錄選菜或手動登記。",
                  "No surplus yet. Select a dish from the lunch log or list it manually.",
                )}
              </p>
            </div>
          )}
          {active.map(listing)}
          {finished.length > 0 && (
            <details className="card rescue-more rescue-finished">
              <summary>
                {t("已完成", "Finished")} · {finished.length}
              </summary>
              <div className="rescue-list">{finished.map(listing)}</div>
            </details>
          )}
        </section>
        <section className="card rescue-partners">
          <h2>{t("收取夥伴", "Receiving partners")}</h2>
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
              <details className="rescue-partner" key={partner.id}>
                <summary>
                  <span className="avatar" aria-hidden="true">
                    <Store />
                  </span>
                  <strong>{local(partner.name, t)}</strong>
                  <span className="rescue-muted">
                    <i className="meter" aria-hidden="true">
                      <i
                        style={{
                          width: (100 * room(partner)) / partner.capacity + "%",
                        }}
                      />
                    </i>
                    {t("今日可收", "Can take today")} {weight(room(partner))}
                    {avoidUnconfirmed(partner) &&
                      " · " + t("避開清單未確認", "Avoid list unconfirmed")}
                  </span>
                </summary>
                <p className="rescue-muted">
                  {kindNames(t)[partner.kind]} · {num(partner.km, 2)} km ·{" "}
                  {weight(partner.capacity)} {t("／日", "per day")}
                  <br />
                  {partner.storage
                    .map((type) => storageNames(t)[type])
                    .join(", ")}{" "}
                  ·{" "}
                  {partner.open === partner.close
                    ? t("全天", "All day")
                    : partner.open + "–" + partner.close}
                </p>
                <p
                  className={
                    avoidUnconfirmed(partner)
                      ? "rescue-warning"
                      : "rescue-muted"
                  }
                >
                  {t("避開", "Avoid")} · {avoidList(partner, t)}
                </p>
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
              </details>
            );
          })}
        </section>
      </div>
      <details className="card rescue-more">
        <summary>{t("配對方式與規則", "How matching works")}</summary>
        <div className="rescue-list rescue-muted">
          <p>
            {t(
              `先讓最多重量有去處，再比適合度（時間、距離、容量、公平）。行車以 ${travelKph} 公里／小時估算，另加 ${bufferMinutes} 分鐘緩衝。時刻為台灣時間。`,
              `Plans place the most weight first, then compare suitability: time, distance, fit and fairness. Travel is estimated at ${travelKph} km/h plus a ${bufferMinutes} min buffer. Times are in Taiwan time.`,
            )}
          </p>
          <p>
            {t(
              "每日容量扣除今天已取件的重量與所有未完成的預留。",
              "Daily capacity is reduced by today’s collections and all open reservations.",
            )}
          </p>
          <p>
            {t(
              "回報人數可能重複。取件不代表已食用。",
              "Reported people may be counted twice. Collected does not mean eaten.",
            )}
          </p>
          <p>
            {t(
              "紀錄只在這部裝置。請勿輸入受助者個資，聯絡方式用學校既有名冊。",
              "Records stay on this device. Leave out personal details of people receiving food and use your school’s own contact list.",
            )}
          </p>
          {data.partners.some((p) => p.id.startsWith("rescue-")) && (
            <p>
              {t(
                "示範夥伴與交接都是虛構的。",
                "Demo partners and handovers are fictional.",
              )}
            </p>
          )}
        </div>
      </details>
      {dialog && (
        <Modal
          t={t}
          close={close}
          title={
            {
              ask: t("傳給夥伴詢問", "Ask this partner"),
              paste: t("貼上夥伴回覆", "Paste a reply"),
              reply: t("夥伴回覆", "Partner reply"),
              list: t("新增餘食", "List food"),
              partner:
                dialog.type === "partner" && dialog.partner
                  ? t("編輯夥伴", "Edit partner")
                  : t("新增夥伴", "Add partner"),
              checks: t("更新食安確認", "Update safety checks"),
              collect: t("記錄取件", "Record collection"),
              edit: t("編輯登記", "Edit listing"),
              remove: t("登記錯誤，移除", "Remove mistaken listing"),
              correct: t("更正取件重量", "Correct collected weight"),
              manual: t("人工核對過敏原", "Manual allergen review"),
              note: t("備註與標籤", "Note and label"),
              discard: t("記錄丟棄", "Record discard"),
            }[dialog.type]
          }
        >
          {issue}
          {dialog.type === "ask" && (
            <div className="rescue-form [overflow-wrap:anywhere]">
              <strong>
                {local(dialog.item.food, t)} · {local(dialog.partner.name, t)}
              </strong>
              <p>
                {t(
                  "用學校平常的聯絡方式，自己把這則訊息傳給夥伴。拿到連結的人都看得到內容。",
                  "Send this to the partner yourself, the way you normally contact them. Anyone with the link can read it.",
                )}
              </p>
              <LinkActions
                hash={dialog.hash}
                message={offerMessage(dialog.item, simulated, t)}
                t={t}
                preview
              />
              <p>
                {t(
                  "夥伴會傳回一則訊息。複製整則後，按這裡貼上。",
                  "The partner sends a message back. Copy all of it, then paste it here.",
                )}
              </p>
              <button
                className="secondary"
                onClick={() => setDialog({ type: "paste" })}
              >
                {t("貼上夥伴回覆", "Paste a reply")}
              </button>
            </div>
          )}
          {dialog.type === "paste" && (
            <PasteReply
              t={t}
              receive={(reply) => {
                setNow(Date.now());
                setDialog({ type: "reply", reply });
              }}
            />
          )}
          {dialog.type === "reply" && (
            <ReplyView
              t={t}
              now={now}
              data={data}
              simulated={simulated}
              reply={dialog.reply}
              confirm={() => {
                if (!dialog.reply) return;
                const current = Date.now();
                const result = checkReply(
                  data,
                  simulated,
                  dialog.reply,
                  current,
                );
                if (typeof result === "string") return setNow(current);
                replace(
                  result,
                  [result],
                  dialog.reply.accept
                    ? t(
                        `已預留，夥伴預計 ${stamp(dialog.reply.arrival)} 到。請告訴夥伴已確認。`,
                        `Reserved. The partner expects to arrive ${stamp(dialog.reply.arrival)}. Tell them it is confirmed.`,
                      )
                    : "",
                );
              }}
            />
          )}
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
          {dialog.type === "edit" && (
            <ListingForm
              t={t}
              data={data}
              previous={dialog.item}
              add={(item) =>
                replace(
                  dialog.item,
                  [item],
                  t("已更正登記。", "Listing updated."),
                )
              }
            />
          )}
          {dialog.type === "remove" && (
            <div className="rescue-form">
              <p>
                {t(
                  "移除誤登的項目並釋出午餐來源的重量。",
                  "Remove this mistaken entry and release its allocated lunch weight.",
                )}{" "}
                {local(dialog.item.food, t)} · {weight(dialog.item.grams)}
              </p>
              <button
                className="primary"
                onClick={() =>
                  replace(
                    dialog.item,
                    [],
                    t("已移除誤登項目。", "Mistaken listing removed."),
                  )
                }
              >
                {t("確認移除", "Confirm removal")}
              </button>
            </div>
          )}
          {dialog.type === "correct" && (
            <form
              className="rescue-form"
              onSubmit={(e) => {
                e.preventDefault();
                const grams = Number(
                  new FormData(e.currentTarget).get("grams"),
                );
                const rows = correctCollection(
                  data,
                  dialog.item,
                  Date.now(),
                  grams,
                );
                if (rows)
                  commit(
                    { ...data, surplus: rows },
                    grams < dialog.item.grams
                      ? t(
                          "已更正取件重量。差額已放回待媒合，請重新確認食安。",
                          "Collected weight corrected. The difference is open again and needs new safety checks.",
                        )
                      : t("已更正取件重量。", "Collected weight corrected."),
                  );
                else
                  fail(
                    t(
                      "請確認仍為取件當日，且重量沒有超過此批餘量或夥伴的每日容量。",
                      "Check the collection date, the weight still available from this batch, and the partner's daily capacity.",
                    ),
                  );
              }}
            >
              <label>
                {t("實際取件重量（公克）", "Actual grams collected")}
                <input
                  required
                  name="grams"
                  type="number"
                  min={1}
                  defaultValue={dialog.item.collected ?? undefined}
                />
              </label>
              <p className="rescue-muted">
                {t(
                  "改少時，差額會放回待媒合，並需重新確認食安。",
                  "If you lower it, the difference opens again and needs new safety checks.",
                )}
              </p>
              <button className="primary">
                {t("儲存更正", "Save correction")}
              </button>
            </form>
          )}
          {dialog.type === "manual" && (
            <form
              className="rescue-form"
              onSubmit={(e) => {
                e.preventDefault();
                reserve(
                  dialog.item,
                  dialog.partner,
                  new FormData(e.currentTarget).has("reviewed"),
                );
              }}
            >
              <p>
                {local(dialog.item.food, t)} · {allergens(dialog.item, t)}
              </p>
              <p>
                {local(dialog.partner.name, t)} · {t("避開", "Avoid")} ·{" "}
                {avoidList(dialog.partner, t)}
              </p>
              <ManualConfirmation t={t} />
              <button className="primary">
                {t("確認並預留", "Confirm and reserve")}
              </button>
            </form>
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
                const linkedId = splitId(dialog.item.id);
                const rows = collect(
                  data,
                  dialog.item,
                  Date.now(),
                  Number(form.get("grams")),
                  people === "" ? null : Number(people),
                  linkedId && !data.surplus.some((row) => row.id === linkedId)
                    ? linkedId
                    : crypto.randomUUID(),
                  form.has("reviewed"),
                );
                if (!rows)
                  fail(
                    t(
                      "無法記錄取件。請檢查食用期限、食安確認、過敏原與夥伴容量。",
                      "Cannot record collection. Check use-by, safety checks, allergens, and partner capacity.",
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
                {t("實際取件重量（公克）", "Actual grams collected")}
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
              {(() => {
                const partner = partnerFor(dialog.item);
                return partner && compatible(dialog.item, partner).manual ? (
                  <ManualConfirmation t={t} />
                ) : null;
              })()}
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

function ManualConfirmation({ t }: { t: T }) {
  return (
    <label className="choice">
      <input name="reviewed" type="checkbox" required />
      <span>
        {t(
          "已與收取夥伴逐項核對食材、過敏原與交叉接觸，夥伴確認可以收取。",
          "I reviewed ingredients, allergens, and cross-contact directly with the partner, and they confirmed they can accept the food.",
        )}
      </span>
    </label>
  );
}

/** Time from now to use-by, with the arrival marked on the way. */
function Trip({
  t,
  now,
  useBy,
  trip,
}: {
  t: T;
  now: number;
  useBy: string;
  trip: Candidate;
}) {
  const end = Date.parse(useBy);
  const part = Math.min(1, Math.max(0, (trip.eta - now) / (end - now)));
  // The clock alone would mislead once a trip runs past midnight.
  const clock = (time: number) => {
    const [date, hour] = stamp(time).split(" ");
    return date === taipeiDay(now)
      ? hour
      : `${niceDate(date, t, false)} ${hour}`;
  };
  return (
    <div className="trip">
      <div aria-hidden="true">
        <i style={{ width: 100 * part + "%" }} />
        <b style={{ left: 100 * part + "%" }}>
          <Truck />
        </b>
      </div>
      <p>
        <span>
          <small>{t("現在", "Now")}</small> {clock(now)}
        </span>
        <span>
          <small>{t("預計抵達", "Arrives")}</small> {clock(trip.eta)}
        </span>
        <span>
          <small>{t("食用期限", "Use by")}</small> {clock(end)}
        </span>
      </p>
    </div>
  );
}

function CandidateDetails({ t, candidate }: { t: T; candidate: Candidate }) {
  return (
    <div className="rescue-muted rescue-score">
      <p className="rescue-facts">
        <b>
          {candidate.margin} {t("分鐘餘裕", "min to spare")}
        </b>
        <span>
          <MapPin aria-hidden="true" />
          {num(candidate.partner.km, 2)} km
        </span>
      </p>
      <details className="rescue-more">
        <summary>
          {t("適合度", "Suitability")} {candidate.score}/100
        </summary>
        <p>
          {t("時間", "Time")} {candidate.points.time} + {t("距離", "Distance")}{" "}
          {candidate.points.distance} + {t("容量", "Fit")}{" "}
          {candidate.points.fit} + {t("公平性", "Fairness")}{" "}
          {candidate.points.fairness}
          <br />
          {weight(candidate.available)} {t("可收取", "available")} ·{" "}
          {weight(candidate.recent)}{" "}
          {t("近 7 天已收取", "collected in the last 7 days")}
        </p>
      </details>
    </div>
  );
}
