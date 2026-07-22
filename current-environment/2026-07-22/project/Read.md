# ClubOS — 曜日羽球團管理系統
> 最後更新：2026-05-02

---

## 專案總覽

ClubOS 是曜日羽球團的社群管理系統，整合 LINE Bot、Google Sheets、RemoteTrigger 與 Agent Team，實現場地管理、財務追蹤、成員積分等自動化營運。

### 資料夾結構

```
Dean agent/
├── CLAUDE.md              # AI 助理永久規則（每次對話自動載入）
├── Read.md                # 本檔案
├── line-bot/              # LINE Bot 原始碼（部署於 Render）
├── yobro-scraper/         # 場次資料爬蟲
├── clubos-starter-kit/    # 前端 Starter Kit
├── Agent team/            # Agent 分身定義檔與派遣紀錄
├── 財務管理/              # 財務報表與儀表板
├── 工作報表/              # 每日工作日誌
└── 曜日羽球團/            # 球團營運文件
```

---

## LINE Bot（庫洛洛 / ClubOS 助理）

**部署位置：** Render Free tier
**服務 URL：** `https://clubos-line-bot.onrender.com`
**GitHub Repo：** `DeanSolar999/clubos-line-bot`（Private）

### 核心檔案

| 檔案 | 功能 |
|------|------|
| `server.js` | Express 伺服器 + LINE Webhook + 路由 |
| `claude-handler.js` | Anthropic API 呼叫 + System Prompt |
| `config.js` | 指令清單、Agent 定義、Rate Limit 設定 |
| `command-parser.js` | 斜線指令解析 + 權限判斷 |
| `permission.js` | ADMIN / MODERATOR / MEMBER 角色判定 |
| `rate-limiter.js` | 群組 + 私訊流量控制 |
| `finance-handler.js` | Google Sheets CSV 財務資料動態抓取 |
| `sheets-reader.js` | Google Sheets CSV 場次資料讀取 |
| `sessions-store.js` | 場次資料記憶體儲存 |
| `scheduler.js` | 排程器（每週一 11:00 財務更新） |
| `memory-store.js` | 私訊對話歷史紀錄 |
| `agent-dispatch.js` | Agent Team 派遣邏輯 |

### 使用者指令

| 指令 | 權限 | 功能 |
|------|------|------|
| `/積分` | 全員 | 查個人積分 |
| `/排程` | 全員 | 查近期場次 |
| `/出席` | 全員 | 查出席紀錄 |
| `/等級` | 全員 | 查目前等級 |
| `/help` | 全員 | 顯示可用指令 |
| `/財務` | ADMIN | 財務查詢與分析 |
| `/繳費` | ADMIN | 繳費狀態查詢 |
| `/派遣` | ADMIN | 派遣 Agent Team |
| `/狀態` | ADMIN | 系統狀態 |
| `/報表` | ADMIN | 報表生成 |
| `/廣播` | ADMIN | 群發訊息 |

### 環境變數（Render Dashboard）

| 變數 | 用途 |
|------|------|
| `LINE_CHANNEL_SECRET` | LINE SDK 簽章驗證 |
| `LINE_CHANNEL_ACCESS_TOKEN` | LINE 傳訊 API |
| `ADMIN_USER_ID` | 團長 LINE User ID |
| `ANTHROPIC_API_KEY` | Claude API 呼叫 |
| `BOT_API_TOKEN` | 場次資料推送驗證 |
| `SESSIONS_SHEET_ID` | 場次 Google Sheets ID |
| `FINANCE_SHEET_ID` | 財務 Google Sheets ID |

---

## RemoteTrigger（雲端遠端代理）

7 個 Trigger 已建置，透過 Anthropic API 遠端執行，可存取 Google Drive MCP。

| Trigger | 用途 | 權限 |
|---------|------|------|
| member-lookup | 成員查詢 | 全員 |
| attendance-report | 出席統計 | 全員 |
| score-update | 積分管理 | 全員 |
| tier-summary | 等級統計 | 全員 |
| announcement-draft | 公告撰稿 | 全員 |
| payment-check | 繳費查詢 | ADMIN |
| finance-report | 財務分析 | ADMIN |

---

## Agent Team（AI 分身團隊）

代號庫洛洛（Chrollo）為主對話指揮中心，調度 4 位 Agent 分身。

