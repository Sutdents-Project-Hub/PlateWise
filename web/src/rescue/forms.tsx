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
  allergenCodes,
  allergenSource,
  coldLimitSource,
  hotLimitSource,
  isAllergenCode,
  otherAllergen,
  otherPrefix,
  checkNames,
  editListing,
  listingIssues,
  nearDuplicate,
  similarDishes,
  sourceReady,
  taipeiDay,
  taipeiInput,
  unchecked,
  listingBudget,
  parseTaipei,
  safetySource,
} from "../rescue-core";
import { local, niceDate, weight, type T } from "../ui";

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

const read = (form: FormData, field: string) =>
  String(form.get(field) ?? "").trim();

const categoryLabels = (t: T) => [
  t("甲殼類", "Crustaceans"),
  t("芒果", "Mango"),
  t("花生", "Peanuts"),
  t("牛奶、羊奶", "Cow's and goat's milk"),
  t("蛋", "Eggs"),
  t("堅果類", "Tree nuts"),
  t("芝麻", "Sesame"),
  t("含麩質穀物", "Gluten-containing grains"),
  t("大豆", "Soy"),
  t("魚類", "Fish"),
  t(
    "亞硫酸鹽（以二氧化硫計 ≥10 mg/kg）",
    "Sulfites (≥10 mg/kg as sulfur dioxide)",
  ),
];

export function allergenLabel(value: string, t: T) {
  const index = allergenCodes.findIndex((code) => code === value);
  return index < 0 ? otherAllergen(value) : categoryLabels(t)[index];
}

const bilingualNames = (food: string) => [
  food,
  local(food, (zh) => zh),
  local(food, (_, en) => en),
];

function AllergenFields({
  t,
  items,
  food,
}: {
  t: T;
  items: string[];
  food?: boolean;
}) {
  const labels = categoryLabels(t);
  return (
    <fieldset className="rescue-fields">
      <legend>
        {food
          ? t("食物過敏原", "Food allergens")
          : t("須避開的過敏原", "Allergens to avoid")}
      </legend>
      <div className="rescue-fields-grid">
        {allergenCodes.map((code, i) => (
          <label className="choice" key={code}>
            <input
              type="checkbox"
              name="allergen"
              value={code}
              defaultChecked={items.includes(code)}
            />
            {labels[i]}
          </label>
        ))}
      </div>
      <label>
        {t("其他過敏原（每行一項）", "Other allergens (one per line)")}
        <textarea
          name="other"
          rows={2}
          maxLength={1100}
          defaultValue={items
            .filter((value) => !isAllergenCode(value))
            .map(otherAllergen)
            .join("\n")}
        />
      </label>
      <p className="rescue-muted">
        {t(
          "「其他」及舊文字需人工確認。",
          "Other entries and older free text require manual review.",
        )}{" "}
        <a
          className="link"
          href={allergenSource}
          target="_blank"
          rel="noreferrer"
        >
          {t("食藥署過敏原類別", "Taiwan FDA allergen categories")}
        </a>
      </p>
    </fieldset>
  );
}

