import { useState, type FormEvent } from "react";
import {
  key,
  storages,
  type Partner,
  type Space,
  type Storage,
  type Surplus,
} from "../core";
import {
  checkNames,
  listingBudget,
  parseTaipei,
  safetySource,
} from "../rescue-core";
import { local, weight, type T } from "../ui";

export const storageNames = (t: T) => ({
  hot: t("熱藏", "Hot"),
  chilled: t("冷藏", "Chilled"),
  frozen: t("冷凍", "Frozen"),
  ambient: t("常溫", "Ambient"),
});

const kinds = ["foodbank", "shelter", "community", "school"] as const;
export const kindNames = (t: T) => ({
  foodbank: t("食物銀行", "Food bank"),
  shelter: t("收容機構", "Shelter"),
  community: t("社區據點", "Community"),
  school: t("學校", "School"),
});

const unconfirmed = {
  unserved: false,
  temperature: false,
  covered: false,
  labelled: false,
};
const read = (form: FormData, field: string) =>
  String(form.get(field) ?? "").trim();
const terms = (input: string) => [
  ...new Map(
    input
      .split(/[,，、]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => [key(s), s]),
  ).values(),
];
const validTerms = (values: string[]) =>
  values.length <= 20 && values.every((v) => v.length <= 60);

export function Checks({
  t,
  storage,
  initial,
}: {
  t: T;
  storage: Storage;
  initial: Surplus["checks"];
}) {
  const temperature = {
    hot: t(
      "熱藏期間及運送安排可維持高於 60°C。",
      "Verified hot holding above 60°C and arranged transport that maintains it.",
    ),
    chilled: t(
      "已迅速冷藏，保存及運送安排可維持低於 5°C。",
      "Verified prompt chilling below 5°C and arranged transport that maintains it.",
    ),
    frozen: t(
      "全程維持冷凍，且已安排冷凍運送。",
      "Verified it stayed frozen and arranged frozen transport.",
    ),
    ambient: t(
      "已確認其可安全常溫保存，且會依規定運送。",
      "Verified it is shelf-stable and will be transported as required.",
    ),
  };
  const labels = {
    unserved: t(
      "全程未供應，且未接觸餐盤。",
      "Verified it was never served or in contact with plates.",
    ),
    temperature: temperature[storage],
    covered: t(
      "已裝入乾淨、有蓋的食品容器。",
      "Packed in clean, covered food containers.",
    ),
    labelled: t(
      "已確認食材與過敏原（含交叉接觸），並標示保存方式與食用期限。",
      "Verified ingredients and allergens, including cross-contact, and labelled storage and use-by.",
    ),
  };
  return (
    <fieldset className="rescue-fields">
      <legend>{t("食安確認", "Safety checks")}</legend>
      <p className="rescue-muted">
        {t(
          "四項確認後才能媒合。依當地規定，由校方食安負責人決定能否分享及食用期限。",
          "Matching requires all four checks. Local rules and the school's responsible person determine whether to share and set use-by.",
        )}{" "}
        <a
          className="link"
          href={safetySource}
          target="_blank"
          rel="noreferrer"
        >
          {t("為什麼？世衛食安指南", "Why? WHO food safety guidance")}
        </a>
      </p>
      {checkNames.map((name) => (
        <label key={name} className="choice">
          <input name={name} type="checkbox" defaultChecked={initial[name]} />
          <span>{labels[name]}</span>
        </label>
      ))}
    </fieldset>
  );
}

export const readChecks = (form: FormData) => ({
  unserved: form.has("unserved"),
  temperature: form.has("temperature"),
  covered: form.has("covered"),
  labelled: form.has("labelled"),
});

