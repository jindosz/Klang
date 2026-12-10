// 추천 팝업: 기준과 소리가 비슷한 기기를 찾아 보여준다.
// 기준 = 선택한 측정치 / 타깃 / 내 취향(비교 중인 기기 평균, 보유 기기 평균) + 저음·중고음·고음 조절
// 후보 = 내 DB의 측정치 + "추천용 데이터 받기"로 저장한 AutoEQ 요약값
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { addFromCatalog } from '../catalog'
import { rigLabels, sourceLabel, specTags } from '../labels'
import { EMPTY_FILTER, type ListFilter } from '../listFilter'
import {
  candidateMatches,
  fromMeasurement,
  fromSummary,
  matchLabels,
  recommend,
  similarityLabel,
  type MatchLevel,
  type Recommendation,
  type Reference,
} from '../recommend'
import { listDevices, listMeasurements, listSummaries, putTarget, setTabTarget, toggleSelection } from '../repo'
import { PALETTE_SIZE } from '../selection'
import { prepare, SUMMARY_GRID } from '../similarity'
import { applyAdjustments, averageValues, NO_ADJUSTMENTS, toCurve, type Adjustments } from '../taste'
import type { Device, DeviceCategory, Measurement, Target } from '../types'
import { displaySpecs, specHint } from '../specHints'
import type { SelectedItem } from '../useCompareData'
import { Modal } from './Modal'
import { CatalogDataBox } from './CatalogDataBox'
import { Select } from './Select'
import { Help } from './Help'
import { SpecFilterFields } from './ListFilterBar'
import { SoundTagList } from './SoundTagList'
import { useSoundTagger } from '../useSoundTagger'
import { t } from '../i18n'

interface Props {
  open: boolean
  onClose: () => void
  tabId: string
  selected: SelectedItem[]
  target: Target | undefined
  /** 왼쪽 메뉴에서 고른 카테고리. "보유 기기 평균"을 이 카테고리로 만든다 */
  category: DeviceCategory
}

export function RecommendDialog({ open, onClose, ...rest }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={t('compare.findSimilar')}>
      <RecommendBody {...rest} />
    </Modal>
  )
}

/** 고를 수 있는 기준 하나(조절 전) */
interface BaseReference extends Reference {
  key: string
  label: string
}

/** 여러 측정치를 평균 낸 기준. 리그·측정자가 모두 같을 때만 그 값을 물려받는다 */
function averageReference(
  key: string,
  label: string,
  category: DeviceCategory,
  items: { device: Device; measurement: Measurement }[],
): BaseReference {
  const same = <T,>(list: T[]) => (list.every((x) => x === list[0]) ? list[0] : undefined)
  return {
    key,
    label: t('compare.avgLabel', { label, n: items.length }),
    category,
    values: averageValues(items.map((i) => prepare(i.measurement.curve, SUMMARY_GRID))),
    rig: same(items.map((i) => i.measurement.rig)) ?? 'other',
    source: same(items.map((i) => i.measurement.source)),
    excludeNames: items.map((i) => `${i.device.brand} ${i.device.model}`),
  }
}

