# LINE Bot 整合方案評估

> 日期：2026-04-27
> 現況：AI Bot（金-富力士）已上線於 Render，官方帳號（曜日羽球團）829 好友

---

## 現有資源

| 帳號 | 平台 | 用途 | 好友數 |
|------|------|------|--------|
| 曜日羽球團 | LINE Official Account（高用量） | 群發公告、報名、圖文訊息 | 829 |
| 金-富力士 | LINE Messaging API | AI 互動、場地查詢、指令回應 | 少量 |

---

## 三個方案

### 方案 A：Bot 搬到官方帳號

829 人直接能用，換 Webhook + Channel Key 就完成。

| 項目 | 說明 |
|------|------|
| LINE 月費 | 不變（回覆訊息免費） |
| API 月費 | 約 NT$300-800 |
| 開發工作量 | 低 |
| 團員體驗 | 好 |
| 風險 | 原有自動回應會被 Webhook 覆蓋 |

### 方案 B：兩個帳號分開

維持現狀，官方帳號管公告，金-富力士管 AI。

| 項目 | 說明 |
|------|------|
| LINE 月費 | 不變 |
| API 月費 | 約 NT$100-300 |
| 開發工作量 | 零 |
| 團員體驗 | 普通（需另外加好友） |
| 風險 | 最低 |

### 方案 C：混合模式

官方帳號接 AI，加入判斷邏輯區分 AI 回覆與人工流程。

| 項目 | 說明 |
|------|------|
| LINE 月費 | 不變 |
| API 月費 | 約 NT$400-1,000 |
| 開發工作量 | 中 |
| 團員體驗 | 最好 |
| 風險 | 開發較複雜，需設計 fallback |

---

## 團長待辦事項

### 不論選哪個方案，都要先完成

- [ ] **確認 Render 的 ANTHROPIC_API_KEY**
  - 到 https://dashboard.render.com/ → clubos-line-bot → Environment
  - 確認 `ANTHROPIC_API_KEY` 是最新的 Key
  - 如果不確定，到 https://console.anthropic.com/ 建一組新的替換

### 方案 A 需要做的事

1. **取得官方帳號的 Channel Secret 與 Channel Access Token**
   - 到 LINE Developers (https://developers.line.biz/)
   - 找到「曜日羽球團」對應的 Channel
   - 複製 Channel Secret 和 Channel Access Token
2. **更新 Render 環境變數**
   - `LINE_CHANNEL_SECRET` → 官方帳號的 Channel Secret
   - `LINE_CHANNEL_ACCESS_TOKEN` → 官方帳號的 Token
3. **設定 Webhook URL**
   - 在 LINE Developers 的官方帳號 Channel 設定中
   - Webhook URL 填入：`https://clubos-line-bot.onrender.com/webhook`
   - 開啟「Use webhook」
4. **關閉官方帳號的自動回應**
   - LINE Official Account Manager → 自動回應 → 關閉
   - 避免自動回應和 AI 回覆衝突
5. **測試**
   - 私訊官方帳號，確認 AI 回覆正常
   - 在群組 @曜日羽球團，確認群組回應正常

### 方案 B 需要做的事

- [ ] 維持現狀，無需額外操作
- [ ] （選擇性）在官方帳號公告中介紹金-富力士，引導團員加好友

### 方案 C 需要做的事

1. 完成方案 A 的所有步驟
2. **額外開發**：在 server.js 加入訊息分流邏輯
   - 偵測「報名」「繳費」等關鍵字 → 回覆報名連結（不走 AI）
   - 其他問題 → 走 AI 回覆
   - AI 無法回應時 → fallback 提示訊息
3. 測試分流邏輯是否正確

---

## 建議

**CP 值最高：方案 A**
- 幾乎零開發成本，換三組 Key 就讓 829 人用上 AI
- 先跑方案 A，穩定後再視需求升級為方案 C

**最保守：方案 B**
- 不動現有系統，風險最低，但 AI 功能觸及率低
