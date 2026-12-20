import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ModalFooter } from './ModalFooter'
import { TagComposer, type SelectedTag } from './TagComposer'
import { SourceComposer, type SelectedSource } from './SourceComposer'
import { ConfirmModal } from './ConfirmModal'
import { displaySourceTitle, sourceTitleKey } from '../lib/sourceUtils'
import {
  createNoteWithTags,
  type NoteContextPinKind,
  type NoteWithTags,
  type SourceRow,
  type TagRow,
} from '../lib/notesApi'
import { normalizeTagInput } from '../lib/tagUtils'
import { MemoNoteEditor } from './MemoNoteEditor'
import { CloseIcon } from './CloseIcon'
import { ListPinIcon } from './ListPinIcon'
import { readMemoEditorBody } from '../lib/memoQuickEmojis'
import {
  photosFromDrafts,
  saveNotePhotos,
  type NotePhotoDraft,
} from '../lib/notePhotosApi'

type SavedOptions = {
  /** 서버 저장 성공 후 임시(로컬) 메모 id를 교체할 때 */
  replacingId?: string
  /** 서버 insert 전 로컬 미리보기 */
  pending?: boolean
}

type Props = {
  open: boolean
  onClose: () => void
  /** 열릴 때 태그칩에 미리 넣을 값 */
  initialTags: SelectedTag[]
  /** 출처 뷰에서 출처 선택 후 + — 출처 칸에 미리 넣음 */
  initialSource?: SelectedSource | null
  /** 출처 뷰 — 교보 붙여넣기가 출처를 덮지 않음 */
  keepFilledSource?: boolean
  /** 붙여넣기로 열 때 본문 */
  initialBody?: string
  /** 상위태그 spine 클릭 맥락 — 상위태그 칩·제목 고정, 상위 선택 UI 숨김 */
  lockedParentTagId?: string | null
  /** 상위 아래 하위 a 선택 후 + — a만 태그, 상위 지정 UI 숨김 */
  childTagCompose?: boolean
  allTags: TagRow[]
  allSources: SourceRow[]
  userId: string
  onSaved: (note: NoteWithTags, options?: SavedOptions) => void | Promise<void>
  onSaveFailed?: (tempId: string) => void | Promise<void>
  onSaveError?: (message: string) => void
  listPin?: {
    kind: NoteContextPinKind
    contextId: string
  } | null
  onToggleListPin?: (note: NoteWithTags, nextPinned: boolean) => void
}

function buildSeedTags(
  initialTags: SelectedTag[],
  lockedParentTagId: string | null | undefined,
  allTags: TagRow[],
): SelectedTag[] {
  const seed = initialTags.map((t) => ({ ...t }))
  if (!lockedParentTagId) return seed
  const parent = allTags.find((t) => t.id === lockedParentTagId)
  if (!parent) return seed
  if (seed.some((t) => t.id === lockedParentTagId)) return seed
  seed.unshift({
    id: lockedParentTagId,
    name: parent.name,
    color_index: parent.color_index,
  })
  return seed
}

function resolveSaveTags(
  tags: SelectedTag[],
  lockedParentTagId: string | null | undefined,
  allTags: TagRow[],
): { id?: string; name: string }[] {
  const next = tags
    .map((t) => ({
      id: t.id,
      name: normalizeTagInput(t.name),
    }))
    .filter((t) => t.id || t.name)
  if (!lockedParentTagId) return next
  if (next.some((t) => t.id === lockedParentTagId)) return next
  const parent = allTags.find((t) => t.id === lockedParentTagId)
  if (!parent) return next
  next.unshift({ id: parent.id, name: parent.name })
  return next
}

