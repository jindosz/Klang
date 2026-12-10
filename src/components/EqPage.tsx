// EQ 화면(왼쪽 메뉴의 "EQ"): 저장해 둔 EQ 목록 + 고르는 EQ를 편집하는 칸.
// - 목록에서 누르면 바로 그 EQ로 바뀐다. 새로 만들기·복제·삭제
// - 편집: 목표(다른 기기 측정치나 타깃)에 맞춰 자동 계산하거나, 밴드를 직접 고친다. 고친 내용은 자동 저장
// - 그래프에서 "원래 → EQ 적용 후 → 목표"를 바로 비교하고, 다 만든 EQ는 기기 전체 EQ 앱에 넣는다
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { autoPreamp, EXACT_SMOOTHING, fitPeq, targetEq, totalResponse } from '../eq'
import { isAndroidApp, isPcApp } from '../platform'
import { categoryLabels, rigLabels, sourceLabel } from '../labels'
import { EQ_ACTIVE_KEY, readPref, writePref } from '../localPrefs'
import {
  addEqPreset,
  deleteEqPreset,
  getTarget,
  listCustomTargets,
  listDevices,
  listEqPresets,
  listMeasurements,
  updateEqPreset,
} from '../repo'
import { FINE_GRID, prepare } from '../similarity'
import { BUILTIN_TARGETS, ensureTarget } from '../targets'
import type { Device, DeviceCategory, EqPreset, FrCurve, Measurement, Target } from '../types'
import { ChartLegend } from './ChartLegend'
import { EqBandTable } from './EqBandTable'
import { Select } from './Select'
import { EqExport } from './EqExport'
import { EqPresetPicker } from './EqPresetPicker'
import { Modal } from './Modal'
import { Help } from './Help'
import { PcEqControl } from './PcEqControl'
import { PhoneEqControl, PhoneEqStatusBar } from './PhoneEqControl'
import { AlertIcon, ChevronDownIcon, ChevronRightIcon, SearchIcon } from './Icons'
import { CatalogPickDialog } from './CatalogPickDialog'
import { findSamePreset } from '../eqPresetList'
import { askConfirm } from '../confirm'
import { t } from '../i18n'
import { BAND_LIMITS, dragBand, wheelQ } from '../eqDrag'

/** 숨긴 그래프 곡선 열쇠 목록(localStorage) */
const HIDDEN_CURVES_KEY = 'eq.hiddenCurves'

/** 곡선 그대로 거는 곳(안내·그래프 이름) */
const applyWhere = isPcApp() ? t('eq.wherePc') : t('eq.wherePhone')

/** 손가락 화면인지(휠 안내를 빼려고) */
const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches

const FrChart = lazy(() => import('./FrChart').then((m) => ({ default: m.FrChart })))

/** 목록이 생기기 전, 편집 중이던 EQ 하나를 localStorage에 두던 자리(처음 한 번 목록으로 옮긴다) */
const OLD_KEY = 'eq.page'

/** 고를 수 있는 기기 측정치 하나 */
interface MeasurementOption {
  measurement: Measurement
  device: Device
  /** 기기 이름 */
  name: string
  /** 기기 이름 · 출처 (구성) */
  label: string
}

/** 그래프용 곡선: 300Hz~3kHz 평균을 0dB로 맞추고 1/24옥타브로 살짝 다듬는다 */
const display = (curve: FrCurve) => prepare(curve, FINE_GRID, 24)

/** 구성 설명을 이름 뒤에 괄호로. 이미 괄호로 싸여 있으면 그대로 */
function variantSuffix(variant: string): string {
  if (!variant) return ''
  return variant.startsWith('(') ? ` ${variant}` : ` (${variant})`
}

/** EQ를 걸 기기 측정치. 저장된 측정치가 지워졌거나 비어 있으면 첫 보유 기기 측정치로 본다 */
function currentOption(options: MeasurementOption[], measurementId: string): MeasurementOption | undefined {
  return options.find((o) => o.measurement.id === measurementId) ?? options.find((o) => o.device.owned) ?? options[0]
}

