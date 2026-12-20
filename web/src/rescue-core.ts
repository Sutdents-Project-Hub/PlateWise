import type { Space } from "./core";
// Simulated partners and surplus for demo mode.
export const rescueDemo = (): Pick<Space, "partners" | "surplus"> => ({
  partners: [],
  surplus: [],
});
