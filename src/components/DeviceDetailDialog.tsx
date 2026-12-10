// 기기 상세 팝업: 보유·찜, 주요 특징(연결·구조·코덱·ANC), 측정치 목록·추가·삭제, 비교에 쓸 측정치 고르기, 기기 삭제
// 목록에서 기기를 클릭하면 "비교 선택"이 되므로, 관리 기능은 각 줄의 ⋯ 버튼으로 여기서 한다
import { t } from '../i18n'
import { useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  acousticLabels,
  categoryLabels,
  channelLabels,
  CODECS,
  connectionLabels,
  rigLabels,
  sourceLabel,
  specTags,
} from '../labels'
import {
  deleteDevice,
  deleteMeasurement,
  getDevice,
  getTab,
  listMeasurementsByDevice,
  setDeviceOwned,
  setDeviceWishlist,
  toggleSelection,
  updateDeviceSpecs,
} from '../repo'
import { PALETTE_SIZE, seriesColor } from '../selection'
import { specHint } from '../specHints'
import type { Acoustic, Codec, Connection, Device, Measurement } from '../types'
import { addCatalogMeasurement, catalogCurvesFor, catalogSourceLabel, type CatalogEntry } from '../catalog'
import { showToast } from '../toast'
import { MeasurementUpload } from './MeasurementUpload'
import { Select } from './Select'
import { Modal } from './Modal'
import { ToggleButton } from './ToggleButton'
import { Help } from './Help'
import { PlusIcon } from './Icons'
import { askConfirm } from '../confirm'
import { SoundTagList } from './SoundTagList'
import { useSoundTagger } from '../useSoundTagger'

interface Props {
  /** 보여줄 기기 id. null이면 팝업이 닫힌 상태 */
  deviceId: string | null
  /** 지금 보고 있는 비교 탭. 측정치를 이 탭의 비교에 넣고 뺀다 */
  tabId: string | undefined
  onClose: () => void
}

export function DeviceDetailDialog({ deviceId, tabId, onClose }: Props) {
  const device = useLiveQuery(() => (deviceId ? getDevice(deviceId) : undefined), [deviceId])
  const title = device ? `${device.brand} ${device.model}` : ''

  return (
    <Modal open={deviceId !== null} onClose={onClose} title={title}>
      {device && <DeviceDetailBody key={device.id} deviceId={device.id} tabId={tabId} onDeleted={onClose} />}
    </Modal>
  )
}

interface BodyProps {
  deviceId: string
  tabId: string | undefined
  onDeleted: () => void
}

