import { describe, expect, it } from 'vitest'
import { detectLang, format } from './i18n'
import { ko } from './locales/ko'
import { en } from './locales/en'

describe('detectLang', () => {
  it('주소의 ?lang=이 가장 먼저', () => {
    expect(detectLang('?lang=en', 'ko', ['ko-KR'])).toBe('en')
  })
  it('저장한 값 다음 브라우저 언어', () => {
    expect(detectLang('', 'ko', ['en-US'])).toBe('ko')
    expect(detectLang('', null, ['ko-KR', 'en'])).toBe('ko')
    expect(detectLang('', null, ['en-US'])).toBe('en')
    expect(detectLang('', null, ['ja'])).toBe('en')
    expect(detectLang('?lang=fr', 'xx', [])).toBe('en')
  })
})

describe('format', () => {
  it('{이름} 자리를 값으로 바꾼다', () => {
    expect(format('기기 {n}개, {m}', { n: 3, m: 'x' })).toBe('기기 3개, x')
    expect(format('{없음}', { n: 1 })).toBe('{없음}')
  })
  it('함수 글자는 값으로 부른다', () => {
    expect(format(({ n }) => (n === 1 ? '1 model' : `${n} models`), { n: 2 })).toBe('2 models')
  })
})

describe('글자 모음', () => {
  it('영어에 한국어 열쇠가 모두 있고 비어 있지 않다', () => {
    for (const key of Object.keys(ko) as (keyof typeof ko)[]) {
      expect(en[key], key).toBeTruthy()
    }
  })
  it('같은 {자리}를 쓴다', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const key of Object.keys(ko) as (keyof typeof ko)[]) {
      const k = ko[key]
      const e = en[key]
      if (typeof k === 'string' && typeof e === 'string') expect(holes(e), key).toEqual(holes(k))
    }
  })
})

// 코드에 화면 글자(한국어)가 남아 있지 않은지. 주석은 괜찮고, 일부러 남긴 줄은 끝에 // i18n-ignore
// 아직 영어로 바꾸지 않은 파일은 TODO에 두고, 바꿀 때마다 뺀다(비면 끝)
const TODO = new Set<string>([
  'App.tsx',
  'account.ts',
  'appUpdate.ts',
  'backButton.ts',
  'backup.ts',
  'buildInfo.ts',
  'catalog.ts',
  'components/AccountGroup.tsx',
  'components/AddDeviceDialog.tsx',
  'components/CatalogDataBox.tsx',
  'components/CatalogPickDialog.tsx',
  'components/ChartLegend.tsx',
  'components/ComparePanel.tsx',
  'components/ConfirmHost.tsx',
  'components/CustomTargetDialog.tsx',
  'components/DeviceDetailDialog.tsx',
  'components/DeviceForm.tsx',
  'components/DeviceList.tsx',
  'components/EarBalanceDialog.tsx',
  'components/EarEqDialog.tsx',
  'components/EarEqResult.tsx',
  'components/EqBandTable.tsx',
  'components/EqDialog.tsx',
  'components/EqExport.tsx',
  'components/EqPage.tsx',
  'components/EqPresetPicker.tsx',
  'components/FeedbackAdminDialog.tsx',
  'components/FeedbackDialog.tsx',
  'components/FilePicker.tsx',
  'components/FrChart.tsx',
  'components/Help.tsx',
  'components/ListFilterBar.tsx',
  'components/ListGrip.tsx',
  'components/MeasurementUpload.tsx',
  'components/Modal.tsx',
  'components/PcEqControl.tsx',
  'components/PhoneEqControl.tsx',
  'components/RecommendDialog.tsx',
  'components/ResizeHandle.tsx',
  'components/Select.tsx',
  'components/Sidebar.tsx',
  'components/SignInDialog.tsx',
  'components/TabBar.tsx',
  'components/TargetSelect.tsx',
  'csv.ts',
  'earBalance.ts',
  'eqEngine.ts',
  'eqExport.ts',
  'eqPresetList.ts',
  'feedback.ts',
  'labels.ts',
  'pcEq.ts',
  'pcUpdate.ts',
  'recommend.ts',
  'repo.ts',
  'similarity.ts',
  'soundTags.ts',
  'squig.ts',
  'syncBackend.ts',
  'targets.ts',
  'useSoundTagger.ts',
  'useStartupCleanup.ts',
])

// src 안의 코드 파일 글자 전부(테스트·글자 모음 빼고). 열쇠는 './components/X.tsx' 꼴
const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./locales/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

function codeLinesWithHangul(text: string): string[] {
  const noBlocks = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
  return noBlocks
    .split(/\r?\n/)
    .map((line, i) => ({ line, i }))
    .filter(({ line }) => !line.includes('i18n-ignore'))
    .map(({ line, i }) => ({ code: line.replace(/(^|[^:])\/\/.*$/, '$1'), i }))
    .filter(({ code }) => /[가-힣]/.test(code))
    .map(({ code, i }) => `${i + 1}: ${code.trim()}`)
}

describe('남은 한국어 글자', () => {
  const all = Object.keys(sources).map((p) => p.replace(/^\.\//, ''))
  it('TODO 목록의 파일이 실제로 있다', () => {
    for (const f of TODO) expect(all, f).toContain(f)
  })
  for (const f of all.filter((f) => !TODO.has(f))) {
    it(f, () => {
      expect(codeLinesWithHangul(sources[`./${f}`])).toEqual([])
    })
  }
})
