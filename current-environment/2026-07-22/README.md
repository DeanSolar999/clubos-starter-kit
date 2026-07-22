# ClubOS 本機 AI 工作環境快照

快照日期：2026-07-22（台北時間）

來源：`/Users/dean/Downloads/Dean agent` 與目前使用中的全域 Claude Code 設定。

## 快照內容

- `root/`：目前全域 `AGENTS.md` 與 `CLAUDE.md`
- `claude/`：Agent 定義、自訂指令與安全權限設定
- `project/`：`Dean agent` 專案規則、Agent team、ClubOS 架構與工作日誌說明
- `line-bot/`：LINE Bot 可重建程式碼、設定範例與文件
- `yobro-scraper/`：YoBro 場次爬蟲可重建程式碼與 launchd 設定

## 刻意排除的資料

本快照不包含：

- `.env`、API key、access token、密碼與 OAuth 憑證
- cookies、瀏覽器狀態、local storage 與登入資料
- `node_modules/`
- 執行 log、暫存檔、報名名單、交易紀錄與其他個人資料

還原時，請先建立空白的 `.env`，再依各專案的 `.env.example` 填入自己的憑證。