export function ListingForm({
  t,
  data,
  add,
}: {
  t: T;
  data: Space;
  add: (row: Surplus) => void;
}) {
  const listed = new Map<string, number>();
  const sourceKey = (meal: string, food: string) =>
    JSON.stringify([meal, key(food)]);
  for (const row of data.surplus) {
    if (row.meal === null) continue;
    const id = sourceKey(row.meal, row.food);
    listed.set(id, (listed.get(id) ?? 0) + row.grams);
  }
  const options = data.meals.flatMap((meal) =>
    meal.dishes
      .map((dish) => ({
        meal,
        dish,
        available:
          dish.unserved - (listed.get(sourceKey(meal.id, dish.name)) ?? 0),
      }))
      .filter((row) => row.available > 0),
  );
  const [source, select] = useState("");
  const [grams, setGrams] = useState("");
  const [storage, setStorage] = useState<Storage>("hot");
  const [error, setError] = useState("");
  const selected = source === "" ? undefined : options[Number(source)];
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const food = selected?.dish.name ?? read(values, "food");
    const made = parseTaipei(read(values, "made"));
    const useBy = parseTaipei(read(values, "useBy"));
    const allergens = terms(read(values, "allergens"));
    const checks = readChecks(values);
    const mass = Number(grams);
    if (!checks.unserved) {
      setError(
        t(
          "請確認食物從未供應並且未接觸餐盤。",
          "Confirm this food was never served or in contact with plates.",
        ),
      );
    } else if (!(made <= Date.now() && useBy > made && useBy > Date.now())) {
      setError(
        t(
          "製作時間不可在未來，食用期限須晚於現在與製作時間。",
          "Made time must be in the past or now. Use-by must be after now and after made time.",
        ),
      );
    } else if (
      !food ||
      food.length > 60 ||
      !Number.isSafeInteger(mass) ||
      mass <= 0 ||
      mass >
        (selected
          ? listingBudget(data, selected.meal.id, food)
          : 100_000_000) ||
      !validTerms(allergens)
    ) {
      setError(
        t(
          "請檢查名稱、可登記重量或過敏原數量（最多 20 種）。",
          "Check the name, available weight and allergen list (up to 20).",
        ),
      );
    } else {
      setError("");
      add({
        id: crypto.randomUUID(),
        meal: selected?.meal.id ?? null,
        food,
        grams: mass,
        storage,
        allergens,
        declared: true,
        made: new Date(made).toISOString(),
        useBy: new Date(useBy).toISOString(),
        checks,
        status: "open",
        partner: null,
        collected: null,
        people: null,
        closed: null,
      });
    }
  }
  return (
    <form className="rescue-form" onSubmit={submit}>
      <label>
        {t("來源", "Source")}
        <select
          value={source}
          onChange={(e) => {
            select(e.target.value);
            setGrams(
              e.target.value === ""
                ? ""
                : String(options[Number(e.target.value)].available),
            );
          }}
        >
          <option value="">
            {t("手動輸入未供應食物", "Enter unserved food manually")}
          </option>
          {options.map(({ meal, dish, available }, i) => (
            <option key={meal.id + ":" + dish.name} value={i}>
              {meal.date} · {local(dish.name, t)} · {weight(available)}
            </option>
          ))}
        </select>
      </label>
      <div className="rescue-fields-grid">
        <label>
          {t("食物", "Food")}
          <input
            key={source}
            name="food"
            required
            maxLength={60}
            readOnly={!!selected}
            defaultValue={selected ? local(selected.dish.name, t) : ""}
          />
        </label>
        <label>
          {t("重量（克）", "Weight (g)")}
          <input
            required
            type="number"
            min={1}
            max={selected?.available ?? 100_000_000}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
          />
        </label>
      </div>
      <div className="rescue-fields-grid">
        <label>
          {t("製作時間（台灣）", "Made (Taiwan time)")}
          <input required name="made" type="datetime-local" />
        </label>
        <label>
          {t("食用期限（台灣）", "Use by (Taiwan time)")}
          <input required name="useBy" type="datetime-local" />
        </label>
      </div>
      <div className="rescue-fields-grid">
        <label>
          {t("保存方式", "Storage")}
          <select
            value={storage}
            onChange={(e) => setStorage(e.target.value as Storage)}
          >
            {storages.map((type) => (
              <option key={type} value={type}>
                {storageNames(t)[type]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("過敏原（用逗號分隔）", "Allergens (comma separated)")}
          <input
            name="allergens"
            maxLength={1220}
            placeholder={t(
              "確認無過敏原可留空",
              "Leave blank if verified none",
            )}
          />
        </label>
      </div>
      <Checks key={storage} t={t} storage={storage} initial={unconfirmed} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary">{t("登記餘食", "List surplus")}</button>
    </form>
  );
}

export function PartnerForm({
  t,
  partner,
  update,
}: {
  t: T;
  partner?: Partner;
  update: (value: Partner) => void;
}) {
  const [error, setError] = useState("");
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = read(data, "name");
    const km = Number(read(data, "km"));
    const capacity = Number(read(data, "capacity"));
    const storage = storages.filter((type) => data.has(type));
    const avoid = terms(read(data, "avoid"));
    if (
      !name ||
      !Number.isFinite(km) ||
      km < 0 ||
      km > 500 ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      capacity > 100_000_000 ||
      !storage.length ||
      !validTerms(avoid)
    ) {
      setError(
        t(
          "請檢查名稱、距離、容量、過敏原，並選至少一種保存方式。",
          "Check name, distance, capacity and allergens. Select at least one storage type.",
        ),
      );
      return;
    }
    setError("");
    update({
      id: partner?.id ?? crypto.randomUUID(),
      name,
      kind: read(data, "kind") as Partner["kind"],
      open: read(data, "open"),
      close: read(data, "close"),
      km,
      capacity,
      storage,
      avoid,
    });
  }
  return (
    <form className="rescue-form" onSubmit={submit}>
      <div className="rescue-fields-grid">
        <label>
          {t("機構名稱", "Organisation name")}
          <input
            required
            name="name"
            maxLength={60}
            defaultValue={partner?.name ? local(partner.name, t) : ""}
          />
        </label>
        <label>
          {t("類型", "Type")}
          <select name="kind" defaultValue={partner?.kind ?? "community"}>
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {kindNames(t)[kind]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("行車距離（公里）", "Travel distance (km)")}
          <input
            required
            name="km"
            type="number"
            min={0}
            max={500}
            step="any"
            defaultValue={partner?.km}
          />
        </label>
        <label>
          {t("收取容量（克）", "Receiving capacity (g)")}
          <input
            required
            name="capacity"
            type="number"
            min={1}
            max={100_000_000}
            defaultValue={partner?.capacity}
          />
        </label>
        <label>
          {t("開始收取（台灣）", "Opens (Taiwan time)")}
          <input
            required
            name="open"
            type="time"
            defaultValue={partner?.open ?? "00:00"}
          />
        </label>
        <label>
          {t("停止收取（台灣）", "Closes (Taiwan time)")}
          <input
            required
            name="close"
            type="time"
            defaultValue={partner?.close ?? "00:00"}
          />
        </label>
      </div>
      <p className="rescue-muted">
        {t(
          "每日使用同一時段。開始與停止時間相同表示全天開放。",
          "Hours repeat daily. Equal opening and closing times mean open all day.",
        )}
      </p>
      <fieldset className="rescue-fields">
        <legend>{t("可收取的保存方式", "Accepted storage")}</legend>
        <div className="rescue-actions">
          {storages.map((type) => (
            <label key={type} className="choice">
              <input
                type="checkbox"
                name={type}
                defaultChecked={partner?.storage.includes(type)}
              />
              {storageNames(t)[type]}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        {t(
          "須避開的過敏原（用逗號分隔）",
          "Allergens to avoid (comma separated)",
        )}
        <input
          name="avoid"
          maxLength={1220}
          defaultValue={partner?.avoid.join(", ")}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary">{t("儲存夥伴", "Save partner")}</button>
    </form>
  );
}
