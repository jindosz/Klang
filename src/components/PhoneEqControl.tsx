// 안드로이드 앱의 "폰 전체 EQ" 화면 부품 두 개. 일반 브라우저(배포 사이트)에서는 아무것도 그리지 않는다.
// 실제로 거는 일은 EQ 엔진 창구(eqEngine.ts)가 한다.
// - PhoneEqStatusBar: EQ 화면 맨 위. 폰 EQ가 켜져 있으면 무엇이 걸렸는지와 "끄기"를 늘 보여준다
//   (EQ 목록을 다 지워도 앱 안에서 끌 수 있게)
// - PhoneEqControl: 편집 칸. [폰에 적용] 켜고 끄기. 걸어 둔 EQ를 고치면 0.3초 멈춘 뒤 폰에도 자동으로 다시 건다(끊김 없음)
import { useEffect, useState } from 'react'
import { setEarBalanceOn, useEarBalance } from '../earBalanceStore'
import { setEarEqOn, useEarProfile } from '../earEqStore'
import {
  applyPreset,
  isEarOnly,
  eqSignature,
  getEqEngine,
  turnOffPhoneEq,
  useAppliedEq,
  useEqStatus,
} from '../eqEngine'
import type { PhoneEqSettings } from '../eqDevice'
import { t } from '../i18n'
import { ToggleButton } from './ToggleButton'

/** 버튼을 누르는 동안의 상태와 오류를 함께 다룬다 */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<{ error?: string }>) {
    setBusy(true)
    setError('')
    try {
      const result = await action()
      if (result.error) setError(result.error)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export function PhoneEqStatusBar() {
  const status = useEqStatus()
  const balance = useEarBalance()
  const earProfile = useEarProfile()
  const { busy, error, run } = useAction()
  if (getEqEngine().kind === 'none' || !status?.on) return null
  // 균형만 걸린 상태면 "끄기" = 균형 끄기(EQ 끄기는 균형만 남기므로 그대로면 아무 일도 안 일어남)
  const balanceOnly = isEarOnly(status)
  // "내 귀 보정"만 걸린 상태면 [끄기] = 균형·보정 둘 다 끄기
  const off = balanceOnly
    ? async () => {
        await setEarBalanceOn(false)
        await setEarEqOn(false)
        return {}
      }
    : turnOffPhoneEq
  return (
    <div className="phone-eq-status small">
      <span>
        {t('eq.phoneApplied')} <strong>{status.name}</strong>
        {status.mode === 'sessions' && t('eq.sessionMode')}
        {!balanceOnly && balance?.on && balance.db !== 0 && (
          <span className="muted"> · {t('eq.balanceInfo', { side: balance.db > 0 ? t('eq.sideLeft') : t('eq.sideRight'), db: Math.abs(balance.db) })}</span>
        )}
        {!balanceOnly && earProfile?.on && <span className="muted"> · {t('eq.earOnlyName')}</span>}
      </span>
      <button type="button" onClick={() => run(off)} disabled={busy}>
        {t('common.turnOff')}
      </button>
      {error && <span className="error">{error}</span>}
    </div>
  )
}

interface Props {
  presetId: string
  name: string
  eq: PhoneEqSettings
}

/** 고친 뒤 이만큼 멈추면 폰에 다시 건다(EQ 자동 저장과 같은 간격) */
const AUTO_APPLY_MS = 300

export function PhoneEqControl({ presetId, name, eq }: Props) {
  const status = useEqStatus()
  const applied = useAppliedEq(status)
  const { busy, error, run } = useAction()
  const [autoError, setAutoError] = useState('')

  const on = applied?.id === presetId
  // 걸어 둔 뒤 이름·밴드·프리앰프를 고쳤으면 폰에는 아직 예전 값이 걸려 있다 → 잠깐 멈추면 자동으로 다시 건다.
  // 값만 바꿔 거는 방식이라 소리가 끊기지 않는다(폴드7에서 0.3초 간격 변경 시험 완료)
  const signature = eqSignature(name, eq)
  const changed = on && applied.signature !== signature
  useEffect(() => {
    if (!changed) return
    const timer = setTimeout(() => {
      applyPreset(presetId, name, eq)
        .then((r) => setAutoError(r.error ?? ''))
        .catch((err) => setAutoError(err instanceof Error ? err.message : String(err)))
    }, AUTO_APPLY_MS)
    return () => clearTimeout(timer)
    // eq·name은 signature에 모두 담겨 있어서 signature가 바뀔 때만 다시 건다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changed, signature, presetId])

  if (getEqEngine().kind === 'none') return null

  return (
    <div className="phone-eq">
      <ToggleButton
        on={on}
        onChange={(next) => !busy && run(() => (next ? applyPreset(presetId, name, eq) : turnOffPhoneEq()))}
        title={t('eq.applyTitle')}
      >
        {busy ? t('eq.applying') : on ? t('eq.applyOn') : t('eq.apply')}
      </ToggleButton>
      {on && <span className="small muted">{t('eq.autoReflect')}</span>}
      {(error || autoError || status?.error) && <p className="error small">{error || autoError || status?.error}</p>}
    </div>
  )
}
