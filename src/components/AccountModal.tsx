import { useCallback, useEffect, useId, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  accountSubscriptionLabel,
  type UserSubscriptionRow,
} from '../lib/subscription'
import { isSupabaseConfigured } from '../lib/supabase'
import { deleteOwnAccount } from '../lib/accountApi'
import { ConfirmModal } from './ConfirmModal'

type Props = {
  open: boolean
  onClose: () => void
  user: User
  subscription: UserSubscriptionRow | null
  subscriptionEnabled: boolean
  onAfterOpen: () => void | Promise<void>
  onSignOut: () => void | Promise<void>
  onOpenAdmin?: () => void
}

function formatKoDate(iso: string | undefined): string | null {
  if (!iso) return null
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      dateStyle: 'medium',
    }).format(new Date(iso))
  } catch {
    return null
  }
}

function formatKoDateTime(iso: string | undefined): string | null {
  if (!iso) return null
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return null
  }
}

function displayNameFromUser(user: User): string | null {
  const m = user.user_metadata ?? {}
  const v =
    (typeof m.full_name === 'string' && m.full_name.trim()) ||
    (typeof m.name === 'string' && m.name.trim()) ||
    (typeof m.display_name === 'string' && m.display_name.trim()) ||
    (typeof m.preferred_username === 'string' && m.preferred_username.trim())
  return v || null
}

export function AccountModal({
  open,
  onClose,
  user,
  subscription,
  subscriptionEnabled,
  onAfterOpen,
  onSignOut,
  onOpenAdmin,
}: Props) {
  const titleId = useId()
  const [signingOut, setSigningOut] = useState(false)
  const [signOutConfirm, setSignOutConfirm] = useState(false)
  const [withdrawPhase, setWithdrawPhase] = useState<'idle' | 'confirm'>('idle')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const profileName = displayNameFromUser(user)
  const joinedAt = formatKoDateTime(user.created_at)

  const handleClose = useCallback(() => {
    setSigningOut(false)
    setSignOutConfirm(false)
    setWithdrawPhase('idle')
    setDeleteError(null)
    setDeleteBusy(false)
    onClose()
  }, [onClose])

  useEffect(() => {
    if (!open) return
    setWithdrawPhase('idle')
    setSignOutConfirm(false)
    setDeleteError(null)
    setDeleteBusy(false)
    void onAfterOpen()
  }, [open, onAfterOpen])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (signOutConfirm) {
        setSignOutConfirm(false)
        return
      }
      if (withdrawPhase === 'confirm') {
        setWithdrawPhase('idle')
        setDeleteError(null)
        return
      }
      handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, handleClose, withdrawPhase, signOutConfirm])

  if (!open) return null

  const statusValue = !subscriptionEnabled
    ? '연결 후 표시됩니다'
    : subscription
      ? accountSubscriptionLabel(subscription)
      : '불러오지 못함'
  const periodValue = subscription
    ? `${formatKoDate(subscription.period_start) ?? '—'} ~ ${formatKoDate(subscription.period_end) ?? '—'}`
    : '—'

  return (
    <>
    <div className="tag-manage-overlay tag-manage-overlay--account" role="presentation">
      <button
        type="button"
        className="account-card-dismiss"
        aria-label="내 계정 닫기"
        onClick={() => handleClose()}
      />
      <div
        className="account-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="account-card-top">
          <button
            type="button"
            className="account-card-close"
            aria-label="내 계정 닫기"
            onClick={() => handleClose()}
          >
            ×
          </button>
        </div>
        <header className="account-card-mast">
          <h2 id={titleId}>MY ACCOUNT</h2>
        </header>
        <p className="account-card-kicker">계정 정보</p>
        <p className="account-card-name">{user.email ?? '—'}</p>
        {profileName ? <p className="account-card-subname">{profileName}</p> : null}
        <table className="account-card-table">
          <tbody>
            <tr>
              <th scope="row">가입일</th>
              <td>{joinedAt ?? '—'}</td>
            </tr>
            <tr>
              <th scope="row">이용 상태</th>
              <td>{statusValue}</td>
            </tr>
            <tr>
              <th scope="row">이용 기간</th>
              <td>{periodValue}</td>
            </tr>
          </tbody>
        </table>
        {subscription ? (
          <p className="account-card-note">
            체험권은 3일입니다. 1년권은 이 계정과 같은 이메일로 결제하면 붙습니다.
          </p>
        ) : !subscriptionEnabled ? (
          <p className="account-card-note">
            Supabase에 연결하면 체험·이용 기간이 표시됩니다.
          </p>
        ) : (
          <p className="account-card-note" role="status">
            구독 정보를 불러오지 못했습니다. 잠시 후 다시 열어 보세요.
          </p>
        )}
        <footer className="account-card-foot">
          <div className="account-card-actions">
            {onOpenAdmin ? (
              <button
                type="button"
                className="account-card-btn"
                onClick={onOpenAdmin}
              >
                관리자페이지
              </button>
            ) : null}
            {isSupabaseConfigured ? (
              <button
                type="button"
                className="account-card-btn"
                onClick={() => {
                  setWithdrawPhase('confirm')
                  setDeleteError(null)
                }}
              >
                회원 탈퇴
              </button>
            ) : null}
            <button
              type="button"
              className="account-card-btn"
              disabled={signingOut}
              onClick={() => setSignOutConfirm(true)}
            >
              {signingOut ? '로그아웃 중…' : '로그아웃'}
            </button>
          </div>
        </footer>
      </div>
    </div>
    <ConfirmModal
      open={isSupabaseConfigured && withdrawPhase === 'confirm'}
      title="정말 탈퇴할까요?"
      message={
        deleteError ??
        '모든 메모·태그·구독 정보가 삭제되며 복구할 수 없습니다. 로그인 계정도 함께 제거됩니다.'
      }
      confirmLabel={deleteBusy ? '처리 중…' : '탈퇴하기'}
      cancelLabel="취소"
      danger
      busy={deleteBusy}
      confirmFirst
      footerAlign="between"
      onCancel={() => {
        setWithdrawPhase('idle')
        setDeleteError(null)
      }}
      onConfirm={() => {
        void (async () => {
          setDeleteBusy(true)
          setDeleteError(null)
          const { error } = await deleteOwnAccount()
          setDeleteBusy(false)
          if (error) {
            setDeleteError(
              '탈퇴 처리에 실패했습니다. 잠시 후 다시 시도하거나 관리자에게 문의하세요.',
            )
            return
          }
          try {
            await onSignOut()
          } finally {
            handleClose()
          }
        })()
      }}
    />
    <ConfirmModal
      open={signOutConfirm}
      title="로그아웃"
      message="로그아웃 하시겠습니까?"
      confirmLabel={signingOut ? '로그아웃 중…' : '로그아웃'}
      cancelLabel="취소"
      busy={signingOut}
      footerAlign="between"
      onCancel={() => {
        if (signingOut) return
        setSignOutConfirm(false)
      }}
      onConfirm={() => {
        void (async () => {
          setSigningOut(true)
          try {
            await onSignOut()
            handleClose()
          } finally {
            setSigningOut(false)
          }
        })()
      }}
    />
    </>
  )
}
