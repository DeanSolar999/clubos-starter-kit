# 場地抽籤季度執行 Skill

每季（3/6/9/12 月）執行台北市學校羽球場地抽籤登記。
收到此指令時，依下列 SOP 逐步推進，並主動調用歷史記憶與腳本。

---

## 觸發條件

- `/venue-lottery` 或「場地抽籤」「開始登記」「抽籤季」
- 通常在每年 3、6、9、12 月初，學校公告開放登記後觸發

---

## 第一步：確認本季資訊

執行前先問清楚（或從公告中取得）：

1. **哪些場地本季開放？**（興雅、日新、長春、其他）
2. **各場地截止日期？**（必須比截止早 2 天開始準備）
3. **本季 CSV 是否更新？**（新加入/離開成員）
4. **想搶的時段？**（星期幾、幾點，例：週二 20:00-22:00）

讀取現有成員資料：`~/Desktop/` 內最新的 `*抽籤*_115*.csv` 或請團長提供新版

---

## 各場地技術方案

### 🟢 興雅國小
- **系統：** `act.tp.edu.tw/RentPLA/`（專屬 API，非 Google Form）
- **難度：** ⭐⭐⭐ 複雜
- **技術方案：** Python 批次 API 流程（模擬登入 + session + 多步驟提交）
- **歷史腳本：** `~/Documents/興雅抽籤/興雅抽籤_批次提交.py`
- **歷史 CSV：** `~/Documents/興雅抽籤/興雅國小抽籤_115Q3.csv`（715 人版本）
- **批次大小：** 每批 178 人，每批間隔 1 天（避免系統偵測）
- **注意事項：**
  - TIME_UUIDS 每季會變，需重新從網頁抓取（全選所有時段）
  - 腳本和 log 必須放在 `~/Documents/`（不能放 Desktop，TCC 限制）
  - 啟動前先 `pkill -9 -f 興雅` 確保無殘留進程
  - 截止前 24 小時執行 check-idno 驗證（截止後 API 回傳全 type=0 無效）

**API 流程：**
```
GET session.php → POST token.php（check-idno）→ GET check-idno.php
→ POST token.php（reg-apply）→ GET registration-apply.php?type=start
→ GET registration-apply.php?type=check → POST registration-from-apply.php
```

---

### 🟢 日新國小
- **系統：** Google Form（公開，無登入限制）
- **難度：** ⭐⭐ 中等
- **技術方案：** Python urllib 批次 POST
- **歷史 Entry ID（115Q3，下季需重新確認）：**

| 欄位 | Entry ID |
| ---- | -------- |
| 同意條款 | entry.1760172627（值：我同意） |
| 姓名 | entry.2062635612 |
| 身分證 | entry.211560771 |
| 手機 | entry.1693975385 |
| Email | entry.565649314 |
| 時段 | entry.1244011239 |

- **統一 Email：** `<YOUR_EMAIL>`
- **缺手機補值：** 0933865506
- **歷史結果：** 745 筆 100% 成功（115Q3）
- **注意事項：**
  - Entry ID 每季可能不變，但需驗證（抓表單 HTML 確認 `data-params`）
  - 時段選項文字會變，需對照公告確認正確值

---

### 🟡 長春國小
- **系統：** keybeacon.net
- **網址：** `https://keybeacon.net/?C=TSE94H8C`（C 代碼可能每季更換）
- **難度：** ⭐⭐ 待研究
- **技術方案：** 尚未執行過，需先分析系統結構
- **執行前必做：**
  1. 用 Chrome 開啟報名頁，F12 開 Network 面板，手動填一筆測試
  2. 記錄 API endpoint、request payload、必填欄位
  3. 確認是否有 CAPTCHA 或 rate limit
- **注意事項：** keybeacon 是第三方系統，C 代碼可能是本季專屬，需從學校公告取得最新連結

---

