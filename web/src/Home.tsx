import { Dining } from "./Dining";
import type { View } from "./ui";
export function Home(props: View) {
  return <Dining {...props} />;
}
