# ClubOS LINE Bot

曜日羽球團的 LINE Bot 系統，代號**庫洛洛（Chrollo）**。

## 功能概覽

### 核心系統
- **角色分層**：ADMIN（團長）/ MODERATOR（幹部）/ MEMBER（一般成員）
- **Claude AI 整合**：依角色提供不同深度的 AI 助理服務
- **Rate Limit**：四層限流防護（使用者分鐘/小時、群組分鐘/小時）
- **群組靜默模式**：只回應 @mention 或 /指令

### 指令系統

#### 公開指令（所有人）
| 指令 | 功能 |
|------|------|
| `/積分` | 查詢個人積分 |
| `/排程` | 查詢近期場次 |
| `/出席` | 查詢出席紀錄 |
| `/等級` | 查詢目前等級 |
| `/help` | 顯示可用指令 |
| `/myid` | 取得 LINE User ID |

#### 幹部指令（MODERATOR + ADMIN）
| 指令 | 功能 |
|------|------|
| `/點名` | 場次點名 |
| `/提醒` | 發送提醒 |
| `/戰報` | 場次戰報 |
| `/報名進度` | 曜日盃 TWO 各球團報名數據 |
| `/報名進度 更新` | 強制刷新報名快取 |
| `/查選手 [名字]` | 搜尋選手所在球團與隊伍 |
| `/賽事倒數` | 距曜日盃 TWO 剩餘天數 |
| `/待補強` | 賽事待補強項目清單 |
| `/積分試算` | 全部球團積分試算 |
| `/積分試算 [球團]` | 指定球團積分試算 |

#### 團長指令（ADMIN）
| 指令 | 功能 |
|------|------|
| `/派遣 [Agent] [任務]` | 派遣 Agent Team 執行任務 |
| `/狀態` | 系統狀態 |
| `/報表` | 生成報表 |
| `/廣播` | 群發訊息 |
| `/財務` | 財務查詢 |
| `/繳費` | 繳費管理 |
| `/設定幹部 @name` | 設定幹部權限 |
| `/移除幹部 name` | 移除幹部權限 |
| `/幹部名單` | 列出所有幹部 |

## 模組架構

```
server.js                    主入口：Express + LINE Webhook
├── config.js                全局配置（指令、角色、限制）
├── command-parser.js        指令解析與路由
├── permission.js            角色判定（ADMIN/MODERATOR/MEMBER）
├── rate-limiter.js          四層限流器
├── claude-handler.js        Claude API 整合（角色專屬 prompt）
├── agent-dispatch.js        Agent Team 派遣
├── memory-store.js          對話歷史（30 分鐘過期）
├── sessions-store.js        場次資料快取
├── moderator-store.js       動態幹部名單
├── scheduler.js             定時任務
├── finance-handler.js       Google Sheets 財務資料
├── seasonal-handler.js      季繳成員名單
├── rules-handler.js         BWF 羽球規則
├── competition-handler.js   曜日盃 TWO 賽事查詢模組
├── api-reader.js            LineChillBot API 讀取器
└── data/                    靜態資料
    ├── bwf-rules.json
    ├── seasonal-members.json
    ├── moderators.json
    └── conversations/
```

## 賽事查詢模組（competition-handler.js）

### 功能
- 即時讀取 9 份球團 Google Sheets 報名表
- 30 分鐘自動快取更新
- 支援曜日左右並排雙欄格式
- 賽事資訊自動注入 Claude prompt

### 資料來源

| 球團 | Google Sheets |
|------|--------------|
| 歡樂 | `1f68H-...` |
| 小羽宙 | `1A8BX-...` |
| 魄力 | `1c-gK-...` |
| 大船 | `1Yf4Q-...` |
| 狸貓拳 | `1L3Ij-...` |
| 蕩蕩 | `1vWqU-...` |
| 羽光 | `10V-L-...` |
| 曜日 | `18lrQ-...` |
| OPEN 組 | `1DB46-...` |

### 積分系統
- 基底分：青銅 0 / 白銀 100 / 黃金 200 / 白金 300
- 戰果加成：冠軍 +80 / 亞軍 +60 / 季軍 +40 / 六強 +30 / 次輪 +20
- 競技組特別加成：+20 BASE

## 部署

### 環境變數

| 變數 | 用途 |
|------|------|
| `LINE_CHANNEL_SECRET` | LINE SDK 簽章驗證 |
| `LINE_CHANNEL_ACCESS_TOKEN` | LINE 傳訊 API |
| `ADMIN_USER_ID` | 團長 LINE User ID |
| `ANTHROPIC_API_KEY` | Claude API |
| `FINANCE_SHEET_ID` | 財務 Google Sheets ID |
| `SESSIONS_SHEET_ID` | 場次 Google Sheets ID |

### 部署方式
- **平台**：Render
- **自動部署**：push 到 `main` 後自動重新部署

```bash
git push origin main
```

## Agent Team

| 角色 | 代號 | 模型 | 職責 |
|------|------|------|------|
| 酷拉皮卡 | kurapika | Opus | 戰術參謀 + 品質審查 + 賽事專案負責人 |
| 雷歐力 | leorio | Sonnet | 文案編輯 + 資料分析 |
| 奇犽 | killua | Haiku | 檔案操作 + 格式轉換 |
| 小傑 | gon | Sonnet | 時間排程 + 前端偵查 |
