// 설치 창(NSIS) 그림 만들기: art.html을 Chrome/Edge 헤드리스로 2배 고해상도 렌더링 후 24비트 BMP로 저장.
// 실행: node src-tauri/installer/make-art.cjs (Python + Pillow 필요)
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

const htmlUrl = pathToFileURL(path.join(dir, 'art.html')).href
const targets = [
  { only: 'side', w: 328, h: 628, tmp: 'side.tmp.png', dst: 'sidebar.bmp' },
  { only: 'head', w: 300, h: 114, tmp: 'head.tmp.png', dst: 'header.bmp' },
]

for (const t of targets) {
  const outPng = path.join(dir, t.tmp)
  execFileSync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    `--window-size=${t.w},${t.h}`,
    `--screenshot=${outPng}`,
    `${htmlUrl}?only=${t.only}`,
  ])
}

const py = `from PIL import Image
import os
d = ${JSON.stringify(dir)}
for tmp, dst, size in [('side.tmp.png', 'sidebar.bmp', (328, 628)), ('head.tmp.png', 'header.bmp', (300, 114))]:
    p = os.path.join(d, tmp)
    img = Image.open(p).convert('RGB').resize(size, Image.Resampling.LANCZOS)
    img.save(os.path.join(d, dst), format='BMP')
    os.remove(p)
    print(dst, img.size)
`

const python = process.platform === 'win32' ? 'python' : 'python3'
execFileSync(python, ['-c', py], { stdio: 'inherit' })
