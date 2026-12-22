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
    { label: t("分兩桶秤重", "Weigh two bins"), action: weigh },
    { label: t("看看可以改什麼", "See what to change"), action: review },
    {
      label: t("規劃明天的活動午餐", "Plan tomorrow's event lunch"),
      action: plan,
    },
  ];

  return (
    <section className="card demoIntro" aria-labelledby="demo-intro-title">
      <div className="row">
        <h2 id="demo-intro-title">{t("三步試用", "Try the demo")}</h2>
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
          "分開秤學校午餐的未供應量和餐盤剩食，找出該改什麼、下一餐煮多少。",
          "Weigh unserved school lunch and plate waste separately to see what to change and how much to cook next.",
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
