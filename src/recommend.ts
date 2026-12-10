// 추천 목록 만들기. 계산(similarity.ts)을 써서 후보를 "출처가 맞는 정도 → 거리" 순으로 줄 세운다.
// 화면·DB와 상관없는 순수 함수.
//
// 왜 출처를 먼저 보나: 같은 기기라도 측정자·리그가 다르면 곡선이 꽤 달라서(HD 600 기준 2dB 이상),
// 출처가 다른 후보끼리 거리를 그대로 비교하면 "소리 차이"보다 "측정 환경 차이"를 재게 된다.
import type { CatalogEntry } from './catalog'
import { filterInfo, matchesFilter, type ListFilter } from './listFilter'
import { distance, explain, prepare, SUMMARY_GRID, type Values } from './similarity'
import type { CatalogSummary, Device, DeviceCategory, Measurement, Rig } from './types'
import { t } from './i18n'

/** 기준: 선택한 측정치, 타깃, 또는 취향 곡선(여러 기기 평균 + 조절) */
export interface Reference {
  /** prepare(곡선, SUMMARY_GRID)를 거친 값. 취향 곡선은 taste.ts로 만든다 */
  values: Values
  category: DeviceCategory
  /** 기준의 리그. 여러 기기 평균인데 리그가 섞였으면 'other'(같은 리그 묶음 없음) */
  rig: Rig
  /** 측정자(측정치의 source, 예: "AutoEQ · oratory1990"). 타깃이거나 측정자가 섞였으면 없음 */
  source?: string
  /** 후보에서 뺄 기기 이름들("브랜드 모델"). 기준 기기 자신 */
  excludeNames?: string[]
}

/**
 * 후보 하나. 두 종류가 있다.
 * - 내 DB의 측정치(measurement): 이미 저장돼 있어서 바로 비교에 넣을 수 있다
 * - AutoEQ 요약값(catalog): 비교에 넣을 때 측정치를 받아 저장한다
 */
export interface Candidate {
  name: string
  category: DeviceCategory
  source: string
  rig: Rig
  values: Values
  device?: Device
  measurement?: Measurement
  catalog?: CatalogEntry
}

/** 내 DB 측정치 → 후보 */
export function fromMeasurement(device: Device, measurement: Measurement): Candidate {
  return {
    name: `${device.brand} ${device.model}`,
    category: device.category,
    source: measurement.source,
    rig: measurement.rig,
    values: prepare(measurement.curve, SUMMARY_GRID),
    device,
    measurement,
  }
}

/** 요약값의 출처를 측정치 source 형식으로: "AutoEQ · 측정자" 또는 "squig.link · 사이트" */
export function summarySource(s: Pick<CatalogSummary, 'provider' | 'measurer'>): string {
  return `${s.provider === 'squig' ? 'squig.link' : 'AutoEQ'} · ${s.measurer}`
}

/** 요약값 → 후보. 측정치 source 형식에 맞춰 출처를 비교할 수 있게 한다 */
export function fromSummary(s: CatalogSummary): Candidate {
  return {
    name: s.name,
    category: s.category,
    source: summarySource(s),
    rig: s.rig,
    values: s.values,
    catalog: {
      provider: s.provider ?? 'autoeq',
      name: s.name,
      source: s.measurer,
      ...(s.files ? { files: s.files } : {}),
      rigName: '',
      rig: s.rig,
      category: s.category,
      path: s.path,
      hasCurve: true,
      recommended: true,
    },
  }
}

/** 출처가 기준과 맞는 정도. 숫자가 작을수록 믿을 만한 비교 */
export type MatchLevel = 0 | 1 | 2
export const matchLabels: Record<MatchLevel, string> = {
  0: t('compare.matchSameMeasurer'),
  1: t('compare.matchSameRig'),
  2: t('compare.matchOtherSource'),
}

