import { describe, expect, it } from "vitest";
import { foodKind } from "../src/food-kind";
import dishes from "../src/research/dishes.json";

describe("foodKind", () => {
  it.each([
    ["白飯", "rice"],
    ["Rice", "rice"],
    ["番茄炒蛋", "tomatoEgg"],
    ["Tomato & egg", "tomatoEgg"],
    ["照燒雞腿", "chicken"],
    ["炒高麗菜", "greens"],
    ["Stir-fried cabbage", "greens"],
    ["牛肉麵", "noodles"],
    ["Bread", "bread"],
    ["Apple", "fruit"],
  ])("draws %s as %s", (name, kind) => expect(foodKind(name)).toBe(kind));

  it("does not let one shared character decide", () => {
    // These share a character with another kind of dish.
    expect(foodKind("地瓜葉")).toBe("greens");
    expect(foodKind("地瓜飯")).toBe("sweet");
    expect(foodKind("花生麵筋")).toBe("tofu");
    expect(foodKind("芋泥包")).toBe("bread");
    expect(foodKind("奶油白菜")).toBe("greens");
    expect(foodKind("奶油玉米")).toBe("root");
    expect(foodKind("牛奶")).toBe("milk");
    expect(foodKind("牛番茄")).toBe("fruit");
    expect(foodKind("Breaded fish")).toBe("fish");
    expect(foodKind("Breaded chicken")).toBe("chicken");
    expect(foodKind("Garlic bread")).toBe("bread");
    expect(foodKind("Eggplant")).toBe("greens");
  });

  it("recognises most dishes in the bundled Taiwanese menus", () => {
    let known = 0;
    let served = 0;
    for (const [name, count] of dishes as [string, number][]) {
      served += count;
      if (foodKind(name) !== "dish") known += count;
    }
    expect(known / served).toBeGreaterThan(0.95);
  });

  it("falls back to a plain dish", () => {
    expect(foodKind("")).toBe("dish");
    expect(foodKind("???")).toBe("dish");
  });
});
