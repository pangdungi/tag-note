import { useId, useLayoutEffect, useState } from 'react'
import { TagComposer, type SelectedTag } from './TagComposer'
import { SourceComposer, type SelectedSource } from './SourceComposer'
import { ModalFooter } from './ModalFooter'
import { ConfirmModal } from './ConfirmModal'
import {
  deleteNote,
  updateNoteWithTags,
  buildTagCatalogMap,
  resolveNoteTagChips,
  resolveNoteSourceTitle,
  supabaseErrorMessage,
  type NoteWithTags,
  type SourceRow,
  type TagRow,
} from '../lib/notesApi'
import { displaySourceTitle, sourceTitleKey } from '../lib/sourceUtils'
import { MemoNoteEditor } from './MemoNoteEditor'
import { readMemoEditorBody } from '../lib/memoQuickEmojis'
import pinClipUrl from '../assets/home-hub-pin-clip.png'
import { CloseIcon } from './CloseIcon'
import { ListPinIcon } from './ListPinIcon'
import type { NoteContextPinKind } from '../lib/notesApi'

function noteToSelectedTags(note: NoteWithTags, allTags: TagRow[]): SelectedTag[] {
  return resolveNoteTagChips(note, buildTagCatalogMap(allTags)).map((t) => ({
    id: t.id,
    name: t.name,
    color_index: t.color_index,
  }))
}

function noteToSelectedSource(
  note: NoteWithTags,
  allSources: SourceRow[],
): SelectedSource | null {
  const title = resolveNoteSourceTitle(note, allSources).trim()
  if (!title) return null
  return {
    id: note.source_id ?? note.sources?.id,
    title,
  }
}

function buildLocalPreviewNote(
  noteId: string,
  createdAt: string,
  body: string,
  source: SelectedSource | null,
  tags: SelectedTag[],
  isPinned: boolean,
): NoteWithTags {
  const srcTitle = source?.title.trim() ?? ''
  return {
    id: noteId,
    body,
    source: srcTitle,
    source_id: source?.id ?? null,
    sources: source?.id && srcTitle
      ? { id: source.id, title: srcTitle }
      : null,
    created_at: createdAt,
    is_pinned: isPinned,
    note_tags: tags.map((t) => ({
      tag_id: t.id ?? `pending-${t.name}`,
      tags: {
        id: t.id ?? `pending-${t.name}`,
        name: t.name,
        color_index: t.color_index,
      },
    })),
  }
}

type Props = {
  open: boolean
  onClose: () => void
  note: NoteWithTags | null
  allTags: TagRow[]
  allSources: SourceRow[]
  userId: string
  onNoteUpdated: (note: NoteWithTags) => void | Promise<void>
  onUpdateError?: (message: string) => void
  onSyncNoteFromServer?: (noteId: string) => void | Promise<void>
  onNoteDeleted: (noteId: string) => void | Promise<void>
  onSourcesChanged?: () => void | Promise<void>
  /** 출처 뷰 — 교보 붙여넣기가 출처를 덮지 않음 */
  keepFilledSource?: boolean
  listPin?: {
    kind: NoteContextPinKind
    contextId: string
    pinned: boolean
  } | null
  onToggleListPin?: (note: NoteWithTags, nextPinned: boolean) => void
}