function readAllergens(form: FormData) {
  const selected = new Set(form.getAll("allergen"));
  const other = read(form, "other")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const values = [
    ...allergenCodes.filter((value) => selected.has(value)),
    ...new Set(other.map((value) => otherPrefix + value)),
  ];
  return values.length <= 20 && values.every((value) => value.length <= 60)
    ? values
    : null;
}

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
      "已確認全程維持 −18°C 或以下，並安排冷凍運送。",
      "Verified frozen storage at −18°C or below and arranged frozen transport.",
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
      "Verified ingredients and allergens, including cross-contact, and labeled storage and use-by.",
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
  previous,
}: {
  t: T;
  data: Space;
  add: (row: Surplus) => void;
  previous?: Surplus;
}) {
  const [opened] = useState(Date.now);
  const options = data.meals
    .filter(
      (meal) => meal.date === taipeiDay(opened) || meal.id === previous?.meal,
    )
    .flatMap((meal) =>
      meal.dishes
        .filter(
          (dish) =>
            meal.date === taipeiDay(opened) ||
            key(dish.name) === key(previous?.food ?? ""),
        )
        .map((dish) => ({
          meal,
          dish,
          id: JSON.stringify([meal.id, dish.name]),
          available: listingBudget(data, meal.id, dish.name, previous?.id),
        }))
        .filter((row) => row.available > 0),
    );
  const [source, select] = useState(
    () =>
      options.find(
        (row) =>
          row.meal.id === previous?.meal &&
          key(row.dish.name) === key(previous.food),
      )?.id ?? "",
  );
  const [grams, setGrams] = useState(previous ? String(previous.grams) : "");
  const [storage, setStorage] = useState<Storage>(previous?.storage ?? "hot");
  const [error, setError] = useState("");
  const [duplicate, setDuplicate] = useState("");
  const [typed, setTyped] = useState(previous?.food ?? "");
  const [madeDay, setMadeDay] = useState(
    previous ? taipeiDay(Date.parse(previous.made)) : "",
  );
  const selected = options.find((row) => row.id === source);
  const dish = selected?.dish.name ?? typed;
  const similar =
    dish.trim() &&
    (!madeDay || madeDay === taipeiDay(opened)) &&
    !(previous && key(previous.food) === key(dish))
      ? similarDishes(
          data,
          dish,
          opened,
          previous,
          bilingualNames,
          selected?.meal.id ?? null,
        )
      : { lunch: [], listed: [] };
  // Allergens and safety checks belong to one dish. Another dish starts over.
  const subject = JSON.stringify([source, key(dish)]);
  const [confirmed, confirm] = useState(false);
  const [checking, check] = useState(subject);
  // Stays true even if the first dish comes back.
  const [changed, change] = useState(false);
  if (checking !== subject) {
    check(subject);
    change(true);
    confirm(false);
  }
  const names = (list: string[]) =>
    [...new Set(list.map((name) => local(name, t)))].join(t("、", ", "));
  const originalTime = (field: "made" | "useBy") =>
    previous ? taipeiInput(Date.parse(previous[field])) : "";
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const food = selected?.dish.name ?? read(values, "food");
    const time = (field: "made" | "useBy") => {
      const entry = read(values, field);
      const ms = parseTaipei(entry);
      return previous && entry === originalTime(field)
        ? previous[field]
        : Number.isFinite(ms)
          ? new Date(ms).toISOString()
          : "";
    };
    const allergens = readAllergens(values);
    const checks = readChecks(values);
    const mass = Number(grams);
    const allKnown = values.has("allergens-confirmed");
    if (
      !food ||
      food.length > 60 ||
      !Number.isSafeInteger(mass) ||
      mass <= 0 ||
      mass > 100_000_000 ||
      allergens === null
    ) {
      setError(
        t(
          "請檢查名稱、重量與過敏原（最多 20 項，每項其他文字最多 54 字）。",
          "Check name, weight, and allergens (up to 20 entries and 54 characters per other entry).",
        ),
      );
      return;
    }
    if (!previous && !checks.unserved) {
      setError(
        t(
          "請確認食物從未供應並且未接觸餐盤。",
          "Confirm this food was never served or in contact with plates.",
        ),
      );
      return;
    }
    if (!allKnown) {
      setError(
        t(
          "請確認過敏原清單（包含無過敏原）。",
          "Confirm the allergen list, including if there are none.",
        ),
      );
      return;
    }
    const row: Surplus = {
      ...(previous?.batch
        ? { batch: previous.batch, parent: previous.parent }
        : {}),
      id: previous?.id ?? crypto.randomUUID(),
      meal: selected?.meal.id ?? null,
      food,
      grams: mass,
      storage,
      allergens,
      declared: allKnown,
      made: time("made"),
      useBy: time("useBy"),
      checks: previous ? (changed ? unchecked : previous.checks) : checks,
      status: "open",
      partner: null,
      collected: null,
      people: null,
      closed: null,
    };
    const issue = listingIssues(
      data,
      row,
      Date.now(),
      previous,
      bilingualNames,
    );
    if (issue) {
      setError(
        {
          time: t(
            "製作時間不可在未來，食用期限須晚於現在與製作時間。",
            "Made time must be in the past or now. Use-by must be after now and after made time.",
          ),
          window: t(
            "食用期限超過此保存方式的登記上限。",
            "Use-by exceeds the listing limit for this storage type.",
          ),
          "source-date": t(
            "新登記只可連結今天的午餐。製作時間須與午餐同一天（台灣時間）。",
            "New listings can only use today's lunch. Preparation and lunch must be on the same Taiwan date.",
          ),
          "source-weight": t(
            "登記重量超過此菜的未供應餘量。",
            "Weight exceeds the unlisted amount for this dish.",
          ),
          "source-required": sourceReady(data, food, Date.now(), bilingualNames)
            ? t(
                "今天的午餐已有這道菜。請從來源選擇；若來源沒有，代表未供應量已全部登記。",
                "Today's lunch has this dish. Select it as the source. If it is not there, all its unserved food is already listed.",
              )
            : t(
                "今天的午餐有這道菜，但還沒有未供應量。請先秤未供應量，再從來源選擇。",
                "Today's lunch has this dish but no unserved weight. Weigh the unserved food first, then select it as the source.",
              ),
        }[issue],
      );
      return;
    }
    const signature = JSON.stringify([row.food, row.made, row.grams, row.meal]);
    if (
      nearDuplicate(data.surplus, row, bilingualNames) &&
      (duplicate !== signature || !values.has("distinct-batch"))
    ) {
      setDuplicate(signature);
      setError(
        t(
          "一小時內有同名紀錄。請再次確認是另一批食物。",
          "A dish with this name was made within an hour. Confirm this is a separate batch.",
        ),
      );
      return;
    }
    setError("");
    add(previous ? editListing(previous, row) : row);
  }
  return (
    <form className="rescue-form" onSubmit={submit}>
      <label>
        {t("來源", "Source")}
        <select
          value={source}
          onChange={(e) => {
            select(e.target.value);
            setTyped(previous?.food ?? "");
            setGrams(
              String(
                options.find((row) => row.id === e.target.value)?.available ??
                  "",
              ),
            );
          }}
        >
          <option value="">
            {t("手動輸入未供應食物", "Enter unserved food manually")}
          </option>
          {options.map(({ meal, dish, available, id }) => (
            <option key={id} value={id}>
              {niceDate(meal.date, t)} · {local(dish.name, t)} ·{" "}
              {weight(available)}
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
            defaultValue={
              selected ? local(selected.dish.name, t) : (previous?.food ?? "")
            }
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
        <label>
          {t("重量（公克）", "Weight (g)")}
          <input
            required
            type="number"
            min={1}
            max={selected?.available ?? 100_000_000}
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
          />
        </label>
        <label>
          {t("製作時間（台灣）", "Made (Taiwan time)")}
          <input
            required
            name="made"
            type="datetime-local"
            defaultValue={originalTime("made")}
            onChange={(e) => setMadeDay(e.target.value.slice(0, 10))}
          />
        </label>
        <label>
          {t("食用期限（台灣）", "Use by (Taiwan time)")}
          <input
            required
            name="useBy"
            type="datetime-local"
            defaultValue={originalTime("useBy")}
          />
        </label>
      </div>
      <div role="status" className="rescue-similar">
        {similar.lunch.length > 0 && (
          <p className="rescue-warning">
            {t("今天的午餐有相近的菜：", "Similar dish in today's lunch: ")}
            {names(similar.lunch)}
            {similar.lunch.some((name) => sourceReady(data, name, opened))
              ? t(
                  "。若是同一道，請從來源選擇，避免重複登記。",
                  ". If it is the same dish, select it as the source to avoid listing it twice.",
                )
              : t(
                  "。若是同一道，請先秤未供應量，再從來源選擇。",
                  ". If it is the same dish, weigh the unserved food first, then select it as the source.",
                )}
          </p>
        )}
        {similar.listed.length > 0 && (
          <p className="rescue-warning">
            {t("今天已登記相近的菜：", "Similar food already listed today: ")}
            {names(similar.listed)}
            {t(
              "。請確認不是同一批。",
              ". Check that this is a separate batch.",
            )}
          </p>
        )}
      </div>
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
      <p className="rescue-muted">
        {t(
          "自製作時間起的登記上限：熱藏 4 小時、常溫 2 小時、冷藏 3 天、冷凍 60 天。請使用校方核定的較早期限。",
          "Listing limits from preparation: hot 4 hours, ambient 2 hours, chilled 3 days, frozen 60 days. Use the earlier deadline set by the school.",
        )}{" "}
        <a
          className="link"
          href={hotLimitSource}
          target="_blank"
          rel="noreferrer"
        >
          {t("供餐指引", "Meal hygiene guide")}
        </a>
        {" · "}
        <a
          className="link"
          href={coldLimitSource}
          target="_blank"
          rel="noreferrer"
        >
          {t("冷藏與冷凍指引", "Cold storage guide")}
        </a>
      </p>
      <div key={subject} onChange={() => confirm(false)}>
        <AllergenFields
          t={t}
          items={changed ? [] : (previous?.allergens ?? [])}
          food
        />
      </div>
      <label className="choice">
        <input
          name="allergens-confirmed"
          type="checkbox"
          required
          checked={confirmed}
          onChange={(e) => confirm(e.target.checked)}
        />
        {t(
          "已確認全部過敏原；未勾選類別且無其他項目表示未識別出過敏原。",
          "I checked the full list. Leaving all categories and other entries empty means none were identified.",
        )}
      </label>
      {!previous && (
        <Checks
          key={subject + storage}
          t={t}
          storage={storage}
          initial={unchecked}
        />
      )}
      {previous && (
        <p className="rescue-muted">
          {t(
            "變更過敏原、保存方式、來源或時間後，須重新完成四項食安確認。",
            "Changes to allergens, storage, source, or times reset all four safety checks.",
          )}
        </p>
      )}
      {duplicate && (
        <label key={duplicate} className="choice">
          <input name="distinct-batch" type="checkbox" />
          {t("確認這是另一批食物。", "I confirmed this is a separate batch.")}
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary">
        {previous
          ? t("儲存更正", "Save changes")
          : t("登記餘食", "List surplus")}
      </button>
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
    const avoid = readAllergens(data);
    if (
      !name ||
      !Number.isFinite(km) ||
      km < 0 ||
      km > 500 ||
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      capacity > 100_000_000 ||
      !storage.length ||
      avoid === null
    ) {
      setError(
        t(
          "請檢查名稱、距離、容量、過敏原，並選至少一種保存方式。",
          "Check name, distance, capacity and allergens. Select at least one storage type.",
        ),
      );
      return;
    }
    if (!data.has("avoid-confirmed")) {
      setError(
        t(
          "請先與夥伴確認避開清單（包含沒有要避開的項目）。",
          "Confirm the avoid list with the partner, including if there is nothing to avoid.",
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
      declared: true,
    });
  }
  return (
    <form className="rescue-form" onSubmit={submit}>
      <div className="rescue-fields-grid">
        <label>
          {t("機構名稱", "Organization name")}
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
          {t("每日收取容量（公克）", "Daily receiving capacity (g)")}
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
      <AllergenFields t={t} items={partner?.avoid ?? []} />
      <label className="choice">
        <input name="avoid-confirmed" type="checkbox" required />
        {t(
          "已與夥伴確認這份清單；全部留空表示沒有要避開的過敏原。",
          "I confirmed this list with the partner. Leaving it empty means there is nothing to avoid.",
        )}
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
