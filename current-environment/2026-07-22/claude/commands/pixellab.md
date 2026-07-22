# PixelLab 像素生成 Skill

用 PixelLab.ai 生成**專業級像素美術**（怪物/角色/場景/UI 框架/道具），並清成乾淨像素、接進 HTML 網頁。
2026-07 於曜日盃 TWO 力場擂台頁實戰打通，品質完勝手刻 SVG。

觸發：`/pixellab`、「用 PixelLab 生」「生一隻像素」「生像素背景/框架」

參考記憶：[[PixelLab AI 像素生成]]、[[曜日盃 TWO 專屬網站]]

---

## 0. 前置：API KEY

- Key 由團長提供，存本機 `.env.pixellab`（`PIXELLAB_TOKEN=...`，權限 600，勿進版控）
- ⚠️ scratchpad 的 .env **新 session 會消失**；找不到就跟團長要一次
- 驗證：`GET https://api.pixellab.ai/v1/balance`（HTTP 200 即有效；只顯示 USD，免費 generations 額度不在這看）
- 免費 15 次初始 + 用完後每天約 5 次慢速；大量/快速需 $8/月 Creator

---

## 1. 生成（Python，避免 curl 引號地獄）

```python
import json,base64,urllib.request,pathlib
from PIL import Image
from io import BytesIO
tok=pathlib.Path('.env.pixellab').read_text().split('=',1)[1].strip()
def gen(desc,w=64,h=64):
    body=json.dumps({"description":desc,"image_size":{"width":w,"height":h}}).encode()
    req=urllib.request.Request("https://api.pixellab.ai/v1/generate-image-pixflux",data=body,
        headers={"Authorization":f"Bearer {tok}","Content-Type":"application/json"})
    d=json.loads(urllib.request.urlopen(req,timeout=180).read())
    return Image.open(BytesIO(base64.b64decode(d['image']['base64']))).convert('RGBA')  # 免費上限 200×200
```

**永遠先生 → 存 PNG → Read 放大目視 → 滿意再接頁面。** 每次生成扣 1 次額度，先想好 prompt。

---

## 2. 去背（必做，PixelLab 生出來背景不透明）

四角取眾數色當背景色，從邊緣 flood-fill 容差內像素設透明（保留內部同色細節）：

```python
from collections import deque
def debg(im,tol=44):
    im=im.convert('RGBA');W,H=im.size;px=im.load()
    c=[px[0,0],px[W-1,0],px[0,H-1],px[W-1,H-1]];bgc=max(set(c),key=c.count)[:3]
    def bg(x,y):r,g,b,a=px[x,y];return abs(r-bgc[0])<tol and abs(g-bgc[1])<tol and abs(b-bgc[2])<tol
    seen=[[False]*H for _ in range(W)];q=deque()
    for x in range(W):
        for y in(0,H-1):
            if bg(x,y):seen[x][y]=True;q.append((x,y))
    for y in range(H):
        for x in(0,W-1):
            if bg(x,y):seen[x][y]=True;q.append((x,y))
    while q:
        x,y=q.popleft();px[x,y]=(0,0,0,0)
        for dx,dy in((1,0),(-1,0),(0,1),(0,-1)):
            nx,ny=x+dx,y+dy
            if 0<=nx<W and 0<=ny<H and not seen[nx][ny] and bg(nx,ny):seen[nx][ny]=True;q.append((nx,ny))
    return im.crop(im.convert('RGBA').getbbox())
```

**踩坑**：背景若含牆/地板等非底色雜物（flood-fill 掃不到）→ **重生 prompt 加 `isolated object, plain solid white background, no wall no floor`**，別硬清。灰色殘留可補「低飽和中亮度→透明」一輪。

---

## 3. Prompt 訣竅

- 尾綴固定：`... , retro pixel art, no text, no letters` + 視角 `side view / front view` + `full body`（角色）或 `isolated, plain background`（單物件）
- **文字/logo 絕不交給 PixelLab**（跟所有 AI 一樣會糊字）→ 文字一律 CSS 刻
- 帶主題色詞（`lavender mane`, `crimson fire`, `icy blue-white`）對齊隊色/設定
- 場景背景：`epic fantasy JRPG title screen background, wide vista, ... no text no characters`
- 三階進化：分開生 幼/中/終，或用真實生物進化線

---

## 4. 接進 HTML 的三種模式

### A. 角色/物件 → base64 data URI 直接內嵌
`'data:image/png;base64,'+base64.b64encode(png_bytes).decode()`。存進資料陣列（如 `window.SC2_ART`）或 `<img src>`。

### B. UI 框架 → 9-slice border-image（可隨內容伸縮不破圖）
生**方形帶框**（角落裝飾+可拉伸邊+中空），暗處轉透明，當 `border-image`：
```css
.panel{border:15px solid transparent;border-image-source:url("data:...");
  border-image-slice:22;border-image-repeat:stretch}
```
先用 Pillow 模擬 9-slice 拉成長方形確認不波浪化再套（frameB 那種不規則邊會波浪）。

### C. 場景 → fixed 全頁背景
`#bg{position:fixed;inset:0;object-fit:cover;image-rendering:pixelated;z-index:-3}` + 漸層暗幕 scrim 保可讀性；文字/UI 疊上層（DQ 選單疊風景效果）。

### 線內正規化（多階同尺寸、保留成長比例）
```python
imgs=[debg(x) for x in stage_imgs]; S=max(max(i.size) for i in imgs)
for im in imgs: cv=Image.new('RGBA',(S,S),(0,0,0,0)); cv.paste(im,((S-im.width)//2,S-im.height),im)  # 底部置中
```

---

## 5. 收尾驗證（改動 HTML 內嵌 JS 後必跑）

抽出所有非 src 的 `<script>` 逐段 `node --check`，再 `open` 頁面給團長目視：
```bash
python3 -c "import re,pathlib;h=pathlib.Path('PAGE.html').read_text();[pathlib.Path(f'/tmp/c{i}.js').write_text(x) for i,x in enumerate(re.findall(r'<script(?![^>]*src=)[^>]*>(.*?)</script>',h,re.S))]"
for f in /tmp/c*.js; do node --check "$f"; done
```

---

## 6. 建議 Agent
🟡 奇犽（生成/去背/接檔批次）｜🔵 雷歐力（prompt 文案/主題設定）｜品質目視庫洛洛把關。
