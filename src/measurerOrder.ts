// 기기를 그래프에 넣을 때 어느 측정자의 측정치를 고를지(순수 함수).
// 측정자마다 리그·보정이 달라서, 같은 측정자끼리 비교해야 측정 환경 차이가 섞이지 않는다.
// 순서: 측정자 필터 → 그래프에 이미 있는 측정자(많은 순, "그래프에 맞추기"가 켜졌을 때) → 선호 측정자(사용자가 정한 순서)

/** 측정자 설정(localStorage `measurer.prefs`) */
export interface MeasurerPrefs {
  /** 그래프에 이미 있는 측정자의 측정치를 먼저 고르기 */
  autoMatch: boolean
  /** 선호 측정자(측정치 source 형식, 예: "AutoEQ · oratory1990"), 앞일수록 먼저 */
  preferred: string[]
}

export const DEFAULT_MEASURER_PREFS: MeasurerPrefs = { autoMatch: true, preferred: [] }

/** 저장된 값이 깨져 있어도 쓸 수 있게 모양을 맞춘다 */
export function cleanPrefs(raw: unknown): MeasurerPrefs {
  if (!raw || typeof raw !== 'object') return DEFAULT_MEASURER_PREFS
  const r = raw as Partial<MeasurerPrefs>
  const preferred = Array.isArray(r.preferred)
    ? [...new Set(r.preferred.filter((s): s is string => typeof s === 'string' && s.length > 0))]
    : []
  return { autoMatch: typeof r.autoMatch === 'boolean' ? r.autoMatch : true, preferred }
}

/** 직접 올린 측정치(source 'local'·빈 값)는 측정자가 아니다 */
function isMeasurer(source: string): boolean {
  return source !== '' && source !== 'local'
}

/** 그래프에 있는 측정치들의 측정자: 많은 순, 같으면 먼저 넣은 순 */
export function graphMeasurers(sources: readonly string[]): string[] {
  const counts = new Map<string, number>()
  for (const s of sources) if (isMeasurer(s)) counts.set(s, (counts.get(s) ?? 0) + 1)
  // Map은 넣은 순서를 지키고, sort는 같은 값이면 원래 순서를 지킨다
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s)
}

/** 측정자를 고를 순서(겹치면 앞의 것만) */
export function measurerOrder(opts: {
  filter: string | null
  graph: readonly string[]
  prefs: MeasurerPrefs
}): string[] {
  const list = [...(opts.filter ? [opts.filter] : []), ...(opts.prefs.autoMatch ? opts.graph : []), ...opts.prefs.preferred]
  return [...new Set(list)]
}

/** 순서에서 이 기기를 잰(available에 있는) 첫 측정자. 없으면 null(기본 측정치를 쓴다) */
export function pickMeasurer(order: readonly string[], available: ReadonlySet<string>): string | null {
  return order.find((m) => available.has(m)) ?? null
}
