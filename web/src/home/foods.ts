import { key } from "../core";
import { learn, type T } from "../ui";

const foods = [
  {
    food: "Rice",
    zh: "白飯",
    unit: ["碗", "bowl"],
    grams: 160,
    idea: [
      "把適當冷藏的飯和蛋、蔬菜炒成一餐。",
      "Fry safely chilled rice with egg and vegetables.",
    ],
  },
  {
    food: "Cabbage",
    zh: "高麗菜",
    unit: ["拳", "fist"],
    grams: 80,
    idea: [
      "切絲加進蛋餅麵糊，煎成高麗菜餅。",
      "Shred into egg batter for a cabbage pancake.",
    ],
  },
  {
    food: "Eggs",
    zh: "雞蛋",
    unit: ["顆", "egg"],
    grams: 50,
    idea: [
      "把蛋打散，加一點蔥，煮成蛋花湯。",
      "Beat an egg with scallions and make egg drop soup.",
    ],
  },
  {
    food: "Apple",
    zh: "蘋果",
    unit: ["顆", "apple"],
    grams: 180,
    idea: [
      "切丁加一點水煮軟，拌入燕麥。",
      "Dice and simmer with a splash of water to stir into oats.",
    ],
  },
  {
    food: "Bread",
    zh: "麵包",
    unit: ["片", "slice"],
    grams: 30,
    idea: [
      "切塊烤脆，撒在湯上。",
      "Toast cubes of bread and scatter them over soup.",
    ],
  },
] as const;

learn(foods.map(({ zh, food }) => [zh, food]));

export const commonFoods = foods.map(({ food }) => food);
export function foodInfo(name: string) {
  const normalized = key(name);
  return foods.find(
    ({ food, zh }) => normalized === key(food) || normalized === key(zh),
  );
}

export function causeLabels(t: T) {
  return {
    unused: t("沒煮就丟", "Never cooked"),
    cooked: t("煮太多", "Cooked too much"),
    dining: t("外食剩下", "Left when eating out"),
  };
}
