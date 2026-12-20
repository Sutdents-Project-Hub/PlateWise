import type { Space } from "./core";
// Simulated household records for demo mode.
export const homeDemo = (): Pick<Space, "waste" | "pantry" | "household"> => ({
  waste: [],
  pantry: [],
  household: { people: 4, meals: 10 },
});
