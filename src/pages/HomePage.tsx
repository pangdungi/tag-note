import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOpenOnTap } from '../hooks/useOpenOnTap'
import { TagComposer, type SelectedTag } from '../components/TagComposer'
import { SourceComposer, type SelectedSource } from '../components/SourceComposer'
import { AddParentTagModal } from '../components/AddParentTagModal'
import { AddBookModal } from '../components/AddBookModal'
import { AlertModal } from '../components/AlertModal'
import { SourceSpineCard } from '../components/SourceSpineCard'
import { SourceCoverPreview } from '../components/SourceCoverPreview'
import { EditParentTagModal } from '../components/EditParentTagModal'
import { EditTagModal } from '../components/EditTagModal'
import { EditSourceModal } from '../components/EditSourceModal'
import type { HomeBrowseNavId } from '../components/HomeBrowseNav'
import { PinnedNotesBoard } from '../components/PinnedNotesBoard'
import { HomeFolderFileView } from '../components/HomeFolderFileView'
import {
  FolderMemosView,
  type KkamjiPageNav,
} from '../components/FolderMemosView'
import {
  FolderScrollWithTagJump,
  jumpTagsAttr,
} from '../components/MemoTagJumpBar'
import { HomeTagSpiralRail } from '../components/HomeTagSpiralRail'
import { HomeSearchResultsRail } from '../components/HomeSearchResultsRail'
import { EditNoteModal } from '../components/EditNoteModal'
import { NoteViewModal } from '../components/NoteViewModal'
import { AppSplashScreen } from '../components/AppSplashScreen'
import { AddNoteModal } from '../components/AddNoteModal'
import { ListPinIcon } from '../components/ListPinIcon'
import { MemoBodyWithPhotos } from '../components/MemoBodyWithPhotos'
import {
  saveNotePhotos,
  type NotePhotoDraft,
} from '../lib/notePhotosApi'
import { TagNotesPullStatus } from '../components/TagNotesPullStatus'
import { useAuth } from '../contexts/useAuth'
import {
  createNoteWithTags,
  createParentTag,
  isGuideFolderSeeded,
  markGuideFolderSeeded,
  fetchNoteWithTagsById,
  fetchNotesWithTagsByIds,
  fetchNoteServerRevisions,
  noteMatchesServerRevision,
  fetchNoteBodiesByIds,
  noteIsPinned,
  fetchNoteContextPinnedIds,
  setNoteContextPinned,
  type NoteContextPinKind,
  fetchNotesPage,
  fetchNotesForMainSearch,
  fetchNotesForDateKey,
  fetchSources,
  fetchBookshelves,
  fetchFolderBookshelves,
  updateSource,
  type BookshelfRow,
  fetchSourceDistinctTagCounts,
  fetchTagMemoCounts,
  fetchParentTreeMemoCounts,
  fetchUntaggedMemoCount,
  fetchNotesPageForSource,
  pullAllNotesForSourceIds,
  migrateLegacySourceSpines,
  persistSourceSpineColors,
  fetchTags,
  fetchTagsByIds,
  collectNoteTagIds,
  fetchTagParentLinks,
  fetchFolderSourceLinks,
  fetchNotesPageForFolder,
  pullAllNotesForFolder,
  sourceIdsForFolder,
  filterSourcesByQuery,
  filterTagsByMainSearch,
  mapNotesWithRenamedTag,
  mapNotesWithBulkAddedTag,
  mergeSourcesFromNoteIntoAllSources,
  mergeSourceRows,
  mergeTagsFromNoteIntoAllTags,
  buildTagCatalogMap,
  resolveNoteTagChips,
  refreshTagChipsFromCatalog,
  buildSourceCatalogMap,
  resolveNoteSourceTitle,
  mergeNotesById,
  mapNotesWithClearedSource,
  mapNotesWithMovedSource,
  mapNotesWithRenamedSource,
  noteBodyMatchesMainSearch,
  noteHasNoSource,
  noteSourceLabel,
  supabaseErrorMessage,
  tagMainSearchScore,
  type PromoteTagToParentResult,
  type NoteWithTags,
  type SourceRow,
  type FolderSourceLink,
  type TagParentLink,
  type TagRow,
} from '../lib/notesApi'
import {
  displayTagName,
  formatHashtagLabel,
  DEFAULT_FOLDER_NAME,
  GUIDE_FOLDER_NAME,
  findDefaultFolder,
  findGuideFolder,
  getParentTags,
  getTagsForTagViewRail,
  isBooksRailParentTag,
  isTagChildOfParent,
  normalizeTagInput,
  tagHasChildren,
  noteHasNoTagViewTags,
  TAG_VIEW_NONE_ID,
  resolveAddNoteParentTagId,
  resolveAddNoteComposeState,
  resolveSelectedTagFilterIds,
  resolveTagFilterIds,
  filterNotesForAllTagIds,
  filterNotesForAnyTagIds,
  firstRailItemIdForIndexKey,
  type TagRailIndexKey,
} from '../lib/tagUtils'
import {
  compareNotesOldestFirst,
  groupNotesByDate,
  noteDateKey,
  parseSearchDateKey,
  sortNotesOldestFirst,
} from '../lib/noteDateUtils'
import {
  bookStandingHeightMm,
  createSourceViewNoneRow,
  displaySourceTitle,
  groupFoldersByBookshelf,
  groupSourcesByBookshelf,
  groupSourcesByCategory,
  isLifeBookShelfKey,
  isSourceViewNoneId,
  sortSourcesForAllLinksView,
  SOURCE_CATEGORY_UNCategorized,
  SOURCE_SHELF_NONE,
  SOURCE_SHELF_NONE_KEY,
  sourceTitleKey,
  type LinksViewMode,
} from '../lib/sourceUtils'
import { fetchBookPhysicalSize } from '../lib/bookSearchApi'
import {
  hydrateSourceBookColors,
  sourceNeedsCoverColor,
} from '../lib/sourceBookColor'
import { ModalSegmentTabs } from '../components/ModalSegmentTabs'
import { HomeBrowseRailIndex } from '../components/HomeBrowseRailIndex'
import { HomeDateViewRail } from '../components/HomeDateViewRail'
import { useParentRailHorizontalTouch } from '../hooks/useParentRailHorizontalTouch'
import { MemoNoteEditor } from '../components/MemoNoteEditor'
import {
  readHomeSnapshotCache,
  writeHomeSnapshotCache,
} from '../lib/homeSnapshotCache'
import { useLoadingUiMountLog } from '../lib/loadingUiMountLog'
import {
  clipboardHtmlToPlainMemoText,
  parseNotePasteWithTrailingUrl,
} from '../lib/pasteNoteFormat'
import { isSupabaseConfigured } from '../lib/supabase'
import { isAppAdminUser } from '../lib/adminAccess'
import { AccountModal } from '../components/AccountModal'
import tagIconUrl from '../assets/tag-icon.png'
import searchGlassIconUrl from '../assets/search-glass-icon.png'
import bookAddIconUrl from '../assets/book-add-icon.svg'
import noteAddIconUrl from '../assets/note-add-icon.png'
import homeMenuIconUrl from '../assets/home-menu-icon.png'
import folderDockIconUrl from '../assets/home-hub-icon-folder.png'
import tagViewDockIconUrl from '../assets/tag-view-dock-icon.png'
import backIconUrl from '../assets/back-icon.png'
import memoViewScrollIconUrl from '../assets/memo-view-scroll.svg'
import memoViewKkamjiIconUrl from '../assets/memo-view-kkamji.svg'
import kkamjiCaretLeftUrl from '../assets/kkamji-caret-left.png'
import kkamjiCaretRightUrl from '../assets/kkamji-caret-right.png'

import userCircleIconUrl from '../assets/user-circle-icon.png'

const LINKS_VIEW_TABS = [
  { id: 'all', label: '전체' },
  { id: 'category', label: '분류' },
  { id: 'shelf', label: '개인' },
] as const

type BooksMemoViewMode = 'page' | 'scroll'

type AddNotePasteSeed = {
  body: string
  sourceTitle: string | null
}

function isPasteHotkey(e: KeyboardEvent): boolean {
  if (e.repeat || e.altKey || e.isComposing) return false
  if (!(e.metaKey || e.ctrlKey)) return false
  if (e.code === 'KeyV') return true
  const key = e.key.toLowerCase()
  return key === 'v' || key === 'ㅠ'
}

/** 입력·편집 중인 칸이면 Cmd/Ctrl+V를 메모 추가로 가로채지 않음 */
function isTypingPasteTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Node)) return false
  const el = target instanceof Element ? target : target.parentElement
  if (!el) return false
  if (el.closest('[data-paste-catcher]')) return false
  const field = el.closest(
    'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
  )
  if (!field) return false
  if (field instanceof HTMLInputElement) {
    const type = field.type
    if (
      type === 'button' ||
      type === 'submit' ||
      type === 'checkbox' ||
      type === 'radio' ||
      type === 'file' ||
      type === 'hidden'
    ) {
      return false
    }
  }
  return true
}

function noteTextFromClipboard(raw: string): AddNotePasteSeed | null {
  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  if (!text) return null
  const parsed = parseNotePasteWithTrailingUrl(text)
  const body = (parsed?.body ?? text).trim()
  if (!body) return null
  return { body, sourceTitle: parsed?.source ?? null }
}

/** 태그 상세(← 태그 목록) 진입 직전 화면 — 뒤로가기 복원용 */
type TagDetailReturnSnapshot = {
  homeBrowseNav: HomeBrowseNavId
  booksRailExpandedParentId: string | null
  selectedTagId: string | null
  tagFilterNav: HomeBrowseNavId
}

function formatNoteWhen(iso: string) {
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function resolveSourceSheetLayout(
  note: NoteWithTags,
): 'parent-sheet' | 'parent-sheet-memo-only' {
  const hasTag = note.note_tags.some(
    (nt) => nt.tags?.id ?? nt.tag_id,
  )
  return hasTag ? 'parent-sheet' : 'parent-sheet-memo-only'
}

function resolveFolderSheetLayout(
  note: NoteWithTags,
  folderTagId: string,
): 'parent-sheet' | 'parent-sheet-memo-only' {
  const visibleCount = note.note_tags.filter((nt) => {
    const id = nt.tags?.id ?? nt.tag_id
    if (!id) return false
    if (id === folderTagId) return false
    return true
  }).length
  return visibleCount > 0 ? 'parent-sheet' : 'parent-sheet-memo-only'
}

function resolveParentSheetLayout(
  note: NoteWithTags,
  hideParentTagId?: string,
  hideContextTagId?: string,
): 'parent-sheet' | 'parent-sheet-memo-only' {
  const tagIds = note.note_tags
    .map((nt) => nt.tags?.id ?? nt.tag_id)
    .filter((id): id is string => Boolean(id))
  const hidden = new Set<string>()
  if (hideParentTagId) hidden.add(hideParentTagId)
  if (hideContextTagId) hidden.add(hideContextTagId)
  const visibleTagIds = tagIds.filter((id) => !hidden.has(id))
  // 멀티태그이고, 맥락(상위·선택 태그) 밖에 표시할 태그가 있을 때만 1열
  if (tagIds.length <= 1 || visibleTagIds.length === 0) {
    return 'parent-sheet-memo-only'
  }
  return 'parent-sheet'
}

function NoteBoardCard({
  note,
  tagCatalog,
  sourceCatalog,
  onView,
  onSourceFilter,
  onTagFilter,
  contextPinned = false,
  excludeTagId,
  hideTagIds,
  sourceLink = true,
  layout = 'default',
  hideSourceInMeta = false,
  hideDateInMeta = false,
}: {
  note: NoteWithTags
  tagCatalog: Map<string, TagRow>
  sourceCatalog: Map<string, SourceRow>
  onView: (note: NoteWithTags, contextTagId?: string | null) => void
  onSourceFilter?: (sourceId: string) => void
  onTagFilter?: (tagId: string) => void
  /** 이 폴더·출처 목록에서의 고정. 허브 고정 보드(is_pinned)와 별개 */
  contextPinned?: boolean
  /** 클릭한 태그 화면 — 해당 태그 pill 숨김, 다른 태그만 표시 */
  excludeTagId?: string | null
  /** 추가로 숨길 태그 pill (책 뷰 상위 spine 등) */
  hideTagIds?: string[]
  /** false면 출처를 링크 없이 표시 (태그 뷰) */
  sourceLink?: boolean
  /** 상위태그(책) 뷰 — 태그|메모 2열 시트 */
  layout?: 'default' | 'parent-sheet' | 'parent-sheet-memo-only'
  /** 출처 그룹 헤더에 표시할 때 카드 하단 출처 숨김 */
  hideSourceInMeta?: boolean
  /** 상위태그 시트 — 날짜는 보기 모달에서만 */
  hideDateInMeta?: boolean
}) {
  const sorted = [...resolveNoteTagChips(note, tagCatalog)].sort((a, b) =>
    a.name.localeCompare(b.name, 'ko'),
  )
  const hidden = new Set(
    hideTagIds?.filter(Boolean) ?? [],
  )
  if (excludeTagId) hidden.add(excludeTagId)
  const isTagHidden = (tg: { id: string; name: string }) => hidden.has(tg.id)
  const visibleTags = sorted.filter((tg) => !isTagHidden(tg))

  const src = resolveNoteSourceTitle(note, sourceCatalog)
  const srcId = note.source_id ?? note.sources?.id ?? null
  const body = note.body?.trim() ?? ''
  const openNote = useOpenOnTap(() => {
    if (body) onView(note, excludeTagId ?? null)
  })
  const pinnedClass = contextPinned ? ' note-board-card--pinned' : ''
  const pinMark = contextPinned ? (
    <span className="note-board-pin-mark" aria-label="이 목록에 고정됨">
      <ListPinIcon className="note-board-pin-icon" />
    </span>
  ) : null

  const sheetArticleProps = body ? { tabIndex: 0 } : {}

  const showSheetSourceInMeta = !hideSourceInMeta
  const showSheetDateInMeta = !hideDateInMeta

  const sheetInlineSource = showSheetSourceInMeta
    ? src
      ? sourceLink && srcId && onSourceFilter
        ? (
            <button
              type="button"
              className="note-board-sheet-memo-source note-board-sheet-memo-source--link"
              onClick={(e) => {
                e.stopPropagation()
                onSourceFilter(srcId)
              }}
            >
              &lt;{displaySourceTitle(src)}&gt;
            </button>
          )
        : (
            <span className="note-board-sheet-memo-source">
              &lt;{displaySourceTitle(src)}&gt;
            </span>
          )
      : (
          <span className="note-board-sheet-memo-source note-board-sheet-memo-source--muted">
            &lt;출처 없음&gt;
          </span>
        )
    : null

  const sheetMemoContent = (
    <div
      className={`note-board-sheet-memo${
        !body && !src ? ' note-board-sheet-memo--empty' : ''
      }${contextPinned ? ' note-board-sheet-memo--pinned' : ''}`}
    >
      {pinMark}
      {body || note.photos?.length ? (
        <MemoBodyWithPhotos as="span" body={body} photos={note.photos} emptyLabel="내용 없음" />
      ) : !sheetInlineSource ? (
        <span>내용 없음</span>
      ) : null}
      {sheetInlineSource}
      {showSheetDateInMeta ? (
        <time
          className="note-board-sheet-memo-date"
          dateTime={note.created_at}
        >
          {formatNoteWhen(note.created_at)}
        </time>
      ) : null}
    </div>
  )

  if (layout === 'parent-sheet-memo-only') {
    return (
      <article
        className={`note-board-card note-board-card--parent-sheet note-board-card--parent-sheet-memo-only${
          body ? ' note-board-card--viewable' : ''
        }${pinnedClass}`}
        {...openNote}
        onKeyDown={(e) => {
          if (!body) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onView(note, excludeTagId ?? null)
          }
        }}
        {...sheetArticleProps}
      >
        <table className="note-board-sheet-table note-board-sheet-table--memo-only">
          <tbody>
            <tr className="note-board-sheet-body-row">
              <td className="note-board-sheet-memo-cell note-board-sheet-memo-cell--solo">
                {sheetMemoContent}
              </td>
            </tr>
          </tbody>
        </table>
      </article>
    )
  }

  if (layout === 'parent-sheet') {
    const sheetTags = visibleTags

    return (
      <article
        className={`note-board-card note-board-card--parent-sheet${
          body ? ' note-board-card--viewable' : ''
        }${pinnedClass}`}
        {...openNote}
        onKeyDown={(e) => {
          if (!body) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onView(note, excludeTagId ?? null)
          }
        }}
        {...(body ? { tabIndex: 0 } : {})}
      >
        <table className="note-board-sheet-table">
          <tbody>
            <tr className="note-board-sheet-body-row">
              <td className="note-board-sheet-tags-cell" valign="top">
                {sheetTags.length > 0 ? (
                  <NoteBoardSheetTagLine
                    tags={sheetTags}
                    onTagFilter={onTagFilter}
                  />
                ) : (
                  <span className="note-board-sheet-tag note-board-sheet-tag--empty">
                    태그 없음
                  </span>
                )}
              </td>
              <td className="note-board-sheet-memo-cell" valign="top">
                {sheetMemoContent}
              </td>
            </tr>
          </tbody>
        </table>
      </article>
    )
  }

  return (
    <article
      className={`note-board-card${body ? ' note-board-card--viewable' : ''}${pinnedClass}`}
      {...openNote}
      onKeyDown={(e) => {
        if (!body) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onView(note, excludeTagId ?? null)
        }
      }}
      {...(body ? { tabIndex: 0 } : {})}
    >
      {pinMark}
      {visibleTags.length > 0 ? (
        <div className="note-board-card-head">
          <div className="note-board-card-tags">
            {visibleTags.map((tg) =>
              onTagFilter ? (
                <button
                  key={tg.id}
                  type="button"
                  className="note-board-tag-pill note-board-tag-pill--link"
                  onClick={(e) => {
                    e.stopPropagation()
                    onTagFilter(tg.id)
                  }}
                >
                  {displayTagName(tg.name)}
                </button>
              ) : (
                <span key={tg.id} className="note-board-tag-pill">
                  {displayTagName(tg.name)}
                </span>
              ),
            )}
          </div>
        </div>
      ) : null}
      <div
        className={`note-board-card-preview${
          !body && !note.photos?.length ? ' note-board-card-preview--empty' : ''
        }`}
      >
        <MemoBodyWithPhotos as="span" body={body} photos={note.photos} emptyLabel="내용 없음" />
      </div>
      <div className="note-board-card-meta">
        {src ? (
          sourceLink && srcId && onSourceFilter ? (
            <button
              type="button"
              className="note-board-card-source note-board-card-source--link"
              onClick={(e) => {
                e.stopPropagation()
                onSourceFilter(srcId)
              }}
            >
              {src}
            </button>
          ) : (
            <span className="note-board-card-source">{src}</span>
          )
        ) : null}
        <time className="note-board-card-time" dateTime={note.created_at}>
          {formatNoteWhen(note.created_at)}
        </time>
      </div>
    </article>
  )
}

type SheetTagChip = { id: string; name: string; color_index: number }

