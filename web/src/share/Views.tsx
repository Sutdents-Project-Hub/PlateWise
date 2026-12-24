import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Surplus } from "../core";
import { local, learn, weight, type T, type View } from "../ui";
import { Food } from "../pictures";
import { parseTaipei, taipeiInput } from "../rescue-core";
import { allergenLabel, storageNames } from "../rescue/forms";
import {
  decodeOffer,
  encodeReply,
  checkReply,
  findReply,
  type Offer,
  type Reply,
} from "./links";
import "../rescue/rescue.css";

export function LinkActions({
  hash,
  message,
  t,
  preview = false,
}: {
  hash: string;
  message: string;
  t: T;
  preview?: boolean;
}) {
  const url = location.origin + location.pathname + hash;
  const full = message + "\n" + url;
  const [status, setStatus] = useState<"manual" | "copied" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(full);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  async function share() {
    try {
      await navigator.share({ text: full });
      setStatus(null);
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
      await copy();
    }
  }
  return (
    <div className="rescue-form">
      <div className="soft">
        <p className="whitespace-pre-line">{message}</p>
        <small>
          {t(
            "分享或複製時會附上連結。",
            "Sharing or copying adds the link here.",
          )}
        </small>
      </div>
      <div className="rescue-actions">
        <button className="primary" onClick={share}>
          {t("分享訊息", "Share message")}
        </button>
        <button className="secondary" onClick={copy}>
          {t("複製訊息", "Copy message")}
        </button>
      </div>
      {status === "copied" && (
        <p role="status">
          {t(
            "已複製訊息和連結，請貼到聊天室傳送。",
            "Message and link copied. Paste them into your chat.",
          )}
        </p>
      )}
      {status === "manual" && (
        <label>
          {t("請選取並複製訊息", "Select and copy the message")}
          <textarea
            rows={5}
            readOnly
            value={full}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      {preview && (
        <a
          className="link underline"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("預覽夥伴畫面", "Open partner view")}
        </a>
      )}
    </div>
  );
}

const stamp = (iso: string) => taipeiInput(Date.parse(iso)).replace("T", " ");
const mark = (simulated: boolean, t: T) =>
  simulated ? t("（模擬）", "(Simulated) ") : "";
const allergenText = (
  item: { allergens: string[]; declared: boolean },
  t: T,
) => {
  const names = item.allergens.map((a) => allergenLabel(a, t)).join(", ");
  if (!item.declared)
    return names + (names ? " · " : "") + t("未確認", "Unconfirmed");
  return names || t("無已知過敏原", "None identified");
};

export const offerMessage = (item: Surplus, simulated: boolean, t: T) =>
  mark(simulated, t) +
  t(
    `有沒動過的食物想請你們收：${local(item.food, t)} ${weight(item.grams)}（${storageNames(t)[item.storage]}）\n過敏原：${allergenText(item, t)}\n食用期限：${stamp(item.useBy)}（台灣時間）\n請點連結回覆能不能收：`,
    `Could you take this untouched food? ${local(item.food, t)}, ${weight(item.grams)} (${storageNames(t)[item.storage]})\nAllergens: ${allergenText(item, t)}\nUse by: ${stamp(item.useBy)} (Taiwan time)\nOpen the link to answer:`,
  );
const replyMessage = (offer: Offer, arrival: string | null, t: T) =>
  mark(offer.simulated, t) +
  local(offer.partnerName, t) +
  (arrival
    ? t(
        `可以收${local(offer.food, t)}，預計 ${arrival.replace("T", " ")} 到（台灣時間）。`,
        ` can collect ${local(offer.food, t)}, arriving ${arrival.replace("T", " ")} (Taiwan time).`,
      )
    : t(
        `這次不方便收${local(offer.food, t)}。`,
        ` cannot collect ${local(offer.food, t)} this time.`,
      )) +
  "\n" +
  t(
    "學校請複製整則訊息，到 PlateWise 的餘食媒合按「貼上夥伴回覆」：",
    "School: copy this whole message, then press Paste a reply under Rescue in PlateWise:",
  );
export function PartnerView({ hash }: { hash: string }) {
  const [offer] = useState(() => decodeOffer(hash));
  const [en, setEn] = useState(offer?.lang !== "zh");
  const t: T = (zh, english) => (en ? english : zh);
  const [now, setNow] = useState(Date.now);
  const [arrival, setArrival] = useState("");
  const [accept, setAccept] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  // The pressed button disappears, so move focus to what replaced it.
  const answer = useRef<HTMLDivElement>(null);
  const choice = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (reply) answer.current?.focus();
  }, [reply]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-Hant";
  }, [en]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const deadline = offer ? Date.parse(offer.useBy) : 0;
  const expired = deadline <= now;
  const stale = accept && (expired || parseTaipei(arrival) <= now);
  function respond(yes: boolean) {
    if (!offer) return;
    const result = encodeReply(
      offer,
      yes ? parseTaipei(arrival) : null,
      Date.now(),
    );
    setAccept(yes);
    setInvalid(!result);
    setReply(result);
  }
  return (
    <main className="shell max-w-lg [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between">
        <strong className="brand">
          <img src="/plate.svg" alt="" />
          PlateWise
        </strong>
        <button className="secondary" onClick={() => setEn(!en)}>
          {t("English", "繁中")}
        </button>
      </div>
      {!offer ? (
        <p className="card" role="alert">
          {t(
            "連結無效，請學校重新傳送。",
            "Invalid link. Ask the school to resend it.",
          )}
        </p>
      ) : (
        <section className="card grid gap-4">
          <div className="offer">
            {offer.simulated && (
              <span className="tag">{t("模擬資料", "Simulated data")}</span>
            )}
            <Food name={offer.food} />
            <p className="rescue-muted mt-2">
              {t("收取夥伴", "For")} · {local(offer.partnerName, t)}
            </p>
            <h1>{local(offer.food, t)}</h1>
            <strong>
              {weight(offer.grams)} · {storageNames(t)[offer.storage]}
            </strong>
          </div>
          <p>
            {t("過敏原", "Allergens")} · {allergenText(offer, t)}
          </p>
          <div className="rescue-suggestion">
            <p>{t("食用期限（台灣時間）", "Use by (Taiwan time)")}</p>
            <strong>{stamp(offer.useBy)}</strong>
            <p className="rescue-warning">
              {expired
                ? t(
                    "已過食用期限，無法再回覆可以收。",
                    "Use-by has passed. You can no longer accept.",
                  )
                : t(
                    `剩餘 ${Math.ceil((deadline - now) / 60000)} 分鐘`,
                    `${Math.ceil((deadline - now) / 60000)} min left`,
                  )}
            </p>
          </div>
          {reply && !stale ? (
            <div
              ref={answer}
              tabIndex={-1}
              className="rescue-form outline-none"
            >
              <strong>
                {accept ? (
                  <>
                    {t(
                      "可以收，預計抵達（台灣時間）",
                      "Can collect. Arrival (Taiwan time)",
                    )}{" "}
                    <span className="whitespace-nowrap">
                      {arrival.replace("T", " ")}
                    </span>
                  </>
                ) : (
                  t("不方便", "Cannot collect")
                )}
              </strong>
              <p>
                {t(
                  "請把回覆傳回學校，等校方確認後再出發。",
                  "Send this reply to the school. Wait for them to confirm before you set off.",
                )}
              </p>
              <LinkActions
                hash={reply}
                message={replyMessage(offer, accept ? arrival : null, t)}
                t={t}
              />
              <button
                className="link"
                onClick={() => {
                  flushSync(() => {
                    setReply(null);
                    setAccept(false);
                  });
                  choice.current?.focus();
                }}
              >
                {t("修改回覆", "Change reply")}
              </button>
            </div>
          ) : (
            <>
              <button
                ref={choice}
                className={accept ? "secondary" : "primary"}
                aria-pressed={accept}
                disabled={expired}
                onClick={() => {
                  setAccept(true);
                  // Suggest half an hour from now, or half the time left.
                  if (!arrival || parseTaipei(arrival) <= now)
                    setArrival(
                      taipeiInput(
                        now + Math.min(30 * 60000, (deadline - now) / 2),
                      ),
                    );
                }}
              >
                {t("可以收", "Can collect")}
              </button>
              {accept && !expired && (
                <div className="rescue-form">
                  <label>
                    {t("預計抵達（台灣時間）", "Arrival (Taiwan time)")}
                    <input
                      type="datetime-local"
                      min={taipeiInput(now + 60000)}
                      max={taipeiInput(deadline - 1)}
                      value={arrival}
                      onChange={(e) => {
                        setArrival(e.target.value);
                        setInvalid(false);
                        setReply(null);
                      }}
                    />
                  </label>
                  {(invalid || stale) && (
                    <p role="alert" className="error">
                      {t(
                        "請選現在之後、食用期限之前的時間。",
                        "Choose a time after now and before use-by.",
                      )}
                    </p>
                  )}
                  <button
                    className="primary w-full"
                    onClick={() => respond(true)}
                  >
                    {t("完成回覆", "Finish reply")}
                  </button>
                </div>
              )}
              <button className="secondary" onClick={() => respond(false)}>
                {t("不方便", "Cannot collect")}
              </button>
            </>
          )}
        </section>
      )}
    </main>
  );
}

