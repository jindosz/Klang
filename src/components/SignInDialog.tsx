// 로그인·가입 팝업: 위에서 [로그인 | 가입]을 고르고, 가입이면 비밀번호를 한 번 더 받는다. 로그인이면 "비밀번호를 잊었어요"(재설정 메일)
import { useState, type FormEvent } from 'react'
import { resetPassword, signIn, signUp } from '../account'
import { showToast } from '../toast'
import { Help } from './Help'
import { Modal } from './Modal'
import { SegmentedGroup } from './SegmentedGroup'
import { t } from '../i18n'

interface Props {
  open: boolean
  onClose: () => void
}

export function SignInDialog({ open, onClose }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true)
    setError('')
    try {
      await action()
      showToast(done)
      setPassword('')
      setConfirm('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (mode === 'signIn') {
      void run(() => signIn(email, password), t('account.signedIn'))
      return
    }
    if (password !== confirm) {
      setError(t('account.passwordMismatch'))
      return
    }
    void run(() => signUp(email, password), t('account.signedUp'))
  }

  async function forgot() {
    if (!email.trim()) {
      setError(t('account.emailFirst'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await resetPassword(email)
      showToast(t('account.resetSent'))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={mode === 'signIn' ? t('account.signIn') : t('account.signUp')}>
      <form className="sign-in" onSubmit={submit}>
        <SegmentedGroup label={t('account.signInOrUp')}>
          {(['signIn', 'signUp'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={mode === m ? 'active' : undefined}
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                setError('')
              }}
            >
              {m === 'signIn' ? t('account.signIn') : t('account.signUp')}
            </button>
          ))}
        </SegmentedGroup>
        <label>
          <span className="muted small">{t('account.email')}</span>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} data-autofocus required />
        </label>
        <label>
          <span className="muted small">{t('account.password')}</span>
          <input
            type="password"
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </label>
        {mode === 'signUp' && (
          <label>
            <span className="muted small">{t('account.passwordConfirm')}</span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={6}
              required
            />
          </label>
        )}
        {error && <p className="error small">{error}</p>}
        <button type="submit" className="primary sign-in-submit" disabled={busy}>
          {busy ? t('account.wait') : mode === 'signIn' ? t('account.signIn') : t('account.signUp')}
        </button>
        {mode === 'signIn' && (
          <button type="button" className="link small" disabled={busy} onClick={() => void forgot()}>
            {t('account.forgot')}
          </button>
        )}
        <Help>{t('account.signInHelp')}</Help>
      </form>
    </Modal>
  )
}
