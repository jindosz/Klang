// 오른쪽 메인: 비교 탭 줄 + 그래프 툴바(정규화 기준, 타깃, 차이 기준) + 리그 경고 + 범례 + FR 그래프 + 차이 그래프
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useSwipeTabs } from './useSwipeTabs'
import { useLiveQuery } from 'dexie-react-hooks'
import { diffValues, logGrid, normalizeAt, resample } from '../curve'
import { measurementLabel, rigLabels, sourceLabel } from '../labels'
import { getTarget, setDiffRef, setNormalizeHz } from '../repo'
import { seriesColor } from '../selection'
import type { CompareTab, DeviceCategory } from '../types'
import { useCompareData, type SelectedItem } from '../useCompareData'
import type { ChartSeries } from './FrChart'
import { Select } from './Select'
import { EqDialog } from './EqDialog'
import { RecommendDialog } from './RecommendDialog'
import { TabBar } from './TabBar'
import { TargetSelect } from './TargetSelect'
import { SoundTagList } from './SoundTagList'
import { useSoundTagger } from '../useSoundTagger'
import { AlertIcon } from './Icons'
import { t } from '../i18n'

// 그래프(Chart.js, 앱 코드의 절반 가까운 크기)는 필요할 때 따로 불러온다(lazy).
// 첫 화면에 필요한 파일이 작아져서 앱이 더 빨리 뜨고, 빌드 파일도 둘로 나뉜다
const FrChart = lazy(() => import('./FrChart').then((m) => ({ default: m.FrChart })))

// 모든 곡선을 같은 주파수 위치로 맞춰 그린다(한 번만 계산)
const GRID = logGrid()
const NORMALIZE_OPTIONS = [200, 500, 1000, 2000]

interface Props {
  tabs: CompareTab[]
  activeId: string | undefined
  onSelectTab: (id: string) => void
  /** 왼쪽 메뉴에서 고른 카테고리. 타깃 목록 순서에 쓴다 */
  category: DeviceCategory
  /** 저장한 EQ를 EQ 화면에서 열기 */
  onOpenEqPreset: (id: string) => void
}

