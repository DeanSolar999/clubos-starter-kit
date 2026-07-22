# ClubOS LINE Bot — 開發指引

## 1. 系統定位

曜日羽球團的 AI 助理系統，代號**庫洛洛（Chrollo）**。
服務兩個通道：庫洛洛 Bot（直連）和 曜日助理（官方帳號，透過 /api/chat proxy）。

## 2. 部署

- 平台：Render Free Tier
- 自動部署：push 到 `main` 分支即觸發
- 推送指令：`git pull --no-rebase origin main && git push origin main`
  （遠端可能有自動 commit，先 pull 再 push 避免被拒）

## 3. 回覆攔截優先序

所有入口（群組 webhook、私訊 webhook、/api/chat）統一流程：

```
訊息進來
  ↓
① 關鍵字比對（keyword-replies.json）→ 命中 → 純文字回覆，$0
  ↓ 未命中
② 強度推薦（intensity-handler.js）→ 命中 → 場次排名回覆，$0
  ↓ 未命中
③ Claude AI → 依角色 prompt 生成，消耗 token
```

## 4. 角色分層

| 角色 | 判定 | Claude 輸出上限 |
|---|---|---|
| ADMIN | userId === ADMIN_USER_ID（.env） | 2048 tokens |
| MODERATOR | MODERATOR_IDS（.env）或動態設定 | 1024 tokens |
| MEMBER | 其他所有人 | 512 tokens |
| GROUP | isGroup === true | 256 tokens |
| OFFICIAL | source === 'official'（曜日助理） | 512 tokens |

## 5. 關鍵字系統

**規則檔**：`data/keyword-replies.json`
**特性**：handler 每次重讀，不需重新部署即生效

**格式：**
```json
{
  "id": "唯一識別碼",
  "keywords": ["關鍵字1", "關鍵字2"],
  "text": "回覆文字，\\n 換行"
}
```

**設計規則：**
- 關鍵字至少 3 字，避免誤攔
- 不加相對詞（強一點、簡單等），讓 Claude 處理
- 回覆文字不得包含自身關鍵字（避免 altText 觸發迴圈）
- Answer-first：先確認回覆文字正確，再設計關鍵字

**目前清單（7 則）：**
| ID | 主題 |
|---|---|
| nickname-guide | 暱稱修改 |
| registration-flow | 首次報名流程 |
| registration-friend | 幫朋友報名 |
| registration-time | 報名開放時間 |
| registration-cancel | 取消規定 |
| registration-waitlist | 備取機制 |
| registration-reset | 帳號重置 |

## 6. 強度推薦關鍵字

檔案：`intensity-handler.js`

| 等級 | 關鍵字 |
|---|---|
| 🟢 青銅 | 初階、初學、新手、入門、基礎、初街、偏初階、剛學、剛開始打 |
| 🔴 白銀 | 中階、普通、一般、中間程度、不強不弱 |
| 🟡 黃金 | 進階、高手、有程度、打很久 |
| 🔵 白金 | 頂尖、菁英、競技、高階、大神、很強、超強、厲害、老手、強手 |

計算：正取名額中目標強度佔比，前 3 高場次，同比例優先費用低者。

## 7. 資訊來源

| 模組 | 內容 | 更新方式 |
|---|---|---|
| `claude-handler.js` CLUB_DATA | 場次、地點、費用（hardcoded） | 改程式碼 |
| `sessions-store.js` | 即時報名名單、強度、備取 | API 自動 |
| `finance-handler.js` | 財務摘要 | Google Sheets CSV |
| `data/羽球規則.json` | BWF 規則 | 手動 |
| `data/報名系統指南.md` | 報名系統操作說明 | 手動 |
| `data/季繳名單.json` | 季繳成員 | 手動 |
| `data/關鍵字回覆.json` | 關鍵字固定回覆 | 手動，熱更新 |

## 8. 曜日助理（官方帳號）限制

- 走 `/api/chat` proxy，**無法傳送 Flex Message**，只能純文字
- 無角色分層（所有用戶走 OFFICIAL prompt）
- 無對話記憶
- 無財務資料
- 群組模式（buildOfficialGroupPrompt）未載入報名指南和 BWF 規則

## 9. 成本估算（claude-sonnet-4-6）

| 情境 | 單次成本 |
|---|---|
| 關鍵字攔截 | $0 |
| 強度推薦 | $0 |
| 群組 Claude | ~$0.015 USD |
| 私訊 Claude | ~$0.022 USD |
| 團長 Claude | ~$0.048 USD |

## 10. 環境變數

| 變數 | 用途 |
|---|---|
| LINE_CHANNEL_SECRET | LINE SDK 簽章驗證 |
| LINE_CHANNEL_ACCESS_TOKEN | LINE 傳訊 API |
| ADMIN_USER_ID | 團長 LINE User ID |
| ANTHROPIC_API_KEY | Claude API |
| MODERATOR_IDS | 幹部 ID（逗號分隔） |
| FINANCE_SHEET_ID | 財務 Google Sheets |
| CLUBOS_API_TOKEN | /api/chat 驗證 token |