export function EditNoteModal({
  open,
  onClose,
  note,
  allTags,
  allSources,
  userId,
  onNoteUpdated,
  onUpdateError,
  onSyncNoteFromServer,
  onNoteDeleted,
  onSourcesChanged,
  keepFilledSource = false,
  listPin = null,
  onToggleListPin,
}: Props) {
  const titleId = useId()
  const [tags, setTags] = useState<SelectedTag[]>([])
  const [body, setBody] = useState('')
  const [selectedSource, setSelectedSource] = useState<SelectedSource | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [pendingPasteSource, setPendingPasteSource] = useState<string | null>(
    null,
  )
  const [seededNoteId, setSeededNoteId] = useState<string | null>(null)
  const [isPinned, setIsPinned] = useState(false)
  const [listPinned, setListPinned] = useState(false)

  useLayoutEffect(() => {
    if (!open || !note) {
      setSeededNoteId(null)
      setPendingPasteSource(null)
      return
    }
    setTags(noteToSelectedTags(note, allTags))
    setBody(note.body ?? '')
    setSelectedSource(noteToSelectedSource(note, allSources))
    setIsPinned(Boolean(note.is_pinned))
    setListPinned(Boolean(listPin?.pinned))
    setError(null)
    setDeleteConfirmOpen(false)
    setPendingPasteSource(null)
    setSeededNoteId(note.id)
  }, [
    open,
    note,
    note?.id,
    note?.body,
    note?.is_pinned,
    listPin?.pinned,
    allTags,
    allSources,
  ])

  if (!open || !note) return null

  const editorBody = seededNoteId === note.id ? body : (note.body ?? '')
  const editorResetKey = `${note.id}:${seededNoteId === note.id ? 'ready' : 'seed'}`

  return (
    <>
      <div className="tag-manage-overlay tag-manage-overlay--edit-note" role="presentation">
      <div className="tag-manage-backdrop" aria-hidden="true" />
      <div
        className="tag-manage-dialog tag-manage-dialog--edit-note"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="tag-manage-head">
          <h2 id={titleId} className="tag-manage-title">
            메모 수정
          </h2>
          <div className="edit-note-modal-head-actions">
            {listPin && onToggleListPin ? (
              <button
                type="button"
                className={`edit-note-pin-btn edit-note-list-pin-btn${
                  listPinned ? ' edit-note-pin-btn--on' : ''
                }`}
                aria-pressed={listPinned}
                aria-label={
                  listPinned
                    ? '이 목록에서 고정 해제'
                    : '이 목록 위에 고정'
                }
                title={
                  listPin.kind === 'source'
                    ? listPinned
                      ? '이 책에서 고정 해제'
                      : '이 책 위에 고정'
                    : listPinned
                      ? '이 폴더에서 고정 해제'
                      : '이 폴더 위에 고정'
                }
                onClick={() => {
                  const next = !listPinned
                  setListPinned(next)
                  onToggleListPin(note, next)
                }}
              >
                <ListPinIcon className="edit-note-pin-icon" />
              </button>
            ) : null}
            <button
              type="button"
              className={`edit-note-pin-btn${
                isPinned ? ' edit-note-pin-btn--on' : ''
              }`}
              aria-pressed={isPinned}
              aria-label={isPinned ? '메모 고정 해제' : '메모 고정하기'}
              title={isPinned ? '고정 보드에서 해제' : '고정 보드에 고정'}
              onClick={() => setIsPinned((cur) => !cur)}
            >
              <img
                src={pinClipUrl}
                alt=""
                className="edit-note-pin-icon"
                width={128}
                height={128}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className="tag-manage-close"
              aria-label="메모 수정 닫기"
              onClick={() => onClose()}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
        <div className="edit-note-modal-scroll">
          <div className="edit-note-modal-body">
          <div className="composer-stack">
            <TagComposer allTags={allTags} selected={tags} onChange={setTags} />
            <div className="composer-field">
              <label className="composer-label" htmlFor="edit-note-body">
                메모
              </label>
              <MemoNoteEditor
                key={editorResetKey}
                id="edit-note-body"
                resetKey={editorResetKey}
                className="edit-note-modal-note"
                value={editorBody}
                onChange={setBody}
                source={selectedSource?.title ?? ''}
                onSourceChange={
                  keepFilledSource
                    ? undefined
                    : (title) => {
                        const t = title.trim()
                        if (!t) return
                        const current = selectedSource?.title.trim() ?? ''
                        if (
                          current &&
                          sourceTitleKey(current) !== sourceTitleKey(t)
                        ) {
                          setPendingPasteSource(t)
                          return
                        }
                        setSelectedSource({
                          title: t,
                          id: selectedSource?.id,
                        })
                      }
                }
                placeholder="내용을 입력하세요"
                rows={5}
                scrollClamp
              />
            </div>
          </div>
          {error ? <p className="composer-error">{error}</p> : null}
          </div>
          <div className="edit-note-modal-source">
            <SourceComposer
              allSources={allSources}
              selected={selectedSource}
              onChange={setSelectedSource}
              suggestPlacement="up"
            />
          </div>
        </div>
        <ModalFooter>
          <button
            type="button"
            className="btn btn--danger"
            disabled={deleteConfirmOpen}
            onClick={() => setDeleteConfirmOpen(true)}
          >
            메모 삭제
          </button>
          <button
            type="button"
            className="btn btn--emphasis edit-note-modal-submit"
            disabled={tags.length === 0}
            onClick={() => {
                setError(null)
                const editorEl = document.getElementById(
                  'edit-note-body',
                ) as HTMLDivElement | null
                const saveBody = readMemoEditorBody(editorEl) || body
                const noteId = note.id
                const saveTags = tags.map((t) => t.name)
                const saveSource = selectedSource?.title ?? ''
                const preview = buildLocalPreviewNote(
                  noteId,
                  note.created_at,
                  saveBody,
                  selectedSource,
                  tags,
                  isPinned,
                )
                void onNoteUpdated(preview)
                onClose()
                void (async () => {
                  try {
                    const updated = await updateNoteWithTags(
                      noteId,
                      saveBody,
                      saveTags,
                      userId,
                      [...allTags],
                      saveSource,
                      [...allSources],
                      isPinned,
                      {
                        sourceId: selectedSource?.id ?? null,
                        tags: tags.map((t) => ({ id: t.id, name: t.name })),
                      },
                    )
                    await onNoteUpdated(updated)
                    await onSourcesChanged?.()
                  } catch (e) {
                    console.error('[태그노트] EditNoteModal 수정 실패', {
                      noteId,
                      bodyLength: saveBody.length,
                      sourceLength: saveSource.length,
                      tagCount: saveTags.length,
                    }, e)
                    await onSyncNoteFromServer?.(noteId)
                    onUpdateError?.(
                      supabaseErrorMessage(
                        e,
                        '수정에 실패했습니다.',
                      ),
                    )
                  }
                })()
              }}
            >
              수정
            </button>
        </ModalFooter>
      </div>
      </div>

      <ConfirmModal
        open={pendingPasteSource !== null}
        title="출처를 바꿀까요?"
        message={
          selectedSource?.title
            ? `원래 출처는 「${displaySourceTitle(selectedSource.title)}」입니다. 붙여넣은 「${displaySourceTitle(pendingPasteSource ?? '')}」(으)로 바꿀까요?`
            : ''
        }
        confirmLabel="바꾸기"
        cancelLabel="유지"
        footerAlign="between"
        confirmFirst
        onCancel={() => setPendingPasteSource(null)}
        onConfirm={() => {
          const next = pendingPasteSource?.trim()
          setPendingPasteSource(null)
          if (next) setSelectedSource({ title: next })
        }}
      />
      <ConfirmModal
        open={deleteConfirmOpen}
        title="메모 삭제"
        message="이 메모를 삭제할까요?"
        confirmLabel="삭제"
        cancelLabel="취소"
        danger
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false)
          const noteId = note.id
          void onNoteDeleted(noteId)
          onClose()
          void (async () => {
            try {
              await deleteNote(noteId)
            } catch (e) {
              console.error('[태그노트] EditNoteModal 삭제 실패', noteId, e)
              onUpdateError?.(
                supabaseErrorMessage(e, '삭제에 실패했습니다.'),
              )
            }
          })()
        }}
      />
    </>
  )
}
