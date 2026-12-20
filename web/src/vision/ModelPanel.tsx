import type { T } from "../ui";
import { bytes } from "./assets";
import { cancelLoad, loadModel, useModel } from "./client";

export function ModelPanel({ t }: { t: T }) {
  const { status, device, progress, online, cached } = useModel();
  const size = Math.ceil(bytes / 1e6);
  if (status === "ready")
    return (
      <small role="status">
        {t("裝置模型就緒", "On-device model ready")} · {device?.toUpperCase()}
      </small>
    );
  return (
    <div className="grid gap-2">
      {!cached && (
        <small>
          {t(
            "選填。從 Hugging Face 與 jsDelivr 下載後可離線使用。",
            "Optional. Download from Hugging Face and jsDelivr for offline use.",
          )}
        </small>
      )}
      {!online && !cached && (
        <p role="status">
          {t("目前離線，可略過下載。", "Offline. You can skip the download.")}
        </p>
      )}
      {status === "failed" && (
        <p className="error" role="alert">
          {t(
            "模型無法使用。請檢查網路、儲存空間或照片大小後重試。",
            "Model unavailable. Check your connection, storage or photo size and retry.",
          )}
        </p>
      )}
      {status === "loading" ? (
        <>
          <label>
            {t("載入中", "Loading")} {progress}%
            <progress className="w-full" max={100} value={progress} />
          </label>
          <button type="button" className="secondary" onClick={cancelLoad}>
            {t("取消載入", "Cancel loading")}
          </button>
        </>
      ) : (
        <button
          className="secondary"
          type="button"
          disabled={!online && !cached}
          onClick={() => loadModel(cached)}
        >
          {cached
            ? t("載入已快取模型", "Load cached model")
            : t(`下載模型（${size} MB）`, `Download model (${size} MB)`)}
        </button>
      )}
    </div>
  );
}