function RecommendBody({ tabId, selected, target, category: menuCategory }: Omit<Props, 'open' | 'onClose'>) {
  // 기준 키: 측정치 id / 'target' / 'avg:selected' / 'avg:owned'. 처음엔 첫 번째 선택(없으면 타깃)
  const [refKey, setRefKey] = useState(selected[0]?.measurement.id ?? (target ? 'target' : 'avg:owned'))
  const [adj, setAdj] = useState<Adjustments>(NO_ADJUSTMENTS)
  const [notice, setNotice] = useState('')
  const [savedTarget, setSavedTarget] = useState(false)
  // AutoEQ 후보를 비교에 넣으려고 측정치를 받는 중인 기기 이름
  const [pendingName, setPendingName] = useState<string | null>(null)
  // 추천 결과 특징 필터(유선/무선·ANC·오픈/밀폐). 팝업을 닫으면 초기화
  const [filter, setFilter] = useState<ListFilter>(EMPTY_FILTER)

  const devices = useLiveQuery(listDevices)
  const measurements = useLiveQuery(listMeasurements)

  // ---- 고를 수 있는 기준 목록 ----
  const bases: BaseReference[] = selected.map((s) => ({
    key: s.measurement.id,
    label: `${s.device.brand} ${s.device.model} · ${sourceLabel(s.measurement.source)}`,
    category: s.device.category,
    values: prepare(s.measurement.curve, SUMMARY_GRID),
    rig: s.measurement.rig,
    source: s.measurement.source,
    excludeNames: [`${s.device.brand} ${s.device.model}`],
  }))
  if (target) {
    bases.push({
      key: 'target',
      label: t('compare.targetLabel', { name: target.name }),
      category: target.category,
      values: prepare(target.curve, SUMMARY_GRID),
      rig: target.rig,
    })
  }
  // 내 취향 1: 지금 비교 중인 기기들의 평균(첫 번째 기기와 같은 카테고리만)
  const sameCategory = selected.filter((s) => s.device.category === selected[0]?.device.category)
  if (sameCategory.length >= 2) {
    bases.push(
      averageReference('avg:selected', t('compare.avgSelected'), sameCategory[0].device.category, sameCategory),
    )
  }
  // 내 취향 2: 보유 기기 평균(왼쪽 메뉴의 카테고리, 기기마다 첫 번째 측정치)
  const ownedItems = (devices ?? []).flatMap((device) => {
    if (!device.owned || device.category !== menuCategory) return []
    const measurement = measurements?.find((m) => m.deviceId === device.id)
    return measurement ? [{ device, measurement }] : []
  })
  if (ownedItems.length >= 1) {
    bases.push(averageReference('avg:owned', t('compare.avgOwned'), menuCategory, ownedItems))
  }

  const base = bases.find((b) => b.key === refKey) ?? bases[0]
  const isAdjusted = adj.bass !== 0 || adj.presence !== 0 || adj.treble !== 0
  // 조절값이 있으면 기준 곡선에 더한다(측정자·리그 정보는 그대로)
  const reference: Reference | undefined = base && {
    ...base,
    values: isAdjusted ? applyAdjustments(base.values, SUMMARY_GRID, adj) : base.values,
  }
  const category = reference?.category

  const summaries = useLiveQuery(() => (category ? listSummaries(category) : []), [category])

  if (!devices || !measurements || !summaries) return <p className="muted">{t('compare.loading')}</p>
  if (!base || !reference || !category) {
    return <p className="muted">{t('compare.pickReference')}</p>
  }

  const deviceById = new Map(devices.map((d) => [d.id, d]))
  const candidates = [
    ...measurements.flatMap((m) => {
      const device = deviceById.get(m.deviceId)
      return device ? [fromMeasurement(device, m)] : []
    }),
    ...summaries.map(fromSummary),
  ]
  // excludeNames 덕분에 기준 기기 자신은 후보에서 빠진다
  // 이어폰 기준이면 오픈/밀폐 칸이 안 보이므로, 헤드폰 기준일 때 골라 둔 값이 몰래 걸리지 않게 뺀다
  const activeFilter: ListFilter = category === 'iem' ? { ...filter, acoustic: null } : filter
  const filterOn = !!(activeFilter.connection || activeFilter.acoustic || activeFilter.anc)
  const results = recommend(reference, candidates, 15, filterOn ? (c) => candidateMatches(c, activeFilter) : undefined)
  const selectedIds = new Set(selected.map((s) => s.measurement.id))

  async function handleAdd(r: Recommendation) {
    setNotice('')
    if (selected.length >= PALETTE_SIZE) {
      setNotice(t('compare.maxCompare', { n: PALETTE_SIZE }))
      return
    }
    let measurementId = r.candidate.measurement?.id
    if (!measurementId && r.candidate.catalog) {
      // AutoEQ 후보: 이때 전체 측정치를 받아 내 기기로 저장한다
      setPendingName(r.candidate.name)
      try {
        measurementId = (await addFromCatalog(r.candidate.catalog, false)).measurementId
      } catch (err) {
        setNotice(`${r.candidate.name}: ${err instanceof Error ? err.message : String(err)}`)
      } finally {
        setPendingName(null)
      }
    }
    if (measurementId) await toggleSelection(tabId, measurementId)
  }

  /** 지금 기준 곡선(조절 포함)을 내 타깃으로 저장하고 이 탭에 적용한다. 그래프에 회색 점선으로 보인다 */
  async function handleSaveTarget() {
    if (!base || !reference) return
    const targetPrefix = t('compare.targetLabel', { name: '' })
    const signed = (v: number) => `${v > 0 ? '+' : ''}${v}`
    const parts = [
      adj.bass !== 0 && `${t('compare.sliderBass')} ${signed(adj.bass)}`,
      adj.presence !== 0 && `${t('compare.sliderPresence')} ${signed(adj.presence)}`,
      adj.treble !== 0 && `${t('compare.sliderTreble')} ${signed(adj.treble)}`,
    ].filter(Boolean)
    const id = crypto.randomUUID()
    await putTarget({
      id,
      name: (base.label.startsWith(targetPrefix) ? base.label.slice(targetPrefix.length) : base.label) + (parts.length ? ` (${parts.join(', ')})` : ''),
      category: reference.category,
      rig: reference.rig,
      isCustom: true,
      curve: toCurve(reference.values, SUMMARY_GRID),
    })
    await setTabTarget(tabId, id)
    setSavedTarget(true)
  }

  // 출처가 맞는 정도별로 묶어서 보여준다(같은 측정자 → 같은 리그 → 다른 출처)
  const levels: MatchLevel[] = [0, 1, 2]

  return (
    <div className="detail recommend">
      <div className="row">
        <label>
          {t('compare.reference')}{' '}
          <Select value={base.key} onChange={(e) => setRefKey(e.target.value)}>
            {bases.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <TasteSliders
        adj={adj}
        onChange={(next) => {
          setAdj(next)
          setSavedTarget(false) // 조절을 바꾸면 "저장했습니다" 안내는 지운다
        }}
      />
      <div className="row">
        <button type="button" className="small" onClick={handleSaveTarget}>
          {t('compare.saveAsTarget')}
        </button>
        {savedTarget && <span className="notice small">{t('compare.savedAsTarget')}</span>}
      </div>

      <CatalogDataBox category={category} saved={summaries.length} />

      <Help>
        {t('compare.recommendHelp')}
      </Help>
      {/* 특징 필터: 묶음마다 자르기 전에 걸러서, 켜도 묶음마다 15개까지 채운다 */}
      <div className="rec-filter">
        <SpecFilterFields
          category={category}
          filter={filter}
          onChange={setFilter}
        />
      </div>
      {notice && <p className="error small">{notice}</p>}
      {results.length === 0 &&
        (filterOn ? (
          <p className="muted">{t('compare.noMatching')}</p>
        ) : (
          <p className="muted">{t('compare.noCandidates')}</p>
        ))}

      {levels.map((level) => {
        const group = results.filter((r) => r.level === level)
        if (group.length === 0) return null
        return (
          <section key={level}>
            <h3>
              {matchLabels[level]}
              {level === 0 && reference.source && <span className="muted small"> · {sourceLabel(reference.source)}</span>}
              {level === 1 && <span className="muted small"> · {rigLabels[reference.rig]}</span>}
            </h3>
            <ul className="rec-list">
              {group.map((r) => (
                <RecommendRow
                  key={r.candidate.name}
                  r={r}
                  inCompare={!!r.candidate.measurement && selectedIds.has(r.candidate.measurement.id)}
                  pending={pendingName === r.candidate.name}
                  onAdd={() => handleAdd(r)}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

const SLIDERS: { key: keyof Adjustments; label: string; hint: string }[] = [
  { key: 'bass', label: t('compare.sliderBass'), hint: t('compare.sliderBassHint') },
  { key: 'presence', label: t('compare.sliderPresence'), hint: t('compare.sliderPresenceHint') },
  { key: 'treble', label: t('compare.sliderTreble'), hint: t('compare.sliderTrebleHint') },
]

/** 취향 조절 슬라이더: 기준 곡선의 대역을 올리고 내려 "이런 소리를 원한다"를 표현한다 */
function TasteSliders({ adj, onChange }: { adj: Adjustments; onChange: (adj: Adjustments) => void }) {
  const changed = adj.bass !== 0 || adj.presence !== 0 || adj.treble !== 0
  return (
    <div className="sliders">
      {SLIDERS.map((s) => (
        <label key={s.key} title={s.hint}>
          <span className="slider-name">{s.label}</span>
          {/* range: 끌어서 값을 고르는 입력칸. -6 ~ +6dB, 0.5dB 단위 */}
          <input
            type="range"
            min={-6}
            max={6}
            step={0.5}
            value={adj[s.key]}
            onChange={(e) => onChange({ ...adj, [s.key]: Number(e.target.value) })}
          />
          <span className="slider-value">
            {adj[s.key] > 0 ? '+' : ''}
            {adj[s.key]}dB
          </span>
        </label>
      ))}
      {changed ? (
        <button type="button" className="link small" onClick={() => onChange(NO_ADJUSTMENTS)}>
          {t('compare.resetAdjust')}
        </button>
      ) : null}
    </div>
  )
}

function RecommendRow({
  r,
  inCompare,
  pending,
  onAdd,
}: {
  r: Recommendation
  inCompare: boolean
  pending: boolean
  onAdd: () => void
}) {
  const { candidate } = r
  const tagger = useSoundTagger()
  // 내 기기면 입력값(없으면 추정값), AutoEQ 후보면 추정값
  const { tags, estimated } = candidate.device
    ? displaySpecs(candidate.device)
    : (() => {
        const hint = specHint(candidate.name, candidate.category)
        return { tags: hint ? specTags(hint) : [], estimated: true }
      })()
  return (
    <li>
      <div className="rec-main">
        <strong>{candidate.name}</strong>
        <span className="muted small">
          {' '}
          · {sourceLabel(candidate.source)} · {rigLabels[candidate.rig]}
        </span>
        {/* 내 기기 목록에 없는 AutoEQ 후보 표시 */}
        {!candidate.device && <span className="tag">{t('compare.newDevice')}</span>}
        {tags.map((tag) => (
          <span key={tag} className={estimated ? 'tag estimated' : 'tag'} title={estimated ? t('compare.estimatedTitle') : undefined}>
            {tag}
          </span>
        ))}
        <SoundTagList tags={tagger({ values: candidate.values, source: candidate.source }, candidate.category, candidate.rig)} />
        <div className="small">
          <span className="rec-score">
            {similarityLabel(r.distance)} ({r.distance.toFixed(1)}dB)
          </span>
          {r.reasons.length > 0 && <span className="muted"> · {t('compare.vsReference', { reasons: r.reasons.join(', ') })}</span>}
        </div>
      </div>
      {inCompare ? (
        <span className="muted small">{t('compare.inCompare')}</span>
      ) : (
        <button type="button" className="small" onClick={onAdd} disabled={pending}>
          {pending ? t('compare.downloading') : t('compare.addToCompare')}
        </button>
      )}
    </li>
  )
}

