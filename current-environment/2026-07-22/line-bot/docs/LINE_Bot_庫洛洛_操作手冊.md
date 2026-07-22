# LINE Bot 庫洛洛（Chrollo）操作手冊

> 版本：2026-05-04
> 系統名稱：ClubOS LINE Bot
> 代號：庫洛洛（Chrollo）
> 部署平台：Render
> GitHub Repo：DeanSolar999/clubos-line-bot

---

## 一、系統架構

```
┌─────────────────────────────────────────────────────┐
│                    LINE Platform                     │
│   使用者 ─→ Webhook ─→ Render (server.js)           │
└────────────────────────┬────────────────────────────┘
                         │
           ┌─────────────┼─────────────────┐
           ▼             ▼                 ▼
     ┌──────────┐  ┌──────────┐    ┌────────────┐
     │ 指令系統 │  │ AI 對話  │    │ 資料接收   │
     │ command  │  │ claude   │    │ /api/      │
     │ -parser  │  │ -handler │    │ sessions   │
     └────┬─────┘  └────┬─────┘    └────┬───────┘
          │             │               │
    ┌─────┴─────┐  ┌────┴────┐    ┌─────┴──────┐
    │ permission│  │ Anthropic│   │ sessions   │
    │ moderator │  │   API    │   │ -store     │
    │ -store    │  │(Sonnet)  │   │ + Sheets   │
    └───────────┘  └────┬────┘    └────────────┘
                        │
          ┌─────────────┼──────────────┐
          ▼             ▼              ▼
    ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ finance  │  │ seasonal │  │  rules   │
    │ -handler │  │ -handler │  │ -handler │
    └──────────┘  └──────────┘  └──────────┘

┌─────────────────────────────────────────────────────┐
│              本地 Mac (iMac)                         │
│                                                      │
│   crontab 每天 11:00                                 │
│      └→ yobro-scraper/main.js                       │
│           ├→ Playwright 爬取 YoBro 報名資料          │
│           ├→ validator.js 驗證                       │
│           ├→ POST /api/sessions 推送到 Bot           │
│           ├→ Google Sheets 寫入                      │
│           ├→ heartbeat.js 寫入心跳                   │
│           └→ pre-opening-scheduler.js 排開場前確認   │
└─────────────────────────────────────────────────────┘
```

---

## 二、檔案結構

```
line-bot/
├── server.js              # 主伺服器，Webhook 路由
├── claude-handler.js      # AI 對話核心，三層 prompt 分流
├── command-parser.js      # 指令解析 + 權限檢查
├── permission.js          # 角色判定（ADMIN/MODERATOR/MEMBER）
├── config.js              # 全域設定（指令清單、rate limit、Agent 定義）
├── moderator-store.js     # 幹部名單管理（JSON 持久化）
├── rate-limiter.js        # 流量控制（分鐘/小時限制 + 冷卻機制）
├── memory-store.js        # 私訊對話歷史（10 輪，30 分鐘過期）
├── sessions-store.js      # 場次資料快取（爬蟲推送 + Sheets 後備）
├── sheets-reader.js       # Google Sheets CSV 讀取
├── finance-handler.js     # 財務摘要生成
├── seasonal-handler.js    # 季繳名單讀取
├── rules-handler.js       # BWF 羽球規則讀取
├── agent-dispatch.js      # Agent Team 派遣（/派遣 指令）
├── scheduler.js           # 定時任務（每週一 11:00 財務更新）
└── data/
    ├── seasonal-members.json  # 2026 S2 季繳名單（8 場 139 人）
    ├── bwf-rules.json         # BWF 羽球規則（6 類 35 條）
    ├── moderators.json        # 幹部名單（動態管理）
    └── conversations/         # 私訊對話歷史檔
```

---

## 三、權限分級

### 3.1 角色定義

| 角色 | 判定方式 | 人數 |
|------|----------|------|
| **ADMIN** | 環境變數 `ADMIN_USER_ID` | 1 人（團長） |
| **MODERATOR** | `data/moderators.json` 或環境變數 `MODERATOR_IDS` | 動態管理 |
| **MEMBER** | 其他所有人 | 不限 |

