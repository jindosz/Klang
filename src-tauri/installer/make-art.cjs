// 설치 창(NSIS) 그림 만들기: art.html을 찍어 BMP로 저장(NSIS는 BMP만 받음). 실행: node src-tauri/installer/make-art.cjs
// 미리 설치된 Playwright(Chromium)와 python3 + Pillow를 쓴다
const { chromium } = require('playwright')
const { execFileSync } = require('child_process')
const path = require('path')
;(async () => {
  const dir = __dirname
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto('file://' + path.join(dir, 'art.html'))
  await page.evaluate(() => document.fonts.ready)
  await page.locator('#side').screenshot({ path: path.join(dir, 'side.tmp.png') })
  await page.locator('#head').screenshot({ path: path.join(dir, 'head.tmp.png') })
  await browser.close()
  const py = `from PIL import Image
import os
d=${JSON.stringify(dir)}
for src,dst in [('side','sidebar.bmp'),('head','header.bmp')]:
    Image.open(os.path.join(d,src+'.tmp.png')).convert('RGB').save(os.path.join(d,dst))
    os.remove(os.path.join(d,src+'.tmp.png'))`
  execFileSync('python3', ['-c', py])
  console.log('만듦 sidebar.bmp, header.bmp')
})()
