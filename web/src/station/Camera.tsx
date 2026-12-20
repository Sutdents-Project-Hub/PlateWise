import { useEffect, useRef, useState } from "react";
import { local, type T } from "../ui";

export type Recognise = (
  image: ImageBitmap,
  menu: string[],
) => Promise<{ dish: string | null; score: number }>;
function difference(a: number[], b: number[]) {
  return a.reduce((total, x, i) => total + Math.abs(x - b[i]), 0) / a.length;
}

export function Camera({
  t,
  recognise,
  menu,
  choose,
}: {
  t: T;
  recognise?: Recognise;
  menu: string[];
  choose: (dish: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<AbortController | null>(null);
  const [state, set] = useState<
    "off" | "starting" | "ready" | "present" | "failed"
  >("off");
  const [hint, suggest] = useState<string | null>(null);
  useEffect(() => () => session.current?.abort(), []);
  async function start() {
    const control = new AbortController();
    session.current = control;
    const signal = control.signal;
    set("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      const stop = () => stream.getTracks().forEach((track) => track.stop());
      const player = video.current;
      if (signal.aborted || !player) {
        stop();
        return;
      }
      signal.addEventListener("abort", () => {
        stop();
        player.srcObject = null;
      });
      function fail() {
        if (!signal.aborted) {
          control.abort();
          set("failed");
          suggest(null);
        }
      }
      stream.getVideoTracks()[0].addEventListener("ended", fail, { signal });
      player.srcObject = stream;
      await player.play();
      if (signal.aborted) return;
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 24;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw Error();
      let empty: number[] | undefined,
        previous: number[] | undefined,
        still = 0,
        present = false,
        epoch = 0;
      async function capture(id: number) {
        if (!recognise || !player) return;
        try {
          const image = await createImageBitmap(player);
          try {
            if (signal.aborted || id !== epoch) return;
            const result = await recognise(image, [...menu]);
            if (
              !signal.aborted &&
              id === epoch &&
              result.dish &&
              menu.includes(result.dish) &&
              Number.isFinite(result.score)
            )
              suggest(result.dish);
          } finally {
            image.close();
          }
        } catch {
          /* Tray presence still works without recognition. */
        }
      }
      const timer = window.setInterval(() => {
        if (player.readyState < 2) return;
        try {
          ctx.drawImage(player, 0, 0, 32, 24);
          const pixels = ctx.getImageData(0, 0, 32, 24).data;
          const frame = Array.from(
            { length: 768 },
            (_, i) =>
              (pixels[i * 4] * 3 + pixels[i * 4 + 1] * 6 + pixels[i * 4 + 2]) /
              10,
          );
          still = previous && difference(previous, frame) < 4 ? still + 1 : 0;
          previous = frame;
          if (still < 3) return;
          if (!empty) {
            empty = frame;
            set("ready");
            return;
          }
          const change = difference(empty, frame);
          if (!present && change > 18) {
            present = true;
            set("present");
            void capture(++epoch);
          }
          if (present && change < 10) {
            epoch++;
            present = false;
            set("ready");
            suggest(null);
          }
        } catch {
          fail();
        }
      }, 180);
      signal.addEventListener("abort", () => window.clearInterval(timer));
    } catch {
      if (!signal.aborted) {
        control.abort();
        set("failed");
      }
    }
  }
  const active = state !== "off" && state !== "failed";
  return (
    <div className="space-y-2">
      <p className="text-sm">
        {t(
          "只拍空檯面和餐盤，避開人臉。影像只在記憶體處理，不儲存、不上傳。",
          "Aim at the empty surface, then trays only. Keep faces out. Frames stay in memory and are discarded. No storage or uploads.",
        )}
      </p>
      <video
        className="rounded-xl w-full max-h-52"
        hidden={!active}
        muted
        playsInline
        ref={video}
      />
      <button
        className="secondary"
        onClick={() => {
          if (active) {
            session.current?.abort();
            set("off");
            suggest(null);
          } else void start();
        }}
      >
        {active
          ? t("關閉相機", "Stop camera")
          : t("開啟相機輔助", "Start camera assist")}
      </button>
      <p role="status">
        {
          {
            off: "",
            starting: t("請保持檯面淨空", "Keep the surface clear"),
            ready: t("請放上餐盤", "Place a tray"),
            present: t("偵測到餐盤，請確認菜色", "Tray present. Check dish."),
            failed: t(
              "無法使用相機，請檢查裝置及權限。",
              "Camera unavailable. Check device and permission.",
            ),
          }[state]
        }
      </p>
      {hint && (
        <button className="secondary" onClick={() => choose(hint)}>
          {t("選用建議菜色", "Use suggestion")} · {local(hint, t)}
        </button>
      )}
    </div>
  );
}
