# PlateWise 網頁

Node.js 24、pnpm。從本目錄執行 `pnpm install --frozen-lockfile`。這是無後端的靜態 PWA，無須金鑰或環境變數。

- 修改介面用 `pnpm dev`。離線測試請改用正式建置。
- `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 分別檢查規則、型別、核心行為及靜態輸出。
- `pnpm preview --host 127.0.0.1 --port 4187 --strictPort` 後開啟 http://127.0.0.1:4187 。首次載入完成後可離線使用。Ctrl+C 停止預覽。變更版本後關閉所有舊分頁再開啟，讓新快取生效。

入口 main.tsx 處理頁面與本機持久化。Overview、Meals、Plan、Dining 各自管理畫面。src/core.ts 定義資料格式與計算，forecast.ts 和 photo.ts 提供模型。public/ 的校園與標誌是專案自製 SVG。
