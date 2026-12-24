import { useEffect, useState } from "react";
import { local, learn, num, type T, type View } from "../ui";
import { parseTaipei, taipeiInput } from "../rescue-core";
import { allergenLabel, storageNames } from "../rescue/forms";
import { decodeOffer, encodeReply, checkReply, type Reply } from "./links";
import "../rescue/rescue.css";

export function LinkActions({
  hash,
  t,
  preview = false,
}: {
  hash: string;
  t: T;
  preview?: boolean;
}) {
  const url = location.origin + location.pathname + hash;
  const [status, setStatus] = useState<"manual" | "copied" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  async function share() {
    try {
      await navigator.share({ url });
      setStatus(null);
    } catch {
      await copy();
    }
  }
  return (
    <div className="rescue-form">
      <div className="rescue-actions">
        <button className="primary" onClick={share}>
          {t("分享連結", "Share link")}
        </button>
        <button className="secondary" onClick={copy}>
          {t("複製連結", "Copy link")}
        </button>
      </div>
      {status === "copied" && (
        <p role="status">
          {t(
            "已複製，請貼到訊息中傳送。",
            "Copied. Paste the link into your message.",
          )}
        </p>
      )}
      {status === "manual" && (
        <label>
          {t("請選取並複製連結", "Select and copy the link")}
          <textarea
            rows={3}
            readOnly
            value={url}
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
export function PartnerView({ hash }: { hash: string }) {
  const [offer] = useState(() => decodeOffer(hash));
  const [en, setEn] = useState(offer?.lang !== "zh");
  const t: T = (zh, english) => (en ? english : zh);
  const [now, setNow] = useState(Date.now);
  const [arrival, setArrival] = useState("");
  const [accept, setAccept] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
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
          <img src="/leaf.svg" alt="" />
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
          <div>
            {offer.simulated && (
              <span className="tag">{t("模擬資料", "Simulated data")}</span>
            )}
            <p className="rescue-muted mt-2">
              {t("收取夥伴", "For")} · {local(offer.partnerName, t)}
            </p>
            <h1>{local(offer.food, t)}</h1>
            <strong>
              {num(offer.grams)} g · {storageNames(t)[offer.storage]}
            </strong>
          </div>
          <p>
            {t("過敏原", "Allergens")} ·{" "}
            {offer.allergens.map((a) => allergenLabel(a, t)).join(", ") ||
              (offer.declared ? t("無已知過敏原", "None identified") : "")}{" "}
            {!offer.declared && t("未確認", "Unconfirmed")}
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
            <div className="rescue-form">
              <strong>
                {accept
                  ? t(
                      "可以收，預計抵達（台灣時間）",
                      "Can collect. Arrival (Taiwan time)",
                    ) +
                    " " +
                    arrival.replace("T", " ")
                  : t("不方便", "Cannot collect")}
              </strong>
              <p>
                {t(
                  "請將回覆連結傳回學校，等候校方確認。",
                  "Send this reply link back to the school and wait for confirmation.",
                )}
              </p>
              <LinkActions hash={reply} t={t} />
              <button
                className="link"
                onClick={() => {
                  setReply(null);
                  setAccept(false);
                }}
              >
                {t("修改回覆", "Change reply")}
              </button>
            </div>
          ) : (
            <>
              <button
                className="primary"
                disabled={expired}
                onClick={() => setAccept(true)}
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
                  <button className="primary" onClick={() => respond(true)}>
                    {t("產生回覆連結", "Create reply link")}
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
      "示範與本機模式不符，請切換至原模式再開啟。",
      "Demo and local modes differ. Reopen in the original mode.",
    ),
    missing: t(
      "找不到這筆餘食，請用原裝置開啟。",
      "Listing not found. Use the original device.",
    ),
    closed: t(
      "這筆餘食已預留或已結束。",
      "This listing is already reserved or closed.",
    ),
    changed: t(
      "餘食內容已變更，請重新傳送。",
      "Listing changed. Send a new offer.",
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