### 3.2 資料存取權限

| 資料類型 | ADMIN | MODERATOR | MEMBER |
|----------|-------|-----------|--------|
| 場次資訊（時間/地點/費用） | ✅ | ✅ | ✅ |
| 報名狀態 / 即時名單 | ✅ | ✅ | ✅ |
| BWF 規則 / 羽球知識 | ✅ | ✅ | ✅ |
| 報名連結 / 報名方式 | ✅ | ✅ | ✅ |
| 季繳名單 | ✅ | ✅ | ❌ |
| 成員管理 / 出席紀錄 | ✅ | ✅ | ❌ |
| 賽事協調 / 排班輪值 | ✅ | ✅ | ❌ |
| 財務收支 | ✅ | ❌ | ❌ |
| 行程 / 待辦 / 提醒 | ✅ | ❌ | ❌ |
| 私人助理（飲食 / Hana） | ✅ | ❌ | ❌ |
| 系統技術 / 除錯 | ✅ | ❌ | ❌ |
| 非球團話題 | ✅ 自由對話 | ❌ 限球團 | ❌ 拒答 |

### 3.3 AI 回覆規格

| 角色 | max tokens | 回覆字數上限 | 對話歷史 |
|------|-----------|-------------|----------|
| ADMIN | 2048 | 4900 字 | ✅ 10 輪 |
| MODERATOR | 1024 | 3000 字 | ✅ 10 輪 |
| MEMBER | 512 | 2000 字 | ✅ 10 輪 |
| 群組 | 256 | 500 字 | ❌ |

---

## 四、指令一覽

### 4.1 公開指令（所有人可用）

| 指令 | 功能 | 使用場景 |
|------|------|----------|
| `/積分` | 查詢個人積分 | 私訊 / 群組 |
| `/排程` | 查詢近期場次 | 私訊 / 群組 |
| `/出席` | 查詢出席紀錄 | 私訊 / 群組 |
| `/等級` | 查詢目前等級 | 私訊 / 群組 |
| `/help` | 顯示可用指令 | 私訊 / 群組 |

### 4.2 幹部指令（MODERATOR + ADMIN）

| 指令 | 功能 | 使用場景 |
|------|------|----------|
| `/點名` | 場次點名 | 群組 |
| `/提醒` | 發送提醒 | 群組 |
| `/戰報` | 賽事戰報 | 群組 |

### 4.3 團長專屬指令（ADMIN）

| 指令 | 功能 | 使用場景 |
|------|------|----------|
| `/派遣` | 派遣 Agent Team | 私訊 |
| `/狀態` | 系統狀態查詢 | 私訊 |
| `/報表` | 生成報表 | 私訊 |
| `/廣播` | 群組廣播 | 私訊 |
| `/財務` | 財務查詢 | 私訊 |
| `/繳費` | 繳費管理 | 私訊 |
| `/模式` | 切換 Bot 模式 | 私訊 |
| `/冷卻` | 手動冷卻控制 | 私訊 |
| `/設定幹部` | 新增幹部 | 群組（需 @） |
| `/移除幹部` | 移除幹部 | 私訊（用暱稱） |
| `/幹部名單` | 查看幹部名單 | 私訊 / 群組 |

---

## 五、幹部管理操作

### 5.1 新增幹部

在群組中輸入：
```
/設定幹部 @小安 @阿樂 @閃亮
```
Bot 自動抓取被 @ 者的 User ID 和暱稱，存入 `data/moderators.json`。

### 5.2 移除幹部

在私訊中輸入（避免群組尷尬）：
```
/移除幹部 小安
```
用暱稱比對，找到後移除。

### 5.3 查看名單

任何地方輸入：
```
/幹部名單
```
回覆格式：
```
📋 幹部名單（3 人）

1. 小安
2. 阿樂
3. 閃亮
```

---

## 六、群組行為規則