function getVisibleSheetTags(
  note: NoteWithTags,
  tagCatalog: Map<string, TagRow>,
  hideTagIds?: string[],
): SheetTagChip[] {
  const hidden = new Set(hideTagIds?.filter(Boolean) ?? [])
  return resolveNoteTagChips(note, tagCatalog)
    .filter((tg) => !hidden.has(tg.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

function sheetTagSetKey(tags: SheetTagChip[]): string {
  if (tags.length === 0) return '__memo_only__'
  return [...new Set(tags.map((t) => t.id))].sort().join('\0')
}

function noteSheetSourceKey(note: NoteWithTags): string {
  return note.source_id ?? note.sources?.id ?? '__no_source__'
}

/** 같은 출처·같은 폴더 안에서, 보이는 태그 id 집합이 완전히 같을 때만 묶음 */
function groupNotesByVisibleSheetTags(
  notes: NoteWithTags[],
  tagCatalog: Map<string, TagRow>,
  hideTagIds?: string[],
  splitBySource = false,
): Array<{ key: string; tags: SheetTagChip[]; notes: NoteWithTags[] }> {
  const map = new Map<
    string,
    { tags: SheetTagChip[]; notes: NoteWithTags[] }
  >()
  const groupOrder: string[] = []

  for (const note of sortNotesOldestFirst(notes)) {
    const tags = getVisibleSheetTags(
      note,
      tagCatalog,
      hideTagIds,
    )
    const tagKey = sheetTagSetKey(tags)
    const key = splitBySource
      ? `${noteSheetSourceKey(note)}\0${tagKey}`
      : tagKey
    const bucket = map.get(key)
    if (bucket) {
      bucket.notes.push(note)
    } else {
      map.set(key, { tags, notes: [note] })
      groupOrder.push(key)
    }
  }

  return groupOrder.map((key) => {
    const group = map.get(key)!
    group.notes.sort(compareNotesOldestFirst)
    const tags = refreshTagChipsFromCatalog(group.tags, tagCatalog)
    const tagKey =
      tags.length > 0
        ? sheetTagSetKey(tags)
        : `__memo_only__:${group.notes[0]?.id ?? 'empty'}`
    return {
      ...group,
      tags,
      key: splitBySource
        ? `${noteSheetSourceKey(group.notes[0]!)}\0${tagKey}`
        : tagKey,
    }
  })
}

function NoteBoardSheetTagLine({
  tags,
  onTagFilter,
}: {
  tags: SheetTagChip[]
  onTagFilter?: (tagId: string) => void
}) {
  if (tags.length === 0) {
    return (
      <span className="note-board-sheet-tag note-board-sheet-tag--empty">
        태그 없음
      </span>
    )
  }
  return (
    <ul className="note-board-sheet-tag-list">
      {tags.map((tg) => {
        const label = displayTagName(tg.name)
        if (!label) return null
        return (
        <li key={tg.id} className="note-board-sheet-tag-item">
          {onTagFilter ? (
            <button
              type="button"
              className="note-board-sheet-tag note-board-sheet-tag--link"
              title={label}
              onClick={(e) => {
                e.stopPropagation()
                onTagFilter(tg.id)
              }}
            >
              {label}
            </button>
          ) : (
            <span className="note-board-sheet-tag" title={label}>
              {label}
            </span>
          )}
        </li>
        )
      })}
    </ul>
  )
}

function NoteBoardSheetMemoCell({
  note,
  sourceCatalog,
  onView,
  onSourceFilter,
  contextPinned = false,
  hideSourceInMeta,
  hideDateInMeta,
  sourceLink,
}: {
  note: NoteWithTags
  sourceCatalog: Map<string, SourceRow>
  onView: (note: NoteWithTags) => void
  onSourceFilter?: (sourceId: string) => void
  contextPinned?: boolean
  hideSourceInMeta: boolean
  hideDateInMeta: boolean
  sourceLink: boolean
}) {
  const body = note.body?.trim() ?? ''
  const src = resolveNoteSourceTitle(note, sourceCatalog)
  const srcId = note.source_id ?? note.sources?.id ?? null
  const openNote = useOpenOnTap(() => {
    if (body) onView(note)
  })
  const sheetInlineSource =
    !hideSourceInMeta && src ? (
      sourceLink && srcId && onSourceFilter ? (
        <button
          type="button"
          className="note-board-sheet-memo-source note-board-sheet-memo-source--link"
          onClick={(e) => {
            e.stopPropagation()
            onSourceFilter(srcId)
          }}
        >
          &lt;{displaySourceTitle(src)}&gt;
        </button>
      ) : (
        <span className="note-board-sheet-memo-source">
          &lt;{displaySourceTitle(src)}&gt;
        </span>
      )
    ) : !hideSourceInMeta ? (
      <span className="note-board-sheet-memo-source note-board-sheet-memo-source--muted">
        &lt;출처 없음&gt;
      </span>
    ) : null

  return (
    <div
      className={`note-board-sheet-memo${
        !body && !src ? ' note-board-sheet-memo--empty' : ''
      }${contextPinned ? ' note-board-sheet-memo--pinned' : ''}`}
      tabIndex={body ? 0 : undefined}
      {...openNote}
      onKeyDown={(e) => {
        if (!body) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onView(note)
        }
      }}
    >
      {contextPinned ? (
        <span className="note-board-pin-mark" aria-label="이 목록에 고정됨">
          <ListPinIcon className="note-board-pin-icon" />
        </span>
      ) : null}
      {body || note.photos?.length ? (
        <MemoBodyWithPhotos as="span" body={body} photos={note.photos} emptyLabel="내용 없음" />
      ) : !sheetInlineSource ? (
        <span>내용 없음</span>
      ) : null}
      {sheetInlineSource}
      {!hideDateInMeta ? (
        <time
          className="note-board-sheet-memo-date"
          dateTime={note.created_at}
        >
          {formatNoteWhen(note.created_at)}
        </time>
      ) : null}
    </div>
  )
}

function NoteBoardSheetGroup({
  group,
  sourceCatalog,
  onView,
  onTagFilter,
  onSourceFilter,
  hideSourceInMeta,
  hideDateInMeta,
}: {
  group: { key: string; tags: SheetTagChip[]; notes: NoteWithTags[] }
  tagCatalog: Map<string, TagRow>
  hideTagIds?: string[]
  sourceCatalog: Map<string, SourceRow>
  onView: (note: NoteWithTags) => void
  onTagFilter?: (tagId: string) => void
  onSourceFilter?: (sourceId: string) => void
  hideSourceInMeta: boolean
  hideDateInMeta: boolean
}) {
  const { tags, notes } = group
  const hasTags = tags.length > 0

  if (!hasTags) {
    return (
      <li data-jump-tags={jumpTagsAttr(tags.map((tg) => tg.id))}>
        <article className="note-board-card note-board-card--parent-sheet note-board-card--parent-sheet-memo-only note-board-card--parent-sheet-group">
          <table className="note-board-sheet-table note-board-sheet-table--memo-only">
            <tbody>
              {notes.map((note) => (
                <tr key={note.id} className="note-board-sheet-body-row">
                  <td className="note-board-sheet-memo-cell note-board-sheet-memo-cell--solo">
                    <NoteBoardSheetMemoCell
                      note={note}
                      sourceCatalog={sourceCatalog}
                      onView={onView}
                      onSourceFilter={onSourceFilter}
                      hideSourceInMeta={hideSourceInMeta}
                      hideDateInMeta={hideDateInMeta}
                      sourceLink={false}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </li>
    )
  }

  return (
    <li data-jump-tags={jumpTagsAttr(tags.map((tg) => tg.id))}>
      <article className="note-board-card note-board-card--parent-sheet note-board-card--parent-sheet-group">
        <table className="note-board-sheet-table">
          <tbody>
            {notes.map((note, index) => (
                <tr key={note.id} className="note-board-sheet-body-row">
                  {index === 0 ? (
                    <td
                      className="note-board-sheet-tags-cell"
                      valign="top"
                      rowSpan={notes.length}
                    >
                      <NoteBoardSheetTagLine
                        tags={tags}
                        onTagFilter={onTagFilter}
                      />
                    </td>
                  ) : null}
                  <td className="note-board-sheet-memo-cell" valign="top">
                    <NoteBoardSheetMemoCell
                      note={note}
                      sourceCatalog={sourceCatalog}
                      onView={onView}
                      onSourceFilter={onSourceFilter}
                      hideSourceInMeta={hideSourceInMeta}
                      hideDateInMeta={hideDateInMeta}
                      sourceLink={false}
                    />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </article>
    </li>
  )
}

type InlineRailNotesPanelProps = {
  tagLabel: string
  tagId: string
  tagCatalog: Map<string, TagRow>
  sourceCatalog: Map<string, SourceRow>
  notes: NoteWithTags[]
  loading: boolean
  onView: (note: NoteWithTags, contextTagId?: string | null) => void
  onTagFilter?: (tagId: string, contextParentId?: string) => void
  hideTagIds?: string[]
  /** 상위태그(책) 뷰 2열 시트 카드 */
  sheetLayout?: boolean
  /** 상위 spine 태그는 1열에서 숨김 — 다른 태그가 있으면 1열 표시 */
  sheetHideParentTagId?: string
  /** 시트에서 태그 클릭 시 상위 컨텍스트(펼친 상위태그 id) */
  sheetParentTagId?: string
  /** 출처 뷰 — 노트별 태그|메모 2열, 출처 열은 북스파인 */
  sheetSourceMode?: boolean
  /** 폴더(상위태그) 뷰 — 폴더 태그만 시트 태그 열에서 숨김 */
  sheetFolderMode?: boolean
  /** 폴더 태그 이름 — id 불일치(구 하위태그) 시에도 숨김 */
  sheetFolderTagName?: string
  emptyHint?: string
  pinnedNoteIds?: ReadonlySet<string>
}

function InlineRailNotesPanel({
  tagLabel,
  tagId,
  tagCatalog,
  sourceCatalog,
  notes,
  loading,
  onView,
  onTagFilter,
  hideTagIds,
  sheetLayout = false,
  sheetHideParentTagId,
  sheetParentTagId,
  sheetSourceMode = false,
  sheetFolderMode = false,
  sheetFolderTagName,
  emptyHint,
  pinnedNoteIds,
}: InlineRailNotesPanelProps) {
  const sheetHiddenTagIds = useMemo(() => {
    if (sheetSourceMode) return hideTagIds
    const ids = [...(hideTagIds ?? [])]
    if (sheetHideParentTagId) ids.push(sheetHideParentTagId)
    if (
      sheetLayout &&
      !sheetFolderMode &&
      tagId &&
      tagId !== TAG_VIEW_NONE_ID
    ) {
      ids.push(tagId)
    }
    return ids.length > 0 ? ids : hideTagIds
  }, [
    hideTagIds,
    sheetHideParentTagId,
    sheetLayout,
    sheetFolderMode,
    sheetSourceMode,
    tagId,
  ])

  const sheetContextTagId =
    sheetLayout &&
    !sheetSourceMode &&
    !sheetFolderMode &&
    tagId &&
    tagId !== TAG_VIEW_NONE_ID
      ? tagId
      : undefined

  const sheetGroupByTag = sheetFolderMode || sheetSourceMode

  const { pinnedNotes, restNotes } = useMemo(() => {
    const pinned: NoteWithTags[] = []
    const rest: NoteWithTags[] = []
    for (const note of sortNotesOldestFirst(notes)) {
      if (pinnedNoteIds?.has(note.id)) pinned.push(note)
      else rest.push(note)
    }
    return { pinnedNotes: pinned, restNotes: rest }
  }, [notes, pinnedNoteIds])

  const sheetGroups = useMemo(() => {
    if (!sheetGroupByTag) return null
    return groupNotesByVisibleSheetTags(
      restNotes,
      tagCatalog,
      sheetHiddenTagIds,
    )
  }, [
    sheetGroupByTag,
    restNotes,
    tagCatalog,
    sheetHiddenTagIds,
    sheetFolderMode,
    sheetFolderTagName,
    tagLabel,
  ])

  const sheetOnTagFilter =
    sheetLayout && onTagFilter && !sheetSourceMode
      ? (clickedTagId: string) =>
          onTagFilter(
            clickedTagId,
            sheetParentTagId ?? sheetHideParentTagId,
          )
      : onTagFilter

  const noteCard = (note: NoteWithTags) => (
    <NoteBoardCard
      note={note}
      tagCatalog={tagCatalog}
      sourceCatalog={sourceCatalog}
      excludeTagId={sheetLayout ? null : tagId}
      hideTagIds={sheetHiddenTagIds}
      onView={onView}
      contextPinned={Boolean(pinnedNoteIds?.has(note.id))}
      onTagFilter={
        sheetLayout && onTagFilter && !sheetSourceMode
          ? (clickedTagId) =>
              onTagFilter(
                clickedTagId,
                sheetParentTagId ?? sheetHideParentTagId,
              )
          : onTagFilter
      }
      sourceLink={false}
      hideSourceInMeta={sheetSourceMode}
      hideDateInMeta={sheetLayout}
      layout={
        sheetLayout
          ? pinnedNoteIds?.has(note.id)
            ? 'parent-sheet'
            : sheetSourceMode
              ? resolveSourceSheetLayout(note)
              : sheetFolderMode && sheetHideParentTagId
                ? resolveFolderSheetLayout(
                    note,
                    sheetHideParentTagId,
                  )
                : resolveParentSheetLayout(
                    note,
                    sheetHideParentTagId,
                    sheetContextTagId,
                  )
          : 'default'
      }
    />
  )

  return (
    <div
      className="parent-tag-child-notes"
      aria-busy={loading}
      aria-label={`${tagLabel} 관련 메모`}
    >
      <TagNotesPullStatus
        active={loading}
        hasCachedNotes={false}
      />
      {!loading && notes.length === 0 ? (
        <p className="notes-hint parent-tag-child-notes-empty">
          {emptyHint ??
            (tagId === TAG_VIEW_NONE_ID
              ? '태그가 없는 메모가 아직 없습니다.'
              : '이 태그가 달린 메모가 아직 없습니다.')}
        </p>
      ) : !loading && notes.length > 0 ? (
        <ul className="note-board-list parent-tag-child-note-list">
          {pinnedNotes.map((note) => (
            <li
              key={note.id}
              className="note-board-list-item--pinned"
              data-jump-tags={jumpTagsAttr(
                getVisibleSheetTags(note, tagCatalog, sheetHiddenTagIds).map(
                  (tg) => tg.id,
                ),
              )}
            >
              {noteCard(note)}
            </li>
          ))}
          {sheetGroups
            ? sheetGroups.map((group) => (
                <NoteBoardSheetGroup
                  key={group.key}
                  group={group}
                  tagCatalog={tagCatalog}
                  hideTagIds={sheetHiddenTagIds}
                  sourceCatalog={sourceCatalog}
                  onView={onView}
                  onTagFilter={sheetOnTagFilter}
                  hideSourceInMeta={sheetSourceMode}
                  hideDateInMeta={sheetLayout}
                />
              ))
            : restNotes.map((note) => (
                <li
                  key={note.id}
                  data-jump-tags={jumpTagsAttr(
                    getVisibleSheetTags(
                      note,
                      tagCatalog,
                      sheetHiddenTagIds,
                    ).map((tg) => tg.id),
                  )}
                >
                  {noteCard(note)}
                </li>
              ))}
        </ul>
      ) : null}
    </div>
  )
}

type HomeQuickActionButtonsProps = {
  canUseCompose: boolean
  addNoteOpen: boolean
  showAddParentTagCompose: boolean
  showAddBookCompose: boolean
  searchActive: boolean
  user: ReturnType<typeof useAuth>['user']
  showRailSettings: boolean
  railSettingsLabel: string
  onOpenRailSettings: () => void
  onToggleSearch: () => void
  onToggleAddNote: () => void
  onAddParentTag: () => void
  onAddBook: () => void
  onOpenAccount: () => void
  mobileBrowseFab?: ReactNode
  showAccount?: boolean
  showSearch?: boolean
  hideAddButton?: boolean
  /** 폴더 목록 — 폴더 추가와 기본 폴더에 메모 추가를 같이 */
  showFolderListAdds?: boolean
}

type RailEditContext =
  | { kind: 'parent'; tag: TagRow }
  | { kind: 'tag'; tag: TagRow }
  | { kind: 'source'; source: SourceRow }

function HomeTagGridLoadingHint() {
  useLoadingUiMountLog('HomePage · section.tag-grid-section · loading===true')
  return <p className="notes-hint">불러오는 중…</p>
}

function HomeInlineSearchField({
  inputRef,
  value,
  onChange,
  placeholder = '태그·메모 검색 (이름, 본문, 출처)',
  ariaLabel = '태그·메모 검색',
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
}) {
  return (
    <div className="home-header-search-field">
      <div className="home-search-wrap home-search-wrap--header">
        <img
          src={searchGlassIconUrl}
          alt=""
          className="home-search-icon"
          width={20}
          height={20}
          decoding="async"
        />
        <input
          ref={inputRef}
          type="search"
          className="home-search-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-label={ariaLabel}
        />
      </div>
    </div>
  )
}

function HomeQuickActionButtons({
  canUseCompose,
  addNoteOpen,
  showAddParentTagCompose,
  showAddBookCompose,
  searchActive,
  user,
  showRailSettings,
  railSettingsLabel,
  onOpenRailSettings,
  onToggleSearch,
  onToggleAddNote,
  onAddParentTag,
  onAddBook,
  onOpenAccount,
  mobileBrowseFab,
  showAccount = true,
  showSearch = true,
  hideAddButton = false,
  showFolderListAdds = false,
}: HomeQuickActionButtonsProps) {
  return (
    <>
      {showRailSettings ? (
        <button
          type="button"
          className="btn btn--icon"
          aria-label={railSettingsLabel}
          title={railSettingsLabel}
          disabled={!canUseCompose}
          onClick={onOpenRailSettings}
        >
          <img
            src={tagIconUrl}
            alt=""
            className="btn--icon-img"
            width={20}
            height={20}
            decoding="async"
          />
        </button>
      ) : null}
      {showSearch ? (
      <button
        type="button"
        className="shelf-dock-btn"
        aria-label={searchActive ? '검색 닫기' : '검색 열기'}
        title={searchActive ? '검색 닫기' : '검색'}
        disabled={!canUseCompose}
        onClick={(e) => {
          onToggleSearch()
          e.currentTarget.blur()
        }}
      >
        <img
          src={searchGlassIconUrl}
          alt=""
          className="btn--icon-img"
          width={22}
          height={22}
          decoding="async"
        />
      </button>
      ) : null}
      {hideAddButton ? null : showFolderListAdds ? (
        <>
          <button
            type="button"
            className="home-add-text-btn"
            disabled={!canUseCompose}
            aria-label="폴더 추가"
            title="폴더 추가"
            onClick={onAddParentTag}
          >
            폴더 추가
          </button>
          <button
            type="button"
            className={`home-add-text-btn${
              addNoteOpen ? ' home-add-text-btn--active' : ''
            }`}
            disabled={!canUseCompose}
            aria-label="메모 추가"
            title="메모 추가"
            onClick={onToggleAddNote}
          >
            메모 추가
          </button>
        </>
      ) : showAddBookCompose ? (
      <button
        type="button"
        className="shelf-dock-btn"
        disabled={!canUseCompose}
        aria-label="책 추가"
        title="책 추가"
        onClick={onAddBook}
      >
        <img
          src={bookAddIconUrl}
          alt=""
          className="btn--icon-img"
          width={22}
          height={22}
          decoding="async"
        />
      </button>
      ) : showAddParentTagCompose ? (
      <button
        type="button"
        className="home-add-text-btn"
        disabled={!canUseCompose}
        aria-label="폴더 추가"
        title="폴더 추가"
        onClick={onAddParentTag}
      >
        폴더 추가
      </button>
      ) : (
      <button
        type="button"
        className="shelf-dock-btn"
        disabled={!canUseCompose}
        aria-label="노트 추가"
        title="노트 추가"
        onClick={onToggleAddNote}
      >
        <img
          src={noteAddIconUrl}
          alt=""
          className="btn--icon-img"
          width={22}
          height={22}
          decoding="async"
        />
      </button>
      )}
      {mobileBrowseFab}
      {showAccount ? (
        <button
          type="button"
          className="btn btn--icon"
          aria-label="내 계정"
          title="내 계정"
          disabled={!user}
          onClick={onOpenAccount}
        >
          <img
            src={userCircleIconUrl}
            alt=""
            className="btn--icon-img"
            width={20}
            height={20}
            decoding="async"
          />
        </button>
      ) : null}
    </>
  )
}

type SelectionPullCacheEntry = { hasMore: boolean; notes: NoteWithTags[] }
type SelectionPullResult = SelectionPullCacheEntry

function tagFilterIdsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const set = new Set(b)
  return a.every((id) => set.has(id))
}

function tagPullCacheKey(
  filterTagIds: string[],
  filterSourceIds: string[] = [],
): string {
  const src = [...new Set(filterSourceIds.filter(Boolean))].sort().join('+')
  const srcPart = src ? `|src:${src}` : ''
  if (
    filterTagIds.length === 1 &&
    filterTagIds[0] === TAG_VIEW_NONE_ID
  ) {
    return `tags:none:v5${srcPart}`
  }
  return `${filterTagIds.join('+')}:v5${srcPart}`
}

function filterIdsFromTagPullCacheKey(key: string): string[] | null {
  const tagPart = key.split('|src:')[0] ?? key
  if (tagPart === 'tags:none:v5') return [TAG_VIEW_NONE_ID]
  if (!tagPart.endsWith(':v5')) return null
  const ids = tagPart.slice(0, -3).split('+').filter(Boolean)
  return ids.length > 0 ? ids : null
}

function sourceIdsFromTagPullCacheKey(key: string): string[] {
  const src = key.split('|src:')[1]
  return src ? src.split('+').filter(Boolean) : []
}

function resolveFolderSourceFilterIds(
  selectedTagId: string | null,
  booksRailExpandedParentId: string | null,
  links: FolderSourceLink[],
): string[] {
  if (!booksRailExpandedParentId) return []
  if (selectedTagId && selectedTagId !== booksRailExpandedParentId) return []
  return sourceIdsForFolder(booksRailExpandedParentId, links)
}

function noteMatchesFolderSourceIds(
  note: NoteWithTags,
  sourceIds: string[],
  sources: SourceRow[] = [],
): boolean {
  if (sourceIds.length === 0) return false
  const sid = note.source_id ?? note.sources?.id
  if (sid && sourceIds.includes(sid)) return true
  if (sid) return false
  const label = sourceTitleKey(noteSourceLabel(note))
  if (!label) return false
  return sourceIds.some((id) => {
    const src = sources.find((s) => s.id === id)
    return src ? sourceTitleKey(src.title) === label : false
  })
}

function readLocalNotesForFolderFilter(
  filterTagIds: string[],
  filterSourceIds: string[],
  prev: NoteWithTags[],
  sources: SourceRow[] = [],
): NoteWithTags[] {
  const byTag = readLocalNotesForTagFilter(filterTagIds, prev)
  if (filterSourceIds.length === 0) return byTag
  const bySrc = prev.filter((n) =>
    noteMatchesFolderSourceIds(n, filterSourceIds, sources),
  )
  return mergeNotesById(byTag, bySrc)
}

function readLocalNotesForTagFilter(
  filterTagIds: string[],
  prev: NoteWithTags[],
): NoteWithTags[] {
  if (
    filterTagIds.length === 1 &&
    filterTagIds[0] === TAG_VIEW_NONE_ID
  ) {
    return filterLocalNotesForTagViewNone(prev)
  }
  if (filterTagIds.length === 1) {
    return filterNotesForAllTagIds(prev, filterTagIds)
  }
  return filterNotesForAnyTagIds(prev, filterTagIds)
}

function isSelectedTagShownInBrowseRail(
  nav: HomeBrowseNavId,
  tagId: string | null,
  tagsForRail: TagRow[],
  parentTagsForRail: TagRow[] = [],
): boolean {
  if (!tagId) return false
  if (nav === 'tags') {
    return (
      tagId === TAG_VIEW_NONE_ID || tagsForRail.some((t) => t.id === tagId)
    )
  }
  if (nav === 'books') {
    return parentTagsForRail.some((t) => t.id === tagId)
  }
  if (nav === 'links') return true
  return false
}

function filterLocalNotesForTagViewNone(
  prev: NoteWithTags[],
): NoteWithTags[] {
  return prev
    .filter((n) => noteHasNoTagViewTags(n))
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )
}

function filterLocalNotesForSourcePull(
  prev: NoteWithTags[],
  sourceId: string,
  sourceTitle: string | undefined,
): NoteWithTags[] {
  return prev
    .filter((n) => {
      if (isSourceViewNoneId(sourceId)) return noteHasNoSource(n)
      const sid = n.source_id ?? n.sources?.id
      if (sid === sourceId) return true
      if (!sourceTitle || sid) return false
      return sourceTitleKey(noteSourceLabel(n)) === sourceTitleKey(sourceTitle)
    })
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )
}

export function HomePage() {
  const navigate = useNavigate()
  const { user, signOut, subscription, refreshSubscription } = useAuth()

  const refreshAccountSubscription = useCallback(() => {
    void refreshSubscription()
  }, [refreshSubscription])
  const [tagSearch, setTagSearch] = useState('')
  const [bootstrapTags, setBootstrapTags] = useState<SelectedTag[]>([])
  const [bootstrapBody, setBootstrapBody] = useState('')
  const [bootstrapPhotos, setBootstrapPhotos] = useState<NotePhotoDraft[]>([])
  const [bootstrapSource, setBootstrapSource] = useState<SelectedSource | null>(null)
  const [allTags, setAllTags] = useState<TagRow[]>([])
  const [tagParentLinks, setTagParentLinks] = useState<TagParentLink[]>([])
  const [folderSourceLinks, setFolderSourceLinks] = useState<FolderSourceLink[]>(
    [],
  )
  const [allSources, setAllSources] = useState<SourceRow[]>([])
  const [bookshelves, setBookshelves] = useState<BookshelfRow[]>([])
  const [folderBookshelves, setFolderBookshelves] = useState<BookshelfRow[]>([])
  const [notes, setNotes] = useState<NoteWithTags[]>([])
  const [tagMemoCountById, setTagMemoCountById] = useState<
    Record<string, number>
  >({})
  const [parentTreeMemoCountById, setParentTreeMemoCountById] = useState<
    Record<string, number>
  >({})
  const [sourceTagCountById, setSourceTagCountById] = useState<
    Record<string, number>
  >({})
  const [untaggedMemoCount, setUntaggedMemoCount] = useState(0)
  const tagMemoCountByIdRef = useRef(tagMemoCountById)
  const parentTreeMemoCountByIdRef = useRef(parentTreeMemoCountById)
  const sourceTagCountByIdRef = useRef(sourceTagCountById)
  const untaggedMemoCountRef = useRef(untaggedMemoCount)
  useEffect(() => {
    tagMemoCountByIdRef.current = tagMemoCountById
  }, [tagMemoCountById])
  useEffect(() => {
    parentTreeMemoCountByIdRef.current = parentTreeMemoCountById
  }, [parentTreeMemoCountById])
  useEffect(() => {
    sourceTagCountByIdRef.current = sourceTagCountById
  }, [sourceTagCountById])
  useEffect(() => {
    untaggedMemoCountRef.current = untaggedMemoCount
  }, [untaggedMemoCount])
  const [sourceNotesHasMore, setSourceNotesHasMore] = useState(false)
  const [sourceNotesLoadingMore, setSourceNotesLoadingMore] = useState(false)
  const [tagNotesHasMore, setTagNotesHasMore] = useState(false)
  const [tagNotesLoadingMore, setTagNotesLoadingMore] = useState(false)
  const [sourcePullEntry, setSourcePullEntry] = useState<{
    sourceId: string
    notes: NoteWithTags[]
  } | null>(null)
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null)
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null)
  const [previewSourceId, setPreviewSourceId] = useState<string | null>(null)
  const [previewSpineHeight, setPreviewSpineHeight] = useState(160)
  const [coverOpeningId, setCoverOpeningId] = useState<string | null>(null)
  const skipPreviewScrollCloseRef = useRef(false)
  const COVER_OPEN_MS = 560
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  /** 상위태그 모드 — 하위 태그 메모만 닫아도 펼친 상위 스파인 유지 */
  const [booksRailExpandedParentId, setBooksRailExpandedParentId] = useState<
    string | null
  >(null)
  const booksRailExpandedParentIdRef = useRef(booksRailExpandedParentId)
  useEffect(() => {
    booksRailExpandedParentIdRef.current = booksRailExpandedParentId
  }, [booksRailExpandedParentId])
  const [saveError, setSaveError] = useState<string | null>(null)
  const [bootstrapSaving, setBootstrapSaving] = useState(false)
  /** 첫 작성 카드: 저장 검증 안내 */
  const [bootstrapFieldHint, setBootstrapFieldHint] = useState<
    'tags' | 'body' | null
  >(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  /** 첫 스냅샷(캐시·서버) 준비됐으면 전체 화면 스플래시 대신 UI 유지 */
  const [homeDataReady, setHomeDataReady] = useState(false)

  const [addNoteOpen, setAddNoteOpen] = useState(false)
  const [addNotePasteSeed, setAddNotePasteSeed] =
    useState<AddNotePasteSeed | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [folderListSearchOpen, setFolderListSearchOpen] = useState(false)
  const [folderListQuery, setFolderListQuery] = useState('')
  const folderListSearchRef = useRef<HTMLInputElement>(null)
  const [homeBrowseNav, setHomeBrowseNav] = useState<HomeBrowseNavId>('links')
  const [homeHubOpen, setHomeHubOpen] = useState(false)
  const [pinnedBoardOpen, setPinnedBoardOpen] = useState(false)
  const [pinnedNotes, setPinnedNotes] = useState<NoteWithTags[]>([])
  const [pinnedNotesLoading] = useState(false)
  const [pinnedNotesError, setPinnedNotesError] = useState<string | null>(null)
  const [contextPinnedIds, setContextPinnedIds] = useState<Set<string>>(
    () => new Set(),
  )
  /** 태그 필터·pull에 쓰는 뷰 맥락 (browse nav와 다를 수 있음) */
  const [tagFilterNav, setTagFilterNav] = useState<HomeBrowseNavId>('links')
  const [linksViewMode, setLinksViewMode] = useState<LinksViewMode>('shelf')
  const [justAddedSourceId, setJustAddedSourceId] = useState<string | null>(null)
  const [booksMemoViewMode, setBooksMemoViewMode] =
    useState<BooksMemoViewMode>('scroll')
  const [kkamjiPageNav, setKkamjiPageNav] = useState<KkamjiPageNav | null>(null)
  const onKkamjiPageNavChange = useCallback((nav: KkamjiPageNav | null) => {
    setKkamjiPageNav(nav)
  }, [])
  const [measuredSpineSizeById, setMeasuredSpineSizeById] = useState<
    Record<string, { width: number; height: number }>
  >({})
  /** 검색 등에서 태그 선택 시 태그 목록 레일 숨기고 메모 목록만 */
  const [tagFilterFocusBoard, setTagFilterFocusBoard] = useState(false)
  const [booksTagFocusBoard, setBooksTagFocusBoard] = useState(false)
  const [tagViewDrillDown, setTagViewDrillDown] = useState(false)

  const [addParentTagRailOpen, setAddParentTagRailOpen] = useState(false)
  const [addBookModalOpen, setAddBookModalOpen] = useState(false)
  const [railEditingTag, setRailEditingTag] = useState<TagRow | null>(null)
  const [railEditingParentTag, setRailEditingParentTag] =
    useState<TagRow | null>(null)
  const [railEditingSource, setRailEditingSource] = useState<SourceRow | null>(
    null,
  )
  const [accountModalOpen, setAccountModalOpen] = useState(false)

  const [editingNote, setEditingNote] = useState<NoteWithTags | null>(null)
  const [viewingNote, setViewingNote] = useState<NoteWithTags | null>(null)
  const [viewingNoteContextTagId, setViewingNoteContextTagId] = useState<
    string | null
  >(null)
  const [viewNoteLoading, setViewNoteLoading] = useState(false)
  /** 방금 쓴 메모 — 폴더/태그 페이지에서 그 장으로 바로 연다 */
  const [focusMemoId, setFocusMemoId] = useState<string | null>(null)

  /** 이 계정에서 첫 데이터 패치가 끝났는지 — 이후엔 태그 칸 전체「불러오는 중」을 안 띄움 */
  const homeDataInitialLoadDoneRef = useRef(false)
  const bootstrappedUserIdRef = useRef<string | null>(null)
  const loadDataRef = useRef<
    (opts?: { showGridLoading?: boolean; background?: boolean }) => Promise<void>
  >(() => Promise.resolve())

  /** 태그 클릭 시 `syncNotes…`에 넘길 최신 `notes` (비동기 완료 시점 참고용) */
  const notesRef = useRef(notes)
  const allTagsRef = useRef(allTags)
  const tagParentLinksRef = useRef(tagParentLinks)
  const folderSourceLinksRef = useRef(folderSourceLinks)
  const ensuringDefaultFolderRef = useRef(false)
  const ensuringGuideFolderRef = useRef(false)
  const allSourcesRef = useRef(allSources)
  useEffect(() => {
    notesRef.current = notes
  }, [notes])
  useEffect(() => {
    allTagsRef.current = allTags
  }, [allTags])
  useEffect(() => {
    tagParentLinksRef.current = tagParentLinks
  }, [tagParentLinks])
  useEffect(() => {
    folderSourceLinksRef.current = folderSourceLinks
  }, [folderSourceLinks])
  useEffect(() => {
    allSourcesRef.current = allSources
  }, [allSources])

  const bookSizeFetchStartedRef = useRef(new Set<string>())
  useEffect(() => {
    if (homeBrowseNav !== 'links') return
    const missing = allSources.filter((s) => {
      if (!s.yes24_goods_no?.trim()) return false
      if (bookStandingHeightMm(s)) return false
      if (bookSizeFetchStartedRef.current.has(s.id)) return false
      return true
    })
    if (missing.length === 0) return

    let cancelled = false
    void (async () => {
      for (const s of missing) {
        if (cancelled) return
        bookSizeFetchStartedRef.current.add(s.id)
        try {
          const size = await fetchBookPhysicalSize({
            goodsNo: s.yes24_goods_no ?? '',
            isbn: s.isbn ?? '',
          })
          if (!size || cancelled) continue
          const row = await updateSource(s.id, {
            book_width_mm: size.widthMm,
            book_length_mm: size.lengthMm,
            book_height_mm: size.heightMm,
          })
          setAllSources((prev) =>
            prev.map((x) => (x.id === row.id ? { ...x, ...row } : x)),
          )
        } catch {
          /* 한 권 실패해도 나머지는 계속 */
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [homeBrowseNav, allSources])

  /** 태그 클릭 풀 — 목록+hasMore 캐시 (재클릭 시 네트워크 없음) */
  const tagPullCacheRef = useRef(new Map<string, SelectionPullCacheEntry>())
  const sourcePullCacheRef = useRef(
    new Map<string, SelectionPullCacheEntry>(),
  )
  const tagPullInFlightRef = useRef(
    new Map<string, Promise<SelectionPullResult>>(),
  )
  const sourcePullInFlightRef = useRef(
    new Map<string, Promise<SelectionPullResult>>(),
  )
  /** 삭제·저장 후 늦게 도착한 태그 pull 응답 무시 */
  const tagPullGenerationRef = useRef(0)
  const pendingCreateIdsRef = useRef(new Set<string>())
  const pendingContextPinRef = useRef(new Map<string, boolean>())
  const listPinScopeRef = useRef<{
    kind: NoteContextPinKind
    contextId: string
  } | null>(null)
  const selectedTagIdRef = useRef(selectedTagId)
  const selectedSourceIdRef = useRef(selectedSourceId)
  const homeBrowseNavRef = useRef(homeBrowseNav)
  const tagFilterNavRef = useRef(tagFilterNav)
  const tagDetailReturnRef = useRef<TagDetailReturnSnapshot | null>(null)
  useEffect(() => {
    selectedTagIdRef.current = selectedTagId
  }, [selectedTagId])
  useEffect(() => {
    selectedSourceIdRef.current = selectedSourceId
  }, [selectedSourceId])
  useEffect(() => {
    homeBrowseNavRef.current = homeBrowseNav
  }, [homeBrowseNav])
  useEffect(() => {
    if (homeBrowseNav === 'dates') setHomeBrowseNav('tags')
  }, [homeBrowseNav])
  useEffect(() => {
    tagFilterNavRef.current = tagFilterNav
  }, [tagFilterNav])

  const invalidateTagPullRequests = useCallback(() => {
    tagPullGenerationRef.current += 1
    tagPullInFlightRef.current.clear()
  }, [])

  const patchNoteInViewCaches = useCallback(
    (opts: { note?: NoteWithTags; removedId?: string }) => {
      const patchList = (
        list: NoteWithTags[],
        matches: (note: NoteWithTags) => boolean,
      ) => {
        let next = list
        if (opts.removedId) {
          next = next.filter((n) => n.id !== opts.removedId)
        }
        if (opts.note) {
          next = next.filter((n) => n.id !== opts.note!.id)
          if (matches(opts.note)) {
            next = mergeNotesById(next, [opts.note])
          }
        }
        return next
      }

      for (const [key, entry] of tagPullCacheRef.current.entries()) {
        const ids = filterIdsFromTagPullCacheKey(key)
        if (!ids) continue
        tagPullCacheRef.current.set(key, {
          ...entry,
          notes: patchList(entry.notes, (note) =>
            readLocalNotesForFolderFilter(
              ids,
              sourceIdsFromTagPullCacheKey(key),
              [note],
              allSourcesRef.current,
            ).length > 0,
          ),
        })
      }
      setTagPullEntry((cur) => {
        if (!cur) return cur
        return {
          ...cur,
          notes: patchList(cur.notes, (note) =>
            readLocalNotesForFolderFilter(
              cur.filterTagIds,
              cur.filterSourceIds ?? [],
              [note],
              allSourcesRef.current,
            ).length > 0,
          ),
        }
      })

      for (const [sourceId, entry] of sourcePullCacheRef.current.entries()) {
        const source = allSourcesRef.current.find((s) => s.id === sourceId)
        sourcePullCacheRef.current.set(sourceId, {
          ...entry,
          notes: patchList(entry.notes, (note) =>
            filterLocalNotesForSourcePull([note], sourceId, source?.title)
              .length > 0,
          ),
        })
      }
      setSourcePullEntry((cur) => {
        if (!cur) return cur
        const source = allSourcesRef.current.find((s) => s.id === cur.sourceId)
        return {
          ...cur,
          notes: patchList(cur.notes, (note) =>
            filterLocalNotesForSourcePull([note], cur.sourceId, source?.title)
              .length > 0,
          ),
        }
      })

      setSearchNotesResult((cur) => {
        if (!cur) return cur
        if (opts.removedId) {
          return {
            ...cur,
            notes: cur.notes.filter((n) => n.id !== opts.removedId),
          }
        }
        const fresh = opts.note
        if (fresh && cur.notes.some((n) => n.id === fresh.id)) {
          return {
            ...cur,
            notes: cur.notes.map((n) => (n.id === fresh.id ? fresh : n)),
          }
        }
        return cur
      })
    },
    [],
  )

  const clearTagPullCache = useCallback((tagId?: string) => {
    invalidateTagPullRequests()
    if (!tagId) {
      tagPullCacheRef.current.clear()
      tagPullInFlightRef.current.clear()
      setTagPullEntry(null)
      return
    }
    for (const key of tagPullCacheRef.current.keys()) {
      if (
        (tagId === TAG_VIEW_NONE_ID && key === 'tags:none:v4') ||
        key.includes(tagId)
      ) {
        tagPullCacheRef.current.delete(key)
        tagPullInFlightRef.current.delete(key)
      }
    }
    setTagPullEntry((cur) =>
      cur && cur.filterTagIds.includes(tagId) ? null : cur,
    )
  }, [invalidateTagPullRequests])

  const fetchHomeSnapshotEssential = useCallback(async () => {
    const [tags, links, folderSources, notePage, shelves, folderShelves] =
      await Promise.all([
        fetchTags(),
        fetchTagParentLinks(),
        fetchFolderSourceLinks(),
        fetchNotesPage(),
        fetchBookshelves(),
        fetchFolderBookshelves(),
      ])
    return {
      tags,
      tagParentLinks: links,
      folderSourceLinks: folderSources,
      notes: notePage.notes,
      bookshelves: shelves,
      folderBookshelves: folderShelves,
    }
  }, [])

  const loadSourcesCatalog = useCallback(async (uid: string) => {
    try {
      const sources = await fetchSources()
      if (bootstrappedUserIdRef.current !== uid) return
      const { rows, changed } = await hydrateSourceBookColors(sources)
      if (bootstrappedUserIdRef.current !== uid) return
      const merged = mergeSourceRows(allSourcesRef.current, rows)
      allSourcesRef.current = merged
      setAllSources(merged)
      if (changed.length > 0) {
        void persistSourceSpineColors(changed)
        const snap = readHomeSnapshotCache(uid)
        if (snap) {
          writeHomeSnapshotCache(uid, {
            tags: snap.tags,
            tagParentLinks: snap.tagParentLinks,
            sources: merged,
            notes: [],
            tagMemoCounts: snap.tagMemoCounts,
            parentTreeMemoCounts: snap.parentTreeMemoCounts,
            sourceTagCounts: snap.sourceTagCounts,
            untaggedMemoCount: snap.untaggedMemoCount,
          })
        }
      }
      const migrated = await migrateLegacySourceSpines(uid)
      if (migrated.length > 0) {
        const next = mergeSourceRows(allSourcesRef.current, migrated)
        allSourcesRef.current = next
        setAllSources(next)
      }
    } catch (e) {
      console.warn('[태그노트] 출처 목록 불러오기 실패', e)
    }
  }, [])

  const refreshHomeCountMaps = useCallback(
    async (
      uid: string,
      opts?: { tags?: TagRow[]; tagParentLinks?: TagParentLink[] },
    ) => {
      try {
        const tagsSnap = opts?.tags ?? allTagsRef.current
        const linksSnap = opts?.tagParentLinks ?? tagParentLinksRef.current
        const [
          tagMemoCounts,
          parentTreeMemoCounts,
          sourceTagCounts,
          noneCount,
        ] = await Promise.all([
          fetchTagMemoCounts(),
          fetchParentTreeMemoCounts(),
          fetchSourceDistinctTagCounts(),
          fetchUntaggedMemoCount(),
        ])
        if (bootstrappedUserIdRef.current !== uid) return
        setTagMemoCountById(tagMemoCounts)
        setParentTreeMemoCountById(parentTreeMemoCounts)
        setSourceTagCountById(sourceTagCounts)
        setUntaggedMemoCount(noneCount)
        writeHomeSnapshotCache(uid, {
          tags: tagsSnap,
          tagParentLinks: linksSnap,
          sources: allSourcesRef.current,
          notes: [],
          tagMemoCounts,
          parentTreeMemoCounts,
          sourceTagCounts,
          untaggedMemoCount: noneCount,
        })
      } catch (e) {
        console.warn('[태그노트] 태그·출처 개수 갱신 실패', e)
      }
    },
    [],
  )

  const loadData = useCallback(
    async (opts?: { showGridLoading?: boolean; background?: boolean }) => {
      const uid = user?.id ?? null
      if (!uid) {
        setLoading(false)
        return
      }
      const showGrid =
        opts?.showGridLoading ??
        (!opts?.background && !homeDataInitialLoadDoneRef.current)
      if (showGrid) {
        setLoading(true)
      }
      try {
        const {
          tags,
          tagParentLinks: links,
          folderSourceLinks: folderSources,
          notes: noteRows,
          bookshelves: shelves,
          folderBookshelves: folderShelves,
        } = await fetchHomeSnapshotEssential()
        if (bootstrappedUserIdRef.current !== uid) return
        setAllTags(tags)
        setTagParentLinks(links)
        setFolderSourceLinks(folderSources)
        folderSourceLinksRef.current = folderSources
        setBookshelves(shelves)
        setFolderBookshelves(folderShelves)
        setNotes(noteRows)
        if (!opts?.background) {
          setSourceNotesHasMore(false)
          clearTagPullCache()
          sourcePullCacheRef.current.clear()
        }
        setSaveError(null)
        setLoadError(null)
        setSearchError(null)
        homeDataInitialLoadDoneRef.current = true
        setHomeDataReady(true)
        writeHomeSnapshotCache(uid, {
          tags,
          tagParentLinks: links,
          sources: allSourcesRef.current,
          notes: [],
          tagMemoCounts: tagMemoCountByIdRef.current,
          parentTreeMemoCounts: parentTreeMemoCountByIdRef.current,
          sourceTagCounts: sourceTagCountByIdRef.current,
        })
        void refreshHomeCountMaps(uid, {
          tags,
          tagParentLinks: links,
        })
        void loadSourcesCatalog(uid)
      } catch (e) {
        console.error('[태그노트] HomePage 초기 불러오기 실패', e)
        if (!opts?.background) {
          setLoadError(
            supabaseErrorMessage(e, '알 수 없는 오류로 불러오지 못했습니다.'),
          )
        }
      } finally {
        if (showGrid) {
          setLoading(false)
        }
      }
    },
    [
      user?.id,
      fetchHomeSnapshotEssential,
      loadSourcesCatalog,
      refreshHomeCountMaps,
      clearTagPullCache,
    ],
  )

  loadDataRef.current = loadData

  /** 태그 동기화 UI — 초기 스냅샷(loadData 성공) 이후 탭 바꿀 때는 표시 안 함 */
  const [tagPullLoading, setTagPullLoading] = useState(false)
  const [tagPullEntry, setTagPullEntry] = useState<{
    tagId: string
    filterTagIds: string[]
    filterSourceIds: string[]
    nav: HomeBrowseNavId
    notes: NoteWithTags[]
  } | null>(null)
  const tagPullEntryRef = useRef(tagPullEntry)
  tagPullEntryRef.current = tagPullEntry
  const [sourcePullLoading, setSourcePullLoading] = useState(false)

  /** 메모 검색 — 서버 조회 결과 (검색어·hasMore와 함께 보관) */
  const [searchNotesResult, setSearchNotesResult] = useState<{
    q: string
    notes: NoteWithTags[]
    hasMore: boolean
  } | null>(null)
  const [searchNotesLoading, setSearchNotesLoading] = useState(false)
  const [searchNotesLoadingMore, setSearchNotesLoadingMore] = useState(false)

  const refreshSourcesInUse = useCallback(async () => {
    try {
      const sources = await fetchSources()
      setAllSources((prev) => mergeSourceRows(prev, sources))
      setSelectedSourceId((cur) => {
        if (!cur || isSourceViewNoneId(cur)) return cur
        if (
          sources.some((s) => s.id === cur) ||
          allSourcesRef.current.some((s) => s.id === cur)
        ) {
          return cur
        }
        return null
      })
    } catch (e) {
      console.warn('[태그노트] 출처 목록 갱신 실패', e)
    }
  }, [])

  const refreshHomeTagCounts = useCallback(async () => {
    const uid = user?.id
    if (!uid) return
    await refreshHomeCountMaps(uid)
  }, [user?.id, refreshHomeCountMaps])

  const refreshTagsAndLinks = useCallback(async () => {
    try {
      const [tags, links] = await Promise.all([
        fetchTags(),
        fetchTagParentLinks(),
      ])
      setAllTags(tags)
      setTagParentLinks(links)
      return { tags, links }
    } catch (e) {
      console.warn('[태그노트] 태그·상위 링크 갱신 실패', e)
      return null
    }
  }, [])

  const syncTagsAfterDelete = useCallback(async () => {
    const synced = await refreshTagsAndLinks()
    const uid = user?.id
    if (!uid) return
    if (synced) {
      writeHomeSnapshotCache(uid, {
        tags: synced.tags,
        tagParentLinks: synced.links,
        sources: allSourcesRef.current,
        notes: [],
        tagMemoCounts: tagMemoCountByIdRef.current,
        parentTreeMemoCounts: parentTreeMemoCountByIdRef.current,
        sourceTagCounts: sourceTagCountByIdRef.current,
      })
    }
    await refreshHomeTagCounts()
  }, [refreshTagsAndLinks, refreshHomeTagCounts, user?.id])

  const applyNoteCreated = useCallback(
    (
      note: NoteWithTags,
      opts?: { replacingId?: string; pending?: boolean },
    ) => {
      if (opts?.pending) pendingCreateIdsRef.current.add(note.id)
      const replacedId = opts?.replacingId
      if (replacedId) {
        pendingCreateIdsRef.current.delete(replacedId)
        const queuedPin = pendingContextPinRef.current.get(replacedId)
        pendingContextPinRef.current.delete(replacedId)
        setContextPinnedIds((prev) => {
          const wasPinned = prev.has(replacedId) || queuedPin === true
          if (!wasPinned && queuedPin !== false) return prev
          const next = new Set(prev)
          next.delete(replacedId)
          if (queuedPin === false) next.delete(note.id)
          else next.add(note.id)
          return next
        })
        if (queuedPin === true && listPinScopeRef.current && user?.id) {
          void setNoteContextPinned(
            note.id,
            listPinScopeRef.current.kind,
            listPinScopeRef.current.contextId,
            true,
            user.id,
          ).catch((err) => {
            setContextPinnedIds((prev) => {
              const next = new Set(prev)
              next.delete(note.id)
              return next
            })
            setSaveError(
              supabaseErrorMessage(err, '이 목록 고정을 저장하지 못했습니다.'),
            )
          })
        }
        setEditingNote((cur) => (cur?.id === replacedId ? note : cur))
        setViewingNote((cur) => (cur?.id === replacedId ? note : cur))
      }
      invalidateTagPullRequests()
      setNotes((prev) => {
        const next = sortNotesOldestFirst([
          ...prev.filter(
            (n) => n.id !== note.id && n.id !== opts?.replacingId,
          ),
          note,
        ])
        notesRef.current = next
        return next
      })
      patchNoteInViewCaches({
        note,
        removedId: opts?.replacingId,
      })
      setFocusMemoId(note.id)
      setAllTags((prev) => mergeTagsFromNoteIntoAllTags(prev, note))
      setAllSources((prev) => mergeSourcesFromNoteIntoAllSources(prev, note))
      setPinnedNotes((prev) => {
        const without = prev.filter(
          (n) => n.id !== note.id && n.id !== opts?.replacingId,
        )
        if (opts?.pending || !noteIsPinned(note)) return without
        return [note, ...without]
      })
      setTagSearch('')
      setSaveError(null)
      void refreshHomeTagCounts()
      void refreshTagsAndLinks()
    },
    [
      invalidateTagPullRequests,
      patchNoteInViewCaches,
      refreshHomeTagCounts,
      refreshTagsAndLinks,
      user?.id,
    ],
  )

  const applyNoteRemoved = useCallback((noteId: string) => {
    pendingCreateIdsRef.current.delete(noteId)
    pendingContextPinRef.current.delete(noteId)
    invalidateTagPullRequests()
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== noteId)
      notesRef.current = next
      return next
    })
    patchNoteInViewCaches({ removedId: noteId })
    void refreshHomeTagCounts()
  }, [
    invalidateTagPullRequests,
    patchNoteInViewCaches,
    refreshHomeTagCounts,
  ])

  const applyNoteUpdated = useCallback(
    (note: NoteWithTags) => {
      invalidateTagPullRequests()
      setNotes((prev) => {
        const next = prev.map((n) => (n.id === note.id ? note : n))
        notesRef.current = next
        return next
      })
      patchNoteInViewCaches({ note })
      setAllTags((prev) => mergeTagsFromNoteIntoAllTags(prev, note))
      setAllSources((prev) => mergeSourcesFromNoteIntoAllSources(prev, note))
      setPinnedNotes((prev) => {
        if (!noteIsPinned(note)) return prev.filter((n) => n.id !== note.id)
        const exists = prev.some((n) => n.id === note.id)
        return exists
          ? prev.map((n) => (n.id === note.id ? note : n))
          : [note, ...prev]
      })
      setViewingNote((cur) => {
        if (!cur || cur.id !== note.id) return cur
        const filterId = selectedSourceIdRef.current
        if (isSourceViewNoneId(filterId) && !noteHasNoSource(note)) return null
        if (filterId && !isSourceViewNoneId(filterId)) {
          const sid = note.source_id ?? note.sources?.id
          if (sid !== filterId) return null
        }
        return note
      })
      setSaveError(null)
      void refreshHomeTagCounts()
    },
    [invalidateTagPullRequests, patchNoteInViewCaches, refreshHomeTagCounts],
  )

  const applyNoteDeleted = useCallback(
    (noteId: string) => {
      invalidateTagPullRequests()
      setNotes((prev) => {
        const next = prev.filter((n) => n.id !== noteId)
        notesRef.current = next
        return next
      })
      patchNoteInViewCaches({ removedId: noteId })
      setPinnedNotes((prev) => prev.filter((n) => n.id !== noteId))
      setContextPinnedIds((prev) => {
        if (!prev.has(noteId)) return prev
        const next = new Set(prev)
        next.delete(noteId)
        return next
      })
      setEditingNote((cur) => (cur?.id === noteId ? null : cur))
      setViewingNote((cur) => (cur?.id === noteId ? null : cur))
      setViewingNoteContextTagId((ctx) =>
        viewingNote?.id === noteId ? null : ctx,
      )
      void refreshHomeTagCounts()
    },
    [
      invalidateTagPullRequests,
      patchNoteInViewCaches,
      refreshHomeTagCounts,
      viewingNote,
    ],
  )

  /** 실패·동기화 시 서버 기준으로 메모 한 건만 다시 불러옴 (로컬 롤백 없음) */
  const syncNoteFromServer = useCallback(
    async (noteId: string) => {
      try {
        const fresh = await fetchNoteWithTagsById(noteId)
        setNotes((prev) => prev.map((n) => (n.id === noteId ? fresh : n)))
        setPinnedNotes((prev) => {
          if (!noteIsPinned(fresh)) return prev.filter((n) => n.id !== noteId)
          const exists = prev.some((n) => n.id === noteId)
          return exists
            ? prev.map((n) => (n.id === noteId ? fresh : n))
            : [fresh, ...prev]
        })
        setEditingNote((cur) => (cur?.id === noteId ? fresh : cur))
        setAllTags((prev) => mergeTagsFromNoteIntoAllTags(prev, fresh))
      } catch {
        void loadData({ showGridLoading: false })
      }
      void refreshTagsAndLinks()
    },
    [loadData, refreshTagsAndLinks],
  )

  const syncAllFromServer = useCallback(async () => {
    clearTagPullCache()
    sourcePullCacheRef.current.clear()
    sourcePullInFlightRef.current.clear()
    await loadData({ showGridLoading: false })
  }, [loadData, clearTagPullCache])

  const applyTagUpdated = useCallback((row: TagRow) => {
    setAllTags((prev) => {
      const exists = prev.some((t) => t.id === row.id)
      const next = exists
        ? prev.map((t) => (t.id === row.id ? row : t))
        : [...prev, row]
      return [...next].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
    })
    setNotes((prev) =>
      mapNotesWithRenamedTag(prev, row.id, row.name, row.color_index),
    )
    setPinnedNotes((prev) =>
      mapNotesWithRenamedTag(prev, row.id, row.name, row.color_index),
    )
    setTagPullEntry((cur) =>
      cur
        ? {
            ...cur,
            notes: mapNotesWithRenamedTag(
              cur.notes,
              row.id,
              row.name,
              row.color_index,
            ),
          }
        : cur,
    )
    for (const [key, entry] of tagPullCacheRef.current.entries()) {
      tagPullCacheRef.current.set(key, {
        ...entry,
        notes: mapNotesWithRenamedTag(
          entry.notes,
          row.id,
          row.name,
          row.color_index,
        ),
      })
    }
  }, [])

  const ensureDefaultFolder = useCallback(async (): Promise<TagRow | null> => {
    const existing = findDefaultFolder(
      allTagsRef.current,
      tagParentLinksRef.current,
    )
    if (existing) return existing
    if (!user?.id || allTagsRef.current.length === 0) return null
    const row = await createParentTag(DEFAULT_FOLDER_NAME, user.id, {
      existingTags: allTagsRef.current,
    })
    applyTagUpdated(row)
    return row
  }, [user?.id, applyTagUpdated])

  useEffect(() => {
    if (!user?.id || !homeDataReady || loading || loadError) return
    if (allTags.length === 0) return
    if (findDefaultFolder(allTags, tagParentLinks)) {
      ensuringDefaultFolderRef.current = false
      return
    }
    if (ensuringDefaultFolderRef.current) return
    ensuringDefaultFolderRef.current = true
    void ensureDefaultFolder().catch((e) => {
      ensuringDefaultFolderRef.current = false
      console.error('[태그노트] 기본 폴더 생성 실패', e)
    })
  }, [
    user?.id,
    homeDataReady,
    loading,
    loadError,
    allTags,
    tagParentLinks,
    ensureDefaultFolder,
  ])

  const ensureGuideFolder = useCallback(async (): Promise<void> => {
    if (!user?.id) return
    if (isGuideFolderSeeded(user.user_metadata)) return
    const existing = findGuideFolder(
      allTagsRef.current,
      tagParentLinksRef.current,
    )
    if (!existing) {
      const row = await createParentTag(GUIDE_FOLDER_NAME, user.id, {
        existingTags: allTagsRef.current,
      })
      applyTagUpdated(row)
    }
    await markGuideFolderSeeded()
  }, [user?.id, user?.user_metadata, applyTagUpdated])

  useEffect(() => {
    if (!user?.id || !homeDataReady || loading || loadError) return
    if (isGuideFolderSeeded(user.user_metadata)) {
      ensuringGuideFolderRef.current = false
      return
    }
    if (ensuringGuideFolderRef.current) return
    ensuringGuideFolderRef.current = true
    void ensureGuideFolder().catch((e) => {
      ensuringGuideFolderRef.current = false
      console.error('[태그노트] 사용 방법 폴더 생성 실패', e)
    })
  }, [
    user?.id,
    user?.user_metadata,
    homeDataReady,
    loading,
    loadError,
    allTags,
    tagParentLinks,
    ensureGuideFolder,
  ])

  const applyTagParentSynced = useCallback(
    (tagId: string, parentId: string | null, row: TagRow) => {
      setAllTags((prev) => {
        const next = prev.map((t) => (t.id === row.id ? row : t))
        return [...next].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      })
      setNotes((prev) =>
        mapNotesWithRenamedTag(prev, row.id, row.name, row.color_index),
      )
      setPinnedNotes((prev) =>
        mapNotesWithRenamedTag(prev, row.id, row.name, row.color_index),
      )
      setTagPullEntry((cur) =>
        cur
          ? {
              ...cur,
              notes: mapNotesWithRenamedTag(
                cur.notes,
                row.id,
                row.name,
                row.color_index,
              ),
            }
          : cur,
      )
      for (const [key, entry] of tagPullCacheRef.current.entries()) {
        tagPullCacheRef.current.set(key, {
          ...entry,
          notes: mapNotesWithRenamedTag(
            entry.notes,
            row.id,
            row.name,
            row.color_index,
          ),
        })
      }
      setTagParentLinks((prev) => {
        const without = prev.filter((l) => l.tag_id !== tagId)
        if (!parentId) return without
        return [...without, { tag_id: tagId, parent_tag_id: parentId }]
      })
      clearTagPullCache()
    },
    [clearTagPullCache],
  )

  const applyBulkMainTagApplied = useCallback(
    (sourceTagId: string, targetTag: TagRow) => {
      invalidateTagPullRequests()
      const applyBulk = (list: NoteWithTags[]) =>
        mapNotesWithBulkAddedTag(list, sourceTagId, targetTag)

      setNotes((prev) => applyBulk(prev))
      setPinnedNotes((prev) => applyBulk(prev))
      setTagPullEntry((cur) =>
        cur ? { ...cur, notes: applyBulk(cur.notes) } : cur,
      )
      for (const [key, entry] of tagPullCacheRef.current.entries()) {
        tagPullCacheRef.current.set(key, {
          ...entry,
          notes: applyBulk(entry.notes),
        })
      }
      void refreshHomeTagCounts()
    },
    [invalidateTagPullRequests, patchNoteInViewCaches, refreshHomeTagCounts],
  )

  const applyTagsAssigned = useCallback(
    (rows: TagRow[], parentId?: string) => {
      if (rows.length === 0) return
      setAllTags((prev) => {
        const map = new Map(prev.map((t) => [t.id, t]))
        for (const row of rows) {
          map.set(row.id, row)
        }
        return [...map.values()].sort((a, b) =>
          a.name.localeCompare(b.name, 'ko'),
        )
      })
      if (parentId) {
        setTagParentLinks((prev) => {
          const next = [...prev]
          for (const row of rows) {
            if (
              !next.some(
                (l) =>
                  l.tag_id === row.id && l.parent_tag_id === parentId,
              )
            ) {
              next.push({ tag_id: row.id, parent_tag_id: parentId })
            }
          }
          return next
        })
        clearTagPullCache()
      }
    },
    [clearTagPullCache],
  )

  const applyChildrenSynced = useCallback(
    (payload: { tags: TagRow[]; links: TagParentLink[] }) => {
      setAllTags(
        [...payload.tags].sort((a, b) => a.name.localeCompare(b.name, 'ko')),
      )
      setTagParentLinks(payload.links)
      clearTagPullCache()
    },
    [clearTagPullCache],
  )

  const applyFolderSourcesSynced = useCallback(
    (links: FolderSourceLink[]) => {
      setFolderSourceLinks(links)
      folderSourceLinksRef.current = links
    },
    [],
  )

  const applyTagPromoted = useCallback(
    (result: PromoteTagToParentResult) => {
      const parent: TagRow = {
        ...result.parent,
        is_parent: true,
        parent_id: null,
      }
      applyTagUpdated(parent)
      applyTagsAssigned(result.assignedChildren, parent.id)
      clearTagPullCache()

      const parentId = parent.id
      setHomeBrowseNav('books')
      setTagFilterNav('books')
      tagFilterNavRef.current = 'books'
      setSelectedSourceId(null)
      setSourceNotesHasMore(false)
      setTagFilterFocusBoard(false)
      setTagViewDrillDown(false)
      setBooksTagFocusBoard(false)
      setBooksRailExpandedParentId(parentId)
      setSelectedTagId(parentId)
      setViewingNote(null)
      setRailEditingTag(null)
      syncTagPullEntryForSelection(
        parentId,
        resolveTagFilterIds(
          parentId,
          allTagsRef.current,
          tagParentLinksRef.current,
        ),
        'books',
      )
    },
    [applyTagUpdated, applyTagsAssigned, clearTagPullCache],
  )

  const applyTagDeleted = useCallback(
    (payload: { tagId: string; deletedNoteIds: string[] }) => {
      const { tagId } = payload
      invalidateTagPullRequests()
      setSelectedTagId((s) => (s === tagId ? null : s))
      setBooksRailExpandedParentId((s) => (s === tagId ? null : s))
      setRailEditingTag((s) => (s?.id === tagId ? null : s))
      setRailEditingParentTag((s) => (s?.id === tagId ? null : s))
      setAllTags((prev) =>
        prev
          .filter((t) => t.id !== tagId)
          .map((t) =>
            t.parent_id === tagId ? { ...t, parent_id: null } : t,
          ),
      )
      setTagParentLinks((prev) =>
        prev.filter(
          (l) => l.tag_id !== tagId && l.parent_tag_id !== tagId,
        ),
      )
      setFolderSourceLinks((prev) => prev.filter((l) => l.tag_id !== tagId))
      const unlink = (list: NoteWithTags[]) =>
        list.map((n) => ({
          ...n,
          note_tags: n.note_tags.filter(
            (nt) => (nt.tags?.id ?? nt.tag_id) !== tagId,
          ),
        }))
      setNotes((prev) => unlink(prev))
      for (const [key, entry] of tagPullCacheRef.current.entries()) {
        tagPullCacheRef.current.set(key, {
          ...entry,
          notes: unlink(entry.notes),
        })
      }
      setTagPullEntry((cur) =>
        cur ? { ...cur, notes: unlink(cur.notes) } : cur,
      )
      for (const [id, entry] of sourcePullCacheRef.current.entries()) {
        sourcePullCacheRef.current.set(id, {
          ...entry,
          notes: unlink(entry.notes),
        })
      }
      setSourcePullEntry((cur) =>
        cur ? { ...cur, notes: unlink(cur.notes) } : cur,
      )
      const unlinkTagFromNote = (note: NoteWithTags): NoteWithTags => ({
        ...note,
        note_tags: note.note_tags.filter(
          (nt) => (nt.tags?.id ?? nt.tag_id) !== tagId,
        ),
      })
      setEditingNote((cur) => {
        if (!cur) return null
        return unlinkTagFromNote(cur)
      })
      setViewingNote((cur) => {
        if (!cur) return null
        return unlinkTagFromNote(cur)
      })
      void refreshHomeTagCounts()
    },
    [
      invalidateTagPullRequests,
      refreshHomeTagCounts,
    ],
  )

  const applySourceUpdated = useCallback((row: SourceRow) => {
    setAllSources((prev) =>
      [...prev.map((s) => (s.id === row.id ? row : s))].sort((a, b) =>
        a.title.localeCompare(b.title, 'ko'),
      ),
    )
    setNotes((prev) => mapNotesWithRenamedSource(prev, row.id, row.title))
    setPinnedNotes((prev) => mapNotesWithRenamedSource(prev, row.id, row.title))
    setTagPullEntry((cur) =>
      cur
        ? {
            ...cur,
            notes: mapNotesWithRenamedSource(cur.notes, row.id, row.title),
          }
        : cur,
    )
    for (const [key, entry] of tagPullCacheRef.current.entries()) {
      tagPullCacheRef.current.set(key, {
        ...entry,
        notes: mapNotesWithRenamedSource(entry.notes, row.id, row.title),
      })
    }
    sourcePullCacheRef.current.clear()
    setSaveError(null)
  }, [])

  const applySourceCreated = useCallback((row: SourceRow) => {
    const existed = allSourcesRef.current.some((s) => s.id === row.id)
    setAllSources((prev) => {
      const next = [row, ...prev.filter((s) => s.id !== row.id)]
      allSourcesRef.current = next
      return next
    })
    if (existed) {
      setNotes((prev) => mapNotesWithRenamedSource(prev, row.id, row.title))
      setPinnedNotes((prev) =>
        mapNotesWithRenamedSource(prev, row.id, row.title),
      )
    }
    setJustAddedSourceId(row.id)
    setHomeBrowseNav('links')
    setHomeHubOpen(false)
    setSelectedSourceId(null)
    setRailEditingSource(null)
    setTagSearch('')
    setSearchOpen(false)
    setSaveError(null)
    const uid = user?.id
    if (uid) {
      writeHomeSnapshotCache(uid, {
        tags: allTagsRef.current,
        tagParentLinks: tagParentLinksRef.current,
        sources: allSourcesRef.current,
        notes: [],
        tagMemoCounts: tagMemoCountByIdRef.current,
        parentTreeMemoCounts: parentTreeMemoCountByIdRef.current,
        sourceTagCounts: sourceTagCountByIdRef.current,
      })
    }
  }, [user?.id])

  const applySourceDeleted = useCallback(
    (sourceId: string) => {
      const deleted = allSources.find((s) => s.id === sourceId)
      const titleKey = deleted ? sourceTitleKey(deleted.title) : undefined
      setSelectedSourceId((s) => (s === sourceId ? null : s))
      setAllSources((prev) => prev.filter((s) => s.id !== sourceId))
      setFolderSourceLinks((prev) =>
        prev.filter((l) => l.source_id !== sourceId),
      )
      setNotes((prev) =>
        mapNotesWithClearedSource(prev, sourceId, titleKey),
      )
      setPinnedNotes((prev) =>
        mapNotesWithClearedSource(prev, sourceId, titleKey),
      )
      sourcePullCacheRef.current.clear()
      clearTagPullCache()
    },
    [allSources, clearTagPullCache],
  )

  const applyNotesMovedToSource = useCallback(
    (fromSourceId: string, toSource: SourceRow) => {
      const from = allSources.find((s) => s.id === fromSourceId)
      const titleKey = from ? sourceTitleKey(from.title) : undefined
      const move = (list: NoteWithTags[]) =>
        mapNotesWithMovedSource(list, fromSourceId, toSource, titleKey)
      setNotes((prev) => move(prev))
      setPinnedNotes((prev) => move(prev))
      setTagPullEntry((cur) =>
        cur ? { ...cur, notes: move(cur.notes) } : cur,
      )
      for (const [key, entry] of tagPullCacheRef.current.entries()) {
        tagPullCacheRef.current.set(key, {
          ...entry,
          notes: move(entry.notes),
        })
      }
      setSelectedSourceId((cur) =>
        cur === fromSourceId || cur === toSource.id ? null : cur,
      )
      setPreviewSourceId(null)
      setAllSources((prev) => {
        if (prev.some((s) => s.id === toSource.id)) return prev
        return [...prev, toSource].sort((a, b) =>
          a.title.localeCompare(b.title, 'ko'),
        )
      })
      sourcePullCacheRef.current.clear()
      setSaveError(null)
      void refreshHomeTagCounts()
    },
    [allSources, refreshHomeTagCounts],
  )

  useEffect(() => {
    const uid = user?.id ?? null
    if (!uid) {
      bootstrappedUserIdRef.current = null
      homeDataInitialLoadDoneRef.current = false
      allSourcesRef.current = []
      setAllTags([])
      setTagParentLinks([])
      setAllSources([])
      setNotes([])
      setPinnedNotes([])
      setBookshelves([])
      setFolderBookshelves([])
      setFolderSourceLinks([])
      setTagMemoCountById({})
      setParentTreeMemoCountById({})
      setSourceTagCountById({})
      setUntaggedMemoCount(0)
      setLoading(false)
      setHomeDataReady(false)
      return
    }

    if (
      bootstrappedUserIdRef.current === uid &&
      homeDataInitialLoadDoneRef.current
    ) {
      return
    }

    bootstrappedUserIdRef.current = uid

    const cached = readHomeSnapshotCache(uid)
    if (cached) {
      setAllTags(cached.tags)
      setTagParentLinks(cached.tagParentLinks)
      setNotes([])
      setTagMemoCountById(cached.tagMemoCounts)
      setUntaggedMemoCount(cached.untaggedMemoCount ?? 0)
      setParentTreeMemoCountById(cached.parentTreeMemoCounts ?? {})
      setSourceTagCountById(cached.sourceTagCounts)
      homeDataInitialLoadDoneRef.current = true
      setHomeDataReady(true)
      setLoading(false)
      if (!cached.sources.some(sourceNeedsCoverColor)) {
        allSourcesRef.current = cached.sources
        setAllSources(cached.sources)
      } else {
        void hydrateSourceBookColors(cached.sources).then(({ rows, changed }) => {
          if (bootstrappedUserIdRef.current !== uid) return
          allSourcesRef.current = mergeSourceRows(allSourcesRef.current, rows)
          setAllSources(allSourcesRef.current)
          if (changed.length > 0) void persistSourceSpineColors(changed)
        })
      }
      void loadDataRef.current({ background: true })
      return
    }

    homeDataInitialLoadDoneRef.current = false
    setHomeDataReady(false)
    void loadDataRef.current({ showGridLoading: true })
  }, [user?.id])

  function collectFolderSeedNotes(
    pullTagId: string,
    filterTagIds: string[],
    filterSourceIds: string[],
  ): NoteWithTags[] {
    let seed = notesRef.current
    const prev = tagPullEntryRef.current
    if (prev && prev.tagId === pullTagId) {
      seed = mergeNotesById(seed, prev.notes)
    }
    const tagOnly = tagPullCacheRef.current.get(
      tagPullCacheKey(filterTagIds, []),
    )
    if (tagOnly) seed = mergeNotesById(seed, tagOnly.notes)
    const exact = tagPullCacheRef.current.get(
      tagPullCacheKey(filterTagIds, filterSourceIds),
    )
    if (exact) seed = mergeNotesById(seed, exact.notes)
    for (const sourceId of filterSourceIds) {
      const sourceEntry = sourcePullCacheRef.current.get(sourceId)
      if (sourceEntry) seed = mergeNotesById(seed, sourceEntry.notes)
    }
    return readLocalNotesForFolderFilter(
      filterTagIds,
      filterSourceIds,
      seed,
      allSourcesRef.current,
    )
  }

  const folderPullId =
    selectedTagId ??
    (homeBrowseNav === 'books' ? booksRailExpandedParentId : null)

  const tagPullFilterKey = useMemo(() => {
    if (!folderPullId) return ''
    const filterTagIds = resolveSelectedTagFilterIds(
      folderPullId,
      tagFilterNav,
      booksRailExpandedParentId,
      allTags,
      tagParentLinks,
    )
    const filterSourceIds = resolveFolderSourceFilterIds(
      folderPullId,
      booksRailExpandedParentId,
      folderSourceLinks,
    )
    return tagPullCacheKey(filterTagIds, filterSourceIds)
  }, [
    folderPullId,
    tagFilterNav,
    booksRailExpandedParentId,
    allTags,
    tagParentLinks,
    folderSourceLinks,
  ])

  useEffect(() => {
    const pullTagId =
      selectedTagIdRef.current ??
      (homeBrowseNavRef.current === 'books'
        ? booksRailExpandedParentIdRef.current
        : null)
    if (!pullTagId || !tagPullFilterKey) {
      setTagPullEntry(null)
      setTagPullLoading(false)
      return
    }
    const uid = user?.id
    if (!uid) {
      return
    }
    const pullNav = tagFilterNavRef.current
    const filterTagIds = resolveSelectedTagFilterIds(
      pullTagId,
      pullNav,
      booksRailExpandedParentIdRef.current,
      allTagsRef.current,
      tagParentLinksRef.current,
    )
    const filterSourceIds = resolveFolderSourceFilterIds(
      pullTagId,
      booksRailExpandedParentIdRef.current,
      folderSourceLinksRef.current,
    )
    const cacheKey = tagPullCacheKey(filterTagIds, filterSourceIds)
    const cached = tagPullCacheRef.current.get(cacheKey)
    const initial = collectFolderSeedNotes(
      pullTagId,
      filterTagIds,
      filterSourceIds,
    )
    if (initial.length > 0) {
      tagPullCacheRef.current.set(cacheKey, {
        notes: initial,
        hasMore: cached?.hasMore ?? false,
      })
    }
    setTagNotesHasMore(cached?.hasMore ?? false)
    setTagPullEntry({
      tagId: pullTagId,
      filterTagIds,
      filterSourceIds,
      nav: pullNav,
      notes: initial,
    })

    const cacheReady = Boolean(
      cached &&
        cached.hasMore === false &&
        !(cached.notes.length === 0 && filterSourceIds.length > 0),
    )
    if (cacheReady) {
      setTagPullLoading(false)
      return
    }

    setTagPullLoading(initial.length === 0)

    let cancelled = false
    let inFlight = tagPullInFlightRef.current.get(cacheKey)
    if (!inFlight) {
      inFlight = pullAllNotesForFolder(filterTagIds, filterSourceIds)
        .then((page) => ({ notes: page.notes, hasMore: false }))
        .finally(() => {
          if (tagPullInFlightRef.current.get(cacheKey) === inFlight) {
            tagPullInFlightRef.current.delete(cacheKey)
          }
        })
      tagPullInFlightRef.current.set(cacheKey, inFlight)
    }
    void (async () => {
      try {
        const page = await inFlight!
        if (cancelled) {
          return
        }
        if (tagPullCacheKey(
          resolveSelectedTagFilterIds(
            selectedTagIdRef.current ?? pullTagId,
            tagFilterNavRef.current,
            booksRailExpandedParentIdRef.current,
            allTagsRef.current,
            tagParentLinksRef.current,
          ),
          resolveFolderSourceFilterIds(
            selectedTagIdRef.current ?? pullTagId,
            booksRailExpandedParentIdRef.current,
            folderSourceLinksRef.current,
          ),
        ) !== cacheKey) {
          return
        }
        const mergedNotes = readLocalNotesForFolderFilter(
          filterTagIds,
          filterSourceIds,
          mergeNotesById(initial, page.notes),
          allSourcesRef.current,
        )
        const entry: SelectionPullCacheEntry = {
          notes: mergedNotes,
          hasMore: false,
        }
        tagPullCacheRef.current.set(cacheKey, entry)
        setTagNotesHasMore(false)
        for (const sourceId of filterSourceIds) {
          const sourceNotes = mergedNotes.filter((note) =>
            noteMatchesFolderSourceIds(note, [sourceId], allSourcesRef.current),
          )
          if (sourceNotes.length === 0) continue
          const prev = sourcePullCacheRef.current.get(sourceId)
          sourcePullCacheRef.current.set(sourceId, {
            notes: mergeNotesById(prev?.notes ?? [], sourceNotes),
            hasMore: false,
          })
        }
        setTagPullEntry({
          tagId: pullTagId,
          filterTagIds,
          filterSourceIds,
          nav: pullNav,
          notes: mergedNotes,
        })
        setLoadError(null)
        void refreshHomeCountMaps(uid)
      } catch (e) {
        if (!cancelled) {
          setLoadError(
            e instanceof Error
              ? e.message
              : '알 수 없는 오류로 불러오지 못했습니다.',
          )
        }
      } finally {
        if (!cancelled) {
          setTagPullLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [tagPullFilterKey, tagFilterNav, user?.id, refreshHomeCountMaps])

  useEffect(() => {
    if (!selectedSourceId) {
      return
    }
    const uid = user?.id
    if (!uid) {
      return
    }
    const sourceId = selectedSourceId
    const cached = sourcePullCacheRef.current.get(sourceId)
    const source = allSourcesRef.current.find((s) => s.id === sourceId)
    const localNotes = filterLocalNotesForSourcePull(
      notesRef.current,
      sourceId,
      source?.title,
    )
    const initial = cached
      ? mergeNotesById(localNotes, cached.notes)
      : localNotes

    setSourcePullEntry({
      sourceId,
      notes: initial,
    })

    if (cached && cached.hasMore === false) {
      setSourceNotesHasMore(false)
      setSourcePullLoading(false)
      return
    }

    setSourceNotesHasMore(cached?.hasMore ?? true)
    setSourcePullLoading(initial.length === 0)

    let cancelled = false
    let inFlight = sourcePullInFlightRef.current.get(sourceId)
    if (!inFlight) {
      inFlight = pullAllNotesForSourceIds([sourceId], (partial) => {
        if (cancelled || selectedSourceIdRef.current !== sourceId) return
        const merged = mergeNotesById(initial, partial)
        setSourcePullEntry({
          sourceId,
          notes: merged,
        })
        setSourcePullLoading(false)
      }).then((notes) => ({ notes, hasMore: false }))
      sourcePullInFlightRef.current.set(sourceId, inFlight)
      void inFlight.finally(() => {
        if (sourcePullInFlightRef.current.get(sourceId) === inFlight) {
          sourcePullInFlightRef.current.delete(sourceId)
        }
      })
    }
    void (async () => {
      try {
        const next = await inFlight!
        if (cancelled) {
          return
        }
        const merged = mergeNotesById(initial, next.notes)
        const pulled = {
          notes: merged,
          hasMore: false,
        }
        setSourceNotesHasMore(false)
        sourcePullCacheRef.current.set(sourceId, pulled)
        setSourcePullEntry({
          sourceId,
          notes: merged,
        })
        setLoadError(null)
      } catch (e) {
        if (!cancelled) {
          setLoadError(
            e instanceof Error
              ? e.message
              : '알 수 없는 오류로 불러오지 못했습니다.',
          )
        }
      } finally {
        if (!cancelled) {
          setSourcePullLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedSourceId, user?.id])

  const visibleTags = useMemo(
    () => filterTagsByMainSearch(allTags, tagSearch),
    [allTags, tagSearch],
  )

  const tagCatalogMap = useMemo(() => buildTagCatalogMap(allTags), [allTags])
  const sourceCatalogMap = useMemo(
    () => buildSourceCatalogMap(allSources),
    [allSources],
  )

  const hydrateMissingNoteTags = useCallback(async (notes: NoteWithTags[]) => {
    const have = new Set(allTagsRef.current.map((t) => t.id))
    const missing = collectNoteTagIds(notes).filter((id) => !have.has(id))
    if (missing.length === 0) return
    try {
      const rows = await fetchTagsByIds(missing)
      if (rows.length === 0) return
      setAllTags((prev) => {
        const map = new Map(prev.map((t) => [t.id, t]))
        for (const row of rows) map.set(row.id, row)
        return [...map.values()].sort((a, b) =>
          a.name.localeCompare(b.name, 'ko'),
        )
      })
    } catch {
      /* 이름 조회 실패해도 id는 그리지 않음 */
    }
  }, [])

  useEffect(() => {
    void hydrateMissingNoteTags(tagPullEntry?.notes ?? [])
  }, [hydrateMissingNoteTags, tagPullEntry?.notes])

  useEffect(() => {
    void hydrateMissingNoteTags(sourcePullEntry?.notes ?? [])
  }, [hydrateMissingNoteTags, sourcePullEntry?.notes])

  const searchNormalized = useMemo(
    () => normalizeTagInput(tagSearch).toLowerCase(),
    [tagSearch],
  )

  const hasActiveSearch = searchNormalized.length > 0

  const tagViewSearchDateKey = useMemo(() => {
    if (homeBrowseNav !== 'tags' || !hasActiveSearch) return null
    return parseSearchDateKey(tagSearch)
  }, [homeBrowseNav, hasActiveSearch, tagSearch])

  const visibleSources = useMemo(() => {
    if (!hasActiveSearch) return allSources
    return filterSourcesByQuery(allSources, tagSearch)
  }, [allSources, tagSearch, hasActiveSearch])

  const notesMatchingSearch = useMemo(() => {
    if (!hasActiveSearch || selectedTagId || selectedSourceId) return []
    if (searchNotesResult?.q === searchNormalized) {
      return sortNotesOldestFirst(searchNotesResult.notes)
    }
    return []
  }, [
    hasActiveSearch,
    selectedTagId,
    selectedSourceId,
    searchNormalized,
    searchNotesResult,
  ])

  const tagViewDateNotes = useMemo(() => {
    if (!tagViewSearchDateKey) return []
    const fromSearch =
      searchNotesResult?.q === searchNormalized ? searchNotesResult.notes : []
    return fromSearch.filter(
      (note) => noteDateKey(note.created_at) === tagViewSearchDateKey,
    )
  }, [tagViewSearchDateKey, searchNotesResult, searchNormalized])

  const tagViewDateTags = useMemo(() => {
    if (!tagViewSearchDateKey) return []
    const byId = new Map<string, TagRow>()
    for (const note of tagViewDateNotes) {
      for (const chip of resolveNoteTagChips(note, tagCatalogMap)) {
        const row = tagCatalogMap.get(chip.id) ?? allTags.find((t) => t.id === chip.id)
        if (row) byId.set(row.id, row)
      }
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  }, [
    tagViewSearchDateKey,
    tagViewDateNotes,
    tagCatalogMap,
    allTags,
  ])

  const searchParentTagSpines = useMemo(() => {
    if (!hasActiveSearch) return []
    if (tagViewSearchDateKey) {
      return tagViewDateTags.filter((t) =>
        isBooksRailParentTag(t, allTags, tagParentLinks),
      )
    }
    return getParentTags(allTags, tagParentLinks)
      .filter((t) => tagMainSearchScore(t.name, tagSearch) >= 0)
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  }, [
    hasActiveSearch,
    tagViewSearchDateKey,
    tagViewDateTags,
    allTags,
    tagParentLinks,
    tagSearch,
  ])

  const searchTagSpines = useMemo(() => {
    if (!hasActiveSearch) return []
    const parentIds = new Set(searchParentTagSpines.map((t) => t.id))
    if (tagViewSearchDateKey) {
      return tagViewDateTags.filter((t) => !parentIds.has(t.id))
    }
    return visibleTags.filter((t) => !parentIds.has(t.id))
  }, [
    hasActiveSearch,
    tagViewSearchDateKey,
    tagViewDateTags,
    visibleTags,
    searchParentTagSpines,
  ])

  const searchBodyNotes = useMemo(() => {
    if (!hasActiveSearch || selectedTagId || selectedSourceId) return []
    if (tagViewSearchDateKey) return []
    if (searchNotesResult?.q !== searchNormalized) return []
    return notesMatchingSearch.filter((n) =>
      noteBodyMatchesMainSearch(n, tagSearch),
    )
  }, [
    hasActiveSearch,
    selectedTagId,
    selectedSourceId,
    tagViewSearchDateKey,
    searchNormalized,
    searchNotesResult?.q,
    notesMatchingSearch,
    tagSearch,
  ])

  const searchNotesPending = useMemo(() => {
    if (!hasActiveSearch || selectedTagId || selectedSourceId) return false
    return searchNotesResult?.q !== searchNormalized
  }, [
    hasActiveSearch,
    selectedTagId,
    selectedSourceId,
    searchNotesResult?.q,
    searchNormalized,
  ])

  const searchResultsLoading = searchNotesLoading || searchNotesPending

  const notesForSelectedTag = useMemo(() => {
    if (!folderPullId) return []
    const filterTagIds = resolveSelectedTagFilterIds(
      folderPullId,
      tagFilterNav,
      booksRailExpandedParentId,
      allTags,
      tagParentLinks,
    )
    const filterSourceIds = resolveFolderSourceFilterIds(
      folderPullId,
      booksRailExpandedParentId,
      folderSourceLinks,
    )
    const seed = tagPullEntry?.tagId === folderPullId
      ? mergeNotesById(tagPullEntry.notes, notes)
      : notes
    if (
      tagPullEntry?.tagId === folderPullId &&
      tagFilterIdsEqual(tagPullEntry.filterTagIds, filterTagIds) &&
      tagFilterIdsEqual(tagPullEntry.filterSourceIds ?? [], filterSourceIds)
    ) {
      return sortNotesOldestFirst(tagPullEntry.notes)
    }
    return sortNotesOldestFirst(
      readLocalNotesForFolderFilter(
        filterTagIds,
        filterSourceIds,
        seed,
        allSources,
      ),
    )
  }, [
    folderPullId,
    tagFilterNav,
    booksRailExpandedParentId,
    allTags,
    tagParentLinks,
    folderSourceLinks,
    tagPullEntry,
    notes,
    allSources,
  ])

  const selectedSource = useMemo(() => {
    if (!selectedSourceId) return null
    if (isSourceViewNoneId(selectedSourceId)) return createSourceViewNoneRow()
    return allSources.find((x) => x.id === selectedSourceId) ?? null
  }, [allSources, selectedSourceId])

  const notesForSelectedSource = useMemo(() => {
    if (!selectedSourceId) return []
    if (sourcePullEntry?.sourceId === selectedSourceId) {
      return [...sourcePullEntry.notes].sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      )
    }
    return filterLocalNotesForSourcePull(
      notes,
      selectedSourceId,
      selectedSource?.title,
    )
  }, [notes, selectedSourceId, selectedSource, sourcePullEntry])

  const viewingNoteQueue = useMemo(() => {
    if (pinnedBoardOpen) {
      return pinnedNotes
    }
    if (hasActiveSearch && !selectedTagId && !selectedSourceId) {
      return notesMatchingSearch
    }
    if (homeBrowseNav === 'links' && selectedSourceId) {
      return notesForSelectedSource
    }
    if (
      (homeBrowseNav === 'books' && booksRailExpandedParentId) ||
      homeBrowseNav === 'tags' ||
      selectedTagId
    ) {
      return notesForSelectedTag
    }
    return viewingNote ? [viewingNote] : []
  }, [
    pinnedBoardOpen,
    pinnedNotes,
    hasActiveSearch,
    selectedTagId,
    selectedSourceId,
    notesMatchingSearch,
    homeBrowseNav,
    booksRailExpandedParentId,
    notesForSelectedSource,
    notesForSelectedTag,
    viewingNote,
  ])

  /** 출처 필터 시 — 해당 출처 메모에 실제로 붙은 태그만 */
  const displayTags = useMemo(() => {
    if (selectedSourceId) {
      const linkedIds = new Set<string>()
      for (const note of notesForSelectedSource) {
        for (const nt of note.note_tags) {
          const id = nt.tags?.id ?? nt.tag_id
          if (id) {
            linkedIds.add(id)
          }
        }
      }
      return visibleTags.filter((t) => linkedIds.has(t.id))
    }
    if (hasActiveSearch) {
      return visibleTags
    }
    if (selectedTagId && tagHasChildren(selectedTagId, allTags, tagParentLinks)) {
      return visibleTags.filter((t) => t.parent_id === selectedTagId)
    }
    return visibleTags.filter((t) => !t.parent_id)
  }, [
    visibleTags,
    selectedSourceId,
    notesForSelectedSource,
    hasActiveSearch,
    selectedTagId,
    allTags,
    homeBrowseNav,
    booksRailExpandedParentId,
  ])

  function clearMainSearch() {
    setTagSearch('')
    setSearchNotesResult(null)
    setSearchError(null)
    setSelectedTagId(null)
    setTagFilterFocusBoard(false)
    setBooksTagFocusBoard(false)
    setTagViewDrillDown(false)
    setSearchOpen(false)
  }

  function clearTagFilter() {
    clearTagDetailReturnContext()
    setSelectedTagId(null)
    setBooksRailExpandedParentId(null)
    setTagPullEntry(null)
    setTagFilterFocusBoard(false)
    setBooksTagFocusBoard(false)
    setTagFilterNav(homeBrowseNav)
  }

  function clearTagDetailReturnContext() {
    tagDetailReturnRef.current = null
  }

  function captureTagDetailReturnContext() {
    if (tagViewDrillDown) return
    tagDetailReturnRef.current = {
      homeBrowseNav,
      booksRailExpandedParentId,
      selectedTagId,
      tagFilterNav,
    }
  }

  function restoreTagDetailReturnContext() {
    const ctx = tagDetailReturnRef.current
    tagDetailReturnRef.current = null
    setTagViewDrillDown(false)
    setTagFilterFocusBoard(false)
    setBooksTagFocusBoard(false)
    setViewingNote(null)
    setViewingNoteContextTagId(null)
    setViewNoteLoading(false)

    if (!ctx) {
      setSelectedTagId(null)
      setTagPullEntry(null)
      return
    }

    setHomeBrowseNav(ctx.homeBrowseNav)
    setTagFilterNav(ctx.tagFilterNav)
    tagFilterNavRef.current = ctx.tagFilterNav
    setBooksRailExpandedParentId(ctx.booksRailExpandedParentId)

    if (ctx.selectedTagId) {
      const filterTagIds = resolveSelectedTagFilterIds(
        ctx.selectedTagId,
        ctx.tagFilterNav,
        ctx.booksRailExpandedParentId,
        allTags,
        tagParentLinks,
      )
      syncTagPullEntryForSelection(
        ctx.selectedTagId,
        filterTagIds,
        ctx.tagFilterNav,
      )
      setSelectedTagId(ctx.selectedTagId)
    } else {
      setSelectedTagId(null)
      setTagPullEntry(null)
    }
  }

  function goBackToTagList() {
    restoreTagDetailReturnContext()
  }

  function collapseBooksParentRail() {
    clearTagDetailReturnContext()
    setBooksRailExpandedParentId(null)
    setSelectedTagId(null)
    setTagPullEntry(null)
    setViewingNote(null)
    syncTagPullEntryForSelection(null)
    setHomeBrowseNav('links')
    setTagFilterNav('links')
    tagFilterNavRef.current = 'links'
  }

  function collapseLinksSourceRail() {
    closeSourceMemosFlip()
  }

  function clearDateFilter() {
    setSelectedDateKey(null)
  }

  function clearSourceFilter() {
    setSelectedSourceId(null)
    setSourceNotesHasMore(false)
  }

  function returnToHomeHub() {
    setPinnedBoardOpen(false)
    setPinnedNotesError(null)
    setHomeHubOpen(false)
    setAccountModalOpen(false)
    collapseBooksParentRail()
    selectBrowseNav('links')
    setLinksViewMode('all')
  }

  function closePinnedBoard() {
    setPinnedBoardOpen(false)
    setPinnedNotesError(null)
    setHomeHubOpen(false)
  }

  function selectBrowseNav(id: HomeBrowseNavId) {
    if (id === 'dates') return
    setHomeHubOpen(false)
    clearTagDetailReturnContext()
    setHomeBrowseNav(id)
    setTagFilterNav(id)
    tagFilterNavRef.current = id
    clearSourceFilter()
    clearDateFilter()
    clearMainSearch()
    if (id === 'tags') {
      setTagViewDrillDown(false)
      setBooksRailExpandedParentId(null)
      setTagPullEntry(null)
      setSelectedTagId((cur) => {
        if (!cur || cur === TAG_VIEW_NONE_ID) return cur
        const tag = allTags.find((t) => t.id === cur)
        if (tag && isBooksRailParentTag(tag, allTags, tagParentLinks)) return null
        return cur
      })
    } else {
      clearTagFilter()
    }
    setTagFilterNav(id)
    tagFilterNavRef.current = id
  }

  function toggleDateSelect(dateKey: string) {
    setSelectedDateKey((cur) => (cur === dateKey ? null : dateKey))
    setSelectedTagId(null)
    setTagViewDrillDown(false)
    setSelectedSourceId(null)
    setSourceNotesHasMore(false)
    setViewingNote(null)
  }

  function enterFolderView(folderId: string) {
    setHomeHubOpen(false)
    setHomeBrowseNav('books')
    setTagFilterNav('books')
    tagFilterNavRef.current = 'books'
    booksRailExpandedParentIdRef.current = folderId
    selectedTagIdRef.current = folderId
    setBooksRailExpandedParentId(folderId)
    setSelectedTagId(folderId)
    setBooksTagFocusBoard(false)
    setViewingNote(null)
    syncTagPullEntryForSelection(
      folderId,
      resolveTagFilterIds(
        folderId,
        allTagsRef.current,
        tagParentLinksRef.current,
      ),
      'books',
    )
  }

  function syncTagPullEntryForSelection(
    tagId: string | null,
    explicitFilterTagIds?: string[],
    navOverride?: HomeBrowseNavId,
  ) {
    if (!tagId) {
      setTagPullEntry(null)
      setTagPullLoading(false)
      return
    }
    const nav = navOverride ?? tagFilterNavRef.current
    const filterTagIds =
      explicitFilterTagIds ??
      resolveSelectedTagFilterIds(
        tagId,
        nav,
        booksRailExpandedParentIdRef.current,
        allTagsRef.current,
        tagParentLinksRef.current,
      )
    const filterSourceIds = resolveFolderSourceFilterIds(
      tagId,
      booksRailExpandedParentIdRef.current,
      folderSourceLinksRef.current,
    )
    const cacheKey = tagPullCacheKey(filterTagIds, filterSourceIds)
    const cached = tagPullCacheRef.current.get(cacheKey)
    const merged = collectFolderSeedNotes(
      tagId,
      filterTagIds,
      filterSourceIds,
    )
    setTagNotesHasMore(cached?.hasMore ?? false)
    setTagPullEntry({
      tagId,
      filterTagIds,
      filterSourceIds,
      nav,
      notes: merged,
    })
    setTagPullLoading(merged.length === 0 && !(cached && cached.notes.length > 0))
  }

  function toggleTagSelect(
    tagId: string,
    options?: { childOfParentId?: string },
  ) {
    const tag = allTags.find((t) => t.id === tagId)
    const childOfParentId = options?.childOfParentId
    const linkedAsChildUnderParent =
      childOfParentId != null &&
      isTagChildOfParent(tagId, childOfParentId, allTags, tagParentLinks)
    const isBooksParent =
      homeBrowseNav === 'books' &&
      Boolean(
        tag &&
          isBooksRailParentTag(tag, allTags, tagParentLinks) &&
          !linkedAsChildUnderParent,
      )

    if (isBooksParent) {
      if (booksRailExpandedParentId === tagId) {
        setBooksRailExpandedParentId(null)
            setSelectedTagId(null)
        syncTagPullEntryForSelection(null)
      } else {
        enterFolderView(tagId)
      }
      setViewingNote(null)
      return
    }

    if (homeBrowseNav === 'tags') {
      setTagViewDrillDown(false)
      setTagFilterFocusBoard(false)
      setBooksTagFocusBoard(false)
      setSelectedSourceId(null)
      setSourceNotesHasMore(false)
      clearDateFilter()
      setViewingNote(null)
      setTagFilterNav('tags')
      tagFilterNavRef.current = 'tags'
      if (selectedTagId === tagId) {
        selectedTagIdRef.current = null
        setSelectedTagId(null)
        syncTagPullEntryForSelection(null)
        return
      }
      selectedTagIdRef.current = tagId
      setSelectedTagId(tagId)
      syncTagPullEntryForSelection(
        tagId,
        resolveSelectedTagFilterIds(
          tagId,
          'tags',
          null,
          allTags,
          tagParentLinks,
        ),
        'tags',
      )
      return
    }

    if (tagId !== TAG_VIEW_NONE_ID) {
      openTagInTagDetailView(tagId)
      return
    }

    setSelectedTagId(null)
    syncTagPullEntryForSelection(null)
    setViewingNote(null)
  }

  function dismissShelfSearch() {
    if (hasActiveSearch && homeBrowseNav === 'links' && !selectedSourceId) {
      setLinksViewMode('all')
    }
    setTagSearch('')
    setSearchNotesResult(null)
    setSearchError(null)
    setSearchOpen(false)
    setFolderListSearchOpen(false)
    setFolderListQuery('')
    searchInputRef.current?.blur()
    folderListSearchRef.current?.blur()
  }

  function openSourceCoverPreview(
    sourceId: string,
    event: { currentTarget: EventTarget & HTMLElement },
  ) {
    if (isSourceViewNoneId(sourceId)) {
      openSourceMemosFlip(sourceId)
      return
    }
    if (coverOpeningId) return
    if (previewSourceId === sourceId) {
      setPreviewSourceId(null)
      return
    }
    const card = event.currentTarget.closest('.parent-tag-card')
    const height = (card ?? event.currentTarget).getBoundingClientRect().height
    setPreviewSpineHeight(height > 0 ? height : 160)
    skipPreviewScrollCloseRef.current = true
    setPreviewSourceId(sourceId)
  }

  function closeSourceCoverPreview() {
    setCoverOpeningId(null)
    setPreviewSourceId(null)
  }

  function openSourceFromCoverPreview() {
    if (!previewSourceId || coverOpeningId) return
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const sourceId = previewSourceId
      closeSourceCoverPreview()
      toggleSourceSelect(sourceId)
      return
    }
    setCoverOpeningId(previewSourceId)
  }

  useEffect(() => {
    if (!coverOpeningId) return
    const sourceId = coverOpeningId
    const timer = window.setTimeout(() => {
      setCoverOpeningId(null)
      setPreviewSourceId(null)
      setSelectedSourceId(sourceId)
      setTagSearch('')
      setSearchNotesResult(null)
      setSearchError(null)
      setSelectedTagId(null)
      setTagViewDrillDown(false)
      setSearchOpen(false)
      setViewingNote(null)
      setViewingNoteContextTagId(null)
    }, COVER_OPEN_MS)
    return () => window.clearTimeout(timer)
  }, [coverOpeningId])

  useEffect(() => {
    if (homeBrowseNav !== 'links') {
      closeSourceCoverPreview()
    }
  }, [homeBrowseNav])

  useLayoutEffect(() => {
    if (!previewSourceId) return
    const cover = document.querySelector('.links-shelf-cover')
    if (cover instanceof HTMLElement) {
      cover.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    }
    let frame2 = 0
    const frame1 = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => {
        skipPreviewScrollCloseRef.current = false
      })
    })
    return () => {
      window.cancelAnimationFrame(frame1)
      window.cancelAnimationFrame(frame2)
    }
  }, [previewSourceId])

  useEffect(() => {
    if (!previewSourceId || coverOpeningId) return
    const root = parentTagRailSectionRef.current
    if (!root) return
    const onScroll = () => {
      if (skipPreviewScrollCloseRef.current) return
      closeSourceCoverPreview()
    }
    root.addEventListener('scroll', onScroll, true)
    return () => root.removeEventListener('scroll', onScroll, true)
  }, [previewSourceId, coverOpeningId])

  function toggleSourceSelect(sourceId: string) {
    if (selectedSourceId === sourceId) {
      closeSourceMemosFlip()
      return
    }
    openSourceMemosFlip(sourceId)
  }

  function openSourceMemosFlip(sourceId: string) {
    closeSourceCoverPreview()
    setSelectedTagId(null)
    setTagPullEntry(null)
    setBooksRailExpandedParentId(null)
    setHomeBrowseNav('links')
    setHomeHubOpen(false)
    setSelectedSourceId(sourceId)
    setTagSearch('')
    setSearchNotesResult(null)
    setSearchError(null)
    setTagViewDrillDown(false)
    setSearchOpen(false)
    setViewingNote(null)
    setViewingNoteContextTagId(null)
    setViewNoteLoading(false)
  }

  function closeSourceMemosFlip() {
    clearSourceFilter()
    setViewingNote(null)
    setViewingNoteContextTagId(null)
  }

  function openSourceViewFromNote(sourceId: string) {
    openSourceMemosFlip(sourceId)
  }

  /** 검색·다른 뷰에서 태그 상세로 들어갈 때 */
  function openTagInTagDetailView(tagId: string) {
    captureTagDetailReturnContext()
    setSelectedSourceId(null)
    setSourceNotesHasMore(false)
    clearDateFilter()
    setTagSearch('')
    setSearchNotesResult(null)
    setSearchError(null)
    setSearchOpen(false)
    setViewingNote(null)
    setViewingNoteContextTagId(null)
    setViewNoteLoading(false)
    setTagViewDrillDown(true)
    setTagFilterFocusBoard(false)
    setBooksTagFocusBoard(false)
    setBooksRailExpandedParentId(null)
    setHomeBrowseNav('tags')
    setTagFilterNav('tags')
    tagFilterNavRef.current = 'tags'
    const filterTagIds = resolveSelectedTagFilterIds(
      tagId,
      'tags',
      null,
      allTags,
      tagParentLinks,
    )
    syncTagPullEntryForSelection(tagId, filterTagIds, 'tags')
    setSelectedTagId(tagId)
  }

  function openTagViewFromNote(tagId: string) {
    if (homeBrowseNav === 'tags') {
      toggleTagSelect(tagId)
      return
    }
    openTagInTagDetailView(tagId)
  }

  function filterBySourceFromCard(sourceId: string) {
    openSourceMemosFlip(sourceId)
  }

  const applyHydratedBodies = useCallback((bodies: Map<string, string>) => {
    if (bodies.size === 0) return
    const patch = (list: NoteWithTags[]) =>
      list.map((note) => {
        const body = bodies.get(note.id)
        if (body === undefined || note.body_complete !== false) return note
        return { ...note, body, body_complete: true }
      })
    setNotes((prev) => patch(prev))
    setTagPullEntry((cur) =>
      cur ? { ...cur, notes: patch(cur.notes) } : cur,
    )
    setSourcePullEntry((cur) =>
      cur ? { ...cur, notes: patch(cur.notes) } : cur,
    )
    for (const [key, entry] of tagPullCacheRef.current.entries()) {
      tagPullCacheRef.current.set(key, {
        ...entry,
        notes: patch(entry.notes),
      })
    }
    for (const [key, entry] of sourcePullCacheRef.current.entries()) {
      sourcePullCacheRef.current.set(key, {
        ...entry,
        notes: patch(entry.notes),
      })
    }
  }, [])

  const applyServerNotes = useCallback(
    (freshNotes: NoteWithTags[]) => {
      if (freshNotes.length === 0) return
      const byId = new Map(freshNotes.map((note) => [note.id, note]))
      const replace = (list: NoteWithTags[]) =>
        list.map((note) => byId.get(note.id) ?? note)
      setNotes((prev) => replace(prev))
      setPinnedNotes((prev) => replace(prev))
      setViewingNote((cur) => (cur ? (byId.get(cur.id) ?? cur) : cur))
      for (const fresh of freshNotes) {
        patchNoteInViewCaches({ note: fresh })
        setAllTags((prev) => mergeTagsFromNoteIntoAllTags(prev, fresh))
      }
    },
    [patchNoteInViewCaches],
  )

  const refreshStaleNotesFromServer = useCallback(
    async (ids: string[]) => {
      const unique = [...new Set(ids.filter(Boolean))]
      if (unique.length === 0) return
      const revisions = await fetchNoteServerRevisions(unique)
      const copies = new Map<string, NoteWithTags[]>()
      const remember = (note: NoteWithTags) => {
        const list = copies.get(note.id) ?? []
        list.push(note)
        copies.set(note.id, list)
      }
      for (const note of notesRef.current) remember(note)
      for (const note of pinnedNotes) remember(note)
      if (viewingNote) remember(viewingNote)
      if (tagPullEntry) {
        for (const note of tagPullEntry.notes) remember(note)
      }
      if (sourcePullEntry) {
        for (const note of sourcePullEntry.notes) remember(note)
      }

      const missing: string[] = []
      const stale: string[] = []
      for (const id of unique) {
        const revision = revisions.get(id)
        if (!revision) {
          missing.push(id)
          continue
        }
        const held = copies.get(id) ?? []
        if (
          held.length === 0 ||
          held.some((note) => !noteMatchesServerRevision(note, revision))
        ) {
          stale.push(id)
        }
      }
      for (const id of missing) applyNoteDeleted(id)
      if (stale.length === 0) return
      const fresh = await fetchNotesWithTagsByIds(stale)
      applyServerNotes(fresh)
      const found = new Set(fresh.map((note) => note.id))
      for (const id of stale) {
        if (!found.has(id)) applyNoteDeleted(id)
      }
    },
    [
      applyNoteDeleted,
      applyServerNotes,
      pinnedNotes,
      sourcePullEntry,
      tagPullEntry,
      viewingNote,
    ],
  )

  const hydrateNoteBody = useCallback(
    async (note: NoteWithTags) => {
      const revisions = await fetchNoteServerRevisions([note.id])
      const revision = revisions.get(note.id)
      if (!revision) {
        applyNoteDeleted(note.id)
        return note
      }
      if (
        note.body_complete !== false &&
        noteMatchesServerRevision(note, revision)
      ) {
        return note
      }
      const fresh = await fetchNoteWithTagsById(note.id)
      applyServerNotes([fresh])
      return fresh
    },
    [applyNoteDeleted, applyServerNotes],
  )

  const openViewNote = useCallback(
    (note: NoteWithTags, contextTagId?: string | null) => {
      setViewingNote(note)
      setViewingNoteContextTagId(contextTagId ?? null)
      void hydrateNoteBody(note).then((fresh) => {
        setViewingNote((cur) => (cur?.id === fresh.id ? fresh : cur))
      })
    },
    [hydrateNoteBody],
  )

  function openEditNote(note: NoteWithTags) {
    setViewingNote(null)
    setViewingNoteContextTagId(null)
    setEditingNote(note)
    void hydrateNoteBody(note).then((fresh) => {
      setEditingNote((cur) => (cur?.id === fresh.id ? fresh : cur))
    })
  }

  const clearFocusMemoId = useCallback(() => {
    setFocusMemoId(null)
  }, [])

  useEffect(() => {
    if (booksMemoViewMode !== 'scroll') return
    const list =
      homeBrowseNav === 'links' && selectedSourceId
        ? notesForSelectedSource
        : homeBrowseNav === 'books' && booksRailExpandedParentId
          ? notesForSelectedTag
          : null
    if (!list || list.length === 0) return
    const missing = list.filter((note) => note.body_complete === false)
    if (missing.length === 0) return
    let cancelled = false
    void fetchNoteBodiesByIds(missing.map((note) => note.id))
      .then((bodies) => {
        if (!cancelled) applyHydratedBodies(bodies)
      })
      .catch((e) => {
        console.warn('[태그노트] 스크롤 뷰 본문 불러오기 실패', e)
      })
    return () => {
      cancelled = true
    }
  }, [
    applyHydratedBodies,
    booksMemoViewMode,
    booksRailExpandedParentId,
    homeBrowseNav,
    notesForSelectedSource,
    notesForSelectedTag,
    selectedSourceId,
  ])

  const displayedMemoIds = useMemo(() => {
    const ids = new Set<string>()
    const add = (list: NoteWithTags[]) => {
      for (const note of list) ids.add(note.id)
    }
    if (pinnedBoardOpen) add(pinnedNotes)
    if (notesMatchingSearch.length > 0) add(notesMatchingSearch)
    if (selectedSourceId) add(notesForSelectedSource)
    if (folderPullId || selectedTagId) add(notesForSelectedTag)
    if (homeBrowseNav === 'dates' || selectedDateKey) add(notes)
    if (viewingNote) ids.add(viewingNote.id)
    return [...ids].sort().join(',')
  }, [
    folderPullId,
    homeBrowseNav,
    notes,
    notesForSelectedSource,
    notesForSelectedTag,
    notesMatchingSearch,
    pinnedBoardOpen,
    pinnedNotes,
    selectedDateKey,
    selectedSourceId,
    selectedTagId,
    viewingNote,
  ])

  useEffect(() => {
    if (!displayedMemoIds) return
    const ids = displayedMemoIds.split(',')
    let cancelled = false
    const run = () => {
      void refreshStaleNotesFromServer(ids).catch((error) => {
        if (!cancelled) {
          console.warn('[태그노트] 메모 최신 내용 확인 실패', error)
        }
      })
    }
    run()
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [displayedMemoIds, refreshStaleNotesFromServer])

  async function loadMoreTagNotes() {
    const entry = tagPullEntry
    if (!entry || tagNotesLoadingMore || !tagNotesHasMore) return
    const before = entry.notes[entry.notes.length - 1]?.created_at
    if (!before) return
    setTagNotesLoadingMore(true)
    try {
      const page = await fetchNotesPageForFolder(
        entry.filterTagIds,
        entry.filterSourceIds ?? [],
        { before },
      )
      const mergedNotes = mergeNotesById(entry.notes, page.notes)
      const key = tagPullCacheKey(
        entry.filterTagIds,
        entry.filterSourceIds ?? [],
      )
      tagPullCacheRef.current.set(key, {
        notes: mergedNotes,
        hasMore: page.hasMore,
      })
      setTagNotesHasMore(page.hasMore)
      setTagPullEntry({ ...entry, notes: mergedNotes })
    } catch (e) {
      setLoadError(
        supabaseErrorMessage(e, '알 수 없는 오류로 불러오지 못했습니다.'),
      )
    } finally {
      setTagNotesLoadingMore(false)
    }
  }

  async function loadMoreSourceNotes() {
    if (!selectedSourceId || sourceNotesLoadingMore || !sourceNotesHasMore) return
    const sourceNotes = notesForSelectedSource
    const before = sourceNotes[0]?.created_at
    if (!before) return
    setSourceNotesLoadingMore(true)
    try {
      const result = await fetchNotesPageForSource(selectedSourceId, {
        before,
      })
      const merged = mergeNotesById(
        sourcePullEntry?.notes ?? notesForSelectedSource,
        result.notes,
      )
      setSourceNotesHasMore(result.hasMore)
      sourcePullCacheRef.current.set(selectedSourceId, {
        notes: merged,
        hasMore: result.hasMore,
      })
      setSourcePullEntry({
        sourceId: selectedSourceId,
        notes: merged,
      })
    } catch (e) {
      setLoadError(
        supabaseErrorMessage(e, '알 수 없는 오류로 불러오지 못했습니다.'),
      )
    } finally {
      setSourceNotesLoadingMore(false)
    }
  }

  async function loadMoreSearchNotes() {
    if (
      !searchNotesResult ||
      searchNotesLoadingMore ||
      !searchNotesResult.hasMore ||
      tagViewSearchDateKey
    ) {
      return
    }
    const before = searchNotesResult.notes[searchNotesResult.notes.length - 1]
      ?.created_at
    if (!before) return
    setSearchNotesLoadingMore(true)
    try {
      const page = await fetchNotesForMainSearch(tagSearch, [], { before })
      setSearchNotesResult((cur) => {
        if (!cur || cur.q !== searchNotesResult.q) return cur
        return {
          q: cur.q,
          notes: mergeNotesById(cur.notes, page.notes),
          hasMore: page.hasMore,
        }
      })
    } catch (e) {
      setSearchError(
        supabaseErrorMessage(e, '알 수 없는 오류로 검색하지 못했습니다.'),
      )
    } finally {
      setSearchNotesLoadingMore(false)
    }
  }

  const selectedTag = useMemo(() => {
    if (!selectedTagId) return null
    return allTags.find((x) => x.id === selectedTagId) ?? null
  }, [allTags, selectedTagId])

  const defaultFolder = useMemo(
    () => findDefaultFolder(allTags, tagParentLinks),
    [allTags, tagParentLinks],
  )

  const addNoteCompose = useMemo(
    () =>
      resolveAddNoteComposeState(
        homeBrowseNav,
        selectedTagId,
        booksRailExpandedParentId,
        allTags,
        tagParentLinks,
        defaultFolder?.id ?? null,
      ),
    [
      homeBrowseNav,
      selectedTagId,
      booksRailExpandedParentId,
      allTags,
      tagParentLinks,
      defaultFolder?.id,
    ],
  )

  /** 출처 뷰에서 출처 선택 후 + — 메모 추가 출처 칸에 미리 넣음 */
  const addNoteInitialSource = useMemo(() => {
    if (homeBrowseNav !== 'links' || !selectedSourceId) return null
    if (isSourceViewNoneId(selectedSourceId)) return null
    const source = allSources.find((s) => s.id === selectedSourceId)
    if (!source) return null
    return { id: source.id, title: source.title }
  }, [homeBrowseNav, selectedSourceId, allSources])

  /** 출처 뷰는 현재 출처 유지, 폴더뷰·출처없음은 붙여넣기 책 제목을 출처로 */
  const addNoteModalSource = useMemo(() => {
    if (addNoteInitialSource) return addNoteInitialSource
    const title = addNotePasteSeed?.sourceTitle?.trim() ?? ''
    if (!title) return null
    const key = sourceTitleKey(title)
    const match = allSources.find((s) => sourceTitleKey(s.title) === key)
    return match ? { id: match.id, title: match.title } : { title }
  }, [addNoteInitialSource, addNotePasteSeed, allSources])

  const tagViewNoneMemoCount = untaggedMemoCount

  const tagViewRailNoneCount = useMemo(() => {
    if (!tagViewSearchDateKey) return tagViewNoneMemoCount
    return tagViewDateNotes.filter((n) => noteHasNoTagViewTags(n)).length
  }, [tagViewSearchDateKey, tagViewNoneMemoCount, tagViewDateNotes])

  const selectedTagIsParent = Boolean(
    selectedTagId &&
      selectedTagId !== TAG_VIEW_NONE_ID &&
      tagHasChildren(selectedTagId, allTags, tagParentLinks),
  )

  const tagsForGrid = useMemo(() => {
    if (!selectedTagId) return displayTags
    const idx = displayTags.findIndex((t) => t.id === selectedTagId)
    if (idx <= 0) return displayTags
    const picked = displayTags[idx]
    return [
      picked,
      ...displayTags.slice(0, idx),
      ...displayTags.slice(idx + 1),
    ]
  }, [displayTags, selectedTagId])

  const sourcesForGrid = useMemo(() => {
    if (!selectedSourceId) return visibleSources
    const idx = visibleSources.findIndex((s) => s.id === selectedSourceId)
    if (idx <= 0) return visibleSources
    const picked = visibleSources[idx]
    return [
      picked,
      ...visibleSources.slice(0, idx),
      ...visibleSources.slice(idx + 1),
    ]
  }, [visibleSources, selectedSourceId])

  const selectedTagBtnRef = useRef<HTMLButtonElement>(null)
  const selectedSourceBtnRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const tagsForGridScrollKey = useMemo(
    () => tagsForGrid.map((t) => t.id).join('\0'),
    [tagsForGrid],
  )

  const visibleTagIdsKey = useMemo(
    () => visibleTags.map((t) => t.id).join('\0'),
    [visibleTags],
  )

  useEffect(() => {
    if (!selectedTagId) return
    selectedTagBtnRef.current?.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: 'smooth',
    })
  }, [selectedTagId, tagsForGridScrollKey])

  const sourcesForGridScrollKey = useMemo(
    () => sourcesForGrid.map((s) => s.id).join('\0'),
    [sourcesForGrid],
  )

  useEffect(() => {
    if (!selectedSourceId) return
    selectedSourceBtnRef.current?.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: 'smooth',
    })
  }, [selectedSourceId, sourcesForGridScrollKey])

  useEffect(() => {
    if (
      !hasActiveSearch ||
      selectedTagId ||
      selectedSourceId ||
      !user?.id ||
      homeBrowseNav === 'links' ||
      (homeBrowseNav === 'tags' && !tagViewSearchDateKey)
    ) {
      setSearchNotesResult(null)
      setSearchNotesLoading(false)
      setSearchError(null)
      return
    }
    const qKey = searchNormalized
    const qRaw = tagSearch
    const dateKey = tagViewSearchDateKey
    const tagIds = visibleTags.map((t) => t.id)
    let cancelled = false
    setSearchNotesLoading(true)
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result = dateKey
            ? {
                notes: await fetchNotesForDateKey(dateKey),
                hasMore: false,
              }
            : await fetchNotesForMainSearch(qRaw, tagIds)
          if (cancelled) return
          setSearchNotesResult({
            q: qKey,
            notes: result.notes,
            hasMore: result.hasMore,
          })
          setSearchError(null)
        } catch (e) {
          if (!cancelled) {
            console.error('[태그노트] HomePage 메모 검색 실패', { q: qRaw }, e)
            setSearchError(
              supabaseErrorMessage(e, '알 수 없는 오류로 검색하지 못했습니다.'),
            )
          }
        } finally {
          if (!cancelled) {
            setSearchNotesLoading(false)
          }
        }
      })()
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [
    hasActiveSearch,
    selectedTagId,
    selectedSourceId,
    searchNormalized,
    tagSearch,
    tagViewSearchDateKey,
    visibleTagIdsKey,
    user?.id,
    homeBrowseNav,
  ])

  useEffect(() => {
    if (!selectedTagId || selectedTagId === TAG_VIEW_NONE_ID) return
    if (!allTags.some((t) => t.id === selectedTagId)) {
      setSelectedTagId(null)
    }
  }, [selectedTagId, allTags])

  useEffect(() => {
    if (!selectedSourceId || isSourceViewNoneId(selectedSourceId)) return
    if (!allSources.some((s) => s.id === selectedSourceId)) {
      setSelectedSourceId(null)
    }
  }, [selectedSourceId, allSources])

  async function handleBootstrapSave() {
    if (!user?.id) return
    setSaveError(null)
    if (bootstrapTags.length === 0) {
      setBootstrapFieldHint('tags')
      return
    }
    if (!bootstrapBody.trim()) {
      setBootstrapFieldHint('body')
      return
    }
    setBootstrapFieldHint(null)
    const saveBody = bootstrapBody
    const saveTags = bootstrapTags.map((t) => t.name)
    const saveSource = bootstrapSource?.title ?? ''
    setBootstrapSaving(true)
    try {
      const note = await createNoteWithTags(
        saveBody,
        saveTags,
        user.id,
        [...allTags],
        saveSource,
        [...allSources],
        {
          sourceId: bootstrapSource?.id ?? null,
          tags: bootstrapTags.map((t) => ({ id: t.id, name: t.name })),
        },
      )
      const savedPhotos = await saveNotePhotos(user.id, note.id, bootstrapPhotos)
      setBootstrapBody('')
      setBootstrapPhotos([])
      setBootstrapSource(null)
      setBootstrapTags([])
      applyNoteCreated({ ...note, photos: savedPhotos })
    } catch (e) {
      console.error('[태그노트] HomePage 첫 메모 저장 실패', {
        bodyLength: saveBody.length,
        sourceLength: saveSource.length,
        tagCount: saveTags.length,
      }, e)
      setSaveError(e instanceof Error ? e.message : '저장에 실패했습니다.')
    } finally {
      setBootstrapSaving(false)
    }
  }

  const showBootstrap = allTags.length === 0 && homeDataReady && !loading

  const showSearchRail =
    !showBootstrap &&
    homeDataReady &&
    !loadError &&
    hasActiveSearch &&
    homeBrowseNav !== 'links' &&
    homeBrowseNav !== 'tags' &&
    !selectedTagId &&
    !selectedSourceId

  const bootstrapSaveReady =
    bootstrapTags.length > 0 && bootstrapBody.trim().length > 0

  const canUseCompose = !showBootstrap && homeDataReady && !loadError

  const listPinScope = useMemo((): {
    kind: NoteContextPinKind
    contextId: string
  } | null => {
    if (homeBrowseNav === 'links' && selectedSourceId) {
      return { kind: 'source', contextId: selectedSourceId }
    }
    if (homeBrowseNav === 'books' && booksRailExpandedParentId) {
      return { kind: 'folder', contextId: booksRailExpandedParentId }
    }
    return null
  }, [booksRailExpandedParentId, homeBrowseNav, selectedSourceId])
  listPinScopeRef.current = listPinScope

  useEffect(() => {
    if (!listPinScope || !user?.id) {
      setContextPinnedIds(new Set())
      return
    }
    let cancelled = false
    void fetchNoteContextPinnedIds(listPinScope.kind, listPinScope.contextId)
      .then((ids) => {
        if (!cancelled) setContextPinnedIds(new Set(ids))
      })
      .catch(() => {
        if (!cancelled) setContextPinnedIds(new Set())
      })
    return () => {
      cancelled = true
    }
  }, [listPinScope, user?.id])

  const setListContextPin = useCallback(
    async (note: NoteWithTags, nextPinned: boolean) => {
      if (!canUseCompose || !listPinScope || !user?.id) return
      if (pendingCreateIdsRef.current.has(note.id)) {
        pendingContextPinRef.current.set(note.id, nextPinned)
        setContextPinnedIds((prev) => {
          const next = new Set(prev)
          if (nextPinned) next.add(note.id)
          else next.delete(note.id)
          return next
        })
        return
      }
      setContextPinnedIds((prev) => {
        const next = new Set(prev)
        if (nextPinned) next.add(note.id)
        else next.delete(note.id)
        return next
      })
      try {
        await setNoteContextPinned(
          note.id,
          listPinScope.kind,
          listPinScope.contextId,
          nextPinned,
          user.id,
        )
      } catch (err) {
        setContextPinnedIds((prev) => {
          const next = new Set(prev)
          if (nextPinned) next.delete(note.id)
          else next.add(note.id)
          return next
        })
        const raw = supabaseErrorMessage(
          err,
          '이 목록 고정을 바꾸지 못했습니다.',
        )
        setSaveError(
          raw.includes('note_context_pins_note_id_fkey')
            ? '메모가 아직 저장되지 않아 고정하지 못했습니다.'
            : raw,
        )
      }
    },
    [canUseCompose, listPinScope, user?.id],
  )

  const parentTagsForRail = useMemo(
    () => getParentTags(allTags, tagParentLinks),
    [allTags, tagParentLinks],
  )

  const showFolderListSearch =
    homeBrowseNav === 'books' && !booksRailExpandedParentId && !showBootstrap

  const foldersForFileView = useMemo(() => {
    const q = (folderListQuery.trim() || tagSearch.trim()).toLowerCase()
    if (!q) return parentTagsForRail
    return parentTagsForRail.filter((folder) =>
      displayTagName(folder.name).toLowerCase().includes(q),
    )
  }, [parentTagsForRail, folderListQuery, tagSearch])

  const folderShelfGroups = useMemo(() => {
    if (folderBookshelves.length === 0) return null
    return groupFoldersByBookshelf(
      foldersForFileView,
      folderBookshelves,
      false,
    )
  }, [folderBookshelves, foldersForFileView, folderListQuery])

  const combinedFolderShelves = useMemo(() => {
    if (folderShelfGroups && folderShelfGroups.length > 0) {
      return folderShelfGroups.filter((shelf) => shelf.folders.length > 0)
    }
    if (foldersForFileView.length === 0) return []
    return [
      {
        id: SOURCE_SHELF_NONE_KEY,
        name: SOURCE_SHELF_NONE,
        folders: foldersForFileView,
      },
    ]
  }, [folderShelfGroups, foldersForFileView])

  const booksParentRailLocked = Boolean(
    homeBrowseNav === 'books' && booksRailExpandedParentId,
  )

  const tagsForTagModeRail = useMemo(() => {
    const all = getTagsForTagViewRail(allTags, tagParentLinks)
    if (homeBrowseNav !== 'tags' || !hasActiveSearch) return all
    if (tagViewSearchDateKey) {
      return getTagsForTagViewRail(tagViewDateTags, tagParentLinks)
    }
    return all
      .filter((t) => tagMainSearchScore(t.name, tagSearch) >= 0)
      .sort((a, b) => {
        const sa = tagMainSearchScore(a.name, tagSearch)
        const sb = tagMainSearchScore(b.name, tagSearch)
        return sb - sa || a.name.localeCompare(b.name, 'ko')
      })
  }, [
    allTags,
    tagParentLinks,
    homeBrowseNav,
    hasActiveSearch,
    tagViewSearchDateKey,
    tagViewDateTags,
    tagSearch,
  ])

  const sourcesForLinkModeRail = useMemo(() => {
    const none = createSourceViewNoneRow()
    const sorted = [none, ...allSources].sort((a, b) => {
      if (isSourceViewNoneId(a.id) !== isSourceViewNoneId(b.id)) {
        return isSourceViewNoneId(a.id) ? -1 : 1
      }
      return a.title.localeCompare(b.title, 'ko')
    })
    const filtered =
      homeBrowseNav === 'links' && hasActiveSearch
        ? (() => {
            const key = sourceTitleKey(tagSearch)
            if (!key) return sorted
            const compact = key.replace(/\s+/g, '')
            return sorted.filter((s) => {
              const title = sourceTitleKey(s.title)
              return (
                title.includes(key) ||
                title.replace(/\s+/g, '').includes(compact)
              )
            })
          })()
        : sorted
    if (!justAddedSourceId) return filtered
    const added = filtered.find((s) => s.id === justAddedSourceId)
    if (!added) return filtered
    return [added, ...filtered.filter((s) => s.id !== justAddedSourceId)]
  }, [
    allSources,
    homeBrowseNav,
    hasActiveSearch,
    tagSearch,
    justAddedSourceId,
  ])

  const sourceCategoryShelves = useMemo(
    () => groupSourcesByCategory(sourcesForLinkModeRail),
    [sourcesForLinkModeRail],
  )

  const sourceBookshelfShelves = useMemo(
    () => groupSourcesByBookshelf(sourcesForLinkModeRail, bookshelves),
    [sourcesForLinkModeRail, bookshelves],
  )

  const sourceGroupedShelves =
    linksViewMode === 'shelf' ? sourceBookshelfShelves : sourceCategoryShelves

  const groupedShelfUncategorizedLabel =
    linksViewMode === 'shelf'
      ? SOURCE_SHELF_NONE
      : SOURCE_CATEGORY_UNCategorized

  const sourcesForAllLinksView = useMemo(
    () => sortSourcesForAllLinksView(sourcesForLinkModeRail),
    [sourcesForLinkModeRail],
  )

  const allViewHasBooks = useMemo(
    () =>
      sourcesForAllLinksView.some((source) => !isSourceViewNoneId(source.id)),
    [sourcesForAllLinksView],
  )
  const allViewHasFolders = foldersForFileView.length > 0
  const allViewStacked = allViewHasBooks && allViewHasFolders

  const maxBookStandingMm = useMemo(() => {
    let max = 0
    for (const s of sourcesForLinkModeRail) {
      const mm = bookStandingHeightMm(s)
      if (mm && mm > max) max = mm
    }
    return max
  }, [sourcesForLinkModeRail])

  const maxLinkSourceSpineHeight = useMemo(() => {
    let max = 0
    for (const s of sourcesForLinkModeRail) {
      const measured = measuredSpineSizeById[s.id]?.height ?? 0
      const stored = s.spine_image_height ?? 0
      const h = measured > 0 ? measured : stored
      if (h > max) max = h
    }
    return max || 560
  }, [sourcesForLinkModeRail, measuredSpineSizeById])

  const spineHeightMaxFor = useCallback(
    (source: SourceRow) =>
      bookStandingHeightMm(source) && maxBookStandingMm
        ? maxBookStandingMm
        : maxLinkSourceSpineHeight,
    [maxBookStandingMm, maxLinkSourceSpineHeight],
  )

  const rememberSpineSize = useCallback(
    (sourceId: string, size: { width: number; height: number }) => {
      setMeasuredSpineSizeById((prev) => {
        const old = prev[sourceId]
        if (
          old &&
          old.width === size.width &&
          old.height === size.height
        ) {
          return prev
        }
        return { ...prev, [sourceId]: size }
      })
    },
    [],
  )

  const tagMemoCounts = useMemo(
    () => new Map(Object.entries(tagMemoCountById)),
    [tagMemoCountById],
  )

  const parentTreeMemoCounts = useMemo(
    () => new Map(Object.entries(parentTreeMemoCountById)),
    [parentTreeMemoCountById],
  )

  const notesByDateGroups = useMemo(
    () => groupNotesByDate(notes),
    [notes],
  )

  const showBrowseRail =
    !showBootstrap &&
    homeDataReady &&
    !loadError &&
    (homeBrowseNav === 'links'
      ? hasActiveSearch || sourcesForLinkModeRail.length > 0
      : homeBrowseNav === 'tags'
        ? hasActiveSearch ||
          tagsForTagModeRail.length > 0 ||
          tagViewNoneMemoCount > 0
        : !hasActiveSearch &&
          (homeBrowseNav === 'books'
            ? true
            : homeBrowseNav === 'dates'
              ? notes.length > 0
              : false))

  const effectiveShowBrowseRail =
    showBrowseRail &&
    !tagFilterFocusBoard &&
    !tagViewDrillDown &&
    !booksTagFocusBoard

  const linksSourceMemosOpen = Boolean(
    homeBrowseNav === 'links' && selectedSourceId && !hasActiveSearch,
  )

  const showLinksViewModeTabs = Boolean(
    homeBrowseNav === 'links' &&
      effectiveShowBrowseRail &&
      !linksSourceMemosOpen,
  )

  const showBooksMemoViewTabs = Boolean(
    ((homeBrowseNav === 'books' && booksRailExpandedParentId) ||
      linksSourceMemosOpen) &&
      effectiveShowBrowseRail &&
      !hasActiveSearch,
  )

  const showTagViewDetail = Boolean(
    homeBrowseNav === 'tags' &&
      tagViewDrillDown &&
      selectedTagId &&
      !hasActiveSearch,
  )

  const tagViewDetailLabel =
    selectedTagId === TAG_VIEW_NONE_ID
      ? '태그 없음'
      : selectedTag
        ? formatHashtagLabel(selectedTag.name)
        : '태그'

  const showBooksFolderNotesInRail = Boolean(
    homeBrowseNav === 'books' &&
      booksRailExpandedParentId &&
      selectedTagId === booksRailExpandedParentId &&
      !booksTagFocusBoard &&
      showBrowseRail &&
      !tagFilterFocusBoard &&
      !tagViewDrillDown &&
      !hasActiveSearch,
  )

  const showTagFilteredNoteBoard = Boolean(
    selectedTagId &&
      !showBooksFolderNotesInRail &&
      !(homeBrowseNav === 'tags' && effectiveShowBrowseRail) &&
      (tagViewDrillDown ||
        tagFilterFocusBoard ||
        booksTagFocusBoard ||
        hasActiveSearch ||
        !showBrowseRail ||
        !isSelectedTagShownInBrowseRail(
          homeBrowseNav === 'books' ? 'books' : tagFilterNav,
          selectedTagId,
          tagsForTagModeRail,
          parentTagsForRail,
        )),
  )

  const showRailViewport =
    !showBootstrap && (effectiveShowBrowseRail || showSearchRail)

  /** 책장 — 메뉴·검색·책 추가를 항상 보이는 하단 막대에 둠 */
  const showShelfDock =
    (homeBrowseNav === 'links' || homeBrowseNav === 'books') &&
    !selectedSourceId &&
    !booksRailExpandedParentId &&
    !showBootstrap

  /** 책장 검색창은 책장 위에 항상 둔다 */
  const shelfSearchOpen = showShelfDock

  /** 검색어가 있을 때만 전체에서 찾는다 */
  const linksShelfViewMode =
    homeBrowseNav === 'links' && !selectedSourceId && hasActiveSearch
      ? 'all'
      : linksViewMode

  const browseRailAriaLabel =
    homeBrowseNav === 'books'
      ? '폴더'
      : homeBrowseNav === 'tags'
        ? '태그'
        : homeBrowseNav === 'dates'
          ? '날짜'
          : homeBrowseNav === 'links'
          ? linksShelfViewMode === 'all'
            ? '전체'
            : linksShelfViewMode === 'shelf'
              ? '개인'
              : '분류'
          : '출처'

  const browseRailIndexItems = useMemo(() => {
    if (homeBrowseNav === 'tags') return tagsForTagModeRail
    if (homeBrowseNav === 'books' && !booksRailExpandedParentId) {
      return parentTagsForRail
    }
    if (homeBrowseNav === 'links') {
      const grouped =
        linksViewMode === 'shelf' ? sourceBookshelfShelves : sourceCategoryShelves
      return grouped.map((shelf) => ({
        id: shelf.categoryKey,
        name: shelf.category,
      }))
    }
    return []
  }, [
    homeBrowseNav,
    tagsForTagModeRail,
    booksRailExpandedParentId,
    parentTagsForRail,
    linksViewMode,
    sourceCategoryShelves,
    sourceBookshelfShelves,
  ])

  const browseRailIndexNoun =
    homeBrowseNav === 'books'
      ? ('폴더' as const)
      : homeBrowseNav === 'links'
        ? linksViewMode === 'shelf'
          ? ('책장' as const)
          : ('분야' as const)
        : ('태그' as const)

  const showBrowseRailIndex = false

  const scrollToBrowseRailIndex = useCallback(
    (key: TagRailIndexKey) => {
      const itemId = firstRailItemIdForIndexKey(browseRailIndexItems, key)
      if (!itemId) return
      const slot = tagSpineSlotRefs.current.get(itemId)
      if (!slot) return

      if (
        homeBrowseNav === 'tags' ||
        homeBrowseNav === 'links' ||
        homeBrowseNav === 'books'
      ) {
        const scroller = parentTagRailScrollRef.current
        if (!scroller) return
        const scrollerRect = scroller.getBoundingClientRect()
        const slotRect = slot.getBoundingClientRect()
        scroller.scrollTo({
          top: scroller.scrollTop + slotRect.top - scrollerRect.top - 12,
          behavior: 'smooth',
        })
        return
      }

      const scroller =
        parentTagRailScrollRef.current ?? parentTagRailSectionRef.current
      if (!scroller) return
      const scrollerRect = scroller.getBoundingClientRect()
      const slotRect = slot.getBoundingClientRect()
      scroller.scrollTo({
        left: scroller.scrollLeft + slotRect.left - scrollerRect.left - 12,
        behavior: 'smooth',
      })
    },
    [browseRailIndexItems, homeBrowseNav],
  )

  const showHomeTagGrid = Boolean(
    (selectedTagId || selectedSourceId) &&
      booksMemoViewMode !== 'page' &&
      !effectiveShowBrowseRail &&
      !showSearchRail &&
      !showTagViewDetail,
  )
  const showHomeSourceGrid = Boolean(selectedSourceId) && !effectiveShowBrowseRail

  const showHomeCompactHeader =
    !showHomeTagGrid && !showHomeSourceGrid && !effectiveShowBrowseRail

  /** 태그·출처 필터 pill 바 (검색은 헤더 입력창) */
  const showHomeFilterBar = Boolean(
    (selectedSource && !effectiveShowBrowseRail) ||
      (selectedTag &&
        showTagFilteredNoteBoard &&
        !showTagViewDetail &&
        !booksTagFocusBoard &&
        (tagFilterFocusBoard ||
          hasActiveSearch ||
          !effectiveShowBrowseRail)),
  )

  const showHeaderSearch = searchOpen

  const showHomeTopTagSearch = Boolean(
    showHeaderSearch ||
      showHomeFilterBar ||
      showHomeTagGrid ||
      (showHomeSourceGrid && !loading && allSources.length > 0 && !selectedTagId),
  )

  const showFolderListAdds =
    homeBrowseNav === 'books' &&
    !booksRailExpandedParentId &&
    !hasActiveSearch

  /** 책(상위태그) 뷰에서 상위 미선택 시 + → 북스파인(상위태그 추가) */
  const showAddParentTagCompose =
    homeBrowseNav === 'books' &&
    !hasActiveSearch &&
    resolveAddNoteParentTagId(
      homeBrowseNav,
      selectedTagId,
      booksRailExpandedParentId,
      allTags,
      tagParentLinks,
    ) === null

  /** 출처 뷰에서 출처 미선택 시 + → 책 검색 추가 */
  const showAddBookCompose =
    homeBrowseNav === 'links' && !hasActiveSearch && !selectedSourceId

  /** 폴더 목록 — 메뉴·검색·폴더 추가·메모 추가를 같은 하단 막대에 둠 */
  const showFolderDock = false

  /** 태그 뷰 — 홈·검색·메모 추가를 같은 하단 막대에 둠. 태그 메모 화면도 같은 막대. */
  const showTagDock = homeBrowseNav === 'tags' && !showBootstrap

  const selectedOpenSpineId = useMemo(() => {
    if (homeBrowseNav === 'books') return booksRailExpandedParentId
    if (homeBrowseNav === 'tags') return selectedTagId
    if (homeBrowseNav === 'links') return null
    if (homeBrowseNav === 'dates') return selectedDateKey
    return null
  }, [
    homeBrowseNav,
    booksRailExpandedParentId,
    selectedTagId,
    selectedSourceId,
    selectedDateKey,
  ])

  const railSectionOpen = Boolean(selectedOpenSpineId)

  const railEditContext = useMemo((): RailEditContext | null => {
    if (!effectiveShowBrowseRail || hasActiveSearch) return null

    if (homeBrowseNav === 'books') {
      if (booksRailExpandedParentId) {
        const parent = allTags.find((t) => t.id === booksRailExpandedParentId)
        if (parent) return { kind: 'parent', tag: parent }
      }
      if (selectedTagId) {
        const tag = allTags.find((t) => t.id === selectedTagId)
        if (tag && isBooksRailParentTag(tag, allTags, tagParentLinks)) {
          return { kind: 'parent', tag }
        }
      }
      return null
    }

    if (homeBrowseNav === 'tags') {
      if (
        !selectedTagId ||
        selectedTagId === TAG_VIEW_NONE_ID
      ) {
        return null
      }
      const tag = allTags.find((t) => t.id === selectedTagId)
      return tag ? { kind: 'tag', tag } : null
    }

    if (homeBrowseNav === 'links') {
      if (selectedTagId) {
        const tag = allTags.find((t) => t.id === selectedTagId)
        if (tag) return { kind: 'tag', tag }
      }
      if (selectedSourceId) {
        if (isSourceViewNoneId(selectedSourceId)) return null
        const source = allSources.find((s) => s.id === selectedSourceId)
        if (source) return { kind: 'source', source }
      }
      return null
    }

    return null
  }, [
    effectiveShowBrowseRail,
    hasActiveSearch,
    homeBrowseNav,
    selectedTagId,
    booksRailExpandedParentId,
    selectedSourceId,
    allTags,
    allSources,
    tagParentLinks,
  ])

  const railSettingsLabel = useMemo(() => {
    if (!railEditContext) return '설정'
    if (railEditContext.kind === 'parent') return '메인 태그 수정'
    if (railEditContext.kind === 'tag') return '태그 수정'
    return '출처 수정'
  }, [railEditContext])

  const openRailSettings = useCallback(() => {
    if (!railEditContext) return
    setRailEditingParentTag(null)
    setRailEditingTag(null)
    setRailEditingSource(null)
    if (railEditContext.kind === 'parent') {
      setRailEditingParentTag(railEditContext.tag)
    } else if (railEditContext.kind === 'tag') {
      setRailEditingTag(railEditContext.tag)
    } else {
      setRailEditingSource(railEditContext.source)
    }
  }, [railEditContext])

  const openTagViewDetailEdit = useCallback(() => {
    if (!selectedTag || selectedTagId === TAG_VIEW_NONE_ID) return
    setRailEditingSource(null)
    setRailEditingTag(null)
    setRailEditingParentTag(null)
    if (isBooksRailParentTag(selectedTag, allTags, tagParentLinks)) {
      setRailEditingParentTag(selectedTag)
    } else {
      setRailEditingTag(selectedTag)
    }
  }, [selectedTag, selectedTagId, allTags, tagParentLinks])

  const parentTagRailSectionRef = useRef<HTMLElement>(null)
  const parentTagRailScrollRef = useRef<HTMLDivElement>(null)
  const tagSpineSlotRefs = useRef(new Map<string, HTMLElement>())
  const openTracksRef = useRef<HTMLDivElement>(null)
  const openParentSpineRef = useRef<HTMLLIElement>(null)

  useLayoutEffect(() => {
    if (!justAddedSourceId) return
    const slot = tagSpineSlotRefs.current.get(justAddedSourceId)
    slot?.scrollIntoView({ inline: 'start', block: 'nearest', behavior: 'smooth' })
  }, [justAddedSourceId, sourcesForAllLinksView, sourceCategoryShelves])

  useLayoutEffect(() => {
    const section = parentTagRailSectionRef.current
    if (!section) return

    if (
      homeBrowseNavRef.current === 'tags' ||
      homeBrowseNavRef.current === 'books'
    ) {
      section.style.removeProperty('--parent-open-slot-width')
      return
    }

    const scroller = parentTagRailScrollRef.current ?? section

    if (!selectedOpenSpineId) {
      section.style.removeProperty('--parent-open-slot-width')
      return
    }

    const applyOpenWidth = () => {
      section.style.setProperty(
        '--parent-open-slot-width',
        `${scroller.clientWidth}px`,
      )
    }

    const alignOpenSpine = () => {
      const openSlot = openParentSpineRef.current
      if (!openSlot) return
      const scrollerRect = scroller.getBoundingClientRect()
      const slotRect = openSlot.getBoundingClientRect()
      scroller.scrollLeft += slotRect.left - scrollerRect.left
    }

    applyOpenWidth()
    alignOpenSpine()

    const ro = new ResizeObserver(() => {
      applyOpenWidth()
      alignOpenSpine()
    })
    ro.observe(scroller)

    return () => {
      ro.disconnect()
      section.style.removeProperty('--parent-open-slot-width')
    }
  }, [selectedOpenSpineId])

  useLayoutEffect(() => {
    const scroller =
      parentTagRailScrollRef.current ?? parentTagRailSectionRef.current
    scroller?.scrollTo({ left: 0 })
  }, [homeBrowseNav])

  useParentRailHorizontalTouch(
    parentTagRailScrollRef,
    openTracksRef,
    railSectionOpen &&
      !booksParentRailLocked &&
      homeBrowseNav !== 'links' &&
      homeBrowseNav !== 'books',
  )

  function openAddParentTag() {
    if (!canUseCompose) return
    setAddParentTagRailOpen(true)
  }

  async function openAddNote(seed?: AddNotePasteSeed) {
    if (!canUseCompose) return
    const keepSource = Boolean(
      homeBrowseNav === 'links' &&
        selectedSourceId &&
        !isSourceViewNoneId(selectedSourceId),
    )
    setAddNotePasteSeed(
      seed
        ? { ...seed, sourceTitle: keepSource ? null : seed.sourceTitle }
        : null,
    )
    setAddNoteOpen(true)
    if (!showFolderListAdds) return
    try {
      await ensureDefaultFolder()
    } catch (e) {
      setSaveError(
        supabaseErrorMessage(e, '기본 폴더를 만들지 못했습니다.'),
      )
    }
  }

  function closeAddNote() {
    setAddNoteOpen(false)
    setAddNotePasteSeed(null)
  }

  function toggleAddNote() {
    if (!addNoteOpen) void openAddNote()
  }

  const pasteCatcherRef = useRef<HTMLTextAreaElement>(null)
  const pasteComposeRef = useRef({
    enabled: false,
    open: openAddNote,
  })
  pasteComposeRef.current = {
    enabled:
      canUseCompose &&
      !homeHubOpen &&
      !pinnedBoardOpen &&
      !addNoteOpen &&
      !editingNote &&
      !viewingNote &&
      !addBookModalOpen &&
      !accountModalOpen &&
      !addParentTagRailOpen &&
      !railEditingSource &&
      !railEditingTag &&
      !railEditingParentTag &&
      (homeBrowseNav === 'links' || homeBrowseNav === 'books'),
    open: openAddNote,
  }

  useEffect(() => {
    let swallowPasteUntil = 0

    function openFromClipboardRaw(raw: string): boolean {
      const seed = noteTextFromClipboard(raw)
      if (!seed) return false
      swallowPasteUntil = Date.now() + 600
      void pasteComposeRef.current.open(seed)
      pasteCatcherRef.current?.blur()
      return true
    }

    function clipboardRawFromEvent(e: ClipboardEvent): string {
      return (
        e.clipboardData?.getData('text/plain') ||
        clipboardHtmlToPlainMemoText(
          e.clipboardData?.getData('text/html') ?? '',
        )
      )
    }

    function onKeyDown(e: KeyboardEvent) {
      if (!isPasteHotkey(e)) return
      if (!pasteComposeRef.current.enabled) return
      if (
        isTypingPasteTarget(e.target) ||
        isTypingPasteTarget(document.activeElement)
      ) {
        return
      }
      const catcher = pasteCatcherRef.current
      if (catcher) {
        catcher.value = ''
        catcher.focus({ preventScroll: true })
      }
      if (!navigator.clipboard?.readText) return
      void navigator.clipboard
        .readText()
        .then((text) => {
          if (!pasteComposeRef.current.enabled) return
          openFromClipboardRaw(text)
        })
        .catch(() => {
          /* 이어지는 paste 이벤트가 처리 */
        })
    }

    function onPaste(e: ClipboardEvent) {
      if (Date.now() < swallowPasteUntil) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      if (!pasteComposeRef.current.enabled) return
      if (isTypingPasteTarget(e.target)) return
      const raw = clipboardRawFromEvent(e)
      if (!openFromClipboardRaw(raw)) return
      e.preventDefault()
      e.stopPropagation()
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('paste', onPaste, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('paste', onPaste, true)
    }
  }, [])

  function toggleSearch() {
    if (searchOpen || hasActiveSearch) {
      clearMainSearch()
      searchInputRef.current?.blur()
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      return
    }
    setSearchOpen(true)
  }

  useEffect(() => {
    if (showFolderListSearch) return
    setFolderListSearchOpen(false)
    setFolderListQuery('')
  }, [showFolderListSearch])

  useEffect(() => {
    if (homeBrowseNav !== 'books' || booksRailExpandedParentId) return
    setHomeBrowseNav('links')
    setTagFilterNav('links')
    tagFilterNavRef.current = 'links'
  }, [homeBrowseNav, booksRailExpandedParentId])

  useEffect(() => {
    if (!folderListSearchOpen) return
    const timer = window.setTimeout(() => folderListSearchRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [folderListSearchOpen])

  function handleSearchChange(v: string) {
    if (normalizeTagInput(v).length > 0) {
      setSelectedTagId(null)
      setSelectedSourceId(null)
    }
    setTagSearch(v)
  }

  function handleSearchTagSelect(tagId: string) {
    openTagInTagDetailView(tagId)
  }

  if (
    !homeHubOpen &&
    !pinnedBoardOpen &&
    !homeDataReady &&
    loading &&
    !loadError
  ) {
    return (
      <AppSplashScreen
        message="태그와 메모를 불러오는 중…"
        where="HomePage · initial-data-load"
      />
    )
  }

  return (
    <div
      className={
        homeHubOpen ? 'home-layout home-layout--hub-font' : 'home-layout'
      }
    >
      <textarea
        ref={pasteCatcherRef}
        data-paste-catcher=""
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        inputMode="none"
      />
      {loadError ? (
        <div className="setup-banner" role="status">
          <p className="setup-banner-title">데이터를 불러오지 못했습니다</p>
          <p className="setup-banner-text">
            Supabase 연결·테이블·권한(RLS) 문제일 수 있습니다. 대시보드{' '}
            <strong>SQL Editor</strong>에서{' '}
            <code className="inline-code">supabase/migrations/001_notes_tags.sql</code>
            {' '}및{' '}
            <code className="inline-code">009_sources.sql</code>
            {' '}을 실행했는지,{' '}
            <code className="inline-code">.env</code>의 URL·키가 같은 프로젝트인지
            확인하세요.
          </p>
          <p className="setup-banner-tech">{loadError}</p>
          <button
            type="button"
            className="setup-retry"
            disabled={loading}
            onClick={() => void loadData({ showGridLoading: true })}
          >
            다시 불러오기
          </button>
        </div>
      ) : null}

      {searchError && !loadError ? (
        <div className="setup-banner" role="alert">
          <p className="setup-banner-title">검색하지 못했습니다</p>
          <p className="setup-banner-text">{searchError}</p>
          <button
            type="button"
            className="setup-retry"
            onClick={() => setSearchError(null)}
          >
            닫기
          </button>
        </div>
      ) : null}

      <AlertModal
        open={Boolean(saveError && !showBootstrap)}
        title="저장하지 못했습니다"
        message={saveError ?? ''}
        onClose={() => setSaveError(null)}
      />

      {pinnedBoardOpen ? (
        <PinnedNotesBoard
          error={pinnedNotesError}
          onBack={closePinnedBoard}
        >
          <InlineRailNotesPanel
            tagLabel="즐겨찾기"
            tagId=""
            tagCatalog={tagCatalogMap}
            sourceCatalog={sourceCatalogMap}
            notes={pinnedNotes}
            loading={pinnedNotesLoading}
            onView={openEditNote}
            onTagFilter={(tagId) => {
              setPinnedBoardOpen(false)
              setPinnedNotesError(null)
              setHomeHubOpen(false)
              openTagViewFromNote(tagId)
            }}
            sheetLayout
            sheetFolderMode
            emptyHint="즐겨찾기한 메모가 없어요."
          />
        </PinnedNotesBoard>
      ) : (
      <div
        className={
          showRailViewport ? 'home-rail-viewport' : 'home-page-shell'
        }
      >
        {!showBootstrap ? (
          <header className="home-top-chrome">
            <div className="home-top-chrome-start">
              {showShelfDock || showFolderDock || showTagDock ? null : (
              <button
                type="button"
                className={
                  homeBrowseNav === 'links' ||
                  (homeBrowseNav === 'books' && booksRailExpandedParentId) ||
                  (homeBrowseNav === 'tags' && tagViewDrillDown)
                    ? 'shelf-dock-btn'
                    : 'home-hub-back'
                }
                aria-label={
                  showBooksMemoViewTabs
                    ? '홈'
                    : (homeBrowseNav === 'books' && booksRailExpandedParentId) ||
                        (homeBrowseNav === 'links' && selectedSourceId) ||
                        (homeBrowseNav === 'tags' && tagViewDrillDown)
                      ? '뒤로'
                      : '메뉴'
                }
                onClick={() => {
                  if (showBooksMemoViewTabs) {
                    returnToHomeHub()
                    return
                  }
                  if (
                    homeBrowseNav === 'books' &&
                    booksRailExpandedParentId
                  ) {
                    collapseBooksParentRail()
                    return
                  }
                  if (homeBrowseNav === 'links' && selectedSourceId) {
                    collapseLinksSourceRail()
                    return
                  }
                  if (homeBrowseNav === 'tags' && tagViewDrillDown) {
                    goBackToTagList()
                    return
                  }
                  returnToHomeHub()
                }}
              >
                {showBooksMemoViewTabs ? (
                  <img
                    src={homeMenuIconUrl}
                    alt=""
                    className="btn--icon-img"
                    width={22}
                    height={22}
                    decoding="async"
                  />
                ) : (homeBrowseNav === 'books' && booksRailExpandedParentId) ||
                (homeBrowseNav === 'links' && selectedSourceId) ||
                (homeBrowseNav === 'tags' && tagViewDrillDown) ? (
                  <img
                    src={backIconUrl}
                    alt=""
                    className="btn--icon-img"
                    width={22}
                    height={22}
                    decoding="async"
                  />
                ) : homeBrowseNav === 'links' ? (
                  <img
                    src={homeMenuIconUrl}
                    alt=""
                    className="btn--icon-img"
                    width={22}
                    height={22}
                    decoding="async"
                  />
                ) : (
                  '메뉴'
                )}
              </button>
              )}
            </div>
            {showLinksViewModeTabs ? (
              <div className="home-top-chrome-center">
                <div className="home-bottom-links-mode">
                  <ModalSegmentTabs
                    tabs={LINKS_VIEW_TABS}
                    activeId={linksShelfViewMode}
                    onChange={(id) =>
                      setLinksViewMode(id as LinksViewMode)
                    }
                    ariaLabel="출처 보기 방식"
                  />
                </div>
              </div>
            ) : showBooksMemoViewTabs ? (
              <div className="home-top-chrome-center">
                <div className="memo-view-dock">
                  <button
                    type="button"
                    className="shelf-dock-btn"
                    aria-label={
                      booksMemoViewMode === 'page' ? '스크롤 보기' : '깜지 보기'
                    }
                    title={
                      booksMemoViewMode === 'page' ? '스크롤 보기' : '깜지 보기'
                    }
                    onClick={() =>
                      setBooksMemoViewMode((mode) =>
                        mode === 'page' ? 'scroll' : 'page',
                      )
                    }
                  >
                    <img
                      src={
                        booksMemoViewMode === 'page'
                          ? memoViewScrollIconUrl
                          : memoViewKkamjiIconUrl
                      }
                      alt=""
                      width={20}
                      height={20}
                      decoding="async"
                    />
                  </button>
                  {booksMemoViewMode === 'page' ? (
                    <>
                      <button
                        type="button"
                        className="shelf-dock-btn"
                        aria-label="이전 장"
                        title="이전 장"
                        disabled={!kkamjiPageNav?.canPrev}
                        onClick={() => kkamjiPageNav?.goPrev()}
                      >
                        <img
                          src={kkamjiCaretLeftUrl}
                          alt=""
                          width={20}
                          height={20}
                          decoding="async"
                        />
                      </button>
                      <button
                        type="button"
                        className="shelf-dock-btn"
                        aria-label="다음 장"
                        title="다음 장"
                        disabled={!kkamjiPageNav?.canNext}
                        onClick={() => kkamjiPageNav?.goNext()}
                      >
                        <img
                          src={kkamjiCaretRightUrl}
                          alt=""
                          width={20}
                          height={20}
                          decoding="async"
                        />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className="home-top-chrome-end">
              {showShelfDock || showFolderDock || showTagDock ? null : (
              <HomeQuickActionButtons
                canUseCompose={canUseCompose}
                addNoteOpen={addNoteOpen}
                showAddParentTagCompose={showAddParentTagCompose}
                showAddBookCompose={showAddBookCompose}
                searchActive={searchOpen || hasActiveSearch}
                user={user}
                showAccount={false}
                showSearch={
                  homeBrowseNav !== 'books' && !linksSourceMemosOpen
                }
                showRailSettings={railEditContext?.kind === 'tag'}
                railSettingsLabel={railSettingsLabel}
                onOpenRailSettings={openRailSettings}
                onToggleSearch={() => toggleSearch()}
                onToggleAddNote={() => toggleAddNote()}
                onAddParentTag={() => openAddParentTag()}
                onAddBook={() => setAddBookModalOpen(true)}
                onOpenAccount={() => setAccountModalOpen(true)}
                hideAddButton={showFolderListSearch && folderListSearchOpen}
                showFolderListAdds={showFolderListAdds}
              />
              )}
            </div>
          </header>
        ) : null}

        {showShelfDock ? (
          <div className="shelf-dock" role="toolbar" aria-label="책장">
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="메뉴"
              title="메뉴"
              onClick={() => returnToHomeHub()}
            >
              <img
                src={homeMenuIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="책 추가"
              title="책 추가"
              disabled={!canUseCompose}
              onClick={() => setAddBookModalOpen(true)}
            >
              <img
                src={bookAddIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="폴더 추가"
              title="폴더 추가"
              disabled={!canUseCompose}
              onClick={() => openAddParentTag()}
            >
              <img
                src={folderDockIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="태그"
              title="태그"
              onClick={() => {
                dismissShelfSearch()
                selectBrowseNav('tags')
              }}
            >
              <img
                src={tagViewDockIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="내 계정"
              title="내 계정"
              disabled={!user}
              onClick={() => setAccountModalOpen(true)}
            >
              <img
                src={userCircleIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className={`shelf-dock-btn${
                addNoteOpen ? ' shelf-dock-btn--active' : ''
              }`}
              aria-label="메모 추가"
              title="메모 추가"
              disabled={!canUseCompose}
              onClick={() => toggleAddNote()}
            >
              <img
                src={noteAddIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
          </div>
        ) : null}

        {showFolderDock ? (
          <div className="shelf-dock" role="toolbar" aria-label="폴더">
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="메뉴"
              title="메뉴"
              onClick={() => returnToHomeHub()}
            >
              <img
                src={homeMenuIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className={`shelf-dock-btn${
                folderListSearchOpen ? ' shelf-dock-btn--active' : ''
              }`}
              aria-label={folderListSearchOpen ? '검색 닫기' : '검색 열기'}
              title={folderListSearchOpen ? '검색 닫기' : '검색'}
              onClick={() => {
                setFolderListSearchOpen((open) => {
                  if (open) setFolderListQuery('')
                  return !open
                })
              }}
            >
              <img
                src={searchGlassIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label="폴더 추가"
              title="폴더 추가"
              disabled={!canUseCompose}
              onClick={() => openAddParentTag()}
            >
              <img
                src={folderDockIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className={`shelf-dock-btn${
                addNoteOpen ? ' shelf-dock-btn--active' : ''
              }`}
              aria-label="메모 추가"
              title="메모 추가"
              disabled={!canUseCompose}
              onClick={() => toggleAddNote()}
            >
              <img
                src={noteAddIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
          </div>
        ) : null}

        {showTagDock ? (
          <div className="shelf-dock" role="toolbar" aria-label="태그">
            <button
              type="button"
              className="shelf-dock-btn"
              aria-label={tagViewDrillDown ? '이전 화면으로' : '폴더 뷰로 돌아가기'}
              title="뒤로"
              onClick={() => {
                if (tagViewDrillDown) goBackToTagList()
                else selectBrowseNav('links')
              }}
            >
              <img
                src={backIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className={`shelf-dock-btn${
                searchOpen || hasActiveSearch ? ' shelf-dock-btn--active' : ''
              }`}
              aria-label={searchOpen || hasActiveSearch ? '검색 닫기' : '검색 열기'}
              title={searchOpen || hasActiveSearch ? '검색 닫기' : '검색'}
              disabled={!canUseCompose}
              onClick={() => toggleSearch()}
            >
              <img
                src={searchGlassIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
            <button
              type="button"
              className={`shelf-dock-btn${
                addNoteOpen ? ' shelf-dock-btn--active' : ''
              }`}
              aria-label="메모 추가"
              title="메모 추가"
              disabled={!canUseCompose}
              onClick={() => toggleAddNote()}
            >
              <img
                src={noteAddIconUrl}
                alt=""
                width={20}
                height={20}
                decoding="async"
              />
            </button>
          </div>
        ) : null}

        {showBooksMemoViewTabs ? (
          <h2 className="home-folder-open-title">
            {homeBrowseNav === 'links'
              ? displaySourceTitle(selectedSource?.title ?? '')
              : selectedTag
                ? displayTagName(selectedTag.name)
                : '폴더'}
          </h2>
        ) : null}

        {!showBootstrap && showHomeTopTagSearch && !shelfSearchOpen ? (
          <>
            <header
            className={[
              showHomeFilterBar || (showHomeTagGrid && showTagFilteredNoteBoard)
                ? 'home-top-tag-search home-top-tag-search--with-note-board'
                : 'home-top-tag-search',
              !showHomeTagGrid ? 'home-top-tag-search--no-tag-grid' : '',
              showHomeCompactHeader ? 'home-top-tag-search--compact' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <div className="home-top-tag-search-inner">
              {showHeaderSearch ? (
                <div className="home-header-search-row">
                  <div className="home-header-search-slot">
                    <HomeInlineSearchField
                      inputRef={searchInputRef}
                      value={tagSearch}
                      onChange={handleSearchChange}
                      placeholder={
                        homeBrowseNav === 'links'
                          ? '책 이름 검색'
                          : homeBrowseNav === 'tags'
                            ? '태그 이름 또는 날짜'
                            : '태그·메모 검색 (이름, 본문, 출처)'
                      }
                      ariaLabel={
                        homeBrowseNav === 'links'
                          ? '책 이름 검색'
                          : homeBrowseNav === 'tags'
                            ? '태그 이름 또는 날짜 검색'
                            : '태그·메모 검색'
                      }
                    />
                  </div>
                </div>
              ) : null}
              {showHomeFilterBar ? (
                <div
                  className={`home-filter-mode${
                    selectedTag && showTagFilteredNoteBoard
                      ? ' home-filter-mode--tag'
                      : ' home-filter-mode--source'
                  }`}
                  role="status"
                >
                  {selectedTag && showTagFilteredNoteBoard ? (
                    <>
                      <div className="home-filter-mode-tag-main">
                        {hasActiveSearch ? (
                          <span className="home-filter-mode-search-context">
                            「{normalizeTagInput(tagSearch)}」 검색
                          </span>
                        ) : null}
                        <span className="home-filter-mode-tag-pill">
                          {displayTagName(selectedTag.name)}
                        </span>
                        <span className="home-filter-mode-tag-desc">
                          {selectedTagIsParent
                            ? '이 상위 태그·하위 태그가 붙은 메모'
                            : '이 태그가 붙은 메모만'}
                        </span>
                      </div>
                      <div className="home-filter-mode-clear-group">
                        <button
                          type="button"
                          className="home-filter-mode-clear"
                          onClick={() => clearTagFilter()}
                        >
                          {hasActiveSearch ? '태그 선택 해제' : '필터 해제'}
                        </button>
                        {hasActiveSearch ? (
                          <button
                            type="button"
                            className="home-filter-mode-clear"
                            onClick={() => clearMainSearch()}
                          >
                            검색 지우기
                          </button>
                        ) : null}
                      </div>
                    </>
                  ) : selectedSource ? (
                    <>
                      <div className="home-filter-mode-source-main">
                        <span
                          className="home-filter-mode-source-pill"
                          title={displaySourceTitle(selectedSource.title)}
                        >
                          <span className="home-filter-mode-source-icon" aria-hidden="true">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                            </svg>
                          </span>
                          <span className="home-filter-mode-source-pill-label">
                            {displaySourceTitle(selectedSource.title)}
                          </span>
                        </span>
                        <span className="home-filter-mode-source-desc">
                          이 출처의 메모만
                        </span>
                      </div>
                      <button
                        type="button"
                        className="home-filter-mode-clear"
                        onClick={() => clearSourceFilter()}
                      >
                        필터 해제
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
              <section
                className={`tag-grid-section${
                  showHomeTagGrid ? '' : ' tag-grid-section--hidden'
                }`}
                aria-hidden={showHomeTagGrid ? undefined : true}
                aria-label={
                  selectedSourceId ? '이 출처 메모의 태그' : '내 태그'
                }
              >
                {loading && !homeDataInitialLoadDoneRef.current ? (
                  <HomeTagGridLoadingHint />
                ) : selectedSourceId &&
                  sourcePullLoading &&
                  notesForSelectedSource.length === 0 ? (
                  <HomeTagGridLoadingHint />
                ) : displayTags.length === 0 ? (
                  <p className="notes-hint">
                    {selectedSourceId
                      ? '이 출처 메모에 붙은 태그가 없습니다.'
                      : hasActiveSearch
                        ? notesMatchingSearch.length > 0
                          ? '태그 검색 결과는 없습니다. 아래 메모·출처 결과를 확인해 보세요.'
                          : '검색 결과가 없습니다.'
                        : '태그가 없습니다.'}
                  </p>
                ) : (
                  <ul
                    className={
                      selectedTagId || selectedSourceId || addNoteOpen
                        ? `tag-grid tag-grid--single-row${
                            selectedTagId || selectedSourceId
                              ? ' tag-grid--has-selection'
                              : ''
                          }`
                        : 'tag-grid'
                    }
                  >
                    {tagsForGrid.map((t) => (
                      <li key={t.id}>
                        {selectedSourceId && !selectedTagId ? (
                          <span className="tag-grid-pill tag-grid-pill--context">
                            {displayTagName(t.name)}
                          </span>
                        ) : (
                          <button
                            ref={
                              selectedTagId === t.id ? selectedTagBtnRef : undefined
                            }
                            type="button"
                            className={`tag-grid-pill${
                              selectedTagId === t.id ? ' tag-grid-pill--selected' : ''
                            }`}
                            aria-pressed={selectedTagId === t.id}
                            aria-current={selectedTagId === t.id ? 'true' : undefined}
                            onClick={() => {
                              openTagInTagDetailView(t.id)
                            }}
                          >
                            {displayTagName(t.name)}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {showHomeSourceGrid &&
              !loading &&
              allSources.length > 0 &&
              !selectedTagId ? (
                <section className="source-grid-section" aria-label="내 출처">
                  <h3 className="source-grid-heading">내 출처</h3>
                  <ul
                    className={
                      selectedSourceId || addNoteOpen
                        ? `source-grid source-grid--single-row${
                            selectedSourceId ? ' source-grid--has-selection' : ''
                          }`
                        : 'source-grid'
                    }
                  >
                    {sourcesForGrid.map((s) => (
                      <li key={s.id}>
                        <button
                          ref={
                            selectedSourceId === s.id
                              ? selectedSourceBtnRef
                              : undefined
                          }
                          type="button"
                          className={`source-grid-pill${
                            selectedSourceId === s.id
                              ? ' source-grid-pill--selected'
                              : ''
                          }`}
                          title={displaySourceTitle(s.title)}
                          aria-pressed={selectedSourceId === s.id}
                          aria-current={selectedSourceId === s.id ? 'true' : undefined}
                          onClick={() => toggleSourceSelect(s.id)}
                        >
                          <span className="source-grid-pill-icon" aria-hidden="true">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="13"
                              height="13"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                            </svg>
                          </span>
                          <span className="source-grid-pill-label">
                            {displaySourceTitle(s.title)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              </div>
            </header>
          </>
        ) : null}

        <main
          className={`home-main home-main--tags${
            showBootstrap ? ' home-main--bootstrap' : ''
          }${effectiveShowBrowseRail || showSearchRail ? ' home-main--parent-rail-hero' : ''}`}
        >
          {showBootstrap ? (
            <section className="bootstrap-card" aria-label="첫 태그·메모 만들기">
              <p className="bootstrap-lead">
                아직 태그가 없습니다. 아래에서 태그와 메모를 만들면 목록에
                표시됩니다.
              </p>
              <div className={loadError ? 'composer-disabled-wrap' : undefined}>
                <div className="composer-stack">
                  <TagComposer
                    allTags={allTags}
                    selected={bootstrapTags}
                    onChange={(next) => {
                      setBootstrapTags(next)
                      setBootstrapFieldHint((h) => (h === 'tags' ? null : h))
                    }}
                    hint={
                      bootstrapFieldHint === 'tags' ? (
                        <p className="composer-field-hint" role="status">
                          태그를 추가해 주세요.
                        </p>
                      ) : undefined
                    }
                  />
                  <div className="composer-field">
                    <label className="composer-label" htmlFor="bootstrap-note">
                      메모
                    </label>
                    <MemoNoteEditor
                      id="bootstrap-note"
                      value={bootstrapBody}
                      onChange={(next) => {
                        setBootstrapBody(next)
                        setBootstrapFieldHint((h) =>
                          h === 'body' ? null : h,
                        )
                      }}
                      source={bootstrapSource?.title ?? ''}
                      onSourceChange={(title) => {
                        const t = title.trim()
                        setBootstrapSource(t ? { title: t } : null)
                      }}
                      placeholder="내용을 입력하세요"
                      rows={5}
                      disabled={!!loadError}
                      photos={bootstrapPhotos}
                      onPhotosChange={setBootstrapPhotos}
                    />
                    {bootstrapFieldHint === 'body' ? (
                      <p className="composer-field-hint" role="status">
                        메모를 입력해 주세요.
                      </p>
                    ) : null}
                  </div>
                  <SourceComposer
                    allSources={allSources}
                    selected={bootstrapSource}
                    onChange={setBootstrapSource}
                  />
                </div>
              </div>
              {saveError ? <p className="composer-error">{saveError}</p> : null}
              <button
                type="button"
                className={`btn btn--emphasis btn--block composer-save${
                  bootstrapSaveReady ? ' btn--composer-ready' : ''
                }`}
                disabled={loading || !!loadError || bootstrapSaving}
                onClick={() => void handleBootstrapSave()}
              >
                {bootstrapSaving ? '저장 중…' : '저장'}
              </button>
            </section>
          ) : null}

          {effectiveShowBrowseRail ? (
            <section
              ref={parentTagRailSectionRef}
              className={`parent-tag-rail-section${
                showBrowseRailIndex ? ' parent-tag-rail-section--with-index' : ''
              }${
                railSectionOpen && homeBrowseNav !== 'books'
                  ? ' parent-tag-rail-section--open'
                  : ''
              }${
                homeBrowseNav === 'tags' ? ' parent-tag-rail-section--tag-view' : ''
              }${
                homeBrowseNav === 'dates' ? ' parent-tag-rail-section--date-view' : ''
              }${
                homeBrowseNav === 'books' ? ' parent-tag-rail-section--books-view' : ''
              }${
                (homeBrowseNav === 'books' && !booksRailExpandedParentId) ||
                (homeBrowseNav === 'links' && !selectedSourceId)
                  ? ' parent-tag-rail-section--folder-shelf'
                  : ''
              }${
                homeBrowseNav === 'links' ? ' parent-tag-rail-section--links-view' : ''
              }${
                homeBrowseNav === 'links' && !selectedSourceId
                  ? ' parent-tag-rail-section--links-shelf'
                  : ''
              }${
                homeBrowseNav === 'links' &&
                linksShelfViewMode === 'all' &&
                !selectedSourceId
                  ? ' parent-tag-rail-section--links-all'
                  : ''
              }${
                (homeBrowseNav === 'links' && !selectedSourceId) ||
                (homeBrowseNav === 'books' && !booksRailExpandedParentId)
                  ? ' parent-tag-rail-section--shelf-dock'
                  : ''
              }`}
              aria-label={browseRailAriaLabel}
            >
              {showBrowseRailIndex ? (
                <HomeBrowseRailIndex
                  items={browseRailIndexItems}
                  itemNoun={browseRailIndexNoun}
                  onSelect={scrollToBrowseRailIndex}
                />
              ) : null}
              {homeBrowseNav === 'tags' ? (
                  <div className="tag-view-rail-layout tag-view-rail-layout--split">
                    <HomeTagSpiralRail
                      tags={tagsForTagModeRail}
                      selectedId={selectedTagId}
                      memoCounts={tagMemoCounts}
                      noneCount={tagViewRailNoneCount}
                      hideNone={hasActiveSearch && !tagViewSearchDateKey}
                      emptyHint={
                        tagViewSearchDateKey
                          ? '그날 작성한 태그가 없습니다.'
                          : hasActiveSearch
                            ? '검색한 태그가 없습니다.'
                            : undefined
                      }
                      scrollRef={parentTagRailScrollRef}
                      slotRef={(id, el) => {
                        if (el) tagSpineSlotRefs.current.set(id, el)
                        else tagSpineSlotRefs.current.delete(id)
                      }}
                      onSelect={toggleTagSelect}
                      onEdit={
                        canUseCompose
                          ? (tagId) => {
                              const tag = allTags.find((row) => row.id === tagId)
                              if (!tag) return
                              setRailEditingSource(null)
                              setRailEditingTag(null)
                              setRailEditingParentTag(null)
                              if (
                                isBooksRailParentTag(tag, allTags, tagParentLinks)
                              ) {
                                setRailEditingParentTag(tag)
                              } else {
                                setRailEditingTag(tag)
                              }
                            }
                          : undefined
                      }
                    />
                    <div
                      className="tag-view-split-notes"
                      aria-label="선택한 태그 메모"
                    >
                      {selectedTagId ? (
                        <>
                          <InlineRailNotesPanel
                            tagLabel={
                              selectedTagId === TAG_VIEW_NONE_ID
                                ? '태그 없음'
                                : selectedTag
                                  ? displayTagName(selectedTag.name)
                                  : '태그'
                            }
                            tagId={selectedTagId}
                            tagCatalog={tagCatalogMap}
                            sourceCatalog={sourceCatalogMap}
                            notes={notesForSelectedTag}
                            loading={tagPullLoading}
                            onView={openEditNote}
                            onTagFilter={openTagViewFromNote}
                            sheetLayout
                            emptyHint="이 태그의 메모가 아직 없습니다."
                          />
                          {tagNotesHasMore && notesForSelectedTag.length > 0 ? (
                            <button
                              type="button"
                              className="btn note-board-load-more"
                              disabled={tagNotesLoadingMore || tagPullLoading}
                              onClick={() => void loadMoreTagNotes()}
                            >
                              {tagNotesLoadingMore
                                ? '불러오는 중…'
                                : '메모 더 보기'}
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <p className="notes-hint tag-view-split-notes-empty">
                          태그를 선택하면 메모가 나옵니다.
                        </p>
                      )}
                    </div>
                  </div>
              ) : homeBrowseNav === 'dates' ? (
                <HomeDateViewRail
                  groups={notesByDateGroups}
                  selectedDateKey={selectedDateKey}
                  tagCatalog={tagCatalogMap}
                  sourceCatalog={sourceCatalogMap}
                  scrollRef={parentTagRailScrollRef}
                  openTracksRef={openTracksRef}
                  slotRef={(dateKey, el) => {
                    const mapKey = `date:${dateKey}`
                    if (el) tagSpineSlotRefs.current.set(mapKey, el)
                    else tagSpineSlotRefs.current.delete(mapKey)
                  }}
                  InlineNotesPanel={InlineRailNotesPanel}
                  onSelectDate={toggleDateSelect}
                  onViewNote={openViewNote}
                  onTagFilter={openTagViewFromNote}
                />
              ) : homeBrowseNav === 'links' && selectedSourceId ? (
                booksMemoViewMode === 'scroll' ? (
                  <FolderScrollWithTagJump
                    notes={notesForSelectedSource}
                    tagCatalog={tagCatalogMap}
                    resetKey={selectedSourceId}
                    binderEdge
                  >
                      <InlineRailNotesPanel
                        tagLabel={
                          selectedSource
                            ? displaySourceTitle(selectedSource.title)
                            : '도서'
                        }
                        tagId={selectedSourceId}
                        tagCatalog={tagCatalogMap}
                        sourceCatalog={sourceCatalogMap}
                        notes={notesForSelectedSource}
                        loading={sourcePullLoading}
                        onView={openEditNote}
                        onTagFilter={openTagViewFromNote}
                        sheetLayout
                        sheetSourceMode
                        pinnedNoteIds={contextPinnedIds}
                        emptyHint={
                          isSourceViewNoneId(selectedSourceId)
                            ? '출처가 없는 메모가 아직 없습니다.'
                            : '이 책의 메모가 아직 없습니다.'
                        }
                      />
                  </FolderScrollWithTagJump>
                ) : (
                  <FolderMemosView
                    notes={notesForSelectedSource}
                    loading={sourcePullLoading}
                    focusNoteId={focusMemoId}
                    onFocusNoteConsumed={clearFocusMemoId}
                    sourceId={selectedSourceId}
                    folderTab
                    emptyHint={
                      isSourceViewNoneId(selectedSourceId)
                        ? '출처가 없는 메모가 아직 없습니다.'
                        : '이 책의 메모가 아직 없습니다.'
                    }
                    hasMore={sourceNotesHasMore}
                    loadingMore={sourceNotesLoadingMore}
                    tagCatalog={tagCatalogMap}
                    sourceCatalog={sourceCatalogMap}
                    onEdit={canUseCompose ? openEditNote : undefined}
                    onTagFilter={openTagViewFromNote}
                    onLoadMore={() => void loadMoreSourceNotes()}
                    onEnsureNoteBody={hydrateNoteBody}
                    onPageNavChange={onKkamjiPageNavChange}
                  />
                )
              ) : homeBrowseNav === 'links' ? (
                  <>
                    {shelfSearchOpen ? (
                      <div className="links-shelf-search">
                        <HomeInlineSearchField
                          inputRef={searchInputRef}
                          value={tagSearch}
                          onChange={handleSearchChange}
                          placeholder="책·폴더 이름 검색"
                          ariaLabel="책·폴더 이름 검색"
                        />
                      </div>
                    ) : null}
                    {linksShelfViewMode === 'all' ? (
                      <div className="links-all-stage">
                      <div
                        ref={parentTagRailScrollRef}
                        className={`links-all-scroll${
                          allViewStacked ? ' links-all-scroll--stacked' : ''
                        }`}
                        aria-label="전체"
                      >
                        {!allViewHasBooks && !allViewHasFolders ? (
                          <p className="notes-hint links-all-empty">
                            {hasActiveSearch
                              ? '검색한 책이나 폴더가 없습니다.'
                              : '등록된 책이나 폴더가 없습니다.'}
                          </p>
                        ) : (
                          <>
                            {allViewHasBooks ? (
                              <section
                                className={
                                  allViewStacked
                                    ? 'links-category-shelf'
                                    : 'links-all-shelf-host'
                                }
                              >
                                <div
                                  className={
                                    allViewStacked
                                      ? 'links-category-shelf-scroll'
                                      : 'links-all-shelf'
                                  }
                                >
                                  <ul
                                    className={`parent-tag-rail ${
                                      allViewStacked
                                        ? 'links-category-shelf-rail'
                                        : 'links-all-rail'
                                    }`}
                                  >
                                    {sourcesForAllLinksView.map((s) => {
                                      return (
                                        <li
                                          key={s.id}
                                          ref={(el) => {
                                            if (el)
                                              tagSpineSlotRefs.current.set(
                                                s.id,
                                                el,
                                              )
                                            else
                                              tagSpineSlotRefs.current.delete(
                                                s.id,
                                              )
                                          }}
                                          className="parent-tag-spine-slot"
                                        >
                                          <div className="parent-tag-spine-group">
                                            <SourceSpineCard
                                              source={s}
                                              selected={false}
                                              expanded={false}
                                              maxSpineHeight={spineHeightMaxFor(
                                                s,
                                              )}
                                              onSelect={(event) =>
                                                openSourceCoverPreview(
                                                  s.id,
                                                  event,
                                                )
                                              }
                                              onSpineSize={(size) =>
                                                rememberSpineSize(s.id, size)
                                              }
                                            />
                                            {previewSourceId === s.id &&
                                            !isSourceViewNoneId(s.id) ? (
                                              <SourceCoverPreview
                                                source={s}
                                                spineHeight={previewSpineHeight}
                                                opening={
                                                  coverOpeningId === s.id
                                                }
                                                onOpen={
                                                  openSourceFromCoverPreview
                                                }
                                                onEdit={
                                                  canUseCompose
                                                    ? () => {
                                                        setRailEditingTag(null)
                                                        setRailEditingParentTag(
                                                          null,
                                                        )
                                                        setRailEditingSource(s)
                                                      }
                                                    : undefined
                                                }
                                              />
                                            ) : null}
                                          </div>
                                        </li>
                                      )
                                    })}
                                  </ul>
                                </div>
                              </section>
                            ) : null}
                            {allViewHasFolders ? (
                              <HomeFolderFileView
                                sectionOnly
                                folders={foldersForFileView}
                                memoCounts={parentTreeMemoCounts}
                                scrollRef={parentTagRailScrollRef}
                                slotRef={(folderId, el) => {
                                  if (el)
                                    tagSpineSlotRefs.current.set(folderId, el)
                                  else
                                    tagSpineSlotRefs.current.delete(folderId)
                                }}
                                onOpenFolder={enterFolderView}
                                onEditFolder={
                                  canUseCompose
                                    ? (folder) => {
                                        setRailEditingTag(null)
                                        setRailEditingSource(null)
                                        setRailEditingParentTag(folder)
                                      }
                                    : undefined
                                }
                              />
                            ) : null}
                          </>
                        )}
                      </div>
                      </div>
                    ) : (
                      <div
                        ref={parentTagRailScrollRef}
                        className="links-category-scroll"
                        aria-label={
                          linksViewMode === 'shelf' ? '개인 책장' : '분류'
                        }
                      >
                        {linksViewMode === 'category' &&
                        foldersForFileView.length > 0 ? (
                          <HomeFolderFileView
                            sectionOnly
                            folders={foldersForFileView}
                            memoCounts={parentTreeMemoCounts}
                            scrollRef={parentTagRailScrollRef}
                            slotRef={(folderId, el) => {
                              if (el) tagSpineSlotRefs.current.set(folderId, el)
                              else tagSpineSlotRefs.current.delete(folderId)
                            }}
                            onOpenFolder={enterFolderView}
                            onEditFolder={
                              canUseCompose
                                ? (folder) => {
                                    setRailEditingTag(null)
                                    setRailEditingSource(null)
                                    setRailEditingParentTag(folder)
                                  }
                                : undefined
                            }
                          />
                        ) : null}
                        {sourceGroupedShelves.length === 0 &&
                        !(
                          linksViewMode === 'category' &&
                          foldersForFileView.length > 0
                        ) ? (
                          <p className="notes-hint links-all-empty">
                            {hasActiveSearch
                              ? '검색한 책이 없습니다.'
                              : linksViewMode === 'shelf'
                                ? '책 수정에서 책장을 추가하면 여기에 모입니다.'
                                : '등록된 도서가 없습니다.'}
                          </p>
                        ) : null}
                        {sourceGroupedShelves.map((shelf, shelfIndex) => (
                          <Fragment key={shelf.categoryKey}>
                          <section
                            key={shelf.categoryKey}
                            ref={(el) => {
                              if (el) {
                                tagSpineSlotRefs.current.set(shelf.categoryKey, el)
                              } else {
                                tagSpineSlotRefs.current.delete(shelf.categoryKey)
                              }
                            }}
                            className={`links-category-shelf${
                              shelf.category === groupedShelfUncategorizedLabel
                                ? ' links-category-shelf--uncategorized'
                                : ''
                            }${
                              isLifeBookShelfKey(shelf.categoryKey)
                                ? ' links-category-shelf--life-book'
                                : ''
                            }`}
                            aria-label={
                              linksViewMode === 'shelf'
                                ? `${shelf.category} 책장`
                                : `${shelf.category} 분야`
                            }
                          >
                            <h3 className="links-category-shelf-heading">
                              {shelf.category}
                            </h3>
                            <div className="links-category-shelf-scroll">
                              {shelf.sources.length === 0 ? (
                                <p className="notes-hint links-shelf-empty">
                                  이 책장에 아직 책이 없습니다.
                                </p>
                              ) : null}
                              <ul className="parent-tag-rail links-category-shelf-rail">
                                {shelf.sources.map((s) => {
                                  return (
                                    <li
                                      key={s.id}
                                      ref={(el) => {
                                        if (el) tagSpineSlotRefs.current.set(s.id, el)
                                        else tagSpineSlotRefs.current.delete(s.id)
                                      }}
                                      className="parent-tag-spine-slot"
                                    >
                                      <div className="parent-tag-spine-group">
                                        <SourceSpineCard
                                          source={s}
                                          selected={false}
                                          expanded={false}
                                          maxSpineHeight={spineHeightMaxFor(s)}
                                          onSelect={(event) =>
                                            openSourceCoverPreview(
                                              s.id,
                                              event,
                                            )
                                          }
                                          onSpineSize={(size) =>
                                            rememberSpineSize(s.id, size)
                                          }
                                        />
                                        {previewSourceId === s.id &&
                                        !isSourceViewNoneId(s.id) ? (
                                          <SourceCoverPreview
                                            source={s}
                                            spineHeight={previewSpineHeight}
                                            opening={coverOpeningId === s.id}
                                            onOpen={openSourceFromCoverPreview}
                                            onEdit={
                                              canUseCompose
                                                ? () => {
                                                    setRailEditingTag(null)
                                                    setRailEditingParentTag(null)
                                                    setRailEditingSource(s)
                                                  }
                                                : undefined
                                            }
                                          />
                                        ) : null}
                                      </div>
                                    </li>
                                  )
                                })}
                              </ul>
                            </div>
                          </section>
                          {linksViewMode === 'shelf' &&
                          combinedFolderShelves[shelfIndex] ? (
                            <HomeFolderFileView
                              sectionOnly
                              sectionTitle={
                                combinedFolderShelves[shelfIndex].name ===
                                SOURCE_SHELF_NONE
                                  ? null
                                  : combinedFolderShelves[shelfIndex].name
                              }
                              folders={combinedFolderShelves[shelfIndex].folders}
                              memoCounts={parentTreeMemoCounts}
                              scrollRef={parentTagRailScrollRef}
                              slotRef={(folderId, el) => {
                                if (el) tagSpineSlotRefs.current.set(folderId, el)
                                else tagSpineSlotRefs.current.delete(folderId)
                              }}
                              onOpenFolder={enterFolderView}
                              onEditFolder={
                                canUseCompose
                                  ? (folder) => {
                                      setRailEditingTag(null)
                                      setRailEditingSource(null)
                                      setRailEditingParentTag(folder)
                                    }
                                  : undefined
                              }
                            />
                          ) : null}
                          </Fragment>
                        ))}
                        {linksViewMode === 'shelf'
                          ? combinedFolderShelves
                              .slice(sourceGroupedShelves.length)
                              .map((shelf) => (
                                <HomeFolderFileView
                                  key={shelf.id}
                                  sectionOnly
                                  sectionTitle={
                                    shelf.name === SOURCE_SHELF_NONE
                                      ? null
                                      : shelf.name
                                  }
                                  folders={shelf.folders}
                                  memoCounts={parentTreeMemoCounts}
                                  scrollRef={parentTagRailScrollRef}
                                  slotRef={(folderId, el) => {
                                    if (el)
                                      tagSpineSlotRefs.current.set(folderId, el)
                                    else
                                      tagSpineSlotRefs.current.delete(folderId)
                                  }}
                                  onOpenFolder={enterFolderView}
                                  onEditFolder={
                                    canUseCompose
                                      ? (folder) => {
                                          setRailEditingTag(null)
                                          setRailEditingSource(null)
                                          setRailEditingParentTag(folder)
                                        }
                                      : undefined
                                  }
                                />
                              ))
                          : null}
                      </div>
                    )}
                  </>
              ) : booksRailExpandedParentId &&
                booksMemoViewMode === 'scroll' ? (
                <FolderScrollWithTagJump
                  notes={notesForSelectedTag}
                  tagCatalog={tagCatalogMap}
                  hideTagIds={[booksRailExpandedParentId]}
                  resetKey={booksRailExpandedParentId}
                  binderEdge
                >
                    <InlineRailNotesPanel
                      tagLabel={
                        selectedTag
                          ? displayTagName(selectedTag.name)
                          : '폴더'
                      }
                      tagId={booksRailExpandedParentId}
                      tagCatalog={tagCatalogMap}
                      sourceCatalog={sourceCatalogMap}
                      notes={notesForSelectedTag}
                      loading={tagPullLoading}
                      onView={openEditNote}
                      onTagFilter={openTagViewFromNote}
                      sheetLayout
                      sheetFolderMode
                      sheetHideParentTagId={booksRailExpandedParentId}
                      sheetFolderTagName={selectedTag?.name}
                      sheetParentTagId={booksRailExpandedParentId}
                      pinnedNoteIds={contextPinnedIds}
                      emptyHint="이 폴더의 메모가 아직 없습니다."
                    />
                </FolderScrollWithTagJump>
              ) : booksRailExpandedParentId ? (
                <FolderMemosView
                  notes={notesForSelectedTag}
                  loading={tagPullLoading}
                  focusNoteId={focusMemoId}
                  onFocusNoteConsumed={clearFocusMemoId}
                  folderTagId={booksRailExpandedParentId}
                  folderTab
                  hasMore={tagNotesHasMore}
                  loadingMore={tagNotesLoadingMore}
                  tagCatalog={tagCatalogMap}
                  sourceCatalog={sourceCatalogMap}
                  onLoadMore={() => void loadMoreTagNotes()}
                  onEnsureNoteBody={hydrateNoteBody}
                  onPageNavChange={onKkamjiPageNavChange}
                  onEdit={canUseCompose ? openEditNote : undefined}
                  onTagFilter={openTagViewFromNote}
                  onSourceFilter={filterBySourceFromCard}
                />
              ) : (
                <>
                  {folderListSearchOpen ? (
                    <div className="links-shelf-search">
                      <HomeInlineSearchField
                        inputRef={folderListSearchRef}
                        value={folderListQuery}
                        onChange={setFolderListQuery}
                        placeholder="폴더 이름"
                        ariaLabel="폴더 이름 검색"
                      />
                    </div>
                  ) : null}
                  <HomeFolderFileView
                    folders={foldersForFileView}
                    shelves={folderShelfGroups}
                    emptyHint={
                      folderListQuery.trim()
                        ? '맞는 폴더가 없습니다.'
                        : undefined
                    }
                    memoCounts={parentTreeMemoCounts}
                    scrollRef={parentTagRailScrollRef}
                    slotRef={(folderId, el) => {
                      if (el) tagSpineSlotRefs.current.set(folderId, el)
                      else tagSpineSlotRefs.current.delete(folderId)
                    }}
                    onOpenFolder={enterFolderView}
                    onEditFolder={
                      canUseCompose
                        ? (folder) => {
                            setRailEditingTag(null)
                            setRailEditingSource(null)
                            setRailEditingParentTag(folder)
                          }
                        : undefined
                    }
                  />
                </>
              )}
            </section>
          ) : null}

          {showSearchRail ? (
            <HomeSearchResultsRail
              parentTags={searchParentTagSpines}
              tags={searchTagSpines}
              bodyNotes={searchBodyNotes}
              loading={searchResultsLoading}
              hasMore={Boolean(
                searchNotesResult?.hasMore &&
                  searchNotesResult.q === searchNormalized,
              )}
              loadingMore={searchNotesLoadingMore}
              onLoadMore={() => void loadMoreSearchNotes()}
              onSelectTag={handleSearchTagSelect}
              onViewNote={openViewNote}
            />
          ) : null}

          {!showBootstrap && showTagViewDetail ? (
            <header className="tag-view-detail-head" aria-label="태그 메모">
              <div className="tag-view-detail-title-wrap">
                <div className="tag-view-detail-title-row">
                  <h2 className="tag-view-detail-title">{tagViewDetailLabel}</h2>
                  {selectedTagId !== TAG_VIEW_NONE_ID && selectedTag ? (
                    <button
                      type="button"
                      className="tag-view-detail-edit-btn"
                      aria-label={`${tagViewDetailLabel} 태그 수정`}
                      title="태그 수정"
                      disabled={!canUseCompose}
                      onClick={openTagViewDetailEdit}
                    >
                      <img
                        src={tagIconUrl}
                        alt=""
                        className="tag-view-detail-edit-icon"
                        width={14}
                        height={14}
                        decoding="async"
                      />
                    </button>
                  ) : null}
                </div>
                <p className="tag-view-detail-desc">
                  {selectedTagId === TAG_VIEW_NONE_ID
                    ? '태그가 없는 메모'
                    : selectedTagIsParent
                      ? '이 상위 태그·하위 태그가 붙은 메모'
                      : '이 태그가 붙은 메모'}
                </p>
              </div>
            </header>
          ) : null}

          {!showBootstrap && showTagFilteredNoteBoard ? (
            <section
              className="note-board-section"
              aria-busy={tagPullLoading}
              aria-label={
                selectedTagId === TAG_VIEW_NONE_ID
                  ? '태그 없음 메모'
                  : selectedTag
                    ? `${displayTagName(selectedTag.name)} 관련 메모`
                    : '선택한 태그의 메모'
              }
            >
              <TagNotesPullStatus
                active={tagPullLoading && notesForSelectedTag.length === 0}
                hasCachedNotes={false}
              />
              {!tagPullLoading && notesForSelectedTag.length === 0 ? (
                <p className="notes-hint note-board-empty">
                  이 태그가 달린 메모가 아직 없습니다.
                </p>
              ) : notesForSelectedTag.length === 0 ? null : (
                <ul className="note-board-list">
                  {notesForSelectedTag.map((note) => (
                    <li key={note.id}>
                      <NoteBoardCard
                        note={note}
                        tagCatalog={tagCatalogMap}
                        sourceCatalog={sourceCatalogMap}
                        onView={(n) => openViewNote(n, selectedTagId)}
                        onTagFilter={openTagViewFromNote}
                        sourceLink={false}
                        hideDateInMeta={
                          homeBrowseNav === 'books' &&
                          Boolean(booksRailExpandedParentId)
                        }
                        hideTagIds={
                          homeBrowseNav === 'books' && booksRailExpandedParentId
                            ? [booksRailExpandedParentId]
                            : undefined
                        }
                        layout={
                          homeBrowseNav === 'books' && booksRailExpandedParentId
                            ? resolveFolderSheetLayout(
                                note,
                                booksRailExpandedParentId,
                              )
                            : 'default'
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
              {tagNotesHasMore && notesForSelectedTag.length > 0 ? (
                <button
                  type="button"
                  className="btn note-board-load-more"
                  disabled={tagNotesLoadingMore || tagPullLoading}
                  onClick={() => void loadMoreTagNotes()}
                >
                  {tagNotesLoadingMore ? '불러오는 중…' : '이 태그 메모 더 보기'}
                </button>
              ) : null}
            </section>
          ) : null}

          {!showBootstrap && selectedSourceId && !effectiveShowBrowseRail ? (
            <section
              className="note-board-section"
              aria-busy={sourcePullLoading}
              aria-label={
                selectedSource
                  ? `${displaySourceTitle(selectedSource.title)} 관련 메모`
                  : '선택한 출처의 메모'
              }
            >
              <TagNotesPullStatus
                active={sourcePullLoading && notesForSelectedSource.length === 0}
                hasCachedNotes={false}
              />
              {!sourcePullLoading && notesForSelectedSource.length === 0 ? (
                <p className="notes-hint note-board-empty">
                  이 출처의 메모가 아직 없습니다.
                </p>
              ) : notesForSelectedSource.length === 0 ? null : (
                <ul className="note-board-list">
                  {notesForSelectedSource.map((note) => (
                    <li key={note.id}>
                      <NoteBoardCard
                        note={note}
                        tagCatalog={tagCatalogMap}
                        sourceCatalog={sourceCatalogMap}
                        onView={(n) => openViewNote(n, selectedTagId)}
                        onSourceFilter={filterBySourceFromCard}
                        onTagFilter={openTagViewFromNote}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {sourceNotesHasMore && notesForSelectedSource.length > 0 ? (
                <button
                  type="button"
                  className="btn note-board-load-more"
                  disabled={sourceNotesLoadingMore || sourcePullLoading}
                  onClick={() => void loadMoreSourceNotes()}
                >
                  {sourceNotesLoadingMore ? '불러오는 중…' : '이 출처 메모 더 보기'}
                </button>
              ) : null}
            </section>
          ) : null}
        </main>
      </div>
      )}

      {user ? (
        <AddNoteModal
          open={addNoteOpen}
          onClose={() => closeAddNote()}
          initialTags={addNoteCompose.initialTags}
          initialSource={addNoteModalSource}
          keepFilledSource={Boolean(addNoteInitialSource)}
          initialBody={addNotePasteSeed?.body ?? ''}
          lockedParentTagId={addNoteCompose.lockedParentTagId}
          childTagCompose={addNoteCompose.childTagCompose}
          allTags={allTags}
          allSources={allSources}
          userId={user.id}
          onSaved={applyNoteCreated}
          onSaveFailed={async (tempId) => {
            applyNoteRemoved(tempId)
            await syncAllFromServer()
          }}
          onSaveError={(message) => setSaveError(message)}
          listPin={
            listPinScope
              ? {
                  kind: listPinScope.kind,
                  contextId: listPinScope.contextId,
                }
              : null
          }
          onToggleListPin={(note, nextPinned) => {
            void setListContextPin(note, nextPinned)
          }}
        />
      ) : null}

      <EditTagModal
        open={railEditingTag !== null}
        tag={railEditingTag}
        tags={allTags}
        tagParentLinks={tagParentLinks}
        onClose={() => setRailEditingTag(null)}
        onTagUpdated={applyTagUpdated}
        onTagParentSynced={applyTagParentSynced}
        onBulkMainTagApplied={applyBulkMainTagApplied}
        onTagDeleted={applyTagDeleted}
        onAfterTagDeleted={syncTagsAfterDelete}
        onTagError={(message) => setSaveError(message)}
        onSyncFromServer={syncAllFromServer}
        onSourcesChanged={refreshSourcesInUse}
      />

      {user ? (
        <AddParentTagModal
          open={addParentTagRailOpen}
          allTags={allTags}
          tagParentLinks={tagParentLinks}
          userId={user?.id ?? null}
          onClose={() => setAddParentTagRailOpen(false)}
          onPromoted={(row) =>
            applyTagPromoted({ parent: row, assignedChildren: [] })
          }
          onError={(message) => setSaveError(message)}
        />
      ) : null}

      <EditParentTagModal
        open={railEditingParentTag !== null}
        tag={railEditingParentTag}
        tags={allTags}
        tagParentLinks={tagParentLinks}
        sources={allSources}
        folderSourceLinks={folderSourceLinks}
        bookshelves={folderBookshelves}
        userId={user?.id ?? null}
        onBookshelvesChange={setFolderBookshelves}
        onBookshelfRemoved={(bookshelfId) => {
          setAllTags((prev) =>
            prev.map((row) =>
              row.folder_bookshelf_id === bookshelfId
                ? { ...row, folder_bookshelf_id: null }
                : row,
            ),
          )
        }}
        onClose={() => setRailEditingParentTag(null)}
        onTagUpdated={applyTagUpdated}
        onTagDeleted={applyTagDeleted}
        onAfterTagDeleted={syncTagsAfterDelete}
        onChildrenSynced={(payload) => {
          applyChildrenSynced(payload)
          const parentId = railEditingParentTag?.id
          if (parentId) enterFolderView(parentId)
        }}
        onFolderSourcesSynced={(links) => {
          applyFolderSourcesSynced(links)
          const parentId = railEditingParentTag?.id
          if (parentId) enterFolderView(parentId)
        }}
        onTagError={(message) => setSaveError(message)}
        onSyncFromServer={syncAllFromServer}
        onSourcesChanged={refreshSourcesInUse}
      />

      {user ? (
        <AddBookModal
          open={addBookModalOpen}
          userId={user.id}
          allSources={allSources}
          bookshelves={bookshelves}
          onClose={() => setAddBookModalOpen(false)}
          onCreated={applySourceCreated}
          onError={(message) => setSaveError(message)}
        />
      ) : null}

      <EditSourceModal
        open={railEditingSource !== null}
        source={railEditingSource}
        allSources={allSources}
        userId={user?.id ?? null}
        bookshelves={bookshelves}
        onBookshelvesChange={setBookshelves}
        onBookshelfRemoved={(bookshelfId) => {
          setAllSources((prev) =>
            prev.map((row) =>
              row.bookshelf_id === bookshelfId
                ? { ...row, bookshelf_id: null }
                : row,
            ),
          )
        }}
        onClose={() => setRailEditingSource(null)}
        onSourceUpdated={applySourceUpdated}
        onSourceDeleted={applySourceDeleted}
        onNotesMovedToSource={applyNotesMovedToSource}
        onSourceError={(message) => setSaveError(message)}
        onSyncFromServer={syncAllFromServer}
      />

      {user ? (
        <AccountModal
          open={accountModalOpen}
          onClose={() => setAccountModalOpen(false)}
          user={user}
          subscription={subscription}
          subscriptionEnabled={isSupabaseConfigured}
          onAfterOpen={refreshAccountSubscription}
          onSignOut={signOut}
          onOpenAdmin={
            isAppAdminUser(user) ? () => navigate('/admin') : undefined
          }
        />
      ) : null}

      {user ? (
        <NoteViewModal
          open={viewingNote !== null}
          note={viewingNote}
          notes={viewingNoteQueue}
          tagCatalog={tagCatalogMap}
          sourceCatalog={sourceCatalogMap}
          primaryTagId={viewingNoteContextTagId}
          loading={viewNoteLoading}
          onClose={() => {
            setViewingNote(null)
            setViewingNoteContextTagId(null)
            setViewNoteLoading(false)
          }}
          onNoteChange={(note) => setViewingNote(note)}
          onEdit={(note) => openEditNote(note)}
          onSourceFilter={openSourceViewFromNote}
          onTagFilter={openTagViewFromNote}
        />
      ) : null}

      {user ? (
        <EditNoteModal
          open={editingNote !== null}
          onClose={() => {
            setEditingNote(null)
          }}
          note={editingNote}
          allTags={allTags}
          allSources={allSources}
          userId={user.id}
          onNoteUpdated={applyNoteUpdated}
          onUpdateError={(message) => setSaveError(message)}
          onSyncNoteFromServer={syncNoteFromServer}
          onNoteDeleted={applyNoteDeleted}
          onSourcesChanged={refreshSourcesInUse}
          keepFilledSource={Boolean(addNoteInitialSource)}
          listPin={
            listPinScope && editingNote
              ? {
                  kind: listPinScope.kind,
                  contextId: listPinScope.contextId,
                  pinned: contextPinnedIds.has(editingNote.id),
                }
              : null
          }
          onToggleListPin={(note, nextPinned) => {
            void setListContextPin(note, nextPinned)
          }}
        />
      ) : null}
    </div>
  )
}
