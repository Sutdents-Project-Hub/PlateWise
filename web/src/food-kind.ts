export type FoodKind =
  | "rice"
  | "topped"
  | "sweet"
  | "noodles"
  | "soup"
  | "tomatoEgg"
  | "egg"
  | "tofu"
  | "chicken"
  | "meat"
  | "fish"
  | "greens"
  | "root"
  | "fruit"
  | "milk"
  | "bread"
  | "tray"
  | "dish";

// The first match wins, so whole dishes come before single ingredients.
const rules: [FoodKind, RegExp][] = [
  ["tray", /整份|全餐|特餐|便當|whole lunch|lunch ?box|bento/],
  [
    "bread",
    /麵包|饅頭|吐司|銀絲卷|刈包|(豆沙|芋泥|芝麻|奶[黃皇]|肉|菜|餐)包|包子|bread(?!ed|crumb)|toast|\bbuns?\b/,
  ],
  ["soup", /湯|羹|粥|關東煮|火鍋|soup|stew|broth|congee|porridge/],
  ["tofu", /豆腐|豆[干乾皮]|[干乾][片絲]|油腐|百頁|麵[筋腸]|tofu|bean curd/],
  [
    "noodles",
    /麵|米粉|米苔目|冬粉|河粉|粄條|螞蟻上樹|noodle|pasta|spaghetti|ramen/,
  ],
  ["sweet", /(地瓜|番薯|南瓜|芋頭).*飯|(sweet potato|pumpkin) rice/],
  ["topped", /([雞鴨豬牛肉燥]|咖哩).*飯|(chicken|pork|beef|curry).* rice/],
  ["rice", /飯|白米|[穀榖]米|米糕|\brice\b/],
  ["milk", /奶(?!油)|乳|豆漿|米漿|\bmilk\b|yogh?urt/],
  ["tomatoEgg", /[番蕃]茄.*蛋|tomato.*egg/],
  ["greens", /茄子|地瓜葉|eggplant|aubergine/],
  ["egg", /蛋|\beggs?\b|omelet/],
  ["chicken", /[雞鴨]|chicken|drumstick|duck/],
  ["fish", /[魚蝦魷]|花枝|海鮮|fish|shrimp|salmon|squid/],
  [
    "meat",
    /[肉豬]|牛(?![番蕃]茄)|排骨|大排|獅子頭|香腸|客家小炒|pork|beef|meat|sausage|ribs/,
  ],
  [
    "fruit",
    /果|[橘柑棗梨李柿]|柳丁|柳橙|香吉士|香蕉|芭樂|番石榴|[小牛聖]女?[番蕃]茄|[番蕃]茄$|葡萄|西瓜|木瓜|鳳梨|蓮霧|fruit|apple|banana|orange|guava|grape|melon|\bpears?\b/,
  ],
  [
    "root",
    /南瓜|地瓜|番薯|馬鈴薯|洋芋|芋|蘿蔔|玉米|squash|pumpkin|potato|carrot|corn|taro/,
  ],
  [
    "greens",
    /[菜菠莧筍豆青蔬瓜菇苣茸]|高麗|大陸|花椰|木耳|海[帶根]|銀芽|cabbage|greens|spinach|lettuce|broccoli|vegetable|beans?\b|mushroom|cucumber/,
  ],
];

/** Pick a picture from a dish name in Chinese or English. */
export function foodKind(name: string): FoodKind {
  const text = name.toLowerCase();
  return rules.find(([, pattern]) => pattern.test(text))?.[0] ?? "dish";
}
