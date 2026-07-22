# 曜日羽球團 ClubOS 設定總覽

> 彙整曜日羽球團管理系統的完整架構、資源連結、設定規則與歷程紀錄
> 最後更新：2026-05-13

---

## 一、社群基本資料

| 項目 | 內容 |
|------|------|
| 社群名稱 | 曜日羽球團 |
| 主題世界觀 | 《獵人》Hunter x Hunter |
| 成員識別 | 獵人執照號碼（ID） |
| 等級制度 | 白金 / 黃金 / 白銀 / 青銅 |
| 資料庫格式 | Google Sheets（欄位：ID, Name, Team, Tier, Score, History） |
| LINE 官方帳號 | @726oezrw（https://line.me/R/ti/p/@726oezrw） |
| 官網 | https://solar-badminton.zeabur.app/ |

---

## 二、S2 賽季場次（2026 現行）

### 台北場次

| 曜日 | 場次 | 場地 | 時間 | 面數 | 臨打費 | 季繳人數 |
|------|------|------|------|------|--------|--------|
| 月曜 | 月曜南港 | 南港運動中心 | 20:00–22:00 | 2 面 (2H) | $230 | 11 人 |
| 火曜 | 火曜太平 | 太平國小 | 19:15–21:15 | 3 面 (2H) | $230 | 18 人 |
| 水曜 | 水曜二重 | 二重國小 | 19:00–22:00 | 4 面 (3H) | $300 | 18 人 |
| 木曜 | 木曜大同 | 大同運動中心 | 20:00–22:00 | 4 面 (2H) | $230 | 24 人 |
| 土曜 | 土曜興雅 | 興雅國小 | 17:30–21:30 | 6 面 (4H) | $450 | 25 人 |
| 日曜 | 日曜中正 | 中正運動中心 | 16:00–18:00 | 2 面 (2H) | $230 | 10 人 |

### 桃園場次

| 曜日 | 場次 | 場地 | 時間 | 面數 | 臨打費 | 季繳人數 |
|------|------|------|------|------|--------|--------|
| 月曜 | 月曜中壢 | 中壢運動中心 | 20:00–22:00 | 4 面 (2H) | $200 | 20 人 |
| 水曜 | 水曜七七 | 七七羽球坊 | 20:00–22:00 | 2 面 (2H) | $200 | 13 人 |

**S2 總計：8 場/週，139 人（台北 106 + 桃園 33）**

---

## 三、財務系統

### 主檔資訊

| 項目 | 內容 |
|------|------|
| 主檔名稱 | `2026 曜日球團收支總表.xlsx` |
| 本地路徑 | `曜日羽球團/財務管理/2026 曜日球團收支總表.numbers` |
| Google Drive File ID | `17aWwZyfHVUxwngTDV_M2hOOcREzMKh_W` |
| 分頁數量 | 9 個（8 場次 + 彙整總表） |

### 彙整總表欄位結構（共 18 欄）

| 欄 | 標題 | 說明 |
|----|------|------|
| A | 場地 | 場次名稱 |
| B | S1 季繳 | S1 賽季季繳收入 |
| C | 1 月臨打 | |
| D | 2 月臨打 | |
| E | 3 月臨打 | |
| F | S1 臨打小計 | =C+D+E |
| G | S1 場地費 | |
| H | S1 球費 | |
| I | S1 淨 | =B+F-G-H |
| J | S2 季繳 | |
| K | 4 月臨打 | |
| L | 5 月臨打 | |
| M | 6 月臨打 | |
| N | S2 臨打小計 | =K+L+M |
| O | S2 場地費 | |
| P | S2 淨 | =J+N-O（球費未另列）|
| Q | 上半年淨 | =I+P |
| R | 備註 | |

### 場地費繳費模式

- **月繳制**：水曜二重、水曜七七（每月個別填入 Row 13 C~E 欄）
  - 水曜二重：4 月 $30,000 / 5 月 $24,000
  - 水曜七七：月繳金額待填入
- **季繳制**：其餘 6 場次（S2 全季一次付清，填入 Row 13 C 欄）

### 重要注意事項（技術限制）

**水曜二重 和 土曜興雅** 在彙整總表的所有數值為**硬碼**，不使用跨分頁公式。
原因：這兩個分頁的 ArrayFormula 殘留 XML 元數據，導致 Numbers（macOS）無法解析跨分頁引用，永遠返回 0。

若這兩個分頁的數據有更新，須手動同步至彙整總表對應欄位，或執行同步腳本。

目前硬碼值（截至 2026-05-12）：