### 🔴 延平國小
- **系統：** Google Form（需 Google 帳號登入，每帳號限 1 筆）
- **難度：** ⭐⭐⭐⭐ 困難（實質無法批次）
- **技術方案：** 人工執行（每個 Gmail 帳號手動提交 1 筆）
- **可用帳號數：** 約 9 個幹部帳號 = 最多 9 筆
- **建議：** 優先讓有 Google 帳號的核心成員自行報名，幹部帳號留給不會操作的人
- **注意事項：** 截止日通常比其他學校早，提前確認

---

## 執行 SOP

### Phase 1：準備（截止前 3 天）

```
1. 取得最新成員 CSV（確認欄位：姓名、身分證、手機）
2. 確認各場地截止時間與開放時段
3. 確認各場地 Entry ID / API 參數（若有變動需重新抓取）
4. 建立本季工作目錄：~/Documents/[學校]抽籤/
5. 備份舊版腳本，複製為新版並更新參數
```

### Phase 2：測試（截止前 2 天）

```
1. 用 5 筆測試資料先跑一遍
2. 確認成功判斷邏輯正確（檢查 response body）
3. 確認 log 正確寫入 ~/Documents/ 路徑
4. 確認沒有重複提交問題
```

### Phase 3：批次執行（截止前 1 天開始）

```
1. 以 150-200 人為一批
2. 批次間間隔 12-24 小時（RentPLA 系統）
3. 每批結束傳 LINE 通知：「第 N 批完成，成功 X / 失敗 Y」
4. 失敗的即時記錄身分證號碼，準備補跑名單
```

### Phase 4：驗證（截止前 24 小時內）

```
1. 執行全量 check-idno 掃描（RentPLA 系統）
2. 比對「已登記」vs「應登記」，找出漏網之魚
3. 對漏網名單執行補跑腳本
4. 截止後不再驗證（API 回傳無效）
```

### Phase 5：完成回報

```
1. 統計最終結果（成功 / 已登記 / 失敗）
2. 更新 memory：project_venue_registration.md
3. 傳 LINE 通知團長：「[場地] 抽籤登記完成，共 N 筆」
```

---

## 腳本快速建立模板

### Google Form 批次提交（日新等）

```python
import urllib.request, urllib.parse, csv, time, random

FORM_URL = "https://docs.google.com/forms/d/e/{FORM_ID}/formResponse"
LOG = open("/Users/dean/Documents/{學校}抽籤/提交紀錄.txt", "a", encoding="utf-8")

with open("/Users/dean/Documents/{學校}抽籤/{學校}_115Q{N}.csv", encoding="utf-8-sig") as f:
    for i, row in enumerate(csv.DictReader(f)):
        data = {
            "entry.XXXXXXX": row["姓名"],
            "entry.XXXXXXX": row["身分證"],
            "entry.XXXXXXX": row.get("手機", "0933865506"),
            "entry.XXXXXXX": "<YOUR_EMAIL>",
            "entry.XXXXXXX": "【時段選項文字】",
            "entry.XXXXXXX": "我同意",
        }
        req = urllib.request.Request(FORM_URL, urllib.parse.urlencode(data).encode())
        resp = urllib.request.urlopen(req).read().decode("utf-8", errors="ignore")
        status = "✅" if "收到您回覆" in resp else "❌"
        LOG.write(f"{i+1}. {row['姓名']} {status}\n"); LOG.flush()
        time.sleep(random.uniform(0.8, 2.0))
```

---

## 相關記憶檔案

- 技術細節：`~/.claude/projects/-Users-dean/memory/reference_venue_lottery.md`
- 批次提交規則：`~/.claude/projects/-Users-dean/memory/feedback_google_form_batch.md`
- 歷史執行紀錄：`~/.claude/projects/-Users-dean/memory/project_venue_registration.md`
- 場地資料庫：`~/.claude/projects/-Users-dean/memory/reference_badminton_venues.md`
- 踩坑紀錄：`~/.claude/projects/-Users-dean/memory/work_error_log.md`（搜尋「興雅」「抽籤」）
