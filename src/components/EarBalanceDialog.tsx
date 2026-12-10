import { t } from '../i18n'
// 내 귀 균형 측정 팝업: 준비 → 6번 "가운데로 들리게" 맞추기 → 결과(저장하고 적용).
// 시험 중에는 폰에 걸린 EQ·균형을 잠깐 끄고(setBypass), 끝나거나 닫으면 원래대로 되돌린다.
// 계산은 earBalance.ts, 소리는 tonePlayer.ts, 저장·적용은 earBalanceStore.ts
import { useEffect, useRef, useState } from 'react'
import {
  BALANCE_FREQS,
  BALANCE_MAX,
  BALANCE_MIN,
  BALANCE_STEP,
  balanceLabel,
  randomStart,
  roundStep,
  summarize,
  type BalanceResult,
} from '../earBalance'
import { saveEarBalance } from '../earBalanceStore'
import { getEqEngine } from '../eqEngine'
import { isAndroidApp } from '../platform'
import { showToast } from '../toast'
import { createTonePlayer, type TonePlayer } from '../tonePlayer'
import { Help } from './Help'
import { ChevronLeftIcon, ChevronRightIcon } from './Icons'
import { Modal } from './Modal'

interface Props {
  open: boolean
  onClose: () => void
}

type Step = { kind: 'ready' } | { kind: 'test'; index: number } | { kind: 'result'; result: BalanceResult }

const freqLabel = (hz: number) => (hz >= 1000 ? `${hz / 1000}kHz` : `${hz}Hz`)

export function EarBalanceDialog({ open, onClose }: Props) {
  const [step, setStep] = useState<Step>({ kind: 'ready' })
  const [value, setValue] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])
  const player = useRef<TonePlayer | null>(null)
  const bypassed = useRef(false)

  /** 소리를 멈추고 잠깐 끈 EQ를 되돌린다(여러 번 불러도 됨) */
  function stopTest() {
    player.current?.stop()
    player.current = null
    if (bypassed.current) {
      bypassed.current = false
      void getEqEngine().setBypass(false)
    }
  }

  // 팝업이 닫히거나(뒤로 가기 포함) 화면에서 사라지면 반드시 멈춤
  useEffect(() => {
    if (!open) stopTest()
    return stopTest
  }, [open])

  function begin() {
    const start = randomStart(Math.random)
    setAnswers([])
    setValue(start)
    setStep({ kind: 'test', index: 0 })
    bypassed.current = true
    void getEqEngine().setBypass(true)
    player.current = createTonePlayer()
    player.current.start(BALANCE_FREQS[0], start)
  }

  function next(index: number) {
    const all = [...answers, value]
    setAnswers(all)
    if (index + 1 >= BALANCE_FREQS.length) {
      stopTest()
      setStep({ kind: 'result', result: summarize(all) })
      return
    }
    const start = randomStart(Math.random)
    setValue(start)
    setStep({ kind: 'test', index: index + 1 })
    player.current?.setFreq(BALANCE_FREQS[index + 1])
    player.current?.setBalance(start)
  }

  function move(v: number) {
    setValue(v)
    player.current?.setBalance(v)
  }

  async function save(db: number) {
    await saveEarBalance(db)
    showToast(isAndroidApp() ? t('ear.savedAndApplied') : t('common.saved'))
    close()
  }

  function close() {
    stopTest()
    setStep({ kind: 'ready' })
    onClose()
  }

  return (
    <Modal open={open} onClose={close} title={t('ear.balTitle')}>
      <div className="ear-balance">
        {step.kind === 'ready' && (
          <>
            <p>{t('ear.balIntro')}</p>
            <p className="muted small">{t('ear.balPrep')}</p>
            <Help>{t('ear.balHelp')}</Help>
            <div className="ear-balance-actions">
              <button type="button" className="primary" onClick={begin}>
                {t('ear.start')}
              </button>
            </div>
          </>
        )}

        {step.kind === 'test' && (
          <>
            <p className="ear-balance-progress">
              {step.index + 1} / {BALANCE_FREQS.length} · {freqLabel(BALANCE_FREQS[step.index])}
            </p>
            <p className="muted small">{t('ear.balCenterIt')}</p>
            {/* 손가락으로 끌면 0.5dB씩 맞추기 어려워서 양옆 버튼으로 한 칸(0.5dB)씩 */}
            <div className="ear-balance-control">
              <button
                type="button"
                className="ear-balance-step"
                onClick={() => move(roundStep(value - BALANCE_STEP))}
                disabled={value <= BALANCE_MIN}
                aria-label={t('ear.balLeftABit')}
              >
                <ChevronLeftIcon size={22} />
              </button>
              <input
                type="range"
                className="ear-balance-slider"
                min={BALANCE_MIN}
                max={BALANCE_MAX}
                step={BALANCE_STEP}
                value={value}
                onChange={(e) => move(Number(e.target.value))}
                aria-label={t('ear.balSlider')}
              />
              <button
                type="button"
                className="ear-balance-step"
                onClick={() => move(roundStep(value + BALANCE_STEP))}
                disabled={value >= BALANCE_MAX}
                aria-label={t('ear.balRightABit')}
              >
                <ChevronRightIcon size={22} />
              </button>
            </div>
            <div className="ear-balance-ends muted small">
              <span>{t('ear.left')}</span>
              <span>{t('ear.center')}</span>
              <span>{t('ear.right')}</span>
            </div>
            <div className="ear-balance-actions">
              <button type="button" className="primary" onClick={() => next(step.index)}>
                {step.index + 1 >= BALANCE_FREQS.length ? t('ear.balFinish') : t('ear.balNext')}
              </button>
            </div>
          </>
        )}

        {step.kind === 'result' && (
          <>
            <p className="ear-balance-result">{balanceLabel(step.result.db)}</p>
            {step.result.unstable && <p className="warning small">{t('ear.balUnstable')}</p>}
            {step.result.seeDoctor && <p className="warning small">{t('ear.balSeeDoctor')}</p>}
            <div className="ear-balance-actions">
              <button type="button" onClick={begin}>
                {t('ear.retry')}
              </button>
              <button type="button" className="primary" onClick={() => void save(step.result.db)}>
                {isAndroidApp() ? t('ear.saveAndApply') : t('common.save')}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