export function PasteReply({
  t,
  receive,
}: {
  t: T;
  receive: (reply: Reply) => void;
}) {
  const [text, setText] = useState("");
  const reply = findReply(text);
  return (
    <div className="rescue-form">
      <label>
        {t("貼上夥伴傳來的整則訊息", "Paste the partner's whole message")}
        <textarea
          rows={5}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {text.trim() && (!reply || reply === "several") && (
        <p role="alert" className="error">
          {reply
            ? t(
                "這段文字裡有不只一則回覆，或其中一則不完整。請只貼上夥伴最新的一則。",
                "This text holds more than one reply, or part of one. Paste only the partner's latest message.",
              )
            : t(
                "這段文字裡沒有有效的回覆連結。",
                "This text has no valid reply link.",
              )}
        </p>
      )}
      <button
        className="primary"
        disabled={!reply || reply === "several"}
        onClick={() => reply && reply !== "several" && receive(reply)}
      >
        {t("查看回覆", "Read reply")}
      </button>
    </div>
  );
}

export function ReplyView({
  t,
  data,
  simulated,
  reply,
  now,
  confirm,
}: Pick<View, "t" | "data" | "simulated"> & {
  reply: Reply | null;
  now: number;
  confirm: () => void;
}) {
  if (!reply)
    return (
      <p role="alert">
        {t(
          "回覆連結無效，請夥伴重新傳送。",
          "Invalid reply link. Ask the partner to resend it.",
        )}
      </p>
    );
  const result = checkReply(data, simulated, reply, now);
  const item = data.surplus.find((row) => row.id === reply.id);
  const partner = data.partners.find((row) => row.id === reply.partnerId);
  const reasons = {
    mode: t(
      simulated
        ? "這是本機資料的回覆。請先從右上角切換到本機資料，再用「貼上夥伴回覆」貼上整則訊息。"
        : "這是示範資料的回覆。請先從右上角切換到示範資料，再用「貼上夥伴回覆」貼上整則訊息。",
      simulated
        ? "This reply belongs to Local data. Switch at the top right, then use Paste a reply with the whole message."
        : "This reply belongs to Demo data. Switch at the top right, then use Paste a reply with the whole message.",
    ),
    missing: t(
      "這裡沒有這筆餘食。如果是從聊天室點開的，請複製整則訊息，回到 PlateWise 按「貼上夥伴回覆」。",
      "This listing is not here. If a chat app opened this page, copy the whole message and use Paste a reply in PlateWise.",
    ),
    closed: t(
      "這筆餘食已預留或已結束。",
      "This listing is already reserved or closed.",
    ),
    changed: t(
      "這筆餘食和當時傳出的內容不同，請重新傳送。如果是從聊天室點開的，請改用「貼上夥伴回覆」。",
      "This listing differs from the one you sent, so send a new offer. If a chat app opened this page, use Paste a reply in PlateWise instead.",
    ),
    partner: t(
      "夥伴不存在，請改選其他夥伴。",
      "Partner no longer exists. Choose another partner.",
    ),
    expired: t(
      "已過食用期限，無法預留。",
      "Use-by has passed. Reservation unavailable.",
    ),
    declined: t("請改選其他夥伴。", "Choose another partner."),
    arrival: t(
      "抵達時間已過或不在可收取時段，請重新聯絡。",
      "Arrival is past or outside the pickup window. Contact the partner again.",
    ),
    manual: t(
      "請關閉回覆，在其他夥伴中選擇「人工核對後預留」。",
      "Close this reply and select Review allergens manually under Other partners and reasons.",
    ),
    blocked: t(
      "目前不符合媒合條件，請查看夥伴與原因。",
      "Match conditions failed. Check Other partners and reasons.",
    ),
  };
  return (
    <div className="rescue-form [overflow-wrap:anywhere]">
      {result !== "mode" && (
        <p>
          {item && local(item.food, t)} · {partner && local(partner.name, t)}
        </p>
      )}
      <strong>
        {reply.accept
          ? t("可以收", "Can collect")
          : t("不方便", "Cannot collect")}
      </strong>
      {reply.accept && (
        <p>
          {t("預計抵達（台灣時間）", "Arrival (Taiwan time)")}{" "}
          {stamp(reply.arrival)}
        </p>
      )}
      <p className="rescue-warning">
        {t(
          "回覆連結未驗證身分，請確認這是夥伴本人傳來的。",
          "This link is unauthenticated. Check that the partner sent it.",
        )}
      </p>
      {typeof result === "string" ? (
        <p role="status">{reasons[result]}</p>
      ) : (
        <button className="primary" onClick={confirm}>
          {t("確認預留", "Confirm reservation")}
        </button>
      )}
    </div>
  );
}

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
