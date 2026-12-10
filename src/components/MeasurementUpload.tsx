// CSV 파일을 골라 측정치로 저장하는 폼
import { t } from '../i18n'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { parseFrCsv, type ParseResult } from '../csv'
import { channelLabels, rigLabels } from '../labels'
import { addMeasurement } from '../repo'
import type { Channel, Rig } from '../types'
import { FilePicker } from './FilePicker'
import { Select } from './Select'

interface Props {
  deviceId: string
  onDone: () => void
}

export function MeasurementUpload({ deviceId, onDone }: Props) {
  const [parsed, setParsed] = useState<ParseResult | null>(null)
  const [error, setError] = useState('')
  const [variant, setVariant] = useState('')
  const [rig, setRig] = useState<Rig>('711')
  const [channel, setChannel] = useState<Channel>('avg')
  const [source, setSource] = useState('local')

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    setParsed(null)
    setError('')
    if (!file) return
    try {
      // file.text(): 파일 내용을 문자열로 읽는다. 시간이 걸리는 작업이라 await로 기다린다
      setParsed(parseFrCsv(await file.text()))
      // 구성 칸이 비어 있으면 파일 이름(확장자 제외)을 기본값으로 넣는다
      if (!variant) setVariant(file.name.replace(/\.[^.]+$/, ''))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!parsed) return
    await addMeasurement({
      deviceId,
      variant: variant.trim(),
      rig,
      channel,
      source: source.trim() || 'local',
      curve: parsed.curve,
    })
    onDone()
  }

  const first = parsed?.curve[0]
  const last = parsed?.curve[parsed.curve.length - 1]

  return (
    <form className="upload form" onSubmit={handleSubmit}>
      <FilePicker accept=".csv,.txt,text/csv,text/plain" onChange={handleFile} label={t('device.pickCsv')} />

      {error && <p className="error">{error}</p>}
      {parsed && first && last && (
        <p className="muted small">
          {t('device.pointsRange', { n: parsed.curve.length, from: first.freq, to: last.freq })}
          {parsed.skippedLines > 0 && t('device.skippedLines', { n: parsed.skippedLines })}
        </p>
      )}

      <div className="row">
        <input placeholder={t('device.variantPh')} value={variant} onChange={(e) => setVariant(e.target.value)} />
        <Select value={rig} onChange={(e) => setRig(e.target.value as Rig)} title={t('device.rigTitle')}>
          {Object.entries(rigLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Select value={channel} onChange={(e) => setChannel(e.target.value as Channel)} title={t('device.channel')}>
          {Object.entries(channelLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <input placeholder={t('device.source')} value={source} onChange={(e) => setSource(e.target.value)} title={t('device.sourceTitle')} />
      </div>
      <button type="submit" disabled={!parsed}>
        {t('common.save')}
      </button>
    </form>
  )
}