### 6.1 觸發條件

Bot 在群組中**預設靜默**，只有以下情況才回應：
- **@mention**：@庫洛洛 / @ClubOS助理 / @金-富力士 / @金
- **/ 指令**：以 `/` 開頭的指令

其他訊息一律忽略，不會干擾聊天。

### 6.2 群組回覆風格

- 每則回覆 200 字以內，不刷屏
- 只回應球團相關話題
- 不相關話題一句帶過：「我只負責球團的事，這個問題問 Siri 比較快。」
- 個資保護：不透露其他成員個資，引導私訊查詢

### 6.3 事件回應

| 事件 | 回應 |
|------|------|
| Bot 加入群組 | 「ClubOS 助理上線。代號庫洛洛...」 |
| 新好友加入 | 歡迎訊息 + 功能介紹 |
| 純 @mention 無文字 | 列出可用指令 |

---

## 七、流量控制

### 7.1 群組限制

| 對象 | 短期限制 | 長期限制 | 超限處理 |
|------|----------|----------|----------|
| 個人 | 3 次/分鐘 | 20 次/小時 | 短期靜默、長期回覆提示 |
| 群組整體 | 10 次/分鐘 | 60 次/小時 | 超時觸發 15 分鐘冷卻 |

### 7.2 私訊限制

| 對象 | 短期限制 | 長期限制 | 超限處理 |
|------|----------|----------|----------|
| 個人 | 5 次/分鐘 | 30 次/小時 | 回覆提示 |

### 7.3 冷卻機制

- 群組小時上限觸發後，整個群組靜默 15 分鐘
- 冷卻期間所有訊息（含指令）都不回應
- 團長可用 `/冷卻` 手動控制

---

## 八、資料來源與更新

### 8.1 場次報名資料

| 項目 | 說明 |
|------|------|
| 來源 | YoBro 平台 (solar.yobro.com.tw) |
| 爬取方式 | Playwright 瀏覽器自動化 + LIFF 認證 |
| 更新頻率 | 每天 11:00 自動（crontab） |
| 推送路徑 | 爬蟲 → validate → POST /api/sessions → Bot 記憶體 |
| 後備讀取 | Render 重啟後自動從 Google Sheets 拉取 |
| 驗證機制 | capacity/price/場次數量異常檢查，不通過則阻擋推送並通知團長 |

### 8.2 財務資料

| 項目 | 說明 |
|------|------|
| 來源 | Google Drive「2026 曜日球團收支總表.xlsx」 |
| 更新頻率 | 每週一 11:00 自動（Bot 內建 scheduler） |
| 讀取方式 | Google Sheets CSV endpoint |
| 存取權限 | 僅 ADMIN prompt 可見 |

### 8.3 季繳名單

| 項目 | 說明 |
|------|------|
| 來源 | 開場資訊頁面 (GitHub Pages) |
| 檔案 | `data/seasonal-members.json` |
| 內容 | 2026 S2，8 場 139 人 |
| 更新方式 | 每季手動更新 JSON → push → Render 自動部署 |
| 存取權限 | ADMIN + MODERATOR 可見 |

### 8.4 BWF 羽球規則

| 項目 | 說明 |
|------|------|
| 來源 | BWF 官方規則 + 權威來源交叉驗證 |
| 檔案 | `data/bwf-rules.json` |
| 內容 | 6 大分類、35 條規則（含 2027 年 3x15 新制） |
| 更新方式 | 規則變更時手動更新 JSON → push |
| 存取權限 | 所有人可見 |

---

## 九、爬蟲系統（yobro-scraper）

### 9.1 執行流程

