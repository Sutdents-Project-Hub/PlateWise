import { ArrowRight, X } from "lucide-react";
import type { T } from "../ui";

export function DemoIntro({
  t,
  dismiss,
  weigh,
  review,
  plan,
}: {
  t: T;
  dismiss: () => void;
  weigh: () => void;
  review: () => void;
  plan: () => void;
}) {
  const steps = [
    { label: t("記錄兩種剩食", "Log two kinds of leftovers"), action: weigh },
    { label: t("看看可以改什麼", "See what to change"), action: review },
    {
      label: t("規劃下一次活動午餐", "Plan the next event lunch"),
      action: plan,
    },
  ];

  return (
    <section className="card demoIntro" aria-labelledby="demo-intro-title">
      <div className="row">
        <h2 id="demo-intro-title">
          {t(
            "兩種午餐剩食，兩種改法",
            "Two kinds of lunch waste, two different fixes",
          )}
        </h2>
        <button
          type="button"
          className="demoDismiss"
          aria-label={t("關閉示範導覽", "Dismiss demo guide")}
          onClick={dismiss}
        >
          <X aria-hidden="true" />
        </button>
      </div>
      <p className="demoPosition">
        {t(
          "把沒打出去的菜和盤裡沒吃完的分開記，看出該改什麼、下一餐煮多少。",
          "Log what was never served apart from what came back on plates. See what to change and how much to cook next.",
        )}
      </p>
      <ol className="demoSteps">
        {steps.map(({ label, action }, i) => (
          <li key={label}>
            <button type="button" onClick={action}>
              <span className="demoStepNumber" aria-hidden="true">
                {i + 1}
              </span>
              {label}
              <ArrowRight aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
      <small>
        {t("示範數字皆為模擬。", "All demo figures are simulated.")}
      </small>
    </section>
  );
}