| 代號 | 角色 | 模型 | 職責 |
|------|------|------|------|
| 🔴 酷拉皮卡 | 戰術參謀 + 品質審查官 | Opus | 深度推理、安全審查 |
| 🔵 雷歐力 | 文案編輯 + 資料分析師 | Sonnet | 文案、數據分析 |
| 🟢 小傑 | 時間與排程總管 | Sonnet | 排程規劃 |
| 🟡 奇犽 | 跑腿小弟 | Haiku | 檔案操作、格式轉換 |

---

## Claude Code 指令

| 指令 | 功能 |
|------|------|
| `/help` | 顯示所有可用指令 |
| `/model` | 切換 AI 模型 |
| `/fast` | 開啟／關閉 Fast Mode |
| `/clear` | 清除對話（任務切換用） |
| `/compact` | 壓縮對話歷史（長對話節省 context） |
| `/review` | PR code review |
| `/loop` | 重複執行任務 |
| `/schedule` | 建立排程任務 |

---

## 工作排程

### 架構概覽

```
Mac 本機 (launchd)              Render 雲端 (LINE Bot)
┌────────────────────┐         ┌────────────────────────┐
│  YoBro 爬蟲         │──推送──▶  /api/sessions          │
│  每日 11:00         │         │                        │
│                    │         │  財務更新                │
│  開場前確認          │──推送──▶  每週一 11:00            │
│  開打前 2 小時       │         │                        │
└────────────────────┘         └────────────────────────┘
```

### 排程時間總表

| 時間 | 任務 | 執行環境 | 頻率 |
|------|------|----------|------|
| 每日 11:00 | YoBro 場次爬取 + 推送 | Mac 本機 (launchd) | 每日 |
| 當日開打前 2hr | 開場前名單最終確認 | Mac 本機 (at) | 有場次時 |
| 每週一 11:00 | 財務資料更新 | Render (setInterval) | 每週 |

### 1. YoBro 場地爬蟲（本機 launchd）

- **排程設定：** `~/Library/LaunchAgents/com.clubos.yobro-scraper.plist`
- **執行腳本：** `yobro-scraper/run.sh` → `node main.js`
- **執行時間：** 每日 11:00（台北時間）
- **工作流程：** 爬取 YoBro 場次 → 寫入 Google Sheets → 推送至 LINE Bot `/api/sessions`
- **日誌：** `yobro-scraper/logs/launchd-out.log`、`launchd-err.log`
- **Cookie 過期：** 爬蟲偵測到過期會 LINE 通知團長，需手動 `npm run save-cookies`

### 2. 開場前最終確認（本機 at 指令）

- **排程邏輯：** `yobro-scraper/pre-opening-scheduler.js`
- **觸發方式：** 每日 11:00 爬蟲完成後，自動用 `at` 排程當日場次
- **執行時間：** 各場次開打前 2 小時
- **工作內容：** 重新爬取最新報名名單，推送至 LINE Bot
- **前置條件：** macOS 需啟用 atrun daemon
  ```bash
  sudo launchctl load -w /System/Library/LaunchDaemons/com.apple.atrun.plist
  ```

### 3. 財務資料更新（Render 雲端）

- **排程邏輯：** `line-bot/scheduler.js`（`setInterval` 每分鐘檢查）
- **執行時間：** 每週一 11:00（台北時間）
- **執行模組：** `line-bot/finance-handler.js` → `refreshFinance()`
- **工作內容：** 從 Google Drive 讀取「彙整總表」分頁，更新 LINE Bot 財務快取
- **防重複：** `weekKey()` 確保同一週只執行一次

### 相關檔案索引

| 檔案 | 用途 |
|------|------|
| `yobro-scraper/main.js` | 爬蟲主程式 |
| `yobro-scraper/run.sh` | 爬蟲啟動腳本 |
| `yobro-scraper/pre-opening-scheduler.js` | 開場前排程邏輯 |
| `line-bot/scheduler.js` | Render 端排程器 |
| `line-bot/finance-handler.js` | 財務資料讀取模組 |
| `~/Library/LaunchAgents/com.clubos.yobro-scraper.plist` | launchd 設定檔 |

---

## MCP 工具

| 名稱 | 用途 |
|------|------|
| firecrawl | 網頁爬取與內容擷取 |
| filesystem | 本地檔案存取 |
| playwright | 瀏覽器自動化 |
| google-workspace | Google Drive / Gmail / Calendar |

---

## 備註

- 設定檔：`~/.claude/settings.json`
- Agent 定義檔：`~/.claude/agents/`
- 記憶系統：`~/.claude/projects/-Users-dean-Downloads-Dean-agent/memory/`
- 永久規則寫在 `CLAUDE.md`，動態資訊存在 memory