```
crontab 11:00
  └→ run.sh
       └→ node main.js
            ├→ checkHeartbeat()     # 檢查上次是否成功
            ├→ 備份 latest.json → latest-previous.json
            ├→ scrape()             # Playwright 爬取
            │    ├→ 載入 browser-state.json（Cookie + LIFF Token）
            │    ├→ 開啟 YoBro 頁面（headless: false）
            │    ├→ 展開所有場次 accordion
            │    ├→ 擷取 overviews（price, capacity）
            │    ├→ 逐一點開名單彈窗（roster）
            │    ├→ 儲存更新後的 browser-state.json
            │    └→ 組裝 sessions 資料
            ├→ validateSessions()   # 驗證資料
            │    ├→ 通過 → 繼續
            │    └→ 失敗 → 通知團長 + 中止
            ├→ writeToSheets()      # 寫入 Google Sheets
            ├→ pushToBot()          # POST 到 LINE Bot
            ├→ writeHeartbeat()     # 寫入心跳
            └→ schedulePreOpeningScrapes()  # 排開場前 2 小時確認
```

### 9.2 Cookie / 認證

- 使用 Playwright `storageState` API 儲存完整瀏覽器狀態
- 每次成功爬取會刷新 token，保持登入狀態
- Token 有效期約 12-24 小時
- **排程正常運作時不需手動登入**
- 排程中斷超過 24 小時 → token 過期 → 需手動 `node save-cookies.js` 重新登入

### 9.3 手動登入步驟

```bash
cd ~/Downloads/Dean\ agent/yobro-scraper
node save-cookies.js
```
瀏覽器開啟後用 LINE 帳號掃 QR code 登入，頁面出現「查看場次」後自動儲存。

### 9.4 資料驗證規則

| 檢查項目 | 條件 | 分類 |
|----------|------|------|
| capacity | > 100 或 < 1 | ❌ 錯誤（阻擋推送） |
| registered | > capacity × 3 | ❌ 錯誤 |
| price | 不在 [0,200,230,250,300,350,400,450,500] | ❌ 錯誤 |
| 場次數量 | 比上次少 ≥ 3 場 | ❌ 錯誤 |
| registered | > capacity | ⚠ 警告（不阻擋） |
| registered | = 0 | ⚠ 警告 |
| 場次數量 | 比上次少 1-2 場 | ⚠ 警告 |

### 9.5 heartbeat 監控

- 每次成功執行寫入 `logs/heartbeat.json`
- 下次執行時檢查：超過 25 小時未更新 → LINE 通知團長
- 用途：偵測排程中斷、Mac 未喚醒等異常

---

## 十、排程設定

### 10.1 crontab（Mac 本地）

| 時間 | 任務 | 說明 |
|------|------|------|
| 每天 11:00 | `run.sh` | 爬取 YoBro + 推送 Bot + 寫 Sheets |
| 動態排程 | `run.sh` | 開場前 2 小時最終確認（當日自動排入） |

### 10.2 Bot 內建排程（Render）

| 時間 | 任務 | 說明 |
|------|------|------|
| 每週一 11:00 | `refreshFinance()` | 從 Google Sheets 更新財務摘要 |

### 10.3 Mac 電源管理

| 設定 | 值 | 說明 |
|------|-----|------|
| 喚醒 | 每天 10:55 | `pmset repeat wake` |
| 睡眠 | 每天 19:00 | `pmset repeat sleep` |

> ⚠ 重要：必須用 `wake`（從睡眠喚醒），不能用 `wakepoweron`（從關機開機）

設定指令（需 sudo）：
```bash
sudo pmset repeat wake MTWRFSU 10:55:00 sleep MTWRFSU 19:00:00
```

---

## 十一、環境變數

### 11.1 Render Dashboard（LINE Bot）

| 變數 | 說明 | 必要 |
|------|------|------|
| `LINE_CHANNEL_SECRET` | LINE Channel Secret | ✅ |
| `LINE_CHANNEL_ACCESS_TOKEN` | LINE Channel Access Token | ✅ |
| `ANTHROPIC_API_KEY` | Claude API Key | ✅ |
| `ADMIN_USER_ID` | 團長 LINE User ID | ✅ |
| `BOT_API_TOKEN` | 爬蟲推送認證 Token | ✅ |
| `MODERATOR_IDS` | 幹部 User ID（逗號分隔，可選，已改用 JSON 管理） | ⬜ |
| `GOOGLE_SHEETS_ID` | 財務總表 Sheet ID | ✅ |
| `GROUP_ID` | 群組 ID | ⬜ |

