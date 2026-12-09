// 아직 영어로 바꾸지 않은(한국어 화면 글자가 남은) 파일과 줄 수. i18n.test.ts와 같은 규칙
// 실행: node scripts/i18n-left.cjs [파일 이름 일부 → 그 파일의 줄까지 보여 줌]
const fs = require('fs')
const path = require('path')
const SRC = path.join(__dirname, '..', 'src')
const filter = process.argv[2]
function files(dir) {
  return fs.readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name)
    if (fs.statSync(p).isDirectory()) return name === 'locales' ? [] : files(p)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : []
  })
}
function left(text) {
  const noBlocks = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
  return noBlocks
    .split(/\r?\n/)
    .map((line, i) => ({ line, i }))
    .filter(({ line }) => !line.includes('i18n-ignore'))
    .map(({ line, i }) => ({ code: line.replace(/(^|[^:])\/\/.*$/, '$1'), i }))
    .filter(({ code }) => /[가-힣]/.test(code))
    .map(({ code, i }) => `${i + 1}: ${code.trim()}`)
}
let total = 0
for (const p of files(SRC)) {
  const rel = path.relative(SRC, p).split(path.sep).join('/')
  const l = left(fs.readFileSync(p, 'utf8'))
  if (!l.length) continue
  total += l.length
  if (filter && !rel.includes(filter)) continue
  console.log(`${l.length}\t${rel}`)
  if (filter) console.log(l.map((x) => '    ' + x).join('\n'))
}
console.log(`합계 ${total}줄`)