| 場次 | S1 季繳 | 1月 | 2月 | 3月 | S1 場地費 | S1 球費 | S2 季繳 | 4月 | S2 場地費 |
|------|------:|----:|----:|----:|-------:|-----:|------:|----:|-------:|
| 水曜二重 | 41,800 | 14,000 | 7,800 | 16,800 | 66,000 | 26,353 | 60,450 | 19,350 | 54,000 |
| 土曜興雅 | 69,216 | 59,200 | 18,400 | 30,400 | 66,550 | 29,624 | 81,796 | 18,750 | 80,080 |

### 備份規則

- 主檔永遠是 `2026 曜日球團收支總表.xlsx`
- 每次修改前備份一份：`曜日球團收支總表MMDD.xlsx`（MMDD = 修改當日日期）
- 同日多次修改不重複備份

---

## 四、LINE Bot 與報名系統

### 帳號資訊

| 項目 | 內容 |
|------|------|
| 官方帳號 ID | @726oezrw |
| 加入連結 | https://line.me/R/ti/p/@726oezrw |
| Webhook 端點 | https://clubos-line-bot.onrender.com |
| Bot 路徑 | `/Users/dean/Downloads/Dean agent/line-bot/` |

### 架構（雙通道）

| 通道 | 說明 |
|------|------|
| 庫洛洛 Bot | 直連 LINE Webhook，有角色分層與對話記憶 |
| 曜日助理（官方帳號） | 透過 `/api/chat` proxy，純文字回覆，無 Flex，無記憶 |

**回覆優先序：關鍵字攔截（$0） → 強度推薦（$0） → Claude AI（付費）**

### 關鍵字模組（7 則）

暱稱修改 / 首次報名流程 / 幫朋友報名 / 報名開放時間 / 取消規定 / 備取機制 / 帳號重置

### 報名流程規則

| 規則 | 內容 |
|------|------|
| 報名開放時間 | 每週當晚 23:00 開放下週場次 |
| 名額限制 | 前 1 小時每人最多報名 2 人（含自己） |
| 取消限制 | 開打前 2 小時內無法自行取消 |
| 首次使用 | 需綁定手機號碼 + 設定暱稱 + 選擇強度 |

### 月成本估算（claude-sonnet-4-6）

| 用量 | 月費（約） |
|------|-------:|
| 低用量 | NT$138 |
| 中用量 | NT$365 |
| 高用量 | NT$736 |

---

## 五、系統資源索引

### 積分與排行榜

| 名稱 | 說明 | 網站 | Repo |
|------|------|------|------|
| 獵人星級排位總榜 | 成員積分、等級、念能力卡片（《獵人》× MAGI 風格） | https://deansolar999.github.io/Solar/ | https://github.com/DeanSolar999/Solar |
| 曜日盃天梯排名 | 聯賽排名、雷達圖、3D 戰術卡片（EVA MAGI 風格） | https://deansolar999.github.io/solarcup/ | https://github.com/DeanSolar999/solarcup |
| 開場資訊總覽 | 各場次時間、費用、季繳明細（GitHub Pages） | https://deansolar999.github.io/Opening-Information/ | https://github.com/deansolar999/Opening-Information |

### 賽事專用頁面

| 名稱 | 說明 | 網站 | Repo |
|------|------|------|------|
| 修仙鬥法即時計分中控台 | 年終團體賽即時計分、4 城池切換 | https://deansolar999.github.io/battle/ | https://github.com/DeanSolar999/battle |
| 死滅回游咒術戰排行榜 | 新春會內賽，《咒術迴戰》主題，御三家陣營戰 | https://deansolar999.github.io/annual-finals/ | https://github.com/DeanSolar999/annual-finals |
| 修仙鬥法比賽規則 | 年終賽規則頁：分組、循環賽制、計分 | https://deansolar999.github.io/-/ | https://github.com/DeanSolar999/- |

### 後勤工具

| 名稱 | 說明 | 網站 | Repo |
|------|------|------|------|
| 星際補給母艦 | 羽球消耗追蹤 + 場地成本分析（CPCH），Firebase + PWA | https://deansolar999.github.io/starship-badminton/ | https://github.com/DeanSolar999/starship-badminton |
| 場次報名爬蟲 | 自動爬取 YoBro 報名資料，產出每日報名紀錄 | — | https://github.com/DeanSolar999/yobro-scraper |
| ClubOS Starter Kit | Claude Code 環境還原包，新電腦一鍵還原 | — | https://github.com/DeanSolar999/clubos-starter-kit |

### Google Sheets 資料庫