function DeviceDetailBody({ deviceId, tabId, onDeleted }: BodyProps) {
  const device = useLiveQuery(() => getDevice(deviceId), [deviceId])
  const measurements = useLiveQuery(() => listMeasurementsByDevice(deviceId), [deviceId])
  const tab = useLiveQuery(() => (tabId ? getTab(tabId) : undefined), [tabId])
  const [uploadOpen, setUploadOpen] = useState(false)
  const [notice, setNotice] = useState('')

  // 훅은 아래의 "없으면 그리지 않음"보다 먼저 불러야 한다(그릴 때마다 같은 순서로)
  const tagger = useSoundTagger()

  if (!device || !measurements) return null
  const name = `${device.brand} ${device.model}`

  async function handleDelete() {
    const count = measurements?.length ?? 0
    const message = count > 0 ? t('device.delMsgWithMeas', { name, count }) : t('device.delMsg', { name })
    if (!(await askConfirm({ title: t('device.delTitle'), message, ok: t('common.delete'), danger: true }))) return
    await deleteDevice(deviceId)
    onDeleted()
  }

  async function handleToggle(measurementId: string) {
    setNotice('')
    if (!tabId) return
    const result = await toggleSelection(tabId, measurementId)
    if (result === 'full') setNotice(t('device.compareFull', { max: PALETTE_SIZE }))
  }

  return (
    <div className="detail">
      <div className="row">
        <span className="tag">{categoryLabels[device.category]}</span>
        <ToggleButton on={device.owned} onChange={(on) => setDeviceOwned(deviceId, on)}>
          {t('device.owned')}
        </ToggleButton>
        <ToggleButton on={device.wishlist ?? false} onChange={(on) => setDeviceWishlist(deviceId, on)}>
          {t('device.wished')}
        </ToggleButton>
      </div>
      {device.notes && <p className="muted small">{device.notes}</p>}

      <SpecsEditor device={device} />

      <h3>{t('device.measCount', { n: measurements.length })}</h3>
      {measurements.length > 1 && (
        <Help>{t('device.measHelp')}</Help>
      )}
      {notice && <p className="error small">{notice}</p>}
      {measurements.length === 0 && <p className="muted small">{t('device.noMeasYet')}</p>}
      <ul className="measurements">
        {measurements.map((m) => {
          // 이 측정치가 지금 탭에서 선택되어 있으면 그 색 순번
          const colorIndex = tab?.selections.find((s) => s.measurementId === m.id)?.colorIndex
          const selected = colorIndex !== undefined
          return (
            <li
              key={m.id}
              className={selected ? 'selected' : undefined}
              style={selected ? ({ '--c': seriesColor(colorIndex) } as CSSProperties) : undefined}
            >
              <span className="measurement-text">
                {m.variant || t('device.defaultVariant')} · {rigLabels[m.rig]} · {channelLabels[m.channel]} ·{' '}
                <span className="muted">
                  {sourceLabel(m.source)} · {t('device.pointsOnly', { n: m.curve.length })}
                </span>
                <SoundTagList tags={tagger({ curve: m.curve, source: m.source }, device.category, m.rig)} />
              </span>
              <span className="measurement-actions">
                <button className="small" onClick={() => handleToggle(m.id)} aria-pressed={selected} disabled={!tabId}>
                  {selected ? t('device.removeFromCompare') : t('device.addToCompare')}
                </button>
                <button className="link danger" onClick={() => deleteMeasurement(m.id)}>
                  {t('common.delete')}
                </button>
              </span>
            </li>
          )
        })}
      </ul>

      {uploadOpen ? (
        <MeasurementUpload deviceId={deviceId} onDone={() => setUploadOpen(false)} />
      ) : (
        <button className="link" onClick={() => setUploadOpen(true)}>
          <PlusIcon size={16} /> {t('device.addCsvMeas')}
        </button>
      )}

      <OtherCatalogMeasurements device={device} have={measurements} />

      <div className="detail-foot">
        <button className="danger" onClick={handleDelete}>
          {t('device.delTitle')}
        </button>
      </div>
    </div>
  )
}

