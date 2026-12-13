import { useEffect, useId, useState } from 'react'
import { CloseIcon } from './CloseIcon'
import { ConfirmModal } from './ConfirmModal'
import { ModalFooter } from './ModalFooter'
import type { BookshelfRow } from '../lib/notesApi'

type Props = {
  open: boolean
  userId: string
  bookshelves: BookshelfRow[]
  deleteHint: string
  onClose: () => void
  onBookshelvesChange: (shelves: BookshelfRow[]) => void
  onBookshelfRemoved: (bookshelfId: string) => void
  createShelf: (userId: string, name: string) => Promise<BookshelfRow>
  updateShelf: (bookshelfId: string, name: string) => Promise<BookshelfRow>
  deleteShelf: (bookshelfId: string) => Promise<void>
}

function sortShelves(rows: BookshelfRow[]): BookshelfRow[] {
  return [...rows].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

export function BookshelfManageModal({
  open,
  userId,
  bookshelves,
  deleteHint,
  onClose,
  onBookshelvesChange,
  onBookshelfRemoved,
  createShelf,
  updateShelf,
  deleteShelf,
}: Props) {
  const titleId = useId()
  const editTitleId = useId()
  const addId = useId()
  const editNameId = useId()
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<BookshelfRow | null>(null)
  const [editName, setEditName] = useState('')
  const [busy, setBusy] = useState<'add' | 'save' | 'delete' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setNewName('')
    setEditing(null)
    setEditName('')
    setBusy(null)
    setError(null)
    setEditError(null)
    setDeleteOpen(false)
  }, [open])

  if (!open) return null

  const handleCreate = async () => {
    const name = newName.trim()
    if (!name || busy) return
    setBusy('add')
    setError(null)
    try {
      const row = await createShelf(userId, name)
      onBookshelvesChange(sortShelves([...bookshelves, row]))
      setNewName('')
    } catch (e) {
      setError(e instanceof Error ? e.message : '책장을 만들지 못했습니다.')
    } finally {
      setBusy(null)
    }
  }

  const openEditor = (shelf: BookshelfRow) => {
    if (busy) return
    setEditing(shelf)
    setEditName(shelf.name)
    setEditError(null)
    setDeleteOpen(false)
  }

  const handleRename = async () => {
    if (!editing || busy) return
    const name = editName.trim()
    if (!name) {
      setEditError('책장 이름을 입력하세요.')
      return
    }
    if (name === editing.name) {
      setEditing(null)
      return
    }
    setBusy('save')
    setEditError(null)
    try {
      const row = await updateShelf(editing.id, name)
      onBookshelvesChange(
        sortShelves(bookshelves.map((shelf) => (shelf.id === row.id ? row : shelf))),
      )
      setEditing(null)
    } catch (e) {
      setEditError(e instanceof Error ? e.message : '책장 이름을 바꾸지 못했습니다.')
    } finally {
      setBusy(null)
    }
  }

  const handleDelete = async () => {
    if (!editing || busy) return
    setBusy('delete')
    setEditError(null)
    try {
      await deleteShelf(editing.id)
      onBookshelvesChange(bookshelves.filter((row) => row.id !== editing.id))
      onBookshelfRemoved(editing.id)
      setDeleteOpen(false)
      setEditing(null)
    } catch (e) {
      setEditError(e instanceof Error ? e.message : '책장을 지우지 못했습니다.')
      setDeleteOpen(false)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="tag-manage-overlay tag-manage-overlay--shelf" role="presentation">
        <div className="tag-manage-backdrop" aria-hidden="true" />
        <div
          className="tag-manage-dialog shelf-manage-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div className="tag-manage-head">
            <h2 id={titleId} className="tag-manage-title">
              책장 관리
            </h2>
            <button
              type="button"
              className="tag-manage-close"
              aria-label="책장 관리 닫기"
              onClick={onClose}
            >
              <CloseIcon />
            </button>
          </div>
          <div className="edit-note-modal-body shelf-manage-body">
            <div className="shelf-manage-add">
              <label className="composer-label" htmlFor={addId}>
                새 책장
              </label>
              <div className="shelf-manage-add-row">
                <input
                  id={addId}
                  type="text"
                  className="composer-source"
                  value={newName}
                  placeholder="책장 이름"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy !== null}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleCreate()
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn--emphasis"
                  disabled={busy !== null || !newName.trim()}
                  onClick={() => void handleCreate()}
                >
                  {busy === 'add' ? '추가 중…' : '추가'}
                </button>
              </div>
            </div>
            {bookshelves.length === 0 ? (
              <p className="composer-field-hint">아직 책장이 없습니다.</p>
            ) : (
              <ul className="shelf-manage-list">
                {bookshelves.map((shelf) => (
                  <li key={shelf.id}>
                    <button
                      type="button"
                      className="shelf-manage-item"
                      disabled={busy !== null}
                      onClick={() => openEditor(shelf)}
                    >
                      {shelf.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {error ? <p className="composer-error">{error}</p> : null}
          </div>
        </div>
      </div>

      {editing ? (
        <div className="tag-manage-overlay tag-manage-overlay--shelf-edit" role="presentation">
          <div className="tag-manage-backdrop" aria-hidden="true" />
          <div
            className="tag-manage-dialog shelf-manage-edit-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={editTitleId}
          >
            <div className="tag-manage-head">
              <h2 id={editTitleId} className="tag-manage-title">
                책장 수정
              </h2>
              <button
                type="button"
                className="tag-manage-close"
                aria-label="책장 수정 닫기"
                onClick={() => {
                  if (!busy) setEditing(null)
                }}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="edit-note-modal-body shelf-manage-edit-body">
              <label className="composer-label" htmlFor={editNameId}>
                책장 이름
              </label>
              <input
                id={editNameId}
                type="text"
                className="composer-source"
                value={editName}
                autoComplete="off"
                spellCheck={false}
                disabled={busy !== null}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void handleRename()
                  }
                }}
              />
              {editError ? <p className="composer-error">{editError}</p> : null}
            </div>
            <ModalFooter align="between">
              <button
                type="button"
                className="btn btn--danger"
                disabled={busy !== null}
                onClick={() => setDeleteOpen(true)}
              >
                삭제
              </button>
              <button
                type="button"
                className="btn btn--emphasis"
                disabled={busy !== null || !editName.trim()}
                onClick={() => void handleRename()}
              >
                {busy === 'save' ? '수정 중…' : '수정'}
              </button>
            </ModalFooter>
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={deleteOpen}
        title="책장 삭제"
        message={deleteHint}
        confirmLabel={busy === 'delete' ? '삭제 중…' : '삭제'}
        danger
        busy={busy === 'delete'}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (busy !== 'delete') setDeleteOpen(false)
        }}
      />
    </>
  )
}
