import { z } from "zod";

const schema = z.object({
  id: z.string(),
  meal: z.string(),
  dish: z.string(),
  kind: z.enum(["plate", "unserved"]),
  reason: z.enum([
    "dropped",
    "moved",
    "removed",
    "lines",
    "save",
    "link",
    "unsaved",
  ]),
  at: z.number(),
});
export type Note = z.infer<typeof schema>;
export type Target = Pick<Note, "meal" | "dish" | "kind">;

// Every warning has its own storage key. Two tabs weighing the same dish can
// then never overwrite or clear each other's warning by accident.
const prefix = (demo: boolean) =>
  "platewise.station.v2." + (demo ? "demo:" : "live:");
export const receiptKey = (demo: boolean) =>
  "platewise-station-" + (demo ? "demo" : "live");
// Adding food leaves a short "unsaved" note. Other tabs wait this long before
// offering it for review, or they would end a weighing that is going well.
export const SETTLE = 4500;
export const settling = (note: Note, now = Date.now()) =>
  note.reason === "unsaved" && now - note.at < SETTLE;
const listeners = new Set<(demo: boolean, reset: boolean) => void>();
const memory = new Map<string, Note>();
// A full localStorage leaves a note in this tab's sessionStorage, then memory.
const areas = [() => localStorage, () => sessionStorage];

function stored(demo: boolean) {
  const found = new Map<string, Note>();
  for (const area of areas)
    try {
      const keys = Array.from({ length: area().length }, (_, i) =>
        area().key(i),
      );
      for (const key of keys) {
        if (!key?.startsWith(prefix(demo))) continue;
        try {
          const note = schema.parse(JSON.parse(area().getItem(key) ?? ""));
          found.set(key, note);
        } catch {
          /* Damaged note. */
        }
      }
    } catch {
      /* Storage unavailable. */
    }
  for (const [key, note] of memory)
    if (key.startsWith(prefix(demo))) found.set(key, note);
  return found;
}
export const readNotes = (demo: boolean) =>
  [...stored(demo).values()].sort((a, b) => a.at - b.at);
const tell = (demo: boolean, reset = false) =>
  listeners.forEach((listener) => listener(demo, reset));

export function writeNote(demo: boolean, note: Note) {
  const key = prefix(demo) + note.id;
  const saved = areas.some((area) => {
    try {
      area().setItem(key, JSON.stringify(note));
      return true;
    } catch {
      return false;
    }
  });
  if (!saved) memory.set(key, note);
  tell(demo);
}
function drop(key: string) {
  memory.delete(key);
  for (const area of areas)
    try {
      area().removeItem(key);
    } catch {
      /* Storage unavailable. */
    }
}
export function removeNotes(demo: boolean, ids: Iterable<string>) {
  for (const id of ids) drop(prefix(demo) + id);
  tell(demo);
}
export function clearNotes(simulated: boolean) {
  for (const key of stored(simulated).keys()) drop(key);
  try {
    sessionStorage.removeItem(receiptKey(simulated));
  } catch {
    /* Storage unavailable. */
  }
  tell(simulated, true);
}
export function subscribe(demo: boolean, refresh: (reset: boolean) => void) {
  const local = (mode: boolean, reset: boolean) => {
    if (mode === demo) refresh(reset);
  };
  const remote = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(prefix(demo)))
      refresh(false);
  };
  listeners.add(local);
  window.addEventListener("storage", remote);
  return () => {
    listeners.delete(local);
    window.removeEventListener("storage", remote);
  };
}
