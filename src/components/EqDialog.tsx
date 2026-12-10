// "EQ로 들어보기" 팝업: 지금 쓰는 기기에 걸면 들어볼 기기와 비슷한 소리가 나는 EQ를 만들어
// 기기 전체 EQ 앱(Equalizer APO, Wavelet 등)에 넣을 수 있게 복사·저장한다.
// 웹앱은 스트리밍 앱의 소리를 직접 바꿀 수 없어서, EQ 앱에서 켜고 끄며 미리 듣는 방식이다.
// 만든 EQ는 EQ 목록(EQ 화면)에 저장해 두고 나중에 다시 고치거나 내보낼 수 있다.
import { lazy, Suspense, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { EXACT_SMOOTHING, fitPeq, matchError, MAX_BOOST, targetEq } from '../eq'
import { t } from '../i18n'
import { isAndroidApp } from '../platform'
import { addCatalogMeasurement, catalogCurvesFor, catalogSourceLabel } from '../catalog'
import { pickCommonSource } from '../sameMeasurer'
import { showToast } from '../toast'
import { applyPreset, getEqEngine } from '../eqEngine'
import { categoryLabels, sourceLabel } from '../labels'
import { addEqPreset, listDevices, listEqPresets, listMeasurements } from '../repo'
import { findSamePreset } from '../eqPresetList'
import { FINE_GRID } from '../similarity'
import type { DeviceCategory, FrCurve, Target } from '../types'
import type { SelectedItem } from '../useCompareData'
import { ChartLegend } from './ChartLegend'
import { EqExport } from './EqExport'
import { Select } from './Select'
import { Help } from './Help'
import { Modal } from './Modal'
import { AlertIcon } from './Icons'

const FrChart = lazy(() => import('./FrChart').then((m) => ({ default: m.FrChart })))

interface Props {
  open: boolean
  onClose: () => void
  selected: SelectedItem[]
  target: Target | undefined
  category: DeviceCategory
  /** 저장한 EQ를 EQ 화면에서 열기 */
  onOpenPreset: (id: string) => void
}

export function EqDialog({ open, onClose, ...rest }: Props) {
  return (
    <Modal open={open} onClose={onClose} title={t('pc.eqd.title')}>
      <EqBody {...rest} />
    </Modal>
  )
}

/** 고를 수 있는 곡선 하나(기기 측정치 또는 타깃) */
interface CurveOption {
  key: string
  label: string
  /** EQ 이름에 쓸 짧은 이름(기기 이름 또는 타깃 이름) */
  name: string
  /** EQ 목록에 저장할 때의 목표 값('m:측정치 id' 또는 't:타깃 id') */
  goal: string
  curve: FrCurve
  category: DeviceCategory
  /** 측정자(source). 타깃이면 없음 */
  source?: string
}

function EqBody({ selected, target, category, onOpenPreset }: Omit<Props, 'open' | 'onClose'>) {
  const devices = useLiveQuery(listDevices)
  const measurements = useLiveQuery(listMeasurements)
  const [currentKey, setCurrentKey] = useState('')
  const [wishKey, setWishKey] = useState('')
  // 방금 저장한 EQ. pair(지금 기기|들어볼 소리)가 바뀌면 안내를 감춘다
  // 저장한(또는 이미 있던) EQ. existing: 같은 조합이 이미 있어서 새로 만들지 않음
  const [saved, setSaved] = useState<{ pair: string; id: string; name: string; existing?: boolean } | null>(null)
  const [saveError, setSaveError] = useState('')
  // 안드로이드 앱: [폰에 적용] 결과 한 줄
  const [phoneMessage, setPhoneMessage] = useState('')
  const [matching, setMatching] = useState(false)

  if (!devices || !measurements) return <p className="muted">{t('pc.eqd.loading')}</p>

  // 지금 쓰는 기기 후보: 보유 기기의 측정치(먼저) + 비교 중인 측정치
  const deviceById = new Map(devices.map((d) => [d.id, d]))
  const option = (m: (typeof measurements)[number]): CurveOption | null => {
    const d = deviceById.get(m.deviceId)
    if (!d) return null
    const name = `${d.brand} ${d.model}`
    return { key: m.id, label: `${name} · ${sourceLabel(m.source)}`, name, goal: `m:${m.id}`, curve: m.curve, category: d.category, source: m.source }
  }
  const ownedOptions = measurements
    .filter((m) => deviceById.get(m.deviceId)?.owned)
    .map(option)
    .filter((o): o is CurveOption => o !== null)
  // 비교 중인 측정치 + 그 기기의 다른 저장된 측정치(다른 측정자 것으로 바꿔 고를 수 있게)
  const selectedDeviceIds = new Set(selected.map((s) => s.device.id))
  const selectedOptions = [
    ...selected.map((s) => s.measurement),
    ...measurements.filter((m) => selectedDeviceIds.has(m.deviceId) && !selected.some((s) => s.measurement.id === m.id)),
  ]
    .map(option)
    .filter((o): o is CurveOption => o !== null)
  const currentOptions = [...ownedOptions, ...selectedOptions.filter((o) => !ownedOptions.some((x) => x.key === o.key))]
  // 들어볼 소리 후보: 비교 중인 측정치(+같은 기기의 다른 측정치) + 타깃
  const wishOptions: CurveOption[] = [
    ...selectedOptions,
    ...(target
      ? [{ key: 'target', label: t('pc.eqd.targetLabel', { name: target.name }), name: target.name, goal: `t:${target.id}`, curve: target.curve, category: target.category }]
      : []),
  ]

  // 기본값: 지금 기기 = 지금 카테고리의 첫 보유 기기, 들어볼 소리 = 지금 기기가 아닌 첫 번째
  const current =
    currentOptions.find((o) => o.key === currentKey) ??
    currentOptions.find((o) => o.category === category) ??
    currentOptions[0]
  const wish = wishOptions.find((o) => o.key === wishKey) ?? wishOptions.find((o) => o.key !== current?.key)

  if (!current || !wish) {
    return (
      <p className="muted">{t('pc.eqd.needDevices')}</p>
    )
  }

  const eq = fitPeq(targetEq(current.curve, wish.curve))
  // 들어볼 기기와 실제로 남은 차이(안전 제한 등으로 못 따라간 부분 포함). EQ 전과 비교해 얼마나 가까워졌는지 보여준다
  const before = matchError(current.curve, wish.curve, [])
  const after = matchError(current.curve, wish.curve, eq.response)
  // 안드로이드 앱: 폰 EQ는 127밴드라 필터로 바꾸지 않고 목표 곡선을 그대로(1/6옥타브까지) 건다
  const android = isAndroidApp()
  const exactCurve = targetEq(current.curve, wish.curve, FINE_GRID, EXACT_SMOOTHING).map((v) => v ?? 0)
  const afterExact = matchError(current.curve, wish.curve, exactCurve)
  const sameSource = !!current.source && current.source === wish.source
  const pair = `${current.key}|${wish.key}`

  /**
   * 같은 측정자로 맞추기: 두 기기를 같은 측정자가 잰 측정치로 바꾼다.
   * 이미 저장된 측정치를 먼저 쓰고, 없을 때만 AutoEQ·squig.link에서 받는다(sameMeasurer.ts가 고름)
   */
  async function matchMeasurer() {
    if (!current || !wish || !measurements) return
    const currentMeasurement = measurements.find((m) => m.id === current.key)
    const wishMeasurement = measurements.find((m) => m.id === wish.key)
    if (!currentMeasurement || !wishMeasurement) return
    setMatching(true)
    try {
      const sourcesOf = (deviceId: string) => measurements.filter((m) => m.deviceId === deviceId).map((m) => m.source)
      const [currentEntries, wishEntries] = await Promise.all([catalogCurvesFor(current.name), catalogCurvesFor(wish.name)])
      const pick = pickCommonSource(
        { current: currentMeasurement.source, saved: sourcesOf(currentMeasurement.deviceId), available: currentEntries.map(catalogSourceLabel) },
        { current: wishMeasurement.source, saved: sourcesOf(wishMeasurement.deviceId), available: wishEntries.map(catalogSourceLabel) },
      )
      if (!pick) {
        showToast(t('pc.eqd.noCommonMeasurer'))
        return
      }
      // 그 측정자의 측정치 id: 저장돼 있으면 그것, 없으면 받아서 붙임(추천 측정치가 있으면 그것)
      const idFor = async (deviceId: string, entries: typeof currentEntries, fetch: boolean) => {
        if (!fetch) return measurements.find((m) => m.deviceId === deviceId && m.source === pick.source)!.id
        const mine = entries.filter((e) => catalogSourceLabel(e) === pick.source)
        const entry = mine.find((e) => e.recommended) ?? mine[0]
        return addCatalogMeasurement(deviceId, entry)
      }
      setCurrentKey(await idFor(currentMeasurement.deviceId, currentEntries, pick.fetchCurrent))
      setWishKey(await idFor(wishMeasurement.deviceId, wishEntries, pick.fetchWish))
      showToast(t('pc.eqd.matched', { source: sourceLabel(pick.source) }))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('pc.eqd.fetchFailed'))
    } finally {
      setMatching(false)
    }
  }

  /** EQ 목록에 저장하고 저장된 id와 이름을 돌려준다(이미 저장했으면 그대로). 실패하면 null */
  async function handleSave(): Promise<{ id: string; name: string } | null> {
    if (!current || !wish) return null
    if (saved?.pair === pair) return saved
    setSaveError('')
    // EQ 화면의 자동 계산과 같은 이름 규칙("기기 → 목표")
    const name = `${current.name} → ${wish.name}`
    try {
      // 같은 "기기 → 목표" EQ가 이미 있으면 새로 만들지 않고 그것을 쓴다(같은 EQ가 쌓이지 않게)
      const same = findSamePreset(await listEqPresets(), current.key, wish.goal)
      if (same) {
        setSaved({ pair, id: same.id, name: same.name, existing: true })
        return { id: same.id, name: same.name }
      }
      const id = await addEqPreset({ name, measurementId: current.key, goal: wish.goal, filters: eq.filters, curveMode: true })
      setSaved({ pair, id, name })
      return { id, name }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err))
      return null
    }
  }

  /** 안드로이드 앱: 저장(아직이면)한 뒤 그 EQ를 폰 전체에 건다 */
  async function handleApplyToPhone() {
    setPhoneMessage(t('pc.eqd.applying'))
    const preset = await handleSave()
    if (!preset) return setPhoneMessage('')
    try {
      const result = await applyPreset(preset.id, preset.name, { ...eq, curve: exactCurve })
      setPhoneMessage(result.on ? t('pc.eqd.appliedToPhone', { name: preset.name }) : result.error ? t('pc.eqd.applyFailedWith', { error: result.error }) : t('pc.eqd.applyFailed'))
    } catch (err) {
      setPhoneMessage(t('pc.eqd.applyFailedWith', { error: err instanceof Error ? err.message : String(err) }))
    }
  }

  return (
    <div className="detail eq">
      <div className="row">
        <label>
          {t('pc.eqd.currentDevice')}{' '}
          <Select value={current.key} onChange={(e) => setCurrentKey(e.target.value)}>
            {currentOptions.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </Select>
        </label>
        <span aria-hidden="true">→</span>
        <label>
          {t('pc.eqd.wishSound')}{' '}
          <Select value={wish.key} onChange={(e) => setWishKey(e.target.value)}>
            {wishOptions.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {current.category !== wish.category && (
        <p className="warning small" title={t('pc.eqd.categoryWarnTitle')}>
          <AlertIcon size={15} /> {t('pc.eqd.categoryWarn', { a: categoryLabels[current.category], b: categoryLabels[wish.category] })}
        </p>
      )}
      {wish.key !== 'target' && !sameSource && (
        <p
          className="warning small"
          title={t('pc.eqd.measurerWarnTitle', { a: sourceLabel(current.source ?? ''), b: sourceLabel(wish.source ?? '') })}
        >
          <AlertIcon size={15} /> {t('pc.eqd.measurerDiffers')}
          <button type="button" className="small" disabled={matching} onClick={() => void matchMeasurer()}>
            {matching ? t('pc.eqd.matching') : t('pc.eqd.matchMeasurer')}
          </button>
        </p>
      )}

      <p className="eq-match" title={t('pc.eqd.matchTitle')}>
        {t('pc.eqd.diffLabel')} <strong>{(android ? afterExact : after).toFixed(1)}dB</strong>
        <span className="muted small">
          {' '}
          {android
            ? t('pc.eqd.beforeNoteAndroid', { before: before.toFixed(1), after: after.toFixed(1) })
            : t('pc.eqd.beforeNote', { before: before.toFixed(1) })}
        </span>
      </p>
      <p className="small muted">
        {t('pc.eqd.filterSummary', { n: eq.filters.length, preamp: eq.preamp.toFixed(1), error: eq.error.toFixed(1) })}
      </p>

      <div className="eq-chart">
        <Suspense fallback={<p className="muted">{t('pc.eqd.chartLoading')}</p>}>
          <FrChart
            grid={FINE_GRID}
            series={[
              { label: t('pc.eqd.targetEq'), colorIndex: null, values: eq.target },
              // 앱: 폰에는 목표 곡선을 그대로 걸어서 그 곡선을 따로 보여주고, 필터는 내보내기용이라고 적는다
              ...(android ? [{ label: t('pc.eqd.phoneEq'), colorIndex: 2, values: exactCurve }] : []),
              { label: android ? t('pc.eqd.filterExport') : t('pc.eqd.madeEq'), colorIndex: 0, values: eq.response },
            ]}
            yTitle="EQ (dB)"
            signed
          />
        </Suspense>
      </div>
      <ChartLegend
        items={[
          { label: t('pc.eqd.targetEq'), colorIndex: null },
          ...(android ? [{ label: t('pc.eqd.phoneEq'), colorIndex: 2 }] : []),
          { label: android ? t('pc.eqd.filterExport') : t('pc.eqd.madeEq'), colorIndex: 0 },
        ]}
      />

      {/* 할 일 버튼을 먼저: 폰에 적용(안드로이드 앱) · EQ 목록에 저장 */}
      <div className="row">
        {getEqEngine().kind === 'android' && (
          <button type="button" className="primary" onClick={handleApplyToPhone} disabled={eq.filters.length === 0}>
            {t('pc.eqd.applyPhone')}
          </button>
        )}
        {saved?.pair === pair ? (
          <button type="button" onClick={() => onOpenPreset(saved.id)}>
            {t('pc.eqd.openInEq')}
          </button>
        ) : (
          <button type="button" onClick={() => void handleSave()} disabled={eq.filters.length === 0}>
            {t('pc.eqd.saveToList')}
          </button>
        )}
      </div>
      {(phoneMessage || saved?.pair === pair || saveError) && (
        <p className="small" role="status">
          {saveError ? <span className="error">{t('pc.eqd.saveFailed', { error: saveError })}</span> : phoneMessage || (saved?.existing ? t('pc.eqd.usedExisting', { name: saved.name }) : t('pc.eqd.savedName', { name: saved?.name ?? '' }))}
        </p>
      )}

      <EqExport eq={eq} name={`${current.name} → ${wish.name}`} />

      <Help>
        <p>{t('pc.eqd.help1', { max: MAX_BOOST })}</p>
        <p>{t('pc.eqd.help2')}</p>
        <p>{t('pc.eqd.help3')}</p>
      </Help>
    </div>
  )
}
