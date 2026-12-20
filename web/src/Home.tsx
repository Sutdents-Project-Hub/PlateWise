import { useId, useState } from "react";
import { Dining } from "./Dining";
import { Pantry } from "./home/Pantry";
import { Progress } from "./home/Progress";
import { HomeReminders, Shopping } from "./home/Shopping";
import { WasteHistory, WasteLog } from "./home/WasteLog";
import type { View } from "./ui";
import "./home/home.css";

const tabs = ["week", "shopping", "dining"] as const;
type Tab = (typeof tabs)[number];

export function Home(props: View) {
  const [tab, setTab] = useState<Tab>("week");
  const id = useId();
  const { t } = props;
  const labels = {
    week: t("本週", "This week"),
    shopping: t("購物", "Shopping"),
    dining: t("外食", "Dining out"),
  };

  return (
    <div className="household">
      <div
        className="home-tabs"
        role="tablist"
        aria-label={t("家庭頁面", "Household views")}
      >
        {tabs.map((name, index) => (
          <button
            key={name}
            id={id + name}
            type="button"
            role="tab"
            aria-selected={name === tab}
            aria-controls={id + name + "-panel"}
            tabIndex={name === tab ? 0 : -1}
            onClick={() => setTab(name)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % tabs.length
                  : event.key === "ArrowLeft"
                    ? (index + tabs.length - 1) % tabs.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? tabs.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              setTab(tabs[next]);
              document.getElementById(id + tabs[next])?.focus();
            }}
          >
            {labels[name]}
          </button>
        ))}
      </div>
      {tabs.map((name) => (
        <div
          key={name}
          className="home-panel"
          role="tabpanel"
          id={id + name + "-panel"}
          aria-labelledby={id + name}
          hidden={name !== tab}
        >
          {name === "week" ? (
            <>
              <div className="home-week-grid">
                <WasteLog {...props} />
                <Progress t={t} data={props.data} />
              </div>
              <Pantry {...props} />
              <WasteHistory {...props} />
            </>
          ) : name === "shopping" ? (
            <Shopping {...props} />
          ) : (
            <>
              <HomeReminders t={t} data={props.data} dining />
              <Dining {...props} />
            </>
          )}
        </div>
      ))}
    </div>
  );
}
