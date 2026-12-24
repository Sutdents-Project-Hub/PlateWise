import { describe, it, expect } from "vitest";
import { rescueDemo } from "../src/rescue-core";
import {
  checkReply,
  decodeOffer,
  decodeReply,
  encodeOffer,
  encodeReply,
  findReply,
  fingerprint,
} from "../src/share/links";

const now = Date.parse("2026-12-24T04:00:00Z");
const data = { ...rescueDemo(now), meals: [] };
const item = { ...data.surplus[0], food: "地瓜飯🍠" };
const partner = { ...data.partners[1], name: "社區廚房" };
const current = { ...data, surplus: [item], partners: [partner] };
const hash = encodeOffer(item, partner, true, "zh")!;
const offer = decodeOffer(hash)!;
const eta = now + 1800000;
const reply = decodeReply(encodeReply(offer, eta, now)!)!;
describe("rescue links", () => {
  it("round trips UTF-8 and omits private fields", () => {
    expect(offer).toMatchObject({
      food: item.food,
      partnerName: partner.name,
      lang: "zh",
      simulated: true,
    });
    expect(offer).not.toHaveProperty("meal");
    expect(offer).not.toHaveProperty("checks");
    expect(hash).toMatch(/^#offer=[\w-]+$/);
    expect(checkReply(current, true, reply, now)).toMatchObject({
      status: "reserved",
      partner: partner.id,
    });
    expect(item.status).toBe("open");
    expect(
      checkReply(
        current,
        true,
        decodeReply(encodeReply(offer, null, now)!)!,
        now,
      ),
    ).toBe("declined");
  });
  it("rejects malformed, oversized, altered and wrong-version input", () => {
    for (const bad of [
      "",
      "#reply=%%%",
      "#offer=AAAA",
      hash + "a",
      "#offer=" + "x".repeat(9000),
      "#reply=" + "a".repeat(9000),
    ]) {
      expect(decodeOffer(bad)).toBeNull();
      expect(decodeReply(bad)).toBeNull();
    }
    for (const patch of [{ v: 2 }, { grams: 2 }, { notes: "extra" }]) {
      const bytes = new TextEncoder().encode(
        JSON.stringify({ ...offer, ...patch }),
      );
      expect(
        decodeOffer(
          "#offer=" +
            btoa(String.fromCharCode(...bytes))
              .replaceAll("+", "-")
              .replaceAll("/", "_")
              .replace(/=+$/, ""),
        ),
      ).toBeNull();
    }
    expect(decodeReply(hash)).toBeNull();
  });
  it("finds a reply inside a pasted chat message", () => {
    const link = encodeReply(offer, eta, now)!;
    expect(
      findReply(`夥伴可以收。\n請貼上：\nhttps://example.org/${link}\n謝謝`),
    ).toEqual(reply);
    expect(findReply("可以收！")).toBeNull();
    expect(findReply("https://example.org/#reply=broken")).toBeNull();
    expect(findReply("https://example.org/" + hash)).toBeNull();
  });
  it("binds the reply to the current food and mode", () => {
    for (const patch of [
      { grams: 1 },
      { storage: "ambient" as const },
      { declared: false },
      { allergens: ["花生"] },
      { food: "白飯" },
      { useBy: new Date(eta).toISOString() },
    ]) {
      expect(
        checkReply(
          { ...current, surplus: [{ ...item, ...patch }] },
          true,
          reply,
          now,
        ),
      ).toBe("changed");
    }
    expect(checkReply(current, false, reply, now)).toBe("mode");
    expect(checkReply({ ...current, surplus: [] }, true, reply, now)).toBe(
      "missing",
    );
    expect(checkReply({ ...current, partners: [] }, true, reply, now)).toBe(
      "partner",
    );
    expect(
      checkReply(
        {
          ...current,
          surplus: [{ ...item, status: "reserved", partner: partner.id }],
        },
        true,
        reply,
        now,
      ),
    ).toBe("closed");
  });
  it("validates time at both ends", () => {
    for (const time of [NaN, now, Date.parse(item.useBy)])
      expect(encodeReply(offer, time, now)).toBeNull();
    expect(checkReply(current, true, reply, eta)).toBe("arrival");
    expect(checkReply(current, true, reply, Date.parse(item.useBy))).toBe(
      "expired",
    );
    expect(
      checkReply(
        current,
        true,
        { ...reply, accept: true, arrival: item.useBy },
        now,
      ),
    ).toBe("arrival");
  });
  it("never bypasses hard limits or manual review", () => {
    expect(
      checkReply(
        { ...current, partners: [{ ...partner, capacity: 1 }] },
        true,
        reply,
        now,
      ),
    ).toBe("blocked");
    expect(
      checkReply(
        {
          ...current,
          surplus: [{ ...item, checks: { ...item.checks, covered: false } }],
        },
        true,
        reply,
        now,
      ),
    ).toBe("blocked");
    const unknown = { ...item, allergens: ["other:香菜"] };
    expect(
      checkReply(
        { ...current, surplus: [unknown] },
        true,
        { ...reply, fingerprint: fingerprint(unknown) },
        now,
      ),
    ).toBe("manual");
  });
});