export interface Recommendation {
  candidate: Candidate
  level: MatchLevel
  /** 기준과의 거리(dB). 작을수록 비슷 */
  distance: number
  /** 기준보다 많거나 적은 대역. 예: ["고음(5~10kHz) +2.9dB"] */
  reasons: string[]
}

function matchLevel(ref: Reference, c: Candidate): MatchLevel {
  if (ref.source && ref.source !== 'local' && c.source === ref.source) return 0
  // 리그를 모르는 경우('other')는 같다고 보지 않는다
  if (ref.rig !== 'other' && c.rig === ref.rig) return 1
  return 2
}

/** 거리를 말로. 기준은 써 보면서 조정한다 */
export function similarityLabel(d: number): string {
  if (d < 1) return t('compare.simVery')
  if (d < 2) return t('compare.simSimilar')
  if (d < 3) return t('compare.simSlightly')
  return t('compare.simQuiteDifferent')
}

/** a가 b보다 나은 후보인가: 출처가 더 잘 맞거나, 같으면 더 가깝거나, 그것도 같으면 내 DB에 있는 쪽 */
function better(a: Recommendation, b: Recommendation): boolean {
  if (a.level !== b.level) return a.level < b.level
  if (Math.abs(a.distance - b.distance) > 0.01) return a.distance < b.distance
  return !!a.candidate.measurement && !b.candidate.measurement
}

/**
 * 후보들로 추천 목록을 만든다.
 * - 기준과 같은 카테고리(헤드폰/이어폰)만, 기준 기기 자신은 제외
 * - 같은 기기(이름)가 여러 번 나오면(측정치 여러 개, DB와 AutoEQ 양쪽) 가장 나은 하나만
 * - 정렬: 출처 맞음 정도 → 거리. 묶음(출처 맞음 정도)마다 가까운 순으로 최대 perLevel개
 *   (후보가 수천 개면 "같은 측정자" 묶음만으로 목록이 차 버려서 묶음마다 따로 자른다)
 */
export function recommend(
  ref: Reference,
  candidates: Candidate[],
  perLevel = 15,
  /** 특징 필터(무선·ANC 등). 묶음마다 자르기 전에 걸러야 걸러도 묶음이 15개씩 찬다 */
  keep?: (c: Candidate) => boolean,
): Recommendation[] {
  const refValues = ref.values
  const exclude = new Set(ref.excludeNames ?? [])
  const best = new Map<string, Recommendation>()

  for (const candidate of candidates) {
    if (candidate.category !== ref.category || exclude.has(candidate.name)) continue
    if (keep && !keep(candidate)) continue
    const d = distance(candidate.values, refValues, SUMMARY_GRID)
    if (d === null) continue
    const rec: Recommendation = {
      candidate,
      level: matchLevel(ref, candidate),
      distance: d,
      reasons: explain(candidate.values, refValues, SUMMARY_GRID),
    }
    const prev = best.get(candidate.name)
    if (!prev || better(rec, prev)) best.set(candidate.name, rec)
  }

  const sorted = [...best.values()].sort((a, b) => a.level - b.level || a.distance - b.distance)
  return ([0, 1, 2] as const).flatMap((level) => sorted.filter((r) => r.level === level).slice(0, perLevel))
}

const NO_MEASURERS: ReadonlySet<string> = new Set()

/**
 * 후보가 특징 필터(유선/무선·오픈/밀폐·ANC)에 맞는지. 기기 목록 필터와 같은 규칙(listFilter.ts):
 * 내 기기면 입력해 둔 특징, 없으면 이름으로 추정한 값. 특징을 모르는 후보는 필터를 켜면 빠진다.
 * 브랜드·측정자는 추천에서 쓰지 않는다(출처는 이미 묶음으로 나눠 보여줌)
 */
export function candidateMatches(c: Candidate, filter: ListFilter): boolean {
  const spec: ListFilter = { ...filter, brand: null, measurer: null }
  return matchesFilter(filterInfo(c.name, c.category, NO_MEASURERS, c.device), spec)
}
