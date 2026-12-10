// EQ 화면의 "PC에 적용(시험)" 칸. PC 브라우저(크롬·엣지)에서만 보인다.
// VB-CABLE로 받은 Windows 소리에 이 EQ를 걸어 고른 장치로 내보낸다(실제 일은 pcEq.ts).
// 걸어 둔 EQ를 고치면 바로 반영된다(값만 바꿔서 끊김 없음).
import { useEffect } from 'react'
import type { PhoneEqSettings } from '../eqDevice'
import { applyPcEq, chooseInput, chooseOutput, pcEqSupported, refreshDevices, stopPcEq, testPcEq, usePcEq, usePcEqLevel } from '../pcEq'
import { t } from '../i18n'
import { openExternal } from '../platform'
import { Help } from './Help'
import { Select } from './Select'
import { ToggleButton } from './ToggleButton'

interface Props {
  presetId: string
  name: string
  /** 밴드, 또는 자동 계산 직후면 곡선(curve)도: 곡선이 있으면 곡선 그대로 건다(폰과 같은 규칙) */
  eq: PhoneEqSettings
}

export function PcEqControl({ presetId, name, eq }: Props) {
  const s = usePcEq()
  const supported = pcEqSupported()

  // 처음 볼 때 장치 목록 읽기(권한이 없으면 이름 없이 나온다 → [장치 찾기] 버튼)
  useEffect(() => {
    if (supported) void refreshDevices()
  }, [supported])

  const on = s.running && s.applied?.id === presetId
  // 걸어 둔 EQ를 고치면 바로 반영(값만 바꿔서 끊김 없음)
  const signature = JSON.stringify([name, eq])
  useEffect(() => {
    if (on) void applyPcEq(presetId, name, eq)
    // eq·name은 signature에 모두 담겨 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, signature, presetId])

  if (!supported) return null

  const named = s.inputs.some((d) => d.label)
  const hasCable = s.inputs.some((d) => /CABLE Output/i.test(d.label))

  return (
    <div className="pc-eq">
      <div className="pc-eq-row">
        <ToggleButton
          on={on}
          onChange={(next) => void (next ? applyPcEq(presetId, name, eq) : stopPcEq())}
          title={t('pc.ctl.toggleTitle')}
        >
          {s.starting ? t('pc.ctl.starting') : on ? t('pc.ctl.applied') : t('pc.ctl.apply')}
        </ToggleButton>
        {on && s.latencyMs !== null && <span className="small muted">{t('pc.ctl.latency', { ms: s.latencyMs })}</span>}
        {s.running && (
          <button type="button" className="small" onClick={testPcEq} disabled={s.testing}>
            {t('pc.ctl.testSound')}
          </button>
        )}
        {s.running && !on && s.applied && (
          <span className="small">
            {t('pc.ctl.nowPrefix')}<strong>{s.applied.name}</strong>
            {t('pc.ctl.nowSuffix')}{' '}
            <button type="button" className="small" onClick={() => void applyPcEq(presetId, name, eq)}>
              {t('pc.ctl.switchEq')}
            </button>
          </span>
        )}
      </div>

      {!named ? (
        <button type="button" className="small" onClick={() => void refreshDevices(true)}>
          {t('pc.ctl.findDevices')}
        </button>
      ) : (
        <div className="pc-eq-devices">
          <label>
            <span className="small muted">{t('pc.ctl.input')}</span>
            <Select value={s.inputId} onChange={(e) => chooseInput(e.target.value)}>
              {!s.inputId && <option value="">{t('pc.ctl.choose')}</option>}
              {s.inputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || t('pc.ctl.unnamed')}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="small muted">{t('pc.ctl.output')}</span>
            <Select value={s.outputId} onChange={(e) => chooseOutput(e.target.value)}>
              <option value="">{t('pc.ctl.outputAuto')}</option>
              {s.outputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || t('pc.ctl.unnamed')}
                </option>
              ))}
            </Select>
          </label>
          <button type="button" className="small" onClick={() => void refreshDevices(true)}>
            {t('pc.ctl.rescan')}
          </button>
        </div>
      )}

      {named && !hasCable && <CableGuide />}
      {s.error && <p className="error small">{s.error}</p>}
      {s.running && s.sinkName && <p className="small muted">{t('pc.ctl.sinkNow', { name: s.sinkName })}</p>}
      {s.testing && <LevelMeter />}

      <Help label={t('pc.ctl.helpLabel')}>
        <ol>
          <li>
            {t('pc.ctl.h1a')}<b>VB-CABLE</b>{t('pc.ctl.h1b')}
          </li>
          <li>
            {t('pc.ctl.h2a')}<b>CABLE Output</b>{t('pc.ctl.h2b')}
          </li>
          <li>
            {t('pc.ctl.h3a')}<b>CABLE Input</b>{t('pc.ctl.h3b')}
          </li>
          <li>{t('pc.ctl.h4')}</li>
        </ol>
        <p>{t('pc.ctl.h5')}</p>
      </Help>
    </div>
  )
}

/** VB-CABLE 공식 받는 곳 */
const VB_CABLE_URL = 'https://vb-audio.com/Cable/'

/** VB-CABLE이 없을 때: 받는 곳 열기 + 설치 3단계 + 다시 찾기 */
function CableGuide() {
  return (
    <div className="cable-guide">
      <strong>{t('pc.ctl.needCable')}</strong>
      <p className="small muted">{t('pc.ctl.cableDesc')}</p>
      <ol className="small">
        <li>
          {t('pc.ctl.g1a')}<b>VBCABLE_Driver_Pack</b>{t('pc.ctl.g1b')}
        </li>
        <li>
          <b>VBCABLE_Setup_x64.exe</b>{t('pc.ctl.g2a')}<b>{t('pc.ctl.g2b')}</b> → <b>Install Driver</b>
        </li>
        <li>{t('pc.ctl.g3')}</li>
      </ol>
      <div className="cable-guide-actions">
        <button type="button" className="primary small" onClick={() => void openExternal(VB_CABLE_URL)}>
          {t('pc.ctl.getCable')}
        </button>
        <button type="button" className="small" onClick={() => void refreshDevices(true)}>
          {t('pc.ctl.searchAgain')}
        </button>
      </div>
    </div>
  )
}

/** 들어오는 소리 막대(-60dB ~ 0dB). 3초 넘게 조용하면 원인 안내 */
function LevelMeter() {
  const { db, quiet } = usePcEqLevel()
  const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100))
  return (
    <div className="pc-eq-level">
      <span className="small muted">{t('pc.ctl.incoming')}</span>
      <div className="pc-eq-level-bar" role="meter" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)}>
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="small muted">
        {t('pc.ctl.meterHint')}
      </p>
      {quiet && (
        <p className="small warn-text">
          {t('pc.ctl.quiet')}
        </p>
      )}
    </div>
  )
}
