import { z } from "zod";

const schema = z.object({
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
export const noteId = ({ meal, dish, kind }: Target) =>
  JSON.stringify([meal, dish, kind]);
const key = (demo: boolean) =>
  "platewise.station.v1." + (demo ? "demo" : "live");
export const receiptKey = (demo: boolean) =>
  "platewise-station-" + (demo ? "demo" : "live");
const listeners = new Set<(demo: boolean, reset: boolean) => void>();
const fallback = new Map<boolean, Record<string, Note>>();

function load(demo: boolean) {
  const notes: Record<string, Note> = {};
  try {
    const raw = JSON.parse(localStorage.getItem(key(demo)) ?? "{}");
    for (const value of Object.values(raw)) {
      const result = schema.safeParse(value);
      if (result.success) notes[noteId(result.data)] = result.data;
    }
  } catch {
    /* Missing or damaged storage. */
  }
  return { ...notes, ...fallback.get(demo) };
}
export const readNotes = (demo: boolean) => Object.values(load(demo));
function publish(demo: boolean, notes: Record<string, Note>, reset = false) {
  try {
    if (Object.keys(notes).length)
      localStorage.setItem(key(demo), JSON.stringify(notes));
    else localStorage.removeItem(key(demo));
    fallback.delete(demo);
  } catch {
    fallback.set(demo, notes);
  }
  listeners.forEach((fn) => fn(demo, reset));
}
export function writeNote(demo: boolean, note: Note) {
  const notes = load(demo);
  notes[noteId(note)] = note;
  publish(demo, notes);
}
export function removeNote(demo: boolean, target: Target, expected?: Note) {
  const notes = load(demo),
    id = noteId(target);
  if (
    expected &&
    (notes[id]?.at !== expected.at || notes[id]?.reason !== expected.reason)
  )
    return;
  delete notes[id];
  publish(demo, notes);
}
export function clearNotes(simulated: boolean) {
  try {
    sessionStorage.removeItem(receiptKey(simulated));
  } catch {
    /* Storage unavailable. */
  }
  publish(simulated, {}, true);
}
export function subscribe(demo: boolean, refresh: (reset: boolean) => void) {
  const local = (mode: boolean, reset: boolean) => {
    if (mode === demo) refresh(reset);
  };
  const remote = (event: StorageEvent) => {
    if (event.key === key(demo) || event.key === null) refresh(false);
  };
  listeners.add(local);
  window.addEventListener("storage", remote);
  return () => {
    listeners.delete(local);
    window.removeEventListener("storage", remote);
  };
}
