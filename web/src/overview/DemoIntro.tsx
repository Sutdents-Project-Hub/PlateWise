import { X } from "lucide-react";
import { Scene } from "../pictures";
import type { T } from "../ui";

export function DemoIntro({
  t,
  dismiss,
  weigh,
  review,
  plan,
  share,
}: {
  t: T;
  dismiss: () => void;
  weigh: () => void;
  review: () => void;
  plan: () => void;
  share: () => void;
}) {
  const steps = [
    {
      scene: "weigh",
      label: t("記錄兩種剩食", "Log two kinds of leftovers"),
      action: weigh,
    },
    {
      scene: "see",
      label: t("看看可以改什麼", "See what to change"),
      action: review,
    },
    {
      scene: "plan",
      label: t("規劃下一次活動午餐", "Plan the next event lunch"),
      action: plan,
    },
    {
      scene: "share",
      label: t("把沒動過的食物交出去", "Pass on untouched food"),
      action: share,
    },
  ] as const;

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
          "點一個步驟試試看。示範數字皆為模擬。",
          "Tap a step to try it. All demo figures are simulated.",
        )}
      </p>
      <ol className="demoSteps">
        {steps.map(({ scene, label, action }, i) => (
          <li key={scene}>
            <button type="button" onClick={action}>
              <span className="demoStepNumber" aria-hidden="true">
                {i + 1}
              </span>
              <Scene name={scene} />
              {label}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