/** 주요 특징 편집. 바꾸는 즉시 저장된다(따로 저장 버튼 없음) */
function SpecsEditor({ device }: { device: Device }) {
  const wireless = device.connection === 'wireless' || device.connection === 'both'
  const codecs = device.codecs ?? []

  function toggleCodec(codec: Codec, on: boolean) {
    // CODECS 순서를 유지한 채 켜고 끈다
    const next = CODECS.filter((c) => (c === codec ? on : codecs.includes(c)))
    void updateDeviceSpecs(device.id, { codecs: next })
  }

  return (
    <section className="specs">
      <h3>{t('device.specsTitle')}</h3>
      <SpecHintLine device={device} />
      <div className="row">
        <label>
          {t('device.connectionLbl')}{' '}
          <Select
            value={device.connection ?? ''}
            onChange={(e) => updateDeviceSpecs(device.id, { connection: (e.target.value || undefined) as Connection | undefined })}
          >
            <option value="">{t('device.unknown')}</option>
            {Object.entries(connectionLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        <label>
          {t('device.structure')}{' '}
          <Select
            value={device.acoustic ?? ''}
            onChange={(e) => updateDeviceSpecs(device.id, { acoustic: (e.target.value || undefined) as Acoustic | undefined })}
          >
            <option value="">{t('device.unknown')}</option>
            {Object.entries(acousticLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
        {wireless && (
          <ToggleButton on={device.anc ?? false} onChange={(on) => updateDeviceSpecs(device.id, { anc: on })}>
            {t('device.ancFull')}
          </ToggleButton>
        )}
      </div>
      {/* 코덱은 무선(또는 유·무선)일 때만 의미가 있어서 그때만 보여준다 */}
      {wireless && (
        <div className="codecs">
          <span className="muted small">{t('device.codecsLbl')}</span>
          {CODECS.map((codec) => (
            <ToggleButton key={codec} small on={codecs.includes(codec)} onChange={(on) => toggleCodec(codec, on)}>
              {codec}
            </ToggleButton>
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * 이름으로 추정한 특징 안내. 아직 아무것도 입력하지 않았고 추정값이 있을 때만 보인다.
 * "추정값 적용"을 누르면 그때 기기에 저장된다(누르기 전에는 저장하지 않음)
 */
function SpecHintLine({ device }: { device: Device }) {
  const hint = specHint(`${device.brand} ${device.model}`, device.category)
  const hasAny = device.connection || device.acoustic || device.anc || device.codecs?.length
  if (!hint || hasAny) return null
  return (
    <p className="small spec-hint" title={t('device.estimateTitle')}>
      <span className="muted">{t('device.estimateLbl')}</span>
      <span className="estimated">{specTags(hint).join(' · ')}</span>{' '}
      <button type="button" className="small" onClick={() => updateDeviceSpecs(device.id, hint)}>
        {t('device.applyEstimate')}
      </button>

    </p>
  )
}

/**
 * 다른 측정치 받기: 이 기기를 잰 다른 측정자·구성의 측정치(AutoEQ·squig.link)를 골라 이 기기에 붙인다.
 * 같은 기기를 측정자별로 비교하거나, 비교하는 기기와 같은 측정자 것으로 맞출 때 쓴다
 */
function OtherCatalogMeasurements({ device, have }: { device: Device; have: Measurement[] }) {
  const [entries, setEntries] = useState<CatalogEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function open() {
    setLoading(true)
    setError('')
    try {
      setEntries(await catalogCurvesFor(`${device.brand} ${device.model}`))
    } catch {
      setError(t('device.errListLoad'))
    } finally {
      setLoading(false)
    }
  }

  async function add(entry: CatalogEntry) {
    setBusy(entry.path)
    setError('')
    try {
      await addCatalogMeasurement(device.id, entry)
      showToast(t('device.gotMeasFrom', { source: catalogSourceLabel(entry) }))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('device.errDownload'))
    } finally {
      setBusy(null)
    }
  }

  if (!entries) {
    return (
      <button className="link" onClick={() => void open()} disabled={loading}>
        <PlusIcon size={16} /> {loading ? t('device.finding') : t('device.getOtherMeasurer')}
      </button>
    )
  }
  // 이미 받은 것(같은 출처·구성)은 빼고 보여준다
  const haveKeys = new Set(have.map((m) => `${m.source}|${m.variant}`))
  const left = entries.filter((e) => !haveKeys.has(`${catalogSourceLabel(e)}|${e.variant ?? ''}`))
  return (
    <div className="other-measurements">
      <h3>{t('device.getOtherTitle')}</h3>
      {left.length === 0 ? (
        <p className="muted small">{t('device.nothingMore')}</p>
      ) : (
        <div className="sources">
          {left.map((entry) => (
            <button key={entry.path} className="chip" disabled={busy !== null} onClick={() => void add(entry)}>
              {busy === entry.path ? t('device.receiving') : entry.source}
              {entry.provider === 'squig' && <span className="muted"> · squig</span>}
              {entry.variant && <span className="muted"> · {entry.variant}</span>}
              {entry.rigName && <span className="muted"> · {entry.rigName}</span>}
            </button>
          ))}
        </div>
      )}
      {error && <p className="error small">{error}</p>}
    </div>
  )
}
