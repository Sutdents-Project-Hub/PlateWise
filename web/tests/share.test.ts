import { describe, it, expect } from "vitest";
import { matching, rescueDemo, reserveListing } from "../src/rescue-core";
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
const item = { ...data.surplus[0], food: "地瓜飯𩚏" };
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
    const no = encodeReply(offer, null, now)!;
    expect(findReply(`${link}\n${no}`)).toBe("several");
    expect(findReply(`${no}\n${link}`)).toBe("several");
    expect(findReply(`${link}\n${link}`)).toEqual(reply);
    // The newer reply may be cut short by the chat app.
    expect(findReply(`${link}\n${no.slice(0, 20)}…`)).toBe("several");
    expect(findReply(`${link}\nhttps://example.org/#reply=\n`)).toBe("several");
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
  it("refuses a reply from a partner who was not asked", () => {
    const other = { ...partner, id: "other" };
    expect(
      checkReply(
        { ...current, partners: [partner, other] },
        true,
        { ...reply, partnerId: other.id },
        now,
      ),
    ).toBe("changed");
  });
  it("judges opening hours by the agreed arrival, not by travel time", () => {
    // It is 12:00 in Taipei and the partner opens at 12:30.
    const later = { ...partner, open: "12:30", close: "15:00" };
    const at = (minutes: number) =>
      checkReply(
        { ...current, partners: [later] },
        true,
        decodeReply(encodeReply(offer, now + minutes * 60000, now)!)!,
        now,
      );
    expect(at(40)).toMatchObject({ status: "reserved", partner: partner.id });
    expect(at(20)).toBe("arrival");
  });
  it("applies the agreed arrival to that pair only and never in the past", () => {
    expect(
      reserveListing(current, item, partner, now, false, now - 60000),
    ).toBeNull();
    const other = {
      ...item,
      id: "soon",
      useBy: new Date(now + 40 * 60000).toISOString(),
    };
    const near = { ...partner, km: 1 };
    const both = { ...current, surplus: [item, other], partners: [near] };
    const plain = matching(both, now).decisions.get("soon")!;
    const agreed = matching(both, now, {
      item: item.id,
      partner: near.id,
      at: now + 60 * 60000,
    }).decisions;
    expect(plain.choices).toHaveLength(1);
    expect(agreed.get("soon")).toEqual(plain);
    expect(agreed.get(item.id)!.choices[0].eta).toBe(now + 60 * 60000);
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
        { ...reply, fingerprint: fingerprint(unknown, partner.id) },
        now,
      ),
    ).toBe("manual");
  });
});
