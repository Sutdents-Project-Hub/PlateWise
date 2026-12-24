import { z } from "zod";
import { storages, type Partner, type Space, type Surplus } from "../core";
import { compatible, isOpen, reserveListing } from "../rescue-core";

const text = z
  .string()
  .min(1)
  .max(60)
  .refine((s) => s.trim() === s);
const common = {
  v: z.literal(1),
  id: text,
  partnerId: text,
  simulated: z.boolean(),
  fingerprint: z.string().regex(/^[0-9a-f]{16}$/),
};
const offerSchema = z
  .strictObject({
    ...common,
    partnerName: text,
    lang: z.enum(["zh", "en"]),
    food: text,
    grams: z.int().positive().max(100000000),
    storage: z.enum(storages),
    allergens: z.array(text).max(20),
    declared: z.boolean(),
    useBy: z.iso.datetime(),
  })
  .refine((o) => fingerprint(o, o.partnerId) === o.fingerprint);
const replySchema = z.discriminatedUnion("accept", [
  z.strictObject({
    ...common,
    accept: z.literal(true),
    arrival: z.iso.datetime(),
  }),
  z.strictObject({ ...common, accept: z.literal(false) }),
]);
export type Offer = z.infer<typeof offerSchema>;
export type Reply = z.infer<typeof replySchema>;

// FNV-1a detects stale fields. Anyone with a link can construct a reply.
export function fingerprint(
  item: Pick<
    Surplus,
    "food" | "grams" | "storage" | "allergens" | "declared" | "useBy"
  >,
  partnerId: string,
) {
  const fields = [
    partnerId,
    item.food,
    item.grams,
    item.storage,
    item.allergens,
    item.declared,
    item.useBy,
  ];
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(JSON.stringify(fields))) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}
const limit = 8192;
function encode(prefix: string, value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  if (bytes.length > limit) return null;
  const hash =
    prefix +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  return hash.length <= limit ? hash : null;
}
function decode<T>(
  hash: string,
  prefix: string,
  schema: z.ZodType<T>,
): T | null {
  if (hash.length > limit || !hash.startsWith(prefix)) return null;
  try {
    const encoded = hash.slice(prefix.length);
    if (!/^[\w-]+$/.test(encoded)) return null;
    const binary = atob(encoded.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = schema.parse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
    return encode(prefix, parsed) === hash ? parsed : null;
  } catch {
    return null;
  }
}
export const decodeOffer = (hash: string) =>
  decode(hash, "#offer=", offerSchema);
export const decodeReply = (hash: string) =>
  decode(hash, "#reply=", replySchema);

// Chat apps open links in their own browser, which has no school records.
// Staff can paste the whole message instead. A partner may change their mind,
// so two replies are never narrowed down to one, even when one is cut short.
export function findReply(message: string): Reply | "several" | null {
  const links = new Set(message.match(/(#|%23)reply=[\w-]*/gi));
  return links.size > 1 ? "several" : decodeReply([...links][0] ?? "");
}

export function encodeOffer(
  item: Surplus,
  partner: Partner,
  simulated: boolean,
  lang: Offer["lang"],
) {
  const { id, food, grams, storage, allergens, declared, useBy } = item;
  const result = offerSchema.safeParse({
    v: 1,
    id,
    partnerId: partner.id,
    partnerName: partner.name,
    simulated,
    lang,
    food,
    grams,
    storage,
    allergens,
    declared,
    useBy,
    fingerprint: fingerprint(item, partner.id),
  });
  return result.success ? encode("#offer=", result.data) : null;
}
export function encodeReply(offer: Offer, arrival: number | null, now: number) {
  const { v, id, partnerId, simulated, fingerprint } = offer;
  const base = { v, id, partnerId, simulated, fingerprint };
  if (arrival === null) return encode("#reply=", { ...base, accept: false });
  if (!(arrival > now && arrival < Date.parse(offer.useBy))) return null;
  return encode("#reply=", {
    ...base,
    accept: true,
    arrival: new Date(arrival).toISOString(),
  });
}

export function checkReply(
  data: Pick<Space, "surplus" | "partners" | "meals">,
  simulated: boolean,
  reply: Reply,
  now: number,
) {
  if (reply.simulated !== simulated) return "mode";
  const item = data.surplus.find((row) => row.id === reply.id);
  if (!item) return "missing";
  if (item.status !== "open") return "closed";
  if (fingerprint(item, reply.partnerId) !== reply.fingerprint)
    return "changed";
  const partner = data.partners.find((row) => row.id === reply.partnerId);
  if (!partner) return "partner";
  const deadline = Date.parse(item.useBy);
  if (now >= deadline) return "expired";
  if (!reply.accept) return "declined";
  const eta = Date.parse(reply.arrival);
  if (!(eta > now && eta < deadline && isOpen(partner, eta))) return "arrival";
  if (compatible(item, partner).manual) return "manual";
  return reserveListing(data, item, partner, now, false, eta) ?? "blocked";
}
