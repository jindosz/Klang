import { t } from '../i18n'
// 내 귀 보정 결과: 귀마다 덜 들리는 정도와 올릴 양 그래프, 세기 슬라이더, 경고, [저장하고 적용].
// 측정 팝업(EarEqDialog) 끝과 설정의 [결과]에서 함께 쓴다
import { lazy, Suspense, useState } from 'react'
import { relativeLoss, type EarProfile } from '../earEq'
import { earBoosts } from '../earEqStore'
import { earWarnings, RECHECK_FREQ } from '../hearingTest'
import { sourceLabel } from '../labels'
import { isAndroidApp } from '../platform'
import { seriesColor } from '../selection'
import { Help } from './Help'

const FrChart = lazy(() => import('./FrChart').then((m) => ({ default: m.FrChart })))

interface Props {
  profile: EarProfile
  /** 첫 1kHz 역치(왼쪽·오른쪽). 막 잰 결과일 때만(흔들림 경고용) */
  firstAt1k?: { left: number | null; right: number | null }
  /** 저장 버튼 글자 */
  saveLabel?: string
  onSave: (p: EarProfile) => void
  onRetry?: () => void
}

export function EarEqResult({ profile, firstAt1k, saveLabel, onSave, onRetry }: Props) {
  const [strength, setStrength] = useState(profile.strength)
  const freqs = profile.left.freqs
  const loss = (side: 'left' | 'right') => relativeLoss(freqs, profile[side].thresholds)
  const boost = (side: 'left' | 'right') => earBoosts(profile[side], profile.offset, strength)
  const warn = (side: 'left' | 'right') =>
    earWarnings(profile[side], firstAt1k?.[side] ?? profile[side].thresholds[freqs.indexOf(RECHECK_FREQ)])
  const warnings = (['left', 'right'] as const).flatMap((side) => {
    const w = warn(side)
    const ear = t(side === 'left' ? 'ear.left' : 'ear.right')
    return [
      ...(w.falseAlarms ? [t('ear.warnFalseAlarms', { ear })] : []),
      ...(w.unstable ? [t('ear.warnUnstable', { ear })] : []),
      ...(profile[side].atLimit.some(Boolean) ? [t('ear.warnAtLimit', { ear })] : []),
    ]
  })
  const big = (['left', 'right'] as const).some((side) => loss(side).some((v) => v !== null && v >= 25))

  return (
    <div className="ear-eq-result">
      <p className="muted small">
        {t('ear.resultIntro')}
        {profile.device
          ? profile.device.source
            ? t('ear.resultDeviceSource', { label: profile.device.label, source: sourceLabel(profile.device.source) })
            : t('ear.resultDevice', { label: profile.device.label })
          : t('ear.resultNoDevice')}
      </p>
      <p className="ear-eq-legend small">
        <span>
          <i style={{ background: seriesColor(0) }} /> {t('ear.earSide', { side: t('ear.left') })}
        </span>
        <span>
          <i style={{ background: seriesColor(1) }} /> {t('ear.earSide', { side: t('ear.right') })}
        </span>
      </p>
      <Suspense fallback={<div className="ear-eq-chart muted">{t('ear.chartLoading')}</div>}>
        <FrChart
          className="ear-eq-chart"
          grid={freqs}
          series={[
            { label: t('ear.earSide', { side: t('ear.left') }), colorIndex: 0, values: loss('left') },
            { label: t('ear.earSide', { side: t('ear.right') }), colorIndex: 1, values: loss('right') },
          ]}
          yTitle={t('ear.lossYTitle')}
          signed
        />
        <FrChart
          className="ear-eq-chart small-chart"
          grid={freqs}
          series={[
            { label: t('ear.leftBoost'), colorIndex: 0, values: boost('left') },
            { label: t('ear.rightBoost'), colorIndex: 1, values: boost('right') },
          ]}
          yTitle="EQ (dB)"
          signed
        />
      </Suspense>
      <label className="ear-eq-strength">
        <span>{t('ear.strength', { percent: Math.round(strength * 100) })}</span>
        <input
          type="range"
          className="ear-balance-slider"
          min={0}
          max={1}
          step={0.1}
          value={strength}
          onChange={(e) => setStrength(Number(e.target.value))}
        />
      </label>
      {warnings.map((w) => (
        <p key={w} className="warning small">
          {w}
        </p>
      ))}
      {big && <p className="warning small">{t('ear.seeDoctorLoss')}</p>}
      <Help>{t('ear.resultHelp')}</Help>
      <div className="ear-balance-actions">
        {onRetry && (
          <button type="button" onClick={onRetry}>
            {t('ear.retry')}
          </button>
        )}
        <button type="button" className="primary" onClick={() => onSave({ ...profile, strength })}>
          {saveLabel ?? (isAndroidApp() ? t('ear.saveAndApply') : t('common.save'))}
        </button>
      </div>
    </div>
  )
}