| 名稱 | File ID |
|------|---------|
| 2026 收支總表 | `17aWwZyfHVUxwngTDV_M2hOOcREzMKh_W` |
| 台北市學校羽球場地資料庫（39 筆） | `1b1I6zI4o181GSUr1Tp-AamOT2VruwcZu` |

### RemoteTrigger（7 組）

| Trigger | 用途 |
|---------|------|
| member-lookup | 成員查詢 |
| payment-check | 繳費查詢（ADMIN） |
| attendance-report | 出席統計 |
| score-update | 積分管理 |
| announcement-draft | 公告撰稿 |
| finance-report | 財務分析（ADMIN） |
| tier-summary | 等級統計 |

---

## 六、Agent 團隊

建立於 2026-04-27，定義檔位於 `.claude/agents/`

| 角色 | 定位 | 模型 | subagent_type |
|------|------|------|---------------|
| 庫洛洛（Chrollo） | 主對話，拆解任務、調度 Agent、彙整結果 | Sonnet | 主對話 |
| 🔴 酷拉皮卡 | 戰術參謀 + 品質審查官 | Opus | `kurapika` |
| 🔵 雷歐力 | 文案編輯 + 資料分析師 | Sonnet | `leorio` |
| 🟡 奇犽 | 跑腿小弟（檔案操作、格式轉換、批次處理） | Haiku | `killua` |
| 🟢 小傑 | 時間排程總管 + 前端偵查員 | Sonnet | `gon` |

### 成本等級：Haiku（1x） < Sonnet（~20x） < Opus（~60x）

---

## 七、開發環境設定

### MCP 伺服器（`~/.claude.json`）

| 名稱 | 套件 | 用途 |
|------|------|------|
| firecrawl | `firecrawl-mcp` | 網頁爬取，需 FIRECRAWL_API_KEY |
| filesystem | `@modelcontextprotocol/server-filesystem` | 存取 `/Users/dean/Downloads/Dean agent` |
| playwright | `@playwright/mcp@latest` | 瀏覽器自動化、截圖 |
| google-workspace | `@gws-mcp/server` | Gmail、Google Calendar、Google Drive |

### Terminal Alias

```bash
alias cc="claude"  # 快速啟動 Claude Code
```

### 安全設定

- 設定檔：`~/.claude/settings.json`
- 模式：`bypassPermissions`（預設全放行，黑名單攔截）
- 黑名單：28 條危險指令（`rm -rf`、`git push --force`、`git reset --hard` 等）

---

## 八、系統建立時間軸

| 日期 | 事件 |
|------|------|
| 2026-04-20 | 系統初始化：建立 CLAUDE.md、`cc` alias、庫洛洛身份設定 |
| 2026-04-21 | 財務管理系統：連接 Google Sheets、建立財務管理專案 |
| 2026-04-22 | 工作日誌 HTML 介面建立 |
| 2026-04-24 | LINE Bot 首次部署（以「金 Ging」身份測試） |
| 2026-04-25 | LINE Bot 雙角色（庫洛洛 + 金 並行） |
| 2026-04-27 | **四人組建立** ⭐ — 獨立對話模式、ASCII 開場儀式、`.claude/agents/` |
| 2026-04-27 | ClubOS Starter Kit 建立（全新電腦環境還原指引） |
| 2026-04-29 | 台北市羽球場地建檔（39 筆） |
| 2026-04-30 | AI 分身系統確認：四人分工、各角色語氣差異 |
| 2026-05-05 | 雷歐力股市分析專區建立 |
| 2026-05-07 | 曜日盃 TWO 企劃專區建立 |
| 2026-05-08 | 曜日羽球系統管理介面討論（Zeabur 部署方案） |
| 2026-05-11 | 系統設定確認、對話紀錄彙整 |
| 2026-05-12 | 財務總表大改版：18 欄結構、品牌視覺、跨分頁公式動態連結 |
| 2026-05-13 | 資料夾整理，本文件建立 |

---

## 九、重要規則備忘

1. **討論與執行模式**：預設為討論模式，唯「執行任務」四字才觸發執行
2. **所有產出**預設存 `~/Desktop/claude輸出成品/`（財務除外存 `財務管理/`）
3. **財務主檔修改前**先備份：`曜日球團收支總表MMDD.xlsx`
4. **水曜二重 / 土曜興雅**的彙整總表數值為硬碼，更新分頁後需手動同步
5. **水曜二重 / 水曜七七**場地費為月繳制，其餘為季繳制
6. **企劃確認**一律用 AskUserQuestion 選擇題，不自行下結論
7. **Agent 調度**：奇犽（Haiku）優先；複雜推理才派酷拉皮卡（Opus）
