// 소개 글(klang-intro.html)을 긴 이미지 한 장으로 찍는다: node docs/intro/render.cjs
// 결과: docs/intro/klang-intro.png(폭 1440px) + .webp. 미리 설치된 Playwright(Chromium)를 쓴다
const { chromium } = require('playwright')
const path = require('path')

;(async () => {
  const dir = __dirname
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 720, height: 1000 }, deviceScaleFactor: 2 })
  await page.goto('file://' + path.join(dir, 'klang-intro.html'))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  const out = path.join(dir, 'klang-intro.png')
  await page.screenshot({ path: out, fullPage: true })
  console.log('만듦', out)
  await browser.close()
})()
