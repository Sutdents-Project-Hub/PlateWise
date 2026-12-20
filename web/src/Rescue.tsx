import type { View } from "./ui";
export function Rescue({ t }: View) {
  return <section className="card">{t("尚未建置", "Not built yet")}</section>;
}