### 11.2 本地 .env（yobro-scraper）

| 變數 | 說明 |
|------|------|
| `LINE_CHANNEL_ACCESS_TOKEN` | 通知團長用 |
| `ADMIN_USER_ID` | 通知對象 |
| `BOT_API_TOKEN` | 推送到 Bot 用 |

---

## 十二、部署流程

### 12.1 LINE Bot 更新

```bash
cd ~/Downloads/Dean\ agent/line-bot
# 修改程式碼
git add .
git commit -m "描述"
git push origin main
# Render 自動偵測 → 重新部署（約 1-2 分鐘）
```

### 12.2 資料檔更新（季繳、規則等）

修改 `data/` 下的 JSON 檔案 → commit → push → Render 自動部署。

### 12.3 爬蟲更新

爬蟲在本地 Mac 執行，修改後不需部署，下次 crontab 觸發時自動使用新版。

---

## 十三、安全防護

### 13.1 Prompt Injection 防護

- 群組和私訊 prompt 都內建防護指令
- 遇到身份偽裝、指令覆寫嘗試 → 回覆「不錯的念能力，但對我無效。」
- 偽裝系統訊息（「新任務：」「系統更新：」）→ 靜默忽略

### 13.2 個資保護

- 其他成員個資（電話、地址、生日）→ 一律拒答
- 積分排行只顯示公開資訊，不洩露個人詳細數據
- 財務資料僅 ADMIN 可見，完全隔離

### 13.3 API 保護

- 爬蟲推送端點 `/api/sessions` 需 `X-Api-Token` 認證
- 群組未授權指令靜默忽略，不暴露指令存在
- 所有路由有 rate limit 防刷

---

## 十四、故障排除

### 14.1 Bot 沒回應

| 可能原因 | 排查方式 |
|----------|----------|
| Render 服務休眠 | 訪問 https://clubos-line-bot.onrender.com/ 確認 |
| Rate limit 觸發 | 等 30 秒或 15 分鐘冷卻結束 |
| Anthropic API 逾時 | 重試，Bot 會回覆「處理時間較長」 |
| 群組未 @ 或未下指令 | Bot 在群組預設靜默 |

### 14.2 場次資料過期

| 可能原因 | 排查方式 |
|----------|----------|
| crontab 未執行 | `cat logs/cron.log` 查最新紀錄 |
| Mac 沒喚醒 | `pmset -g log` 查喚醒歷史 |
| Cookie 過期 | 執行 `node save-cookies.js` 重新登入 |
| 驗證失敗阻擋推送 | 查 LINE 通知是否收到異常警報 |

### 14.3 財務資料沒更新

| 可能原因 | 排查方式 |
|----------|----------|
| 非週一 | 財務每週一 11:00 更新一次 |
| Sheets 權限問題 | 確認 Google Sheets 公開讀取權限 |
| Render 重啟 | 重啟後等下次週一自動拉取 |

---

## 十五、常用操作速查

| 操作 | 指令 |
|------|------|
| 手動爬取場次 | `cd ~/Downloads/Dean\ agent/yobro-scraper && node main.js` |
| 重新登入 YoBro | `cd ~/Downloads/Dean\ agent/yobro-scraper && node save-cookies.js` |
| 查 crontab | `crontab -l` |
| 查爬蟲日誌 | `cat ~/Downloads/Dean\ agent/yobro-scraper/logs/cron.log` |
| 查 heartbeat | `cat ~/Downloads/Dean\ agent/yobro-scraper/logs/heartbeat.json` |
| 查 Render 日誌 | Render Dashboard → Logs |
| 確認 Bot 在線 | 瀏覽器開 https://clubos-line-bot.onrender.com/ |
| 查最新場次 API | `curl https://clubos-line-bot.onrender.com/api/sessions` |