export function EqPage() {
  const presets = useLiveQuery(listEqPresets)
  const devices = useLiveQuery(listDevices)
  const measurements = useLiveQuery(listMeasurements)
  // 지금 고른 EQ id는 이 브라우저에 기억한다
  const [activeId, setActiveId] = useState<string>(() => readPref(EQ_ACTIVE_KEY, ''))
  // 폰: "EQ 고르기" 시트가 열려 있는지
  const [pickerOpen, setPickerOpen] = useState(false)
  useEffect(() => writePref(EQ_ACTIVE_KEY, activeId), [activeId])

  // 예전 방식(EQ 하나를 localStorage에 기억)으로 만들던 EQ가 있으면 목록의 첫 EQ로 옮긴다
  const migrated = useRef(false)
  useEffect(() => {
    if (!presets || migrated.current) return
    migrated.current = true
    const old = readPref<{ currentId?: string; goal?: string; filters?: EqPreset['filters'] } | null>(OLD_KEY, null)
    if (!old) return
    writePref(OLD_KEY, null)
    if (presets.length === 0 && old.filters?.length) {
      addEqPreset({ name: 'EQ 1', measurementId: old.currentId ?? '', goal: old.goal ?? '', filters: old.filters }).then(setActiveId)
    }
  }, [presets])

  if (!presets || !devices || !measurements) return <main className="eq-page muted">{t('eq.loading')}</main>

  // 측정치 선택지: 이름순. 보유 기기 측정치는 편집 칸에서 따로 모아 먼저 보여준다
  const deviceById = new Map(devices.map((d) => [d.id, d]))
  const options: MeasurementOption[] = measurements
    .flatMap((m) => {
      const d = deviceById.get(m.deviceId)
      if (!d) return []
      const name = `${d.brand} ${d.model}`
      return [{ measurement: m, device: d, name, label: `${name} · ${sourceLabel(m.source)}${variantSuffix(m.variant)}` }]
    })
    .sort((a, b) => a.label.localeCompare(b.label))

  const active = presets.find((p) => p.id === activeId) ?? presets[0]
  /** 측정치 id → 지금 쓰는 기기 이름(EQ 목록 묶음·검색용) */
  const deviceNameOf = (measurementId: string) => currentOption(options, measurementId)?.name ?? t('eq.noDevice')

  async function handleNew() {
    // 새 EQ는 첫 보유 기기 측정치에 빈 밴드로 시작한다
    const first = currentOption(options, '')
    const id = await addEqPreset({
      name: t('eq.newName', { n: presets!.length + 1 }),
      measurementId: first?.measurement.id ?? '',
      goal: '',
      filters: [],
    })
    setActiveId(id)
  }

  async function handleDuplicate(preset: EqPreset) {
    const { name, measurementId, goal, filters } = preset
    setActiveId(await addEqPreset({ name: t('eq.copyName', { name }), measurementId, goal, filters }))
  }

  async function handleRename(preset: EqPreset, name: string) {
    await updateEqPreset(preset.id, { name })
  }

  async function handleDelete(preset: EqPreset) {
    if (!(await askConfirm({ title: t('eq.deleteTitle'), message: t('eq.deleteMessage', { name: preset.name }), ok: t('common.delete'), danger: true }))) return
    const rest = presets!.filter((p) => p.id !== preset.id)
    await deleteEqPreset(preset.id)
    // 보고 있던 EQ를 지웠을 때만 다른 EQ로 옮긴다(목록에서 다른 EQ를 지웠으면 그대로)
    if (preset.id === active?.id) setActiveId(rest[0]?.id ?? '')
  }

  return (
    <main className="eq-page">
      <header>
        <h2>EQ</h2>
        <Help>
          <p>{t('eq.help1')}</p>
          <p>{t('eq.help2')}</p>
          <p>{t('eq.help3')}</p>
        </Help>
      </header>

      {/* 안드로이드 앱: 폰 EQ가 켜져 있으면 늘 보이는 상태 줄과 끄기 */}
      <PhoneEqStatusBar />

      <div className="eq-layout">
        {/* PC: 왼쪽 칸에 EQ 목록(검색·즐겨찾기·기기별 묶음) */}
        <aside className="eq-list desktop-only">
          <EqPresetPicker
            presets={presets}
            deviceNameOf={deviceNameOf}
            activeId={active?.id}
            onSelect={setActiveId}
            onNew={handleNew}
            newDisabled={false}
            onDelete={(p) => void handleDelete(p)}
            onDuplicate={(p) => void handleDuplicate(p)}
            onRename={(p, name) => void handleRename(p, name)}
          />
        </aside>

        {/* 폰: 지금 고른 EQ 이름 버튼 → 누르면 "EQ 고르기" 시트 */}
        <button type="button" className="eq-current mobile-only" onClick={() => setPickerOpen(true)}>
          <span>{active?.name ?? t('eq.pick')}</span>
          <ChevronDownIcon />
        </button>
        <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={t('eq.pick')}>
          <EqPresetPicker
            presets={presets}
            deviceNameOf={deviceNameOf}
            activeId={active?.id}
            onSelect={(id) => {
              setActiveId(id)
              setPickerOpen(false)
            }}
            onNew={async () => {
              await handleNew()
              setPickerOpen(false)
            }}
            newDisabled={false}
            onDelete={(p) => void handleDelete(p)}
            onDuplicate={(p) => {
              void handleDuplicate(p)
              setPickerOpen(false)
            }}
            onRename={(p, name) => void handleRename(p, name)}
          />
        </Modal>

        <section className="eq-editor">
          {active ? (
            // key: 다른 EQ를 고르면 편집 칸을 새로 만들어, 고르던 EQ의 입력 중인 값이 섞이지 않게 한다
            <EqEditor
              key={active.id}
              preset={active}
              options={options}
              presets={presets}
              onOpenPreset={setActiveId}
              onDuplicate={() => handleDuplicate(active)}
              onDelete={() => handleDelete(active)}
            />
          ) : (
            <p className="muted">{t('eq.startWithNew')}</p>
          )}
        </section>
      </div>
    </main>
  )
}

