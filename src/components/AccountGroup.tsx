// 계정: 설정 맨 위 한 줄(AccountRow) → 누르면 로그인 전엔 로그인 팝업, 로그인 후엔 "계정" 화면(AccountDialog).
// 계정 화면: 이메일·마지막 동기화·[지금 동기화], 내 귀 설정 동기화, 로그아웃, 계정 삭제
// (설정이 길어져서 2026-11-21 따로 뺌)
import { useEffect, useState } from 'react'
import { deleteAccountAndData, loadAccount, signOutAccount, syncNow, useAccount } from '../account'
import { askConfirm } from '../confirm'
import { readPref, writePref } from '../localPrefs'
import { resetEarSyncState, SYNC_EAR_KEY } from '../syncRunner'
import { showToast } from '../toast'
import { ChevronRightIcon } from './Icons'
import { Modal } from './Modal'
import { ToggleButton } from './ToggleButton'
import { Help } from './Help'
import { SignInDialog } from './SignInDialog'
import { dateLocale, t } from '../i18n'

/** "방금" / "3분 전" / "2시간 전" / "11월 20일" */
function ago(time: number): string {
  const s = (Date.now() - time) / 1000
  if (s < 60) return t('account.agoNow')
  if (s < 3600) return t('account.agoMinutes', { n: Math.floor(s / 60) })
  if (s < 86400) return t('account.agoHours', { n: Math.floor(s / 3600) })
  return new Date(time).toLocaleDateString(dateLocale(), { month: 'long', day: 'numeric' })
}

/** 설정 맨 위 한 줄: "계정 · 이메일(또는 로그인 / 가입)" › */
export function AccountRow() {
  const account = useAccount()
  const [signingIn, setSigningIn] = useState(false)
  const [open, setOpen] = useState(false)
  // 설정을 열 때 서버를 불러온다(로그인한 적 없으면 앱을 열 때는 안 불러옴)
  useEffect(() => {
    void loadAccount()
  }, [])

  const disabled = !account.loaded || !account.configured
  const right = !account.loaded
    ? t('account.loading')
    : !account.configured
      ? t('account.notConfigured')
      : account.user
        ? account.user.email
        : t('account.signInUp')
  return (
    <>
      <button
        type="button"
        className="settings-row settings-link account-entry"
        disabled={disabled}
        onClick={() => (account.user ? setOpen(true) : setSigningIn(true))}
      >
        <span>{t('account.title')}</span>
        <span className="account-entry-value muted small">
          {right}
          {account.user && account.syncing && t('account.syncingSuffix')}
        </span>
        <ChevronRightIcon />
      </button>
      <SignInDialog open={signingIn} onClose={() => setSigningIn(false)} />
      <AccountDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** "계정" 화면 */
function AccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const account = useAccount()
  const [syncEar, setSyncEar] = useState(() => readPref<boolean>(SYNC_EAR_KEY, false))

  async function removeAccount() {
    const ok = await askConfirm({
      title: t('account.deleteAccount'),
      message: t('account.deleteConfirm'),
      ok: t('account.deleteAccount'),
      danger: true,
    })
    if (!ok) return
    showToast(t('account.deleting'), 10000)
    try {
      await deleteAccountAndData()
      showToast(t('account.deleted'))
      onClose()
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('account.deleteFailed'))
    }
  }

  async function signOut() {
    await signOutAccount()
    showToast(t('account.signedOut'))
    onClose()
  }

  const user = account.user
  return (
    <Modal open={open} onClose={onClose} title={t('account.title')}>
      {user && (
        <div className="settings">
          {/* 이메일이 길어도 버튼이 밀려나지 않게: 이메일·상태는 두 줄로, 길면 … */}
          <div className="settings-row account-row">
            <span className="account-info">
              <span className="account-email">{user.email}</span>
              <span className="muted small">
                {account.syncing
                  ? t('account.syncing')
                  : account.error
                    ? account.error
                    : account.lastSyncAt
                      ? t('account.syncedAgo', { ago: ago(account.lastSyncAt) })
                      : t('account.neverSynced')}
              </span>
            </span>
            <button type="button" className="small primary" disabled={account.syncing} onClick={() => void syncNow(true)}>
              {t('account.syncNow')}
            </button>
          </div>
          <div className="settings-row">
            <span>
              {t('account.syncEar')}<span className="muted small"> · {t('account.syncEarSub')}</span>
            </span>
            <ToggleButton
              small
              on={syncEar}
              onChange={(next) => {
                setSyncEar(next)
                writePref(SYNC_EAR_KEY, next)
                if (next) {
                  resetEarSyncState(user.uid)
                  void syncNow()
                }
              }}
            >
              {syncEar ? t('common.on') : t('common.off')}
            </ToggleButton>
          </div>
          <button type="button" className="settings-row settings-link" onClick={() => void signOut()}>
            <span>{t('account.signOut')}</span>
          </button>
          <button type="button" className="settings-row settings-link danger-text" onClick={() => void removeAccount()}>
            <span>{t('account.deleteAccount')}</span>
          </button>
          <Help>{t('account.syncHelp')}</Help>
        </div>
      )}
    </Modal>
  )
}