function buildLocalPreviewNote(
  tempId: string,
  body: string,
  source: SelectedSource | null,
  tags: SelectedTag[],
  allTags: TagRow[],
  isPinned: boolean,
): NoteWithTags {
  const srcTitle = source?.title.trim() ?? ''
  return {
    id: tempId,
    body,
    source: srcTitle,
    source_id: source?.id ?? null,
    sources: source?.id && srcTitle
      ? { id: source.id, title: srcTitle }
      : null,
    created_at: new Date().toISOString(),
    is_pinned: isPinned,
    note_tags: tags.map((t) => {
      const tagId = t.id ?? `pending-${t.name}`
      const persisted = allTags.find((row) => row.id === t.id)
      return {
        tag_id: tagId,
        tags: {
          id: tagId,
          name: t.name,
          color_index: t.color_index,
          parent_id: persisted?.parent_id ?? null,
        },
      }
    }),
  }
}

export function AddNoteModal({
  open,
  onClose,
  initialTags,
  initialSource = null,
  keepFilledSource = false,
  initialBody = '',
  lockedParentTagId = null,
  childTagCompose = false,
  allTags,
  allSources,
  userId,
  onSaved,
  onSaveFailed,
  onSaveError,
  listPin = null,
  onToggleListPin,
}: Props) {
  const titleId = useId()
  const idBase = useId()
  const bodyId = `${idBase}-body`

  const [tags, setTags] = useState<SelectedTag[]>([])
  const [body, setBody] = useState('')
  const [photos, setPhotos] = useState<NotePhotoDraft[]>([])
  const [selectedSource, setSelectedSource] = useState<SelectedSource | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldHint, setFieldHint] = useState<'tags' | 'body' | null>(null)
  const [composeSession, setComposeSession] = useState(0)
  const [pendingPasteSource, setPendingPasteSource] = useState<string | null>(
    null,
  )
  const [listPinned, setListPinned] = useState(false)
  const prevOpenRef = useRef(false)
  const savingRef = useRef(false)
  const allTagsRef = useRef(allTags)
  const initialTagsRef = useRef(initialTags)
  const initialSourceRef = useRef(initialSource)
  const initialBodyRef = useRef(initialBody)
  allTagsRef.current = allTags
  initialTagsRef.current = initialTags
  initialSourceRef.current = initialSource
  initialBodyRef.current = initialBody

  const lockedParent = lockedParentTagId
    ? allTags.find((t) => t.id === lockedParentTagId)
    : null
  const lockedParentName = lockedParent
    ? normalizeTagInput(lockedParent.name)
    : ''

  useLayoutEffect(() => {
    if (!open) {
      prevOpenRef.current = false
      setBody('')
      setPhotos([])
      setTags([])
      setSelectedSource(null)
      setError(null)
      setFieldHint(null)
      setPendingPasteSource(null)
      setListPinned(false)
      return
    }

    const justOpened = !prevOpenRef.current
    prevOpenRef.current = true
    savingRef.current = false
    if (!justOpened) {
      return
    }

    const seed = buildSeedTags(
      initialTagsRef.current,
      lockedParentTagId,
      allTagsRef.current,
    )
    const seedSource = initialSourceRef.current
    const seedBody = initialBodyRef.current
    setTags(seed)
    setBody(seedBody)
    setPhotos([])
    setSelectedSource(
      seedSource
        ? { id: seedSource.id, title: seedSource.title }
        : null,
    )
    setError(null)
    setListPinned(false)
    setFieldHint(seedBody.trim() && seed.length === 0 ? 'tags' : null)
    setPendingPasteSource(null)
    setComposeSession((n) => n + 1)
  }, [open, lockedParentTagId, childTagCompose])

  if (!open) return null

  const composerSaveReady =
    body.trim().length > 0 &&
    (tags.length > 0 || Boolean(lockedParentTagId && lockedParentName))

  const modalTitle = lockedParentName || '메모 추가'

  return (
    <>
    <div className="tag-manage-overlay tag-manage-overlay--edit-note" role="presentation">
      <div className="tag-manage-backdrop" aria-hidden="true" />
      <div
        className="tag-manage-dialog tag-manage-dialog--edit-note tag-manage-dialog--add-note"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="tag-manage-head">
          <h2 id={titleId} className="tag-manage-title">
            {modalTitle}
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
                onClick={() => setListPinned((cur) => !cur)}
              >
                <ListPinIcon className="edit-note-pin-icon" />
              </button>
            ) : null}
            <button
              type="button"
              className="tag-manage-close"
              aria-label={`${modalTitle} 닫기`}
              onClick={() => onClose()}
            >
              <CloseIcon />
            </button>
          </div>
        </div>
        <div className="edit-note-modal-scroll">
          <div className="edit-note-modal-body">
          <div className="composer-stack">
            <TagComposer
              allTags={allTags}
              selected={tags}
              onChange={(next) => {
                setTags(next)
                setFieldHint((h) => (h === 'tags' ? null : h))
              }}
              addIcon
              hint={
                fieldHint === 'tags' ? (
                  <p className="composer-field-hint" role="status">
                    태그를 추가해 주세요.
                  </p>
                ) : undefined
              }
            />
            <div className="composer-field">
              <label className="composer-label" htmlFor={bodyId}>
                메모
              </label>
              <MemoNoteEditor
                key={composeSession}
                id={bodyId}
                resetKey={String(composeSession)}
                className="edit-note-modal-note"
                value={body}
                onChange={(next) => {
                  setBody(next)
                  setFieldHint((h) => (h === 'body' ? null : h))
                }}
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
                photos={photos}
                onPhotosChange={setPhotos}
              />
              {fieldHint === 'body' ? (
                <p className="composer-field-hint" role="status">
                  메모를 입력해 주세요.
                </p>
              ) : null}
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
        <ModalFooter align="end">
          <button
            type="button"
            className={`btn btn--emphasis${
              composerSaveReady ? ' btn--composer-ready' : ''
            }`}
            onClick={() => {
                if (savingRef.current) return
                setError(null)
                const editorEl = document.getElementById(
                  bodyId,
                ) as HTMLDivElement | null
                const saveBody = readMemoEditorBody(editorEl) || body
                const saveTags = resolveSaveTags(
                  tags,
                  lockedParentTagId,
                  allTags,
                )
                if (saveTags.length === 0) {
                  setFieldHint('tags')
                  return
                }
                if (!saveBody.trim()) {
                  setFieldHint('body')
                  return
                }
                savingRef.current = true
                setFieldHint(null)
                const saveSource = selectedSource?.title ?? ''
                const tempId = crypto.randomUUID()
                const previewTags: SelectedTag[] = saveTags.map((t) => {
                  const hit = t.id
                    ? allTags.find((row) => row.id === t.id)
                    : undefined
                  return {
                    id: t.id ?? hit?.id,
                    name: t.name,
                    color_index: hit?.color_index ?? 0,
                  }
                })
                const preview = {
                  ...buildLocalPreviewNote(
                    tempId,
                    saveBody,
                    selectedSource,
                    previewTags,
                    allTags,
                    false,
                  ),
                  photos: photosFromDrafts(tempId, photos),
                }
                void onSaved(preview, { pending: true })
                if (listPin && listPinned) {
                  onToggleListPin?.(preview, true)
                }
                onClose()
                void (async () => {
                  try {
                    const note = await createNoteWithTags(
                      saveBody,
                      saveTags.map((t) => t.name),
                      userId,
                      [...allTags],
                      saveSource,
                      [...allSources],
                      {
                        sourceId: selectedSource?.id ?? null,
                        tags: saveTags,
                      },
                      false,
                    )
                    const savedPhotos = await saveNotePhotos(userId, note.id, photos)
                    await onSaved({ ...note, photos: savedPhotos }, { replacingId: tempId })
                  } catch (e) {
                    console.error('[태그노트] AddNoteModal 저장 실패', {
                      tempId,
                      bodyLength: saveBody.length,
                      sourceLength: saveSource.length,
                      tagCount: saveTags.length,
                    }, e)
                    await onSaveFailed?.(tempId)
                    onSaveError?.(
                      e instanceof Error
                        ? e.message
                        : '저장에 실패했습니다.',
                    )
                  } finally {
                    savingRef.current = false
                  }
                })()
              }}
          >
            저장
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
    </>
  )
}