type Draft = Pick<EqPreset, 'name' | 'measurementId' | 'goal' | 'filters' | 'curveMode'>

/** EQ 하나 편집. 고친 내용은 잠깐(0.3초) 멈췄을 때 DB에 저장한다(슬라이더를 끄는 동안 매번 저장하지 않게) */
function EqEditor({
  preset,
  options,
  presets,
  onOpenPreset,
  onDuplicate,
  onDelete,
}: {
  preset: EqPreset
  options: MeasurementOption[]
  /** 모든 EQ(같은 조합 알림용) */
  presets: EqPreset[]
  onOpenPreset: (id: string) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const customTargets = useLiveQuery(listCustomTargets)
  // 그래프에서 숨긴 곡선(범례를 눌러 켜고 끔, 이 브라우저에 기억)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(readPref<string[]>(HIDDEN_CURVES_KEY, [])))
  const toggleCurve = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      writePref(HIDDEN_CURVES_KEY, [...next])
      return next
    })
  const shown = (key: string) => !hidden.has(key)
  const [draft, setDraft] = useState<Draft>(() => ({
    name: preset.name,
    measurementId: preset.measurementId,
    goal: preset.goal,
    filters: preset.filters,
    curveMode: preset.curveMode,
  }))
  // 목록 우클릭 메뉴에서 이름을 바꿨을 때 편집 칸의 이름 입력창도 같이 맞춘다
  useEffect(() => {
    setDraft((d) => (d.name === preset.name ? d : { ...d, name: preset.name }))
  }, [preset.name])
  const [loadingTarget, setLoadingTarget] = useState(false)
  const [error, setError] = useState('')
  // "다른 기기 찾기" 팝업: 어느 칸(지금 쓰는 기기/목표)을 채우는지. null이면 닫힘
  const [findFor, setFindFor] = useState<'current' | 'goal' | null>(null)

  // 자동 저장: 아직 저장하지 않은 고친 내용. 마지막으로 고친 뒤 0.3초가 지나면 저장하고,
  // 그 전에 다른 EQ로 바꾸면(편집 칸이 사라지면) 바로 저장한다
  const unsaved = useRef<Draft | null>(null)
  const changed = useRef(false) // 처음 화면을 그릴 때는 저장된 값 그대로라 저장하지 않는다
  useEffect(() => {
    if (!changed.current) return
    unsaved.current = draft
    const timer = setTimeout(() => {
      updateEqPreset(preset.id, draft)
      unsaved.current = null
    }, 300)
    return () => clearTimeout(timer)
  }, [draft, preset.id])
  useEffect(
    () => () => {
      if (unsaved.current) updateEqPreset(preset.id, unsaved.current)
    },
    [preset.id],
  )

  const update = (patch: Partial<Draft>) => {
    changed.current = true
    setDraft((d) => ({ ...d, ...patch }))
  }

  const sameAs = findSamePreset(presets, draft.measurementId, draft.goal, preset.id)
  const goalTargetId = draft.goal.startsWith('t:') ? draft.goal.slice(2) : null
  const goalTarget = useLiveQuery(() => (goalTargetId ? getTarget(goalTargetId) : undefined), [goalTargetId])

  // 저장된 측정치가 하나도 없으면(처음 쓰는 경우) 없다 → [다른 기기]로 전체 기기 목록에서 받아 고른다
  const current = currentOption(options, draft.measurementId)
  const goalMeasurement = draft.goal.startsWith('m:')
    ? options.find((o) => o.measurement.id === draft.goal.slice(2))
    : undefined
  // 타깃 순서·검색에 쓰는 기기 종류: 지금 기기 → 목표 기기 → 헤드폰
  const category: DeviceCategory = current?.device.category ?? goalMeasurement?.device.category ?? 'headphone'
  const goal = goalInfo(goalMeasurement, goalTarget)

  const filters = draft.filters
  const response = totalResponse(filters, FINE_GRID)
  const preamp = autoPreamp(response, FINE_GRID)
  const before = current ? display(current.measurement.curve) : null
  const after = before?.map((v, i) => (v === null ? null : v + response[i])) ?? null
  const goalCurve = goal ? display(goal.curve) : null
  const wantedEq = goal && current ? targetEq(current.measurement.curve, goal.curve) : null
  // 폰에 걸 EQ: 자동 계산 직후(curveMode)면 목표 곡선 그대로(1/6옥타브), 아니면 밴드
  const phoneEq =
    draft.curveMode && goal && current
      ? {
          filters,
          preamp,
          curve: targetEq(current.measurement.curve, goal.curve, FINE_GRID, EXACT_SMOOTHING).map((v) => v ?? 0),
        }
      : { filters, preamp }
  // 앱에서 곡선 그대로 걸 때는 그래프에도 폰에 실제로 거는 곡선과 그 결과를 그린다(웹은 내보내기라 밴드 그대로)
  const phoneCurve = (isAndroidApp() || isPcApp()) && 'curve' in phoneEq ? phoneEq.curve : null
  const phoneAfter = phoneCurve && before ? before.map((v, i) => (v === null ? null : v + phoneCurve[i])) : after

  async function handleGoal(value: string) {
    setError('')
    if (value.startsWith('t:')) {
      // 기본 타깃을 처음 고르면 이때 받아서 저장한다
      setLoadingTarget(true)
      try {
        await ensureTarget(value.slice(2))
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        return
      } finally {
        setLoadingTarget(false)
      }
    }
    // 목표가 바뀌면 밴드는 예전 목표 기준이라 곡선 그대로 걸기를 끈다(다시 자동 계산하면 켜짐)
    update({ goal: value, curveMode: false })
  }

  async function handleAuto() {
    if (!wantedEq || !goal || !current) return
    if (
      filters.length > 0 &&
      !(await askConfirm({ title: t('eq.autoTitle'), message: t('eq.autoConfirm'), ok: t('eq.autoOk') }))
    )
      return
    // 이름을 아직 안 바꿨으면("새 EQ 3") 무엇을 위한 EQ인지 알 수 있게 이름도 붙여 준다
    const name = /^(새 EQ|New EQ) \d+$/.test(draft.name) ? `${current.name} → ${goal.shortName}` : draft.name  // i18n-ignore: 저장된 기본 이름 감지(두 언어)
    // 자동 계산 직후엔 폰에 목표 곡선을 그대로 건다(밴드를 손대면 밴드로 돌아감)
    update({ filters: fitPeq(wantedEq).filters, name, curveMode: true })
  }

  // 목표와 남은 차이(dB, 20Hz~12kHz 평균 제곱근). 자동 계산이 따라가는 범위와 같다
  const remaining = wantedEq
    ? rms(wantedEq.map((w, i) => (w === null || FINE_GRID[i] > 12000 ? null : w - response[i])))
    : null

  const ownedOptions = options.filter((o) => o.device.owned)
  const otherOptions = options.filter((o) => !o.device.owned)
  const targetGroups = [category, category === 'headphone' ? 'iem' : 'headphone'] as const

  return (
    <>
      <div className="eq-main">
        <div className="eq-head-group">
          <div className="row">
            <input
              className="eq-name"
              value={draft.name}
              onChange={(e) => update({ name: e.target.value })}
              aria-label={t('eq.nameLabel')}
              placeholder={t('eq.nameLabel')}
            />
            <button type="button" onClick={onDuplicate}>
              {t('eq.duplicate')}
            </button>
            <button type="button" className="danger" onClick={onDelete}>
              {t('common.delete')}
            </button>
          </div>
        </div>

        <div className="eq-pickers-group">
          <div className="row eq-pickers">
            <div className="eq-pick-group">
              <label>
                {t('eq.currentDevice')}{' '}
                <Select
                  value={current?.measurement.id ?? ''}
                  onChange={(e) => update({ measurementId: e.target.value, curveMode: false })}
                >
                  {!current && (
                    <option value="" disabled>
                      {t('eq.findOtherHint')}
                    </option>
                  )}
                  {ownedOptions.length > 0 && (
                    <optgroup label={t('eq.ownedGroup')}>
                      {ownedOptions.map((o) => (
                        <option key={o.measurement.id} value={o.measurement.id}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherOptions.length > 0 && (
                    <optgroup label={t('eq.otherOwnGroup')}>
                      {otherOptions.map((o) => (
                        <option key={o.measurement.id} value={o.measurement.id}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </Select>
              </label>
              <button
                type="button"
                className="find-device"
                onClick={() => setFindFor('current')}
                title={t('eq.findFromAll')}
              >
                <SearchIcon size={16} /> {t('eq.otherDevice')}
              </button>
            </div>
            <span aria-hidden="true">→</span>
            <div className="eq-pick-group">
              <label>
                {t('eq.goal')}{' '}
                <Select value={draft.goal} onChange={(e) => handleGoal(e.target.value)} disabled={loadingTarget}>
                  <option value="">{t('eq.goalNone')}</option>
                  <optgroup label={t('eq.goalDevices')}>
                    {options
                      .filter((o) => o !== current)
                      .map((o) => (
                        <option key={o.measurement.id} value={`m:${o.measurement.id}`}>
                          {o.label}
                        </option>
                      ))}
                  </optgroup>
                  {customTargets && customTargets.length > 0 && (
                    <optgroup label={t('eq.goalCustom')}>
                      {customTargets.map((t) => (
                        <option key={t.id} value={`t:${t.id}`}>
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {targetGroups.map((c) => (
                    <optgroup key={c} label={t('eq.targetGroup', { category: categoryLabels[c] })}>
                      {BUILTIN_TARGETS.filter((t) => t.category === c).map((t) => (
                        <option key={t.id} value={`t:${t.id}`}>
                          {t.name} ({rigLabels[t.rig]})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </label>
              <button
                type="button"
                className="find-device"
                onClick={() => setFindFor('goal')}
                title={t('eq.findFromAll')}
              >
                <SearchIcon size={16} /> {t('eq.otherDevice')}
              </button>
            </div>
            {loadingTarget && <span className="muted small">{t('eq.loadingTarget')}</span>}
          </div>
          {error && <p className="error small">{error}</p>}
          {/* 전체 기기 목록에서 고르기. 맞은편 칸의 측정자에 맞춘다(직접 올린 측정치는 맞출 측정자가 없음) */}
          <CatalogPickDialog
            open={findFor !== null}
            onClose={() => setFindFor(null)}
            title={findFor === 'goal' ? t('eq.findGoalTitle') : t('eq.findCurrentTitle')}
            preferCategory={category}
            preferredSource={knownSource(findFor === 'goal' ? current?.measurement.source : goal?.source)}
            onPicked={(id) => {
              if (findFor === 'goal') update({ goal: `m:${id}`, curveMode: false })
              else update({ measurementId: id, curveMode: false })
              setFindFor(null)
            }}
          />
          {/* 같은 "기기 → 목표" 조합이 다른 EQ에 있으면 알려 준다(같은 EQ를 또 만들지 않게) */}
          {sameAs && (
            // 줄 전체가 버튼: 어디를 눌러도 그 EQ를 연다
            <button type="button" className="notice small notice-link" onClick={() => onOpenPreset(sameAs.id)}>
              <span>
                {t('eq.sameCombo')} <strong>{sameAs.name}</strong>
              </span>
              <ChevronRightIcon size={16} />
            </button>
          )}

          {goal && goal.category !== category && (
            <p className="warning small" title={t('eq.categoryMismatchTitle')}>
              <AlertIcon size={15} /> {t('eq.categoryMismatch', { a: categoryLabels[category], b: categoryLabels[goal.category] })}
            </p>
          )}
          {current && goal?.source && goal.source !== current.measurement.source && (
            <p
              className="warning small"
              title={t('eq.sourceMismatchTitle', { a: sourceLabel(current.measurement.source), b: sourceLabel(goal.source) })}
            >
              <AlertIcon size={15} /> {t('eq.sourceMismatch')}
            </p>
          )}
        </div>

        <div className="eq-charts-group">
          {current && before && after ? (
            <>
              <ChartLegend
                items={[
                  { key: 'orig', label: t('eq.legendOrig', { label: current.label }), colorIndex: 1 },
                  { key: 'after', label: phoneCurve ? t('eq.legendWhere', { where: applyWhere }) : t('eq.legendAfter'), colorIndex: 0 },
                  ...(goal ? [{ key: 'goal', label: t('eq.legendGoal', { label: goal.label }), colorIndex: null }] : []),
                ]}
                hidden={hidden}
                onToggle={toggleCurve}
              />
              <div className="eq-chart">
                <Suspense fallback={<p className="muted">{t('eq.chartLoading')}</p>}>
                  <FrChart
                    grid={FINE_GRID}
                    series={[
                      ...(shown('orig') ? [{ label: t('eq.legendOrigShort'), colorIndex: 1, values: before }] : []),
                      ...(shown('after')
                        ? [{ label: phoneCurve ? t('eq.legendWhere', { where: applyWhere }) : t('eq.legendAfter'), colorIndex: 0, values: phoneCurve && phoneAfter ? phoneAfter : after }]
                        : []),
                      ...(goal && goalCurve && shown('goal') ? [{ label: goal.label, colorIndex: null, values: goalCurve }] : []),
                    ]}
                    yTitle={t('eq.yTitle')}
                  />
                </Suspense>
              </div>
            </>
          ) : (
            // 처음 쓰는 경우: 저장된 기기가 없어도 [다른 기기]로 전체 목록에서 찾아 받으면 된다
            <p className="notice">
              {t('eq.pickDeviceBefore')}{' '}
              <button type="button" className="link" onClick={() => setFindFor('current')}>
                {t('eq.otherDevice')}
              </button>
              {t('eq.pickDeviceAfter')}
            </p>
          )}
          <div className="eq-chart small-chart">
            <Suspense fallback={null}>
              <FrChart
                grid={FINE_GRID}
                series={[
                  ...(phoneCurve && shown('phone') ? [{ label: t('eq.legendPhone', { where: applyWhere }), colorIndex: 2, values: phoneCurve }] : []),
                  ...(shown('bands') ? [{ label: phoneCurve ? t('eq.legendBandsExport') : t('eq.legendBands'), colorIndex: 0, values: response }] : []),
                  ...(wantedEq && shown('need') ? [{ label: t('eq.legendNeed'), colorIndex: null, values: wantedEq }] : []),
                ]}
                yTitle="EQ (dB)"
                signed
                // 밴드 점을 끌어 주파수·게인을, 점 위에서 휠로 Q를 바꾼다(밴드 표와 같은 값)
                handles={shown('bands') ? filters.map((f) => ({ x: f.freq, y: f.gain })) : undefined}
                onHandleDrag={(i, x, y) => update({ filters: filters.map((f, j) => (j === i ? dragBand(f, x, y) : f)), curveMode: false })}
                onHandleWheel={(i, deltaY) => update({ filters: filters.map((f, j) => (j === i ? wheelQ(f, deltaY) : f)), curveMode: false })}
                yRange={[BAND_LIMITS.gain.min, BAND_LIMITS.gain.max]}
              />
            </Suspense>
          </div>
          {/* 범례를 눌러 곡선을 켜고 끈다(힌트를 범례 아래에 두어, 켜고 끌 때 버튼 위치가 흔들리지 않게) */}
          <ChartLegend
            items={[
              ...(phoneCurve ? [{ key: 'phone', label: t('eq.legendPhone', { where: applyWhere }), colorIndex: 2 }] : []),
              { key: 'bands', label: phoneCurve ? t('eq.legendBandsExport') : t('eq.legendBands'), colorIndex: 0 },
              ...(wantedEq ? [{ key: 'need', label: t('eq.legendNeed'), colorIndex: null }] : []),
            ]}
            hidden={hidden}
            onToggle={toggleCurve}
          />
          {filters.length > 0 && shown('bands') && (
            <p className="muted small eq-drag-hint">
              {coarsePointer ? t('eq.dragHint') : t('eq.dragHintWheel')}
            </p>
          )}
        </div>
      </div>

      <div className="eq-side">
        <div className="eq-apply-group">
          {/* 안드로이드 앱에서만 보임: 이 EQ를 폰 전체 소리에 걸기 */}
          <PhoneEqControl presetId={preset.id} name={draft.name} eq={phoneEq} />
          {/* PC 앱에서만 보임: VB-CABLE로 받은 PC 소리에 이 EQ를 걸기(시험) */}
          {/* 자동 계산 직후(curveMode)면 폰과 같이 목표 곡선을 그대로(컨볼버) 건다 */}
          <PcEqControl presetId={preset.id} name={draft.name} eq={phoneEq} />
          {(isAndroidApp() || isPcApp()) && draft.curveMode && wantedEq && (
            <p
              className="muted small"
              title={t('eq.curveNoteTitle', { where: applyWhere })}
            >
              {t('eq.curveNote', { where: applyWhere })}
            </p>
          )}
        </div>

        <div className="eq-bands-group">
          <div className="row">
            <button
              type="button"
              className="primary"
              onClick={handleAuto}
              disabled={!wantedEq}
              title={!current ? t('eq.autoNeedCurrent') : wantedEq ? undefined : t('eq.autoNeedGoal')}
            >
              {t('eq.autoBtn')}
            </button>
            <span className="small muted">
              {t('eq.bandsPreamp', { n: filters.length, pre: preamp.toFixed(1) })}
              {remaining !== null && t('eq.remaining', { d: remaining.toFixed(1) })}
            </span>
          </div>

          <EqBandTable filters={filters} onChange={(f) => update({ filters: f, curveMode: false })} />

          {filters.length > 0 && <EqExport eq={{ filters, preamp }} name={draft.name} />}
        </div>
      </div>
    </>
  )
}

/** 목표(기기 측정치 또는 타깃)를 그래프·경고에 쓰기 좋은 모양으로 */
function goalInfo(measurement: MeasurementOption | undefined, target: Target | undefined) {
  if (measurement) {
    return {
      label: measurement.label,
      shortName: measurement.name,
      curve: measurement.measurement.curve,
      category: measurement.device.category,
      source: measurement.measurement.source as string | undefined,
    }
  }
  if (target) {
    return { label: t('eq.targetLabel', { name: target.name }), shortName: target.name, curve: target.curve, category: target.category, source: undefined }
  }
  return undefined
}

/** 측정자로 맞출 수 있는 출처만(직접 올린 측정치·타깃은 null) */
function knownSource(source: string | undefined): string | null {
  return source && source !== 'local' ? source : null
}

function rms(values: (number | null)[]): number {
  const v = values.filter((x): x is number => x !== null)
  return v.length ? Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length) : 0
}
