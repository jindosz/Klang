// 소개 글을 긴 이미지 한 장(폭 1440px)으로 찍는다. 한국어판·영어판 둘 다:
//   klang-intro.html → klang-intro.webp, klang-intro.en.html → klang-intro.en.webp
// 실행: node docs/intro/render.cjs (Chrome/Edge + Python Pillow 필요)
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

const dir = __dirname
const browser = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].find((p) => fs.existsSync(p))

if (!browser) {
  console.error('Chrome 또는 Edge를 찾지 못했습니다')
  process.exit(1)
}

function render(name) {
const htmlUrl = pathToFileURL(path.join(dir, `${name}.html`)).href
const tmpPng = path.join(dir, `${name}.tmp.png`)

// 720px × 2배(1440px)로 넉넉한 높이까지 찍은 뒤, 아래쪽 빈 배경(#0a0f1a)을 정확히 잘라 WebP로 저장한다
execFileSync(browser, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=2',
  '--window-size=720,9000',
  `--screenshot=${tmpPng}`,
  htmlUrl,
])

const py = `from PIL import Image
import os
d = ${JSON.stringify(dir)}
tmp = os.path.join(d, '${name}.tmp.png')
out = os.path.join(d, '${name}.webp')
img = Image.open(tmp).convert('RGB')
w, h = img.size
px = img.load()
bg = (10, 15, 26)
last = h - 1
while last > 0:
    row_has_content = False
    for x in range(0, w, 4):
        r, g, b = px[x, last]
        if abs(r - bg[0]) > 2 or abs(g - bg[1]) > 2 or abs(b - bg[2]) > 2:
            row_has_content = True
            break
    if row_has_content:
        break
    last -= 1
cropped = img.crop((0, 0, w, min(h, last + 80)))
cropped.save(out, format='WEBP', quality=90, method=6)
os.remove(tmp)
print('만듦', out, cropped.size, f'{os.path.getsize(out)//1024}KB')
`

const python = process.platform === 'win32' ? 'python' : 'python3'
execFileSync(python, ['-c', py], { stdio: 'inherit' })
}

for (const name of ['klang-intro', 'klang-intro.en']) render(name)