export function ComparePanel({ tabs, activeId, onSelectTab, category, onOpenEqPreset }: Props) {
  const { selected, tab } = useCompareData(activeId)
  const normalizeHz = tab?.normalizeHz ?? null
  const targetId = tab?.targetId ?? null
  const target = useLiveQuery(() => (targetId ? getTarget(targetId) : undefined), [targetId])
  const [recommendOpen, setRecommendOpen] = useState(false)
  const [eqOpen, setEqOpen] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const tagger = useSoundTagger()
  useTabSwitchAnimation(mainRef, tabs, tab?.id)
  // 탭이 여럿이면 손가락으로 빠르게 옆으로 밀어 넘긴다(그래프·툴바 어디서든, 탭 줄은 제외)
  const tabIds = useMemo(() => tabs.map((t) => t.id), [tabs])
  useSwipeTabs(mainRef, tabIds, activeId, onSelectTab)

  // 같은 기기가 여러 번 선택됐는지 센다(그러면 이름 뒤에 구성/출처를 붙여 구분)
  const deviceCount = new Map<string, number>()
  for (const { device } of selected) deviceCount.set(device.id, (deviceCount.get(device.id) ?? 0) + 1)
  const labelOf = ({ device, measurement }: SelectedItem) =>
    `${device.brand} ${device.model}` +
    ((deviceCount.get(device.id) ?? 0) > 1 ? ` (${measurementLabel(measurement)})` : '')

  // 곡선 8개 × 240칸 계산은 가벼워서 화면을 그릴 때마다 다시 계산해도 된다.
  // key: 차이 기준을 고를 때 쓰는 이름표(측정치 id, 타깃은 'target')
  const curves: (ChartSeries & { key: string })[] = selected.map((item) => ({
    key: item.measurement.id,
    label: labelOf(item),
    colorIndex: item.selection.colorIndex,
    values: normalizeAt(resample(item.measurement.curve, GRID), item.measurement.curve, normalizeHz),
  }))
  if (target) {
    // 타깃도 같은 기준으로 정규화해야 기기 곡선과 겹쳐 비교할 수 있다
    curves.push({
      key: 'target',
      label: t('compare.targetLabel', { name: target.name }),
      colorIndex: null,
      values: normalizeAt(resample(target.curve, GRID), target.curve, normalizeHz),
    })
  }
  const series: ChartSeries[] = curves

  // 차이 곡선: 기준 곡선을 나머지 곡선에서 뺀다. 기준이 사라졌으면(선택 해제·타깃 끔) 끈 것으로 본다
  const reference = curves.find((c) => c.key === tab?.diffRef)
  const diffSeries: ChartSeries[] = reference
    ? curves
        .filter((c) => c !== reference)
        .map((c) => ({ label: c.label, colorIndex: c.colorIndex, values: diffValues(c.values, reference.values) }))
    : []

  // 리그 불일치: 리그를 아는 측정치 중 타깃과 리그가 다른 것. '기타'(모름)는 따로 안내만 한다
  const mismatched = target ? selected.filter((s) => s.measurement.rig !== 'other' && s.measurement.rig !== target.rig) : []
  const unknownRig = target ? selected.filter((s) => s.measurement.rig === 'other') : []

  const tabBar = <TabBar tabs={tabs} activeId={activeId} onSelect={onSelectTab} />

  if (selected.length === 0 || !tab) {
    return (
      <main className="main-col" ref={mainRef}>
        {tabBar}
        <p className="muted placeholder">{t('compare.emptyHint')}</p>
      </main>
    )
  }

  const yTitle = normalizeHz ? t('compare.yTitleNormalized', { hz: normalizeHz >= 1000 ? `${normalizeHz / 1000}k` : normalizeHz }) : 'dB'

  return (
    <main className="main-col" ref={mainRef}>
      {tabBar}
      {/* 자주 쓰는 일(EQ·비슷한 기기)을 먼저, 그래프 설정(타깃·차이·정규화)은 그 아래 */}
      <div className="toolbar">
        <div className="toolbar-actions">
          <button type="button" className="primary" onClick={() => setEqOpen(true)}>
            {t('compare.eqPreview')}
          </button>
          <button type="button" onClick={() => setRecommendOpen(true)}>
            {t('compare.findSimilar')}
          </button>
        </div>
        <div className="toolbar-settings">
          <TargetSelect tabId={tab.id} targetId={targetId} category={category} />
          <label>
            {t('compare.diffReference')}{' '}
            <Select value={reference?.key ?? ''} onChange={(e) => setDiffRef(tab.id, e.target.value || null)}>
              <option value="">{t('common.off')}</option>
              {curves.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </Select>
          </label>
          <label>
            {t('compare.normalizeAt')}{' '}
            <Select
              value={normalizeHz ?? ''}
              onChange={(e) => setNormalizeHz(tab.id, e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">{t('common.off')}</option>
              {NORMALIZE_OPTIONS.map((hz) => (
                <option key={hz} value={hz}>
                  {hz >= 1000 ? `${hz / 1000}kHz` : `${hz}Hz`}
                </option>
              ))}
            </Select>
          </label>
        </div>
      </div>
      <RecommendDialog
        open={recommendOpen}
        onClose={() => setRecommendOpen(false)}
        tabId={tab.id}
        selected={selected}
        target={target}
        category={category}
      />
      <EqDialog
        open={eqOpen}
        onClose={() => setEqOpen(false)}
        selected={selected}
        target={target}
        category={category}
        onOpenPreset={(id) => {
          setEqOpen(false)
          onOpenEqPreset(id)
        }}
      />

      {target && mismatched.length > 0 && (
        <p className="warning small" role="status">
          <AlertIcon size={15} />{' '}
          {t('compare.rigMismatch', {
            rig: rigLabels[target.rig],
            list: mismatched.map((s) => `${labelOf(s)}(${rigLabels[s.measurement.rig]})`).join(', '),
          })}
        </p>
      )}
      {target && unknownRig.length > 0 && (
        <p className="muted small">{t('compare.unknownRig', { n: unknownRig.length })}</p>
      )}

      <ul className="legend">
        {selected.map((item) => (
          <li key={item.selection.measurementId} style={{ '--c': seriesColor(item.selection.colorIndex) } as CSSProperties}>
            <span className="swatch" aria-hidden="true" />
            {labelOf(item)}
            {/* 이름에 이미 출처가 붙어 있으면 다시 쓰지 않는다 */}
            {!labelOf(item).includes(sourceLabel(item.measurement.source)) && (
              <span className="muted small"> · {sourceLabel(item.measurement.source)}</span>
            )}
            {/* 성향 태그: 기준 타깃(Harman 등)과 비교한 소리 성향 */}
            <SoundTagList tags={tagger({ curve: item.measurement.curve, source: item.measurement.source }, item.device.category, item.measurement.rig)} />
          </li>
        ))}
        {target && (
          <li>
            <span className="swatch target" aria-hidden="true" />
            {t('compare.targetLabel', { name: target.name })}
          </li>
        )}
      </ul>

      {/* Suspense: lazy로 불러오는 동안 fallback을 대신 보여준다 */}
      <Suspense fallback={<p className="muted placeholder">{t('compare.chartLoading')}</p>}>
        <FrChart grid={GRID} series={series} yTitle={yTitle} />
        {reference && diffSeries.length > 0 && (
          <FrChart
            className="diff"
            grid={GRID}
            series={diffSeries}
            yTitle={t('compare.yTitleDiff', { ref: reference.label })}
            signed
          />
        )}
        {reference && diffSeries.length === 0 && (
          <p className="muted small">{t('compare.noDiffCurves')}</p>
        )}
      </Suspense>
    </main>
  )
}

/**
 * 비교 탭을 바꿀 때 그래프 칸 내용이 옆으로 스르륵 들어오게 한다.
 * 오른쪽 탭으로 가면 오른쪽에서, 왼쪽 탭으로 가면 왼쪽에서 들어온다(탭 줄 자체는 그대로).
 * shownTabId: 화면에 실제로 그려진 탭(새 탭의 데이터가 도착해 내용이 바뀐 순간에 움직이려고, 누른 순간이 아니라 이걸 본다).
 * 폰 화면은 CSS order로 칸 안 순서를 바꿔 두어서 감싸는 상자를 더하지 않고, 각 부품을 element.animate()로 움직인다
 */
function useTabSwitchAnimation(mainRef: RefObject<HTMLElement | null>, tabs: CompareTab[], shownTabId: string | undefined) {
  const previous = useRef<string | undefined>(shownTabId)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = shownTabId
    const main = mainRef.current
    if (!main || !before || !shownTabId || before === shownTabId) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const direction = tabs.findIndex((t) => t.id === shownTabId) > tabs.findIndex((t) => t.id === before) ? 1 : -1
    for (const el of main.children) {
      if (el.classList.contains('tabbar')) continue
      el.animate(
        [
          { opacity: 0, transform: `translateX(${direction * 28}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      )
    }
  }, [shownTabId, tabs, mainRef])
}
