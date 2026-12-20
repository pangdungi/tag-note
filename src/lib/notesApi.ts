import { supabase } from './supabase'
import {
  fetchNotePhotoRevisions,
  fetchNotePhotos,
  notePhotoRevisionKey,
  type NotePhoto,
  type NotePhotoRevision,
} from './notePhotosApi'
import { deleteNotePhotosForNote } from './notePhotosApi'
import {
  isInlineSpineDataUrl,
  signSpinePath,
  signSpinePaths,
  spineFileUpdatedAt,
  uploadSourceSpinePath,
} from './sourceSpineStorage'
import {
  normalizeSourceCategory,
  normalizeSourceRating,
  normalizeSourceReview,
  normalizeSourceTitle,
  SOURCE_VIEW_NONE_ID,
  sourceTitleKey,
} from './sourceUtils'
import { normalizeSourceBookColor } from './sourceBookColor'
import { dateKeyLocalRange } from './noteDateUtils'
import {
  normalizeTagInput,
  pickColorIndex,
  isPersistedTagId,
  isBooksRailParentTag,
  noteHasNoTagViewTags,
  tagHasChildren,
  TAG_VIEW_NONE_ID,
  isUuidTagLabel,
} from './tagUtils'

/** Supabase/PostgREST 오류에서 사람이 읽을 메시지 추출 */
export function supabaseErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object') {
    const o = error as { message?: string; details?: string; hint?: string }
    const parts = [o.message, o.details, o.hint].filter(Boolean)
    if (parts.length > 0) return parts.join(' — ')
  }
  return fallback
}

/** 메모 저장/수정 실패 원인 추적용 (개발자 도구 콘솔) */
function logNoteSaveError(
  op: 'create' | 'update',
  step: string,
  context: Record<string, unknown>,
  error: unknown,
) {
  const err =
    error && typeof error === 'object'
      ? (error as {
          message?: string
          code?: string
          details?: string
          hint?: string
          status?: number
        })
      : null
  console.error(`[태그노트] 메모 ${op} 실패 · ${step}`, {
    ...context,
    errorMessage: err?.message ?? String(error),
    errorCode: err?.code,
    errorDetails: err?.details,
    errorHint: err?.hint,
    errorStatus: err?.status,
    rawError: error,
  })
}

function noteSavePayloadMeta(body: string, source: string, tagNames: string[]) {
  const trimmed = body.trim()
  const sourceTrim = (source ?? '').trim()
  return {
    bodyLength: body.length,
    bodyTrimmedLength: trimmed.length,
    sourceLength: sourceTrim.length,
    tagCount: tagNames.length,
    tagNames,
  }
}

export type TagRow = {
  id: string
  name: string
  color_index: number
  parent_id?: string | null
  is_parent?: boolean
  folder_bookshelf_id?: string | null
  created_at?: string
}

export type SourceRow = {
  id: string
  title: string
  created_at?: string
  isbn?: string | null
  author?: string | null
  publisher?: string | null
  published_year?: number | null
  category?: string | null
  cover_image_url?: string | null
  kyobo_product_id?: string | null
  yes24_goods_no?: string | null
  metadata_source?: string | null
  spine_image_url?: string | null
  spine_image_path?: string | null
  spine_signed_url?: string | null
  /** 저장소 파일 시각. 컬럼이 아니라 목록을 열 때 붙인다. */
  spine_file_updated_at?: string | null
  spine_image_width?: number | null
  spine_image_height?: number | null
  book_width_mm?: number | null
  book_length_mm?: number | null
  book_height_mm?: number | null
  bookshelf_id?: string | null
  spine_color?: string | null
  is_life_book?: boolean
  rating?: number | null
  review?: string | null
}

export type BookshelfRow = {
  id: string
  name: string
  created_at?: string
}

/** 목록용 — data URL 스파인 컬럼 제외, path만 */
const SOURCE_LIST_SELECT_CORE =
  'id, title, created_at, isbn, author, publisher, published_year, category, cover_image_url, kyobo_product_id, yes24_goods_no, metadata_source, spine_image_path, spine_image_width, spine_image_height, book_width_mm, book_length_mm, book_height_mm, spine_color'

const SOURCE_LIST_SELECT_WITH_LIFE = `${SOURCE_LIST_SELECT_CORE}, is_life_book`

const SOURCE_LIST_SELECT_WITH_REVIEW = `${SOURCE_LIST_SELECT_WITH_LIFE}, rating, review`

const SOURCE_SELECT = `${SOURCE_LIST_SELECT_WITH_REVIEW}, bookshelf_id`

const SOURCE_SELECT_LEGACY_CORE =
  'id, title, created_at, isbn, author, publisher, published_year, category, cover_image_url, kyobo_product_id, yes24_goods_no, metadata_source, spine_image_width, spine_image_height, book_width_mm, book_length_mm, book_height_mm'

function isMissingColumn(
  error: { message?: string; code?: string },
  column: string,
) {
  return (
    error.code === '42703' || Boolean(error.message?.includes(column))
  )
}

function isMissingBookshelfColumn(error: { message?: string; code?: string }) {
  return isMissingColumn(error, 'bookshelf_id')
}

function isMissingSpinePathColumn(error: { message?: string; code?: string }) {
  return isMissingColumn(error, 'spine_image_path')
}

function isMissingSpineColorColumn(error: { message?: string; code?: string }) {
  return isMissingColumn(error, 'spine_color')
}

function isMissingLifeBookColumn(error: { message?: string; code?: string }) {
  return isMissingColumn(error, 'is_life_book')
}

function lifeBookMigrationError() {
  return new Error(
    '인생책 기능을 쓰려면 Supabase에 036_sources_life_book.sql을 실행하세요.',
  )
}

function isMissingRatingReviewColumn(error: {
  message?: string
  code?: string
}) {
  return isMissingColumn(error, 'rating') || isMissingColumn(error, 'review')
}

function ratingReviewMigrationError() {
  return new Error(
    '별점·도서평 기능을 쓰려면 Supabase에 037_sources_rating_review.sql을 실행하세요.',
  )
}

function isMissingBodyPreviewColumn(error: { message?: string; code?: string }) {
  return isMissingColumn(error, 'body_preview')
}

function scaleMigrationRequired(
  error: { message?: string; code?: string },
  name: string,
) {
  return (
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    Boolean(error.message?.includes(name))
  )
}

function scaleMigrationError(what: string) {
  return new Error(
    `${what} 기능을 쓰려면 Supabase에 029_scale_hardening.sql을 실행하세요.`,
  )
}

async function selectSourceRows(
  apply: (
    select: string,
  ) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>,
): Promise<SourceRow[]> {
  const attempts = [
    SOURCE_SELECT,
    `${SOURCE_LIST_SELECT_WITH_LIFE}, bookshelf_id`,
    SOURCE_LIST_SELECT_WITH_REVIEW,
    SOURCE_LIST_SELECT_WITH_LIFE,
    `${SOURCE_LIST_SELECT_CORE}, bookshelf_id`,
    SOURCE_LIST_SELECT_CORE,
    `${SOURCE_SELECT_LEGACY_CORE}, bookshelf_id`,
    SOURCE_SELECT_LEGACY_CORE,
  ]
  let lastError: { message?: string; code?: string } | null = null
  for (const select of attempts) {
    const { data, error } = await apply(select)
    if (!error) return (data ?? []) as SourceRow[]
    lastError = error
    const retryable =
      isMissingBookshelfColumn(error) ||
      isMissingSpinePathColumn(error) ||
      isMissingSpineColorColumn(error) ||
      isMissingLifeBookColumn(error) ||
      isMissingRatingReviewColumn(error)
    if (!retryable) throw error
  }
  if (lastError) throw lastError
  return []
}

async function selectSourceById(sourceId: string): Promise<SourceRow> {
  const rows = await selectSourceRows((select) =>
    supabase.from('sources').select(select).eq('id', sourceId),
  )
  if (!rows[0]) throw new Error('출처를 찾지 못했습니다.')
  return rows[0]
}

export type NoteWithTags = {
  id: string
  body: string
  /** 목록은 미리보기만. 수정·상세는 전체 본문을 다시 받음 */
  body_complete?: boolean
  /** denormalized 표시용 (sources.title과 동기) */
  source: string
  source_id: string | null
  sources?: { id: string; title: string } | null
  created_at: string
  /** 서버가 이 메모를 마지막으로 고친 시각. 화면을 그릴 때 구식인지 비교한다. */
  updated_at?: string
  /** 계정별 고정. 컬럼 없으면 조회 시 false */
  is_pinned?: boolean
  note_tags: {
    tag_id: string
    tags: {
      id: string
      name: string
      color_index: number
      parent_id?: string | null
    } | null
  }[]
  /** 이 메모 ID에 붙은 사진. 글 왼쪽/오른쪽과 너비 비율 */
  photos?: NotePhoto[]
}

export function noteIsPinned(note: Pick<NoteWithTags, 'is_pinned'>): boolean {
  return Boolean(note.is_pinned)
}

export async function setNotePinned(
  noteId: string,
  isPinned: boolean,
): Promise<void> {
  const { error } = await supabase
    .from('notes')
    .update({ is_pinned: isPinned })
    .eq('id', noteId)
  if (error) throw error
}

export type NoteContextPinKind = 'folder' | 'source'

export async function fetchNoteContextPinnedIds(
  kind: NoteContextPinKind,
  contextId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from('note_context_pins')
    .select('note_id')
    .eq('context_kind', kind)
    .eq('context_id', contextId)
  if (error) throw error
  return (data ?? []).map((row) => (row as { note_id: string }).note_id)
}

export async function setNoteContextPinned(
  noteId: string,
  kind: NoteContextPinKind,
  contextId: string,
  pinned: boolean,
  userId: string,
): Promise<void> {
  if (pinned) {
    const { error } = await supabase.from('note_context_pins').upsert({
      user_id: userId,
      note_id: noteId,
      context_kind: kind,
      context_id: contextId,
    })
    if (error) throw error
    return
  }
  const { error } = await supabase
    .from('note_context_pins')
    .delete()
    .eq('note_id', noteId)
    .eq('context_kind', kind)
    .eq('context_id', contextId)
  if (error) throw error
}

export function noteSourceLabel(note: NoteWithTags): string {
  return (note.sources?.title ?? note.source ?? '').trim()
}

/** 책 뷰 「출처없음」 — source_id·출처 텍스트가 모두 없는 메모 */
export function noteHasNoSource(note: NoteWithTags): boolean {
  const sid = note.source_id ?? note.sources?.id
  if (sid) return false
  return !noteSourceLabel(note)
}

export function buildSourceCatalogMap(
  sources: SourceRow[],
): Map<string, SourceRow> {
  return new Map(sources.map((s) => [s.id, s]))
}

/** source_id → sources 카탈로그 제목. note에 박힌 source는 fallback만 */
export function resolveNoteSourceTitle(
  note: NoteWithTags,
  catalog: Map<string, SourceRow> | SourceRow[],
): string {
  const srcId = note.source_id ?? note.sources?.id
  if (srcId) {
    const map =
      catalog instanceof Map ? catalog : buildSourceCatalogMap(catalog)
    const row = map.get(srcId)
    if (row?.title.trim()) return row.title.trim()
  }
  return noteSourceLabel(note)
}

/** 홈 목록 첫 페이지·더보기 */
export const NOTES_LIST_PAGE_SIZE = 50

/** 검색 결과 1회 상한 */
export const NOTES_SEARCH_LIMIT = 50

export type NotesPageResult = {
  notes: NoteWithTags[]
  hasMore: boolean
}

export type NotesSearchResult = {
  notes: NoteWithTags[]
  hasMore: boolean
}

/** 목록·검색 응답 — DB row를 앱 메모 형태로 매핑 */
export function toListPreviewNote(
  row: NoteWithTags & { body?: string; body_preview?: string | null },
): NoteWithTags {
  return mapNoteRowFromDb(row as NoteRowDb, { complete: false })
}

type NoteRowDb = {
  id: string
  body?: string | null
  body_preview?: string | null
  source: string
  source_id?: string | null
  created_at: string
  updated_at?: string | null
  is_pinned?: boolean | null
  sources?: { id: string; title: string } | { id: string; title: string }[] | null
  note_tags?: NoteWithTags['note_tags']
}

function readJoinedTag(nt: NoteWithTags['note_tags'][number]): {
  id: string
  name: string
  color_index: number
  parent_id?: string | null
} | null {
  const raw = nt.tags as unknown
  const tag = (Array.isArray(raw) ? raw[0] : raw) as {
    id?: string
    name?: string
    color_index?: number
    parent_id?: string | null
  } | null
  const id = (tag?.id ?? nt.tag_id ?? '').trim()
  if (!id) return null
  const name = (tag?.name ?? '').trim()
  return {
    id,
    name: name && !isUuidTagLabel(name) ? name : '',
    color_index: tag?.color_index ?? 0,
    parent_id: tag?.parent_id ?? null,
  }
}

function mapNoteRowFromDb(
  row: NoteRowDb,
  opts?: { complete?: boolean },
): NoteWithTags {
  const joined = Array.isArray(row.sources) ? row.sources[0] : row.sources
  const sourceTitle = joined?.title ?? row.source ?? ''
  const hasFullBody = typeof row.body === 'string'
  const complete = opts?.complete ?? hasFullBody
  return {
    id: row.id,
    body: complete
      ? (row.body ?? '')
      : (row.body_preview ?? row.body ?? ''),
    body_complete: complete,
    source: sourceTitle,
    source_id: row.source_id ?? joined?.id ?? null,
    sources: joined ? { id: joined.id, title: joined.title } : null,
    created_at: row.created_at,
    updated_at: row.updated_at ?? undefined,
    is_pinned: Boolean(row.is_pinned),
    note_tags: (row.note_tags ?? []).flatMap((nt) => {
      const tag = readJoinedTag(nt)
      if (!tag) return []
      return [
        {
          tag_id: tag.id,
          tags: tag,
        },
      ]
    }),
  }
}

function countNoteTagLinks(note: NoteWithTags): number {
  return note.note_tags.filter((nt) => nt.tags?.id ?? nt.tag_id).length
}

function mergeNotePreferringFullTags(
  prev: NoteWithTags,
  next: NoteWithTags,
): NoteWithTags {
  const prevCount = countNoteTagLinks(prev)
  const nextCount = countNoteTagLinks(next)
  const note_tags =
    nextCount >= prevCount ? next.note_tags : prev.note_tags
  const photos = next.photos !== undefined ? next.photos : prev.photos
  return { ...next, note_tags, photos }
}

function sortNotesNewestFirst(rows: NoteWithTags[]): NoteWithTags[] {
  return [...rows].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  )
}

const TAG_LIST_SELECT =
  'id, name, color_index, parent_id, is_parent, created_at'
const TAG_LIST_SELECT_WITH_SHELF = `${TAG_LIST_SELECT}, folder_bookshelf_id`

async function fetchTagPages(columns: string): Promise<TagRow[]> {
  const pageSize = 1000
  const all: TagRow[] = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('tags')
      .select(columns)
      .order('name')
      .range(from, from + pageSize - 1)
    if (error) throw error
    const rows = (data ?? []) as unknown as TagRow[]
    all.push(...rows)
    if (rows.length < pageSize) break
  }
  return all
}

export async function fetchTags(): Promise<TagRow[]> {
  try {
    return await fetchTagPages(TAG_LIST_SELECT_WITH_SHELF)
  } catch (error) {
    if (
      isMissingColumn(
        error as { message?: string; code?: string },
        'folder_bookshelf_id',
      )
    ) {
      return fetchTagPages(TAG_LIST_SELECT)
    }
    throw error
  }
}

export async function fetchTagsByIds(ids: string[]): Promise<TagRow[]> {
  const unique = [...new Set(ids.filter((id) => isPersistedTagId(id)))]
  if (unique.length === 0) return []
  const pageSize = 200
  const load = async (columns: string) => {
    const all: TagRow[] = []
    for (let i = 0; i < unique.length; i += pageSize) {
      const chunk = unique.slice(i, i + pageSize)
      const { data, error } = await supabase
        .from('tags')
        .select(columns)
        .in('id', chunk)
      if (error) throw error
      all.push(...((data ?? []) as unknown as TagRow[]))
    }
    return all
  }
  try {
    return await load(TAG_LIST_SELECT_WITH_SHELF)
  } catch (error) {
    if (
      isMissingColumn(
        error as { message?: string; code?: string },
        'folder_bookshelf_id',
      )
    ) {
      return load(TAG_LIST_SELECT)
    }
    throw error
  }
}

export function collectNoteTagIds(notes: NoteWithTags[]): string[] {
  const ids = new Set<string>()
  for (const note of notes) {
    for (const nt of note.note_tags) {
      const id = nt.tags?.id ?? nt.tag_id
      if (id && isPersistedTagId(id)) ids.add(id)
    }
  }
  return [...ids]
}

export type TagParentLink = {
  tag_id: string
  parent_tag_id: string
}

export async function fetchTagParentLinks(): Promise<TagParentLink[]> {
  const { data, error } = await supabase
    .from('tag_parent_links')
    .select('tag_id, parent_tag_id')
  if (error) {
    if (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      error.message.includes('tag_parent_links')
    ) {
      console.warn(
        '[태그노트] tag_parent_links 테이블 없음 — parent_id만 사용합니다.',
      )
      return []
    }
    throw error
  }
  return (data ?? []) as TagParentLink[]
}

export type FolderSourceLink = {
  tag_id: string
  source_id: string
}

function isMissingFolderSourcesTable(error: {
  code?: string
  message?: string
}): boolean {
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    Boolean(error.message?.includes('folder_sources'))
  )
}

export async function fetchFolderSourceLinks(): Promise<FolderSourceLink[]> {
  const { data, error } = await supabase
    .from('folder_sources')
    .select('tag_id, source_id')
  if (error) {
    if (isMissingFolderSourcesTable(error)) {
      console.warn(
        '[태그노트] folder_sources 테이블 없음 — 폴더 출처 연결을 건너뜁니다.',
      )
      return []
    }
    throw error
  }
  return (data ?? []) as FolderSourceLink[]
}

export function sourceIdsForFolder(
  folderId: string,
  links: FolderSourceLink[],
): string[] {
  return links.filter((l) => l.tag_id === folderId).map((l) => l.source_id)
}

export async function syncFolderSources(
  tagId: string,
  sourceIds: string[],
): Promise<FolderSourceLink[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('로그인이 필요합니다.')

  const desired = new Set(sourceIds.filter(Boolean))
  const current = (await fetchFolderSourceLinks()).filter(
    (l) => l.tag_id === tagId,
  )
  const currentIds = new Set(current.map((l) => l.source_id))
  const toRemove = current
    .map((l) => l.source_id)
    .filter((id) => !desired.has(id))
  const toAdd = [...desired].filter((id) => !currentIds.has(id))

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from('folder_sources')
      .delete()
      .eq('tag_id', tagId)
      .in('source_id', toRemove)
    if (error) {
      if (isMissingFolderSourcesTable(error)) {
        throw new Error(
          '출처 연결을 쓰려면 Supabase에 034_folder_sources 마이그레이션을 적용하세요.',
        )
      }
      throw error
    }
  }

  if (toAdd.length > 0) {
    const { error } = await supabase.from('folder_sources').insert(
      toAdd.map((source_id) => ({
        user_id: user.id,
        tag_id: tagId,
        source_id,
      })),
    )
    if (error) {
      if (isMissingFolderSourcesTable(error)) {
        throw new Error(
          '출처 연결을 쓰려면 Supabase에 034_folder_sources 마이그레이션을 적용하세요.',
        )
      }
      throw error
    }
  }

  return fetchFolderSourceLinks()
}

export type NoteTagLinkRow = {
  note_id: string
  tag_id: string
}

async function insertNoteTagRows(
  rows: { note_id: string; tag_id: string; user_id: string }[],
): Promise<void> {
  if (rows.length === 0) return
  const { error } = await supabase.from('note_tags').insert(rows)
  if (error && isMissingColumn(error, 'user_id')) {
    const { error: retry } = await supabase.from('note_tags').insert(
      rows.map(({ note_id, tag_id }) => ({ note_id, tag_id })),
    )
    if (retry) throw retry
    return
  }
  if (error) throw error
}

/** note_tags 연결 행 전체 (Supabase 기본 1000행 제한 우회) */
export async function fetchNoteTagLinks(): Promise<NoteTagLinkRow[]> {
  const pageSize = 1000
  const all: NoteTagLinkRow[] = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from('note_tags')
      .select('note_id, tag_id')
      .range(from, from + pageSize - 1)
    if (error) throw error
    const rows = (data ?? []) as NoteTagLinkRow[]
    all.push(...rows)
    if (rows.length < pageSize) break
    from += pageSize
  }

  return all
}

export function buildTagMemoCountsFromLinks(
  links: NoteTagLinkRow[],
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const row of links) {
    if (!row.tag_id) continue
    counts[row.tag_id] = (counts[row.tag_id] ?? 0) + 1
  }
  return counts
}

function recordsFromCountRows(
  rows: { tag_id?: string; source_id?: string; memo_count?: number | string; tag_count?: number | string }[] | null,
  key: 'tag_id' | 'source_id',
  valueKey: 'memo_count' | 'tag_count',
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const row of rows ?? []) {
    const id = row[key]
    if (!id) continue
    counts[id] = Number(row[valueKey] ?? 0)
  }
  return counts
}

/** 태그별 메모 개수 — SQL 집계 RPC. note_tags 전량 다운로드 없음 */
export async function fetchTagMemoCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc('tag_memo_counts')
  if (error) {
    if (scaleMigrationRequired(error, 'tag_memo_counts')) {
      throw scaleMigrationError('태그 개수')
    }
    throw error
  }
  return recordsFromCountRows(
    data as { tag_id?: string; memo_count?: number | string }[] | null,
    'tag_id',
    'memo_count',
  )
}

/** 상위 태그 트리(상위+하위) 메모 수 — SQL 집계 */
export async function fetchParentTreeMemoCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc('parent_tree_memo_counts')
  if (error) {
    if (scaleMigrationRequired(error, 'parent_tree_memo_counts')) {
      throw scaleMigrationError('폴더 개수')
    }
    throw error
  }
  return recordsFromCountRows(
    data as { tag_id?: string; memo_count?: number | string }[] | null,
    'tag_id',
    'memo_count',
  )
}

export async function fetchUntaggedMemoCount(): Promise<number> {
  const { data, error } = await supabase.rpc('untagged_memo_count')
  if (error) {
    if (scaleMigrationRequired(error, 'untagged_memo_count')) {
      throw scaleMigrationError('태그 없음 개수')
    }
    throw error
  }
  return Number(data ?? 0)
}

/** 출처별 연결된 태그 종류 수. 출처 없는 메모는 SOURCE_VIEW_NONE_ID */
export async function fetchSourceDistinctTagCounts(): Promise<
  Record<string, number>
> {
  const { data, error } = await supabase.rpc('source_distinct_tag_counts')
  if (error) {
    if (scaleMigrationRequired(error, 'source_distinct_tag_counts')) {
      throw scaleMigrationError('출처 개수')
    }
    throw error
  }
  return recordsFromCountRows(
    data as { source_id?: string; tag_count?: number | string }[] | null,
    'source_id',
    'tag_count',
  )
}

async function withSignedSpineUrls(rows: SourceRow[]): Promise<SourceRow[]> {
  const paths = rows
    .map((row) => row.spine_image_path?.trim() ?? '')
    .filter(Boolean)
  if (paths.length === 0) return rows
  const [signed, updatedAt] = await Promise.all([
    signSpinePaths(paths),
    spineFileUpdatedAt(paths).catch(() => new Map<string, string>()),
  ])
  return rows.map((row) => {
    const path = row.spine_image_path?.trim() ?? ''
    if (!path) return row
    return {
      ...row,
      spine_signed_url: signed.get(path) ?? row.spine_signed_url,
      spine_file_updated_at: updatedAt.get(path.replace(/^\/+/, '')) ?? null,
    }
  })
}

export async function fetchSources(): Promise<SourceRow[]> {
  const rows = await selectSourceRows((select) =>
    supabase.from('sources').select(select).order('title'),
  )
  return withSignedSpineUrls(rows)
}

/** data URL 스파인이 남은 출처만 id 조회 후 한 권씩 Storage로 옮김 */
export async function migrateLegacySourceSpines(
  userId: string,
): Promise<SourceRow[]> {
  const { data: idRows, error } = await supabase.rpc('legacy_spine_source_ids')
  if (error) {
    if (scaleMigrationRequired(error, 'legacy_spine_source_ids')) return []
    throw error
  }
  const ids = (idRows ?? []).map((row: { id: string }) => row.id)
  const migrated: SourceRow[] = []
  for (const sourceId of ids) {
    const { data, error: rowErr } = await supabase
      .from('sources')
      .select('id, spine_image_url, spine_image_width, spine_image_height')
      .eq('id', sourceId)
      .maybeSingle()
    if (rowErr || !data) continue
    const raw = (data as { spine_image_url?: string | null }).spine_image_url
    if (!isInlineSpineDataUrl(raw)) continue
    try {
      const path = await uploadSourceSpinePath(userId, sourceId, raw!)
      const signed = await signSpinePath(path)
      const { data: saved, error: saveErr } = await supabase
        .from('sources')
        .update({
          spine_image_path: path,
          spine_image_url: null,
        })
        .eq('id', sourceId)
        .select(SOURCE_SELECT)
        .single()
      if (saveErr || !saved) continue
      migrated.push({
        ...(saved as SourceRow),
        spine_signed_url: signed,
      })
    } catch (e) {
      console.warn('[태그노트] 레거시 책등 이전 실패', sourceId, e)
    }
  }
  return migrated
}

export async function fetchBookshelves(): Promise<BookshelfRow[]> {
  const { data, error } = await supabase
    .from('bookshelves')
    .select('id, name, created_at')
    .order('name')
  if (error) {
    if (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      error.message.includes('bookshelves')
    ) {
      console.warn('[태그노트] bookshelves 테이블 없음 — 책장을 건너뜁니다.')
      return []
    }
    throw error
  }
  return (data ?? []) as BookshelfRow[]
}

export async function createBookshelf(
  userId: string,
  rawName: string,
): Promise<BookshelfRow> {
  const name = normalizeSourceTitle(rawName)
  if (!name) throw new Error('책장 이름을 입력하세요.')

  const { data, error } = await supabase
    .from('bookshelves')
    .insert({ user_id: userId, name })
    .select('id, name, created_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 책장이 이미 있습니다.')
    }
    throw error
  }
  return data as BookshelfRow
}

export async function updateBookshelf(
  bookshelfId: string,
  rawName: string,
): Promise<BookshelfRow> {
  const name = normalizeSourceTitle(rawName)
  if (!name) throw new Error('책장 이름을 입력하세요.')

  const { data, error } = await supabase
    .from('bookshelves')
    .update({ name })
    .eq('id', bookshelfId)
    .select('id, name, created_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 책장이 이미 있습니다.')
    }
    throw error
  }
  return data as BookshelfRow
}

export async function deleteBookshelf(bookshelfId: string): Promise<void> {
  const { error } = await supabase
    .from('bookshelves')
    .delete()
    .eq('id', bookshelfId)
  if (error) throw error
}

export async function fetchFolderBookshelves(): Promise<BookshelfRow[]> {
  const { data, error } = await supabase
    .from('folder_bookshelves')
    .select('id, name, created_at')
    .order('name')
  if (error) {
    if (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      error.message.includes('folder_bookshelves')
    ) {
      console.warn('[태그노트] folder_bookshelves 테이블 없음 — 폴더 책장을 건너뜁니다.')
      return []
    }
    throw error
  }
  return (data ?? []) as BookshelfRow[]
}

export async function createFolderBookshelf(
  userId: string,
  rawName: string,
): Promise<BookshelfRow> {
  const name = normalizeSourceTitle(rawName)
  if (!name) throw new Error('책장 이름을 입력하세요.')

  const { data, error } = await supabase
    .from('folder_bookshelves')
    .insert({ user_id: userId, name })
    .select('id, name, created_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 책장이 이미 있습니다.')
    }
    if (
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      error.message.includes('folder_bookshelves')
    ) {
      throw new Error('폴더 책장을 쓰려면 데이터베이스를 업데이트하세요.')
    }
    throw error
  }
  return data as BookshelfRow
}

export async function updateFolderBookshelf(
  bookshelfId: string,
  rawName: string,
): Promise<BookshelfRow> {
  const name = normalizeSourceTitle(rawName)
  if (!name) throw new Error('책장 이름을 입력하세요.')

  const { data, error } = await supabase
    .from('folder_bookshelves')
    .update({ name })
    .eq('id', bookshelfId)
    .select('id, name, created_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 책장이 이미 있습니다.')
    }
    throw error
  }
  return data as BookshelfRow
}

export async function deleteFolderBookshelf(bookshelfId: string): Promise<void> {
  const { error } = await supabase
    .from('folder_bookshelves')
    .delete()
    .eq('id', bookshelfId)
  if (error) throw error
}

/** 메모가 1개 이상 연결된 출처만 (고아 출처 제외) */
export async function fetchSourcesInUse(): Promise<SourceRow[]> {
  const { data: noteRows, error: nErr } = await supabase
    .from('notes')
    .select('source_id')
    .not('source_id', 'is', null)
  if (nErr) throw nErr

  const ids = [
    ...new Set(
      (noteRows ?? [])
        .map((r) => (r as { source_id: string }).source_id)
        .filter(Boolean),
    ),
  ]
  if (ids.length === 0) return []

  return selectSourceRows((select) =>
    supabase.from('sources').select(select).in('id', ids).order('title'),
  )
}

export async function countNotesForSource(sourceId: string): Promise<number> {
  const { count, error } = await supabase
    .from('notes')
    .select('id', { count: 'exact', head: true })
    .eq('source_id', sourceId)
  if (error) throw error
  return count ?? 0
}

/** notes.source_id가 없는 sources 행 삭제 */
export async function deleteSourceIfOrphan(
  sourceId: string,
  opts?: { neverDeleteId?: string },
): Promise<boolean> {
  if (opts?.neverDeleteId && sourceId === opts.neverDeleteId) return false

  const { count, error: cErr } = await supabase
    .from('notes')
    .select('id', { count: 'exact', head: true })
    .eq('source_id', sourceId)
  if (cErr) throw cErr
  if ((count ?? 0) > 0) return false

  const { error } = await supabase.from('sources').delete().eq('id', sourceId)
  if (error) throw error
  return true
}

/** 출처 이름·북스파인·책 메타데이터 수정 */
export async function updateSource(
  sourceId: string,
  patch: {
    rawTitle?: string
    isbn?: string | null
    author?: string | null
    publisher?: string | null
    published_year?: number | null
    category?: string | null
    cover_image_url?: string | null
    kyobo_product_id?: string | null
    yes24_goods_no?: string | null
    metadata_source?: string | null
    spine_image_url?: string | null
    spine_image_path?: string | null
    spine_image_width?: number | null
    spine_image_height?: number | null
    book_width_mm?: number | null
    book_length_mm?: number | null
    book_height_mm?: number | null
    bookshelf_id?: string | null
    spine_color?: string | null
    is_life_book?: boolean
    rating?: number | null
    review?: string | null
  },
): Promise<SourceRow> {
  const updates: Record<string, unknown> = {}

  if (patch.rawTitle !== undefined) {
    const title = normalizeSourceTitle(patch.rawTitle)
    if (!title) throw new Error('출처 이름이 비었습니다.')
    updates.title = title
  }
  if (patch.isbn !== undefined) updates.isbn = patch.isbn
  if (patch.author !== undefined) updates.author = patch.author
  if (patch.publisher !== undefined) updates.publisher = patch.publisher
  if (patch.published_year !== undefined) {
    updates.published_year = patch.published_year
  }
  if (patch.category !== undefined) updates.category = patch.category
  if (patch.cover_image_url !== undefined) {
    updates.cover_image_url = patch.cover_image_url
  }
  if (patch.kyobo_product_id !== undefined) {
    updates.kyobo_product_id = patch.kyobo_product_id
  }
  if (patch.yes24_goods_no !== undefined) {
    updates.yes24_goods_no = patch.yes24_goods_no
  }
  if (patch.metadata_source !== undefined) {
    updates.metadata_source = patch.metadata_source
  }
  if (patch.spine_image_url !== undefined) {
    updates.spine_image_url = patch.spine_image_url
  }
  if (patch.spine_image_path !== undefined) {
    updates.spine_image_path = patch.spine_image_path
  }
  if (patch.spine_image_width !== undefined) {
    updates.spine_image_width = patch.spine_image_width
  }
  if (patch.spine_image_height !== undefined) {
    updates.spine_image_height = patch.spine_image_height
  }
  if (patch.book_width_mm !== undefined) {
    updates.book_width_mm = patch.book_width_mm
  }
  if (patch.book_length_mm !== undefined) {
    updates.book_length_mm = patch.book_length_mm
  }
  if (patch.book_height_mm !== undefined) {
    updates.book_height_mm = patch.book_height_mm
  }
  if (patch.bookshelf_id !== undefined) {
    updates.bookshelf_id = patch.bookshelf_id
  }
  if (patch.spine_color !== undefined) {
    updates.spine_color = patch.spine_color
  }
  if (patch.is_life_book !== undefined) {
    updates.is_life_book = patch.is_life_book
  }
  if (patch.rating !== undefined) {
    updates.rating = normalizeSourceRating(patch.rating)
  }
  if (patch.review !== undefined) {
    const review = normalizeSourceReview(patch.review)
    updates.review = review.length > 0 ? review : null
  }

  if (Object.keys(updates).length === 0) {
    return (await withSignedSpineUrls([await selectSourceById(sourceId)]))[0]!
  }

  const { error } = await supabase
    .from('sources')
    .update(updates)
    .eq('id', sourceId)
  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 출처가 이미 있습니다.')
    }
    if (isMissingBookshelfColumn(error)) {
      throw new Error('책장 기능을 쓰려면 데이터베이스를 업데이트하세요.')
    }
    if (isMissingSpinePathColumn(error)) {
      throw scaleMigrationError('책등 이미지')
    }
    if (isMissingSpineColorColumn(error)) {
      throw new Error(
        '책 색 기능을 쓰려면 Supabase에 033_source_spine_color.sql을 실행하세요.',
      )
    }
    if (isMissingLifeBookColumn(error)) {
      throw lifeBookMigrationError()
    }
    if (isMissingRatingReviewColumn(error)) {
      throw ratingReviewMigrationError()
    }
    throw error
  }

  if (updates.title) {
    const { error: noteErr } = await supabase
      .from('notes')
      .update({ source: updates.title as string })
      .eq('source_id', sourceId)
    if (noteErr) throw noteErr
  }

  return (await withSignedSpineUrls([await selectSourceById(sourceId)]))[0]!
}

export async function persistSourceSpineColors(
  rows: { id: string; spine_color?: string | null }[],
): Promise<void> {
  const list = rows.filter((row) => normalizeSourceBookColor(row.spine_color))
  if (list.length === 0) return
  for (let i = 0; i < list.length; i += 6) {
    const chunk = list.slice(i, i + 6)
    await Promise.all(
      chunk.map(async (row) => {
        const { error } = await supabase
          .from('sources')
          .update({ spine_color: row.spine_color })
          .eq('id', row.id)
        if (error && !isMissingSpineColorColumn(error)) {
          console.warn('[태그노트] 책 색 저장 실패', row.id, error)
        }
      }),
    )
  }
}

export type CreateBookSourceInput = {
  title: string
  isbn: string
  author?: string | null
  publisher?: string | null
  published_year?: number | null
  category?: string | null
  cover_image_url?: string | null
  kyobo_product_id?: string | null
  yes24_goods_no?: string | null
  spine_color?: string | null
  metadata_source?: string | null
  spine_image_url?: string | null
  spine_image_path?: string | null
  spine_image_width?: number | null
  spine_image_height?: number | null
  book_width_mm?: number | null
  book_length_mm?: number | null
  book_height_mm?: number | null
  bookshelf_id?: string | null
  is_life_book?: boolean
  rating?: number | null
  review?: string | null
}

/** ISBN 기준 책 출처 생성 또는 기존 행 갱신 */
export async function createBookSource(
  userId: string,
  input: CreateBookSourceInput,
): Promise<SourceRow> {
  const title = normalizeSourceTitle(input.title)
  if (!title) throw new Error('책 제목이 비었습니다.')
  const isbn = input.isbn.trim()
  if (!isbn) throw new Error('ISBN이 필요합니다.')

  const existing = (
    await selectSourceRows((select) =>
      supabase
        .from('sources')
        .select(select)
        .eq('user_id', userId)
        .eq('isbn', isbn),
    )
  )[0]

  const payload = {
    title,
    isbn,
    author: input.author ?? null,
    publisher: input.publisher ?? null,
    published_year: input.published_year ?? null,
    category: input.category ?? null,
    cover_image_url: input.cover_image_url ?? null,
    kyobo_product_id: input.kyobo_product_id ?? null,
    yes24_goods_no: input.yes24_goods_no ?? null,
    metadata_source: input.metadata_source ?? 'yes24',
    spine_image_path: input.spine_image_path ?? null,
    spine_image_width: input.spine_image_width ?? null,
    spine_image_height: input.spine_image_height ?? null,
    book_width_mm: input.book_width_mm ?? null,
    book_length_mm: input.book_length_mm ?? null,
    book_height_mm: input.book_height_mm ?? null,
  }

  if (existing) {
    throw new Error('같은 ISBN의 출처가 이미 있습니다.')
  }

  const insertPayload: Record<string, unknown> = {
    user_id: userId,
    ...payload,
  }
  if (input.spine_color) insertPayload.spine_color = input.spine_color
  if (input.bookshelf_id) insertPayload.bookshelf_id = input.bookshelf_id
  if (input.is_life_book) insertPayload.is_life_book = true
  const createRating = normalizeSourceRating(input.rating)
  if (createRating != null) insertPayload.rating = createRating
  const createReview = normalizeSourceReview(input.review)
  if (createReview) insertPayload.review = createReview

  const { data, error } = await supabase
    .from('sources')
    .insert(insertPayload)
    .select('id')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 ISBN의 출처가 이미 있습니다.')
    }
    if (isMissingBookshelfColumn(error)) {
      throw new Error('책장 기능을 쓰려면 데이터베이스를 업데이트하세요.')
    }
    if (isMissingLifeBookColumn(error) && insertPayload.is_life_book) {
      throw lifeBookMigrationError()
    }
    if (
      isMissingRatingReviewColumn(error) &&
      (insertPayload.rating != null || insertPayload.review)
    ) {
      throw ratingReviewMigrationError()
    }
    if (isMissingSpineColorColumn(error) && insertPayload.spine_color) {
      delete insertPayload.spine_color
      const retry = await supabase
        .from('sources')
        .insert(insertPayload)
        .select('id')
        .single()
      if (retry.error) {
        if (retry.error.code === '23505') {
          throw new Error('같은 ISBN의 출처가 이미 있습니다.')
        }
        throw retry.error
      }
      return (await withSignedSpineUrls([
        await selectSourceById(retry.data.id as string),
      ]))[0]!
    }
    throw error
  }

  return (await withSignedSpineUrls([await selectSourceById(data.id as string)]))[0]!
}

/** 제목만 있는 출처에 검색한 책 표지·ISBN·책등을 입힌다. 메모는 그대로 */
export async function applyBookCatalogToSource(
  sourceId: string,
  input: CreateBookSourceInput,
): Promise<SourceRow> {
  return updateSource(sourceId, {
    rawTitle: input.title,
    isbn: input.isbn,
    author: input.author ?? null,
    publisher: input.publisher ?? null,
    published_year: input.published_year ?? null,
    category: input.category ?? null,
    cover_image_url: input.cover_image_url ?? null,
    kyobo_product_id: input.kyobo_product_id ?? null,
    yes24_goods_no: input.yes24_goods_no ?? null,
    metadata_source: input.metadata_source ?? 'yes24',
    spine_image_url: input.spine_image_url ?? null,
    spine_image_width: input.spine_image_width ?? null,
    spine_image_height: input.spine_image_height ?? null,
    spine_color: input.spine_color ?? null,
    book_width_mm: input.book_width_mm ?? null,
    book_length_mm: input.book_length_mm ?? null,
    book_height_mm: input.book_height_mm ?? null,
    ...(input.bookshelf_id ? { bookshelf_id: input.bookshelf_id } : {}),
    is_life_book: input.is_life_book,
    rating: input.rating,
    review: input.review,
  })
}

export type CreateManualSourceInput = {
  title: string
  category?: string | null
  spine_color?: string | null
  bookshelf_id?: string | null
  is_life_book?: boolean
  rating?: number | null
  review?: string | null
}

/** 제목·분야로 출처 직접 등록 (ISBN 없음) */
export async function createManualSource(
  userId: string,
  input: CreateManualSourceInput,
): Promise<SourceRow> {
  const title = normalizeSourceTitle(input.title)
  if (!title) throw new Error('책 제목이 비었습니다.')
  const category = normalizeSourceCategory(input.category)
  const key = sourceTitleKey(title)

  const existing = (
    await selectSourceRows((select) =>
      supabase
        .from('sources')
        .select(select)
        .eq('user_id', userId)
        .eq('title_normalized', key),
    )
  )[0]
  if (existing) {
    throw new Error('같은 이름의 출처가 이미 있습니다.')
  }

  const insertPayload: Record<string, unknown> = {
    user_id: userId,
    title,
    category,
    metadata_source: 'manual',
  }
  if (input.spine_color) insertPayload.spine_color = input.spine_color
  if (input.bookshelf_id) insertPayload.bookshelf_id = input.bookshelf_id
  if (input.is_life_book) insertPayload.is_life_book = true
  const manualRating = normalizeSourceRating(input.rating)
  if (manualRating != null) insertPayload.rating = manualRating
  const manualReview = normalizeSourceReview(input.review)
  if (manualReview) insertPayload.review = manualReview

  const { data, error } = await supabase
    .from('sources')
    .insert(insertPayload)
    .select('id')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 출처가 이미 있습니다.')
    }
    if (isMissingBookshelfColumn(error)) {
      throw new Error('책장 기능을 쓰려면 데이터베이스를 업데이트하세요.')
    }
    if (isMissingLifeBookColumn(error) && insertPayload.is_life_book) {
      throw lifeBookMigrationError()
    }
    if (
      isMissingRatingReviewColumn(error) &&
      (insertPayload.rating != null || insertPayload.review)
    ) {
      throw ratingReviewMigrationError()
    }
    if (isMissingSpineColorColumn(error)) {
      throw new Error(
        '책 색 기능을 쓰려면 Supabase에 033_source_spine_color.sql을 실행하세요.',
      )
    }
    throw error
  }

  return (await withSignedSpineUrls([await selectSourceById(data.id as string)]))[0]!
}

/** @deprecated updateSource 사용 */
export async function updateSourceTitle(
  sourceId: string,
  rawTitle: string,
): Promise<SourceRow> {
  return updateSource(sourceId, { rawTitle })
}

/**
 * 출처만 삭제 — 태그·메모는 유지하고 연결된 메모에서 출처 정보만 제거.
 */
export async function deleteSourceKeepNotes(sourceId: string): Promise<void> {
  const { error } = await supabase.rpc('clear_source_from_own_notes', {
    p_source_id: sourceId,
  })
  if (error) {
    if (scaleMigrationRequired(error, 'clear_source_from_own_notes')) {
      throw scaleMigrationError('출처 삭제')
    }
    throw error
  }
}

/** 출처 삭제 시 로컬 메모 목록에서 출처 정보만 제거 */
export function mapNotesWithClearedSource(
  notes: NoteWithTags[],
  sourceId: string,
  titleKey?: string,
): NoteWithTags[] {
  return notes.map((n) => {
    if (n.source_id === sourceId || n.sources?.id === sourceId) {
      return { ...n, source: '', source_id: null, sources: null }
    }
    if (
      titleKey &&
      !n.source_id &&
      sourceTitleKey(noteSourceLabel(n)) === titleKey
    ) {
      return { ...n, source: '', source_id: null, sources: null }
    }
    return n
  })
}

/** 한 출처의 메모를 다른 출처로 옮긴 뒤 로컬 목록에 반영 */
export function mapNotesWithMovedSource(
  notes: NoteWithTags[],
  fromSourceId: string,
  toSource: Pick<SourceRow, 'id' | 'title'>,
  fromTitleKey?: string,
): NoteWithTags[] {
  const title = normalizeSourceTitle(toSource.title)
  return notes.map((n) => {
    const linked =
      n.source_id === fromSourceId || n.sources?.id === fromSourceId
    const legacy =
      Boolean(fromTitleKey) &&
      !n.source_id &&
      sourceTitleKey(noteSourceLabel(n)) === fromTitleKey
    if (!linked && !legacy) return n
    return {
      ...n,
      source: title,
      source_id: toSource.id,
      sources: { id: toSource.id, title },
    }
  })
}

/** 해당 출처의 모든 메모를 다른 출처로 옮김. 출처 행은 지우지 않음 */
export async function moveNotesToSource(
  fromSourceId: string,
  toSource: Pick<SourceRow, 'id' | 'title'>,
): Promise<void> {
  if (fromSourceId === toSource.id) {
    throw new Error('같은 출처로는 옮길 수 없습니다.')
  }
  const title = normalizeSourceTitle(toSource.title)
  if (!title) throw new Error('옮길 출처 이름이 비었습니다.')

  const { error } = await supabase.rpc('move_own_notes_to_source', {
    p_from_id: fromSourceId,
    p_to_id: toSource.id,
  })
  if (error) {
    if (scaleMigrationRequired(error, 'move_own_notes_to_source')) {
      throw scaleMigrationError('출처 이동')
    }
    throw new Error(supabaseErrorMessage(error, '메모를 옮기지 못했습니다.'))
  }
}

/** 출처 이름 변경 시 연결된 메모 카드에 반영 */
export function mapNotesWithRenamedSource(
  notes: NoteWithTags[],
  sourceId: string,
  title: string,
): NoteWithTags[] {
  return notes.map((n) => {
    if (n.source_id === sourceId || n.sources?.id === sourceId) {
      return {
        ...n,
        source: title,
        source_id: sourceId,
        sources: { id: sourceId, title },
      }
    }
    return n
  })
}

/** 앱 로드 시 DB에 남은 고아 출처 일괄 정리 */
export async function pruneAllOrphanSources(): Promise<number> {
  const [all, inUse] = await Promise.all([fetchSources(), fetchSourcesInUse()])
  const inUseIds = new Set(inUse.map((s) => s.id))
  const orphanIds = all.filter((s) => !inUseIds.has(s.id)).map((s) => s.id)
  if (orphanIds.length === 0) return 0

  const { error } = await supabase.from('sources').delete().in('id', orphanIds)
  if (error) throw error
  return orphanIds.length
}

export function filterSourcesByQuery(all: SourceRow[], q: string): SourceRow[] {
  const raw = normalizeSourceTitle(q)
  if (!raw) return []
  const key = sourceTitleKey(raw)
  return all
    .filter((s) => sourceTitleKey(s.title).includes(key))
    .sort((a, b) => {
      const ak = sourceTitleKey(a.title)
      const bk = sourceTitleKey(b.title)
      const aStarts = ak.startsWith(key) ? 0 : 1
      const bStarts = bk.startsWith(key) ? 0 : 1
      return aStarts - bStarts || a.title.localeCompare(b.title, 'ko')
    })
    .slice(0, 8)
}

export function mergeSourceRows(
  prev: SourceRow[],
  incoming: SourceRow[],
): SourceRow[] {
  const byId = new Map(incoming.map((s) => [s.id, s]))
  for (const row of prev) {
    if (!byId.has(row.id)) byId.set(row.id, row)
  }
  return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title, 'ko'))
}

export function mergeSourcesFromNoteIntoAllSources(
  prev: SourceRow[],
  note: NoteWithTags,
): SourceRow[] {
  const srcId = note.source_id ?? note.sources?.id
  if (!srcId) return prev
  const embedTitle = (note.sources?.title ?? note.source ?? '').trim()
  const byId = new Map(prev.map((s) => [s.id, s]))
  const cur = byId.get(srcId)
  if (cur) return prev
  byId.set(srcId, { id: srcId, title: embedTitle })
  return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title, 'ko'))
}

const NOTE_TAG_JOIN = `tag_id, tags ( id, name, color_index )`

const NOTE_LIST_EMBED = `
      source,
      source_id,
      created_at,
      updated_at,
      is_pinned,
      sources ( id, title ),
      note_tags ( ${NOTE_TAG_JOIN} )
    `

const NOTE_DETAIL_EMBED = `
      source,
      source_id,
      created_at,
      updated_at,
      is_pinned,
      sources ( id, title ),
      note_tags ( ${NOTE_TAG_JOIN} )
    `

const NOTE_LIST_SELECT = `id, body_preview, ${NOTE_LIST_EMBED}`
const NOTE_DETAIL_SELECT = `id, body, ${NOTE_DETAIL_EMBED}`

/** 태그 필터 조회 — 해당 태그가 붙은 메모만 (inner join) */
const NOTE_WITH_TAG_FILTER_SELECT = `
      id,
      body_preview,
      source,
      source_id,
      created_at,
      updated_at,
      is_pinned,
      sources ( id, title ),
      note_tags!inner ( ${NOTE_TAG_JOIN} )
    `

const NOTE_WITH_TAG_FILTER_DETAIL_SELECT = `
      id,
      body,
      source,
      source_id,
      created_at,
      updated_at,
      is_pinned,
      sources ( id, title ),
      note_tags!inner ( ${NOTE_TAG_JOIN} )
    `

export const FOLDER_NOTES_PAGE_SIZE = 50

async function queryNoteRows(
  apply: (
    select: string,
  ) => PromiseLike<{
    data: unknown
    error: { message?: string; code?: string } | null
  }>,
  opts?: { complete?: boolean; filter?: boolean },
): Promise<NoteRowDb[]> {
  const complete = Boolean(opts?.complete)
  const filter = Boolean(opts?.filter)
  const primary = complete
    ? filter
      ? NOTE_WITH_TAG_FILTER_DETAIL_SELECT
      : NOTE_DETAIL_SELECT
    : filter
      ? NOTE_WITH_TAG_FILTER_SELECT
      : NOTE_LIST_SELECT
  const { data, error } = await apply(primary)
  if (error && !complete && isMissingBodyPreviewColumn(error)) {
    const fallback = filter
      ? NOTE_WITH_TAG_FILTER_DETAIL_SELECT
      : NOTE_DETAIL_SELECT
    const retry = await apply(fallback)
    if (retry.error) throw retry.error
    return (retry.data ?? []) as unknown as NoteRowDb[]
  }
  if (error) throw error
  return (data ?? []) as unknown as NoteRowDb[]
}

function mapListNotes(rows: NoteRowDb[]): NoteWithTags[] {
  return rows.map((r) => mapNoteRowFromDb(r, { complete: false }))
}

async function attachNotePhotos(notes: NoteWithTags[]): Promise<NoteWithTags[]> {
  if (notes.length === 0) return notes
  try {
    const photos = await fetchNotePhotos(notes.map((note) => note.id))
    return notes.map((note) => ({ ...note, photos: photos.get(note.id) ?? [] }))
  } catch (error) {
    console.error('[태그노트] 메모 사진 조회 실패', error)
    return notes
  }
}

async function mapListNotesWithPhotos(rows: NoteRowDb[]): Promise<NoteWithTags[]> {
  return attachNotePhotos(mapListNotes(rows))
}

/** @deprecated 초기 전체 로드 대신 fetchNotesPage 사용 */
export async function fetchNotesWithTags(): Promise<NoteWithTags[]> {
  const page = await fetchNotesPage()
  return page.notes
}

/** 최신순 페이지 — `before`는 이전 페이지 마지막 메모의 created_at (ISO) */
export async function fetchNotesPage(opts?: {
  limit?: number
  before?: string
}): Promise<NotesPageResult> {
  const limit = opts?.limit ?? NOTES_LIST_PAGE_SIZE
  const rows = await queryNoteRows((select) => {
    let q = supabase
      .from('notes')
      .select(select)
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    if (opts?.before) q = q.lt('created_at', opts.before)
    return q
  })
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return { notes: await mapListNotesWithPhotos(slice), hasMore }
}

/** 태그가 전혀 없는 메모 — note_tags 행이 없는 notes만 (1회 조회) */
export async function fetchNotesPageWithNoTags(opts?: {
  limit?: number
  before?: string
}): Promise<NotesPageResult> {
  const limit = opts?.limit ?? NOTES_LIST_PAGE_SIZE
  const rows = await queryNoteRows((select) => {
    let q = supabase
      .from('notes')
      .select(select)
      .is('note_tags', null)
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    if (opts?.before) q = q.lt('created_at', opts.before)
    return q
  })
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return { notes: await mapListNotesWithPhotos(slice), hasMore }
}

/** 서버에 반영된 한 건만 조회(전체 목록 갈아끼우기 대신 국소 갱신용). */
export async function fetchNoteWithTagsById(
  noteId: string,
): Promise<NoteWithTags> {
  const { data, error } = await supabase
    .from('notes')
    .select(NOTE_DETAIL_SELECT)
    .eq('id', noteId)
    .single()
  if (error) throw error
  const [note] = await attachNotePhotos([
    mapNoteRowFromDb(data as unknown as NoteRowDb, { complete: true }),
  ])
  return note!
}

export type NoteServerRevision = {
  id: string
  updated_at: string
  photos: NotePhotoRevision[]
}

/** 화면에 그릴 메모가 서버보다 구식인지 가릴 때 쓰는 가벼운 조회 */
export async function fetchNoteServerRevisions(
  ids: string[],
): Promise<Map<string, NoteServerRevision>> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  const out = new Map<string, NoteServerRevision>()
  if (unique.length === 0) return out

  const pageSize = 80
  for (let i = 0; i < unique.length; i += pageSize) {
    const chunk = unique.slice(i, i + pageSize)
    const { data, error } = await supabase
      .from('notes')
      .select('id, updated_at')
      .in('id', chunk)
    if (error) throw error
    const photos = await fetchNotePhotoRevisions(chunk)
    for (const row of data ?? []) {
      const id = String((row as { id: string }).id)
      out.set(id, {
        id,
        updated_at: String((row as { updated_at?: string | null }).updated_at ?? ''),
        photos: photos.get(id) ?? [],
      })
    }
  }
  return out
}

export function noteMatchesServerRevision(
  note: NoteWithTags,
  revision: NoteServerRevision,
): boolean {
  if (!note.updated_at || !revision.updated_at) return false
  if (note.updated_at !== revision.updated_at) return false
  if (note.photos === undefined) return false
  return notePhotoRevisionKey(note.photos) === notePhotoRevisionKey(revision.photos)
}

/** 서버에서 바뀐 메모만 본문·태그·사진까지 다시 받는다. */
export async function fetchNotesWithTagsByIds(
  ids: string[],
): Promise<NoteWithTags[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  if (unique.length === 0) return []
  const rows: NoteRowDb[] = []
  const pageSize = 80
  for (let i = 0; i < unique.length; i += pageSize) {
    const chunk = unique.slice(i, i + pageSize)
    const { data, error } = await supabase
      .from('notes')
      .select(NOTE_DETAIL_SELECT)
      .in('id', chunk)
    if (error) throw error
    rows.push(...((data ?? []) as unknown as NoteRowDb[]))
  }
  return attachNotePhotos(
    rows.map((row) => mapNoteRowFromDb(row, { complete: true })),
  )
}

/** 스크롤 목록용 — 미리보기만 있는 메모의 전체 본문 */
export async function fetchNoteBodiesByIds(
  ids: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  const out = new Map<string, string>()
  const pageSize = 80
  for (let i = 0; i < unique.length; i += pageSize) {
    const chunk = unique.slice(i, i + pageSize)
    const { data, error } = await supabase
      .from('notes')
      .select('id, body')
      .in('id', chunk)
    if (error) throw error
    for (const row of data ?? []) {
      const id = (row as { id: string }).id
      out.set(id, (row as { body?: string | null }).body ?? '')
    }
  }
  return out
}

/** 로그인한 계정의 고정 메모만 (RLS + user_id) */
export async function fetchPinnedNotes(): Promise<NoteWithTags[]> {
  const rows = await queryNoteRows((select) =>
    supabase
      .from('notes')
      .select(select)
      .eq('is_pinned', true)
      .order('created_at', { ascending: false }),
  )
  return mapListNotesWithPhotos(rows)
}

/** 특정 태그 메모 — 최신순 페이지 (전체 note_tags 포함, 1회 조회) */
export async function fetchNotesPageForTag(
  tagId: string,
  opts?: { limit?: number; before?: string },
): Promise<NotesPageResult> {
  if (tagId === TAG_VIEW_NONE_ID) {
    return fetchNotesPageWithNoTags(opts)
  }
  const limit = opts?.limit ?? FOLDER_NOTES_PAGE_SIZE
  const rows = await queryNoteRows((select) => {
    let q = supabase
      .from('notes')
      .select(select)
      .eq('note_tags.tag_id', tagId)
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    if (opts?.before) q = q.lt('created_at', opts.before)
    return q
  }, { filter: true })
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return { notes: await mapListNotesWithPhotos(slice), hasMore }
}

/** 태그(또는 태그 없음) 클릭 시 — 해당 목록 1페이지만 조회 */
export async function pullTagNotesPage(
  tagId: string,
  opts?: { before?: string },
): Promise<NotesPageResult> {
  if (tagId === TAG_VIEW_NONE_ID) {
    return fetchNotesPageWithNoTags(opts)
  }
  return fetchNotesPageForTag(tagId, opts)
}

/** 태그 선택 시 — 해당 태그 메모 전부 조회 (더 보기 버튼 없음) */
export async function pullAllTagNotes(tagId: string): Promise<NotesPageResult> {
  const map = new Map<string, NoteWithTags>()
  let before: string | undefined
  let hasMore = true
  let pages = 0
  const maxPages = 80

  while (hasMore && pages < maxPages) {
    pages++
    const page = await pullTagNotesPage(tagId, { before })
    for (const note of page.notes) {
      map.set(note.id, note)
    }
    hasMore = page.hasMore
    if (page.notes.length === 0) break
    before = page.notes[page.notes.length - 1]?.created_at
  }

  return {
    notes: sortNotesNewestFirst([...map.values()]),
    hasMore: false,
  }
}

/** 여러 태그 중 하나라도 붙은 메모 전량 조회 */
export async function pullAllTagNotesForTagIds(
  tagIds: string[],
): Promise<NotesPageResult> {
  const ids = [...new Set(tagIds.filter(Boolean))]
  if (ids.length === 0) {
    return { notes: [], hasMore: false }
  }
  if (ids.length === 1) {
    return pullAllTagNotes(ids[0]!)
  }

  const map = new Map<string, NoteWithTags>()
  let before: string | undefined
  let hasMore = true
  let pages = 0
  const maxPages = 80

  while (hasMore && pages < maxPages) {
    pages++
    const page = await fetchNotesPageForTagIds(ids, { before })
    for (const note of page.notes) {
      map.set(note.id, note)
    }
    hasMore = page.hasMore
    if (page.notes.length === 0) break
    before = page.notes[page.notes.length - 1]?.created_at
  }

  return {
    notes: sortNotesNewestFirst([...map.values()]),
    hasMore: false,
  }
}

function dedupeNoteRows(rows: NoteRowDb[]): NoteRowDb[] {
  const seen = new Set<string>()
  const out: NoteRowDb[] = []
  for (const row of rows) {
    if (seen.has(row.id)) continue
    seen.add(row.id)
    out.push(row)
  }
  return out
}

/** 여러 태그(상위+하위)에 붙은 메모 — 최신순 페이지 */
export async function fetchNotesPageForTagIds(
  tagIds: string[],
  opts?: { limit?: number; before?: string },
): Promise<NotesPageResult> {
  const ids = [...new Set(tagIds.filter(Boolean))]
  if (ids.length === 0) {
    return { notes: [], hasMore: false }
  }
  if (ids.length === 1) {
    return fetchNotesPageForTag(ids[0]!, opts)
  }

  const limit = opts?.limit ?? FOLDER_NOTES_PAGE_SIZE
  const rows = dedupeNoteRows(
    await queryNoteRows((select) => {
      let q = supabase
        .from('notes')
        .select(select)
        .in('note_tags.tag_id', ids)
        .order('created_at', { ascending: false })
        .limit(limit + 1)
      if (opts?.before) q = q.lt('created_at', opts.before)
      return q
    }, { filter: true }),
  )
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return { notes: await mapListNotesWithPhotos(slice), hasMore }
}

/** 여러 출처 중 하나에 붙은 메모 — 최신순 페이지 */
export async function fetchNotesPageForSourceIds(
  sourceIds: string[],
  opts?: { limit?: number; before?: string },
): Promise<NotesPageResult> {
  const ids = [...new Set(sourceIds.filter(Boolean))]
  if (ids.length === 0) {
    return { notes: [], hasMore: false }
  }
  if (ids.length === 1) {
    return fetchNotesPageForSource(ids[0]!, opts)
  }
  const limit = opts?.limit ?? FOLDER_NOTES_PAGE_SIZE
  const rows = await queryNoteRows((select) => {
    let q = supabase
      .from('notes')
      .select(select)
      .in('source_id', ids)
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    if (opts?.before) q = q.lt('created_at', opts.before)
    return q
  })
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return { notes: await mapListNotesWithPhotos(slice), hasMore }
}

/** 출처들에 붙은 메모를 페이지 끝까지 모은다 */
export async function pullAllNotesForSourceIds(
  sourceIds: string[],
  onPage?: (notes: NoteWithTags[]) => void,
): Promise<NoteWithTags[]> {
  const ids = [...new Set(sourceIds.filter(Boolean))]
  const map = new Map<string, NoteWithTags>()
  for (const sourceId of ids) {
    let before: string | undefined
    let hasMore = true
    let pages = 0
    while (hasMore && pages < 80) {
      pages += 1
      const page = await fetchNotesPageForSource(sourceId, { before })
      for (const note of page.notes) map.set(note.id, note)
      onPage?.([...map.values()])
      hasMore = page.hasMore
      if (page.notes.length === 0) break
      before = page.notes[page.notes.length - 1]?.created_at
    }
  }
  return [...map.values()]
}

/** 폴더·태그 목록 — 태그·출처 메모를 페이지 끝까지 모은다 */
export async function pullAllNotesForFolder(
  tagIds: string[],
  sourceIds: string[],
  onPage?: (notes: NoteWithTags[]) => void,
): Promise<NotesPageResult> {
  const tags = [...new Set(tagIds.filter(Boolean))]
  const sources = [...new Set(sourceIds.filter(Boolean))]
  if (tags.length === 0 && sources.length === 0) {
    return { notes: [], hasMore: false }
  }
  const [tagPage, sourceNotes] = await Promise.all([
    tags.length > 0
      ? pullAllTagNotesForTagIds(tags)
      : Promise.resolve({ notes: [] as NoteWithTags[], hasMore: false }),
    sources.length > 0
      ? pullAllNotesForSourceIds(sources, onPage)
      : Promise.resolve([] as NoteWithTags[]),
  ])
  const notes = mergeNotesById(tagPage.notes, sourceNotes)
  onPage?.(notes)
  return { notes, hasMore: false }
}

/** 폴더 목록 — 하위 태그 메모 ∪ 연결한 출처의 모든 메모 */
export async function fetchNotesPageForFolder(
  tagIds: string[],
  sourceIds: string[],
  opts?: { limit?: number; before?: string },
): Promise<NotesPageResult> {
  const tags = [...new Set(tagIds.filter(Boolean))]
  const sources = [...new Set(sourceIds.filter(Boolean))]
  if (tags.length === 0 && sources.length === 0) {
    return { notes: [], hasMore: false }
  }
  if (sources.length === 0) return fetchNotesPageForTagIds(tags, opts)

  if (!opts?.before) {
    const [tagPage, sourceNotes] = await Promise.all([
      tags.length > 0
        ? fetchNotesPageForTagIds(tags, { limit: opts?.limit })
        : Promise.resolve({ notes: [] as NoteWithTags[], hasMore: false }),
      pullAllNotesForSourceIds(sources),
    ])
    return {
      notes: mergeNotesById(tagPage.notes, sourceNotes),
      hasMore: tagPage.hasMore,
    }
  }

  const [tagPage, sourcePage] = await Promise.all([
    tags.length > 0
      ? fetchNotesPageForTagIds(tags, opts)
      : Promise.resolve({ notes: [] as NoteWithTags[], hasMore: false }),
    fetchNotesPageForSourceIds(sources, opts),
  ])
  return {
    notes: mergeNotesById(tagPage.notes, sourcePage.notes),
    hasMore: tagPage.hasMore || sourcePage.hasMore,
  }
}

/** 특정 출처 메모 — 최신순 페이지 */
export async function fetchNotesPageForSource(
  sourceId: string,
  opts?: { limit?: number; before?: string },
): Promise<NotesPageResult> {
  if (sourceId === SOURCE_VIEW_NONE_ID) {
    return fetchNotesPageWithNoSource(opts)
  }
  const limit = opts?.limit ?? FOLDER_NOTES_PAGE_SIZE
  const rows = await queryNoteRows((select) => {
    let q = supabase
      .from('notes')
      .select(select)
      .eq('source_id', sourceId)
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    if (opts?.before) q = q.lt('created_at', opts.before)
    return q
  })
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return { notes: await mapListNotesWithPhotos(slice), hasMore }
}

/** 출처가 전혀 없는 메모 — source_id·출처 텍스트가 모두 비어 있음 */
export async function fetchNotesPageWithNoSource(opts?: {
  limit?: number
  before?: string
}): Promise<NotesPageResult> {
  const limit = opts?.limit ?? FOLDER_NOTES_PAGE_SIZE
  const rows = await queryNoteRows((select) => {
    let q = supabase
      .from('notes')
      .select(select)
      .is('source_id', null)
      .or('source.is.null,source.eq.')
      .order('created_at', { ascending: false })
      .limit(limit + 1)
    if (opts?.before) q = q.lt('created_at', opts.before)
    return q
  })
  const hasMore = rows.length > limit
  const slice = hasMore ? rows.slice(0, limit) : rows
  return {
    notes: (await mapListNotesWithPhotos(slice)).filter(noteHasNoSource),
    hasMore,
  }
}

export type SourceNotesSyncResult = {
  notes: NoteWithTags[]
  hasMore: boolean
}

export async function syncNotesStateAfterSourceSelectionPull(
  prev: NoteWithTags[],
  sourceId: string,
  opts?: { before?: string },
): Promise<SourceNotesSyncResult> {
  const page = await fetchNotesPageForSource(sourceId, { before: opts?.before })
  const fresh = page.notes
  const matchesSource = (n: NoteWithTags) =>
    sourceId === SOURCE_VIEW_NONE_ID
      ? noteHasNoSource(n)
      : noteHasSourceId(n, sourceId)

  if (opts?.before) {
    return {
      notes: mergeNotesById(prev, fresh),
      hasMore: page.hasMore,
    }
  }

  if (page.hasMore) {
    return {
      notes: mergeNotesById(prev, fresh),
      hasMore: true,
    }
  }

  const freshIds = new Set(fresh.map((n) => n.id))
  const staleIds = prev
    .filter((n) => matchesSource(n) && !freshIds.has(n.id))
    .map((n) => n.id)

  const map = new Map(prev.map((n) => [n.id, n]))
  for (const id of staleIds) {
    map.delete(id)
  }
  for (const n of fresh) {
    map.set(n.id, n)
  }
  return {
    notes: sortNotesNewestFirst(Array.from(map.values())),
    hasMore: false,
  }
}

/** 태그 뷰 「태그 없음」 — 서버에서 태그 없는 메모만 페이지 조회 */
export async function syncNotesStateAfterTagViewNonePull(
  prev: NoteWithTags[],
  opts?: { before?: string },
): Promise<TagNotesSyncResult> {
  const page = await fetchNotesPageWithNoTags({ before: opts?.before })
  const fresh = page.notes

  if (opts?.before) {
    return {
      notes: mergeNotesById(prev, fresh),
      hasMore: page.hasMore,
    }
  }

  if (page.hasMore) {
    return {
      notes: mergeNotesById(prev, fresh),
      hasMore: true,
    }
  }

  const freshIds = new Set(fresh.map((n) => n.id))
  const staleIds = prev
    .filter((n) => noteHasNoTagViewTags(n) && !freshIds.has(n.id))
    .map((n) => n.id)

  const map = new Map(prev.map((n) => [n.id, n]))
  for (const id of staleIds) {
    map.delete(id)
  }
  for (const n of fresh) {
    map.set(n.id, n)
  }
  return {
    notes: sortNotesNewestFirst(Array.from(map.values())),
    hasMore: false,
  }
}

/** @deprecated fetchNotesPageForTag 사용 */
export async function fetchNotesWithTagsForTag(
  tagId: string,
): Promise<NoteWithTags[]> {
  const page = await fetchNotesPageForTag(tagId)
  return page.notes
}

function noteHasAnyTagId(n: NoteWithTags, tagIds: Set<string>): boolean {
  return n.note_tags.some((nt) => {
    if (tagIds.has(nt.tag_id)) return true
    const id = nt.tags?.id
    return id != null && tagIds.has(id)
  })
}

function noteHasSourceId(n: NoteWithTags, sourceId: string): boolean {
  return (n.source_id ?? n.sources?.id) === sourceId
}

export type TagNotesSyncResult = {
  notes: NoteWithTags[]
  hasMore: boolean
}

/**
 * 태그 선택 시: 해당 태그 메모 1페이지를 서버에서 받아 `notes`에 병합.
 * 전체 태그 메모가 1페이지를 넘으면 stale 정리는 생략(더보기로 이어서 로드).
 */
export async function syncNotesStateAfterTagSelectionPull(
  prev: NoteWithTags[],
  tagId: string,
  opts?: { before?: string; tagIds?: string[] },
): Promise<TagNotesSyncResult> {
  const filterIds = opts?.tagIds?.length ? opts.tagIds : [tagId]
  const page = await fetchNotesPageForTagIds(filterIds, { before: opts?.before })
  const fresh = page.notes
  const filterIdSet = new Set(filterIds)

  if (opts?.before) {
    return {
      notes: mergeNotesById(prev, fresh),
      hasMore: page.hasMore,
    }
  }

  if (page.hasMore) {
    return {
      notes: mergeNotesById(prev, fresh),
      hasMore: true,
    }
  }

  const freshIds = new Set(fresh.map((n) => n.id))
  const staleIds = prev
    .filter((n) => noteHasAnyTagId(n, filterIdSet) && !freshIds.has(n.id))
    .map((n) => n.id)

  const map = new Map(prev.map((n) => [n.id, n]))
  for (const id of staleIds) {
    map.delete(id)
  }
  for (const n of fresh) {
    map.set(n.id, mergeNotePreferringFullTags(map.get(n.id) ?? n, n))
  }
  return {
    notes: sortNotesNewestFirst(Array.from(map.values())),
    hasMore: false,
  }
}

type NoteRowCore = {
  id: string
  body: string
  source: string
  source_id?: string | null
  created_at: string
  updated_at?: string | null
  is_pinned?: boolean | null
}

function buildNoteWithTags(
  noteRow: NoteRowCore,
  tagLinks: {
    tag_id: string
    name: string
    color_index: number
    parent_id?: string | null
  }[],
  sourceRef?: { id: string; title: string } | null,
): NoteWithTags {
  const srcTitle = sourceRef?.title ?? noteRow.source ?? ''
  const srcId = sourceRef?.id ?? noteRow.source_id ?? null
  return {
    id: noteRow.id,
    body: noteRow.body,
    source: srcTitle,
    source_id: srcId,
    sources:
      srcId && srcTitle ? { id: srcId, title: srcTitle } : null,
    created_at: noteRow.created_at,
    updated_at: noteRow.updated_at ?? undefined,
    is_pinned: Boolean(noteRow.is_pinned),
    note_tags: tagLinks.map(({ tag_id, name, color_index, parent_id }) => ({
      tag_id,
      tags: { id: tag_id, name, color_index, parent_id: parent_id ?? null },
    })),
  }
}

async function lookupSourceRowById(
  sourceId: string,
): Promise<{ id: string; title: string } | null> {
  const { data, error } = await supabase
    .from('sources')
    .select('id, title')
    .eq('id', sourceId)
    .maybeSingle()
  if (error) throw error
  return (data as { id: string; title: string } | null) ?? null
}

async function lookupTagRowById(tagId: string): Promise<TagRow | null> {
  const { data, error } = await supabase
    .from('tags')
    .select('id, name, color_index, parent_id, is_parent, created_at')
    .eq('id', tagId)
    .maybeSingle()
  if (error) throw error
  return (data as TagRow | null) ?? null
}

/** 출처가 있으면 반드시 id로 붙인다. 제목 조회는 id가 없을 때만. */
async function ensureSourceRef(
  preferredId: string | null | undefined,
  rawTitle: string,
  userId: string,
  cache: SourceRow[],
): Promise<{ id: string; title: string } | null> {
  const id = preferredId?.trim() || ''
  if (id) {
    const cached = cache.find((s) => s.id === id)
    if (cached) return { id: cached.id, title: cached.title }
    const row = await lookupSourceRowById(id)
    if (row) {
      cache.push({ id: row.id, title: row.title } as SourceRow)
      return row
    }
    throw new Error('선택한 출처를 찾을 수 없습니다.')
  }
  return ensureSourceId(rawTitle, userId, cache)
}

async function ensureSourceId(
  rawTitle: string,
  userId: string,
  cache: SourceRow[],
): Promise<{ id: string; title: string } | null> {
  const title = normalizeSourceTitle(rawTitle)
  if (!title) return null

  const key = sourceTitleKey(title)
  const hit = cache.find((s) => sourceTitleKey(s.title) === key)
  if (hit) return { id: hit.id, title: hit.title }

  const { data, error } = await supabase
    .from('sources')
    .insert({ user_id: userId, title })
    .select('id, title')
    .single()

  if (error) {
    if (error.code === '23505') {
      const { data: row, error: e2 } = await supabase
        .from('sources')
        .select('id, title')
        .eq('user_id', userId)
        .eq('title_normalized', key)
        .maybeSingle()
      if (e2) {
        logNoteSaveError('create', '출처 중복 조회', { sourceTitle: title, userId }, e2)
        throw e2
      }
      if (!row) {
        logNoteSaveError('create', '출처 중복인데 행 없음', { sourceTitle: title, userId }, error)
        throw error
      }
      return row as { id: string; title: string }
    }
    logNoteSaveError('create', 'sources insert', { sourceTitle: title, userId }, error)
    throw error
  }

  const created = data as { id: string; title: string }
  cache.push({ id: created.id, title: created.title })
  return created
}

async function lookupTagRowByName(
  userId: string,
  label: string,
): Promise<TagRow | null> {
  const { data, error } = await supabase
    .from('tags')
    .select('id, name, color_index, parent_id, is_parent, created_at')
    .eq('user_id', userId)
    .eq('name_normalized', label.toLowerCase())
    .maybeSingle()
  if (error) throw error
  return (data as TagRow | null) ?? null
}

export type NoteSaveLinkRefs = {
  sourceId?: string | null
  tags?: { id?: string | null; name: string }[]
}

function isPersistedLinkId(id: string | null | undefined): id is string {
  return Boolean(id && !id.startsWith('pending-'))
}

async function resolveTagLinksForSave(
  inputs: { id?: string | null; name: string }[],
  userId: string,
  cache: TagRow[],
): Promise<
  { tag_id: string; name: string; color_index: number; parent_id?: string | null }[]
> {
  const links: {
    tag_id: string
    name: string
    color_index: number
    parent_id?: string | null
  }[] = []
  const seen = new Set<string>()

  for (const input of inputs) {
    const id = input.id?.trim() || ''
    if (isPersistedLinkId(id)) {
      if (seen.has(id)) continue
      let row = cache.find((t) => t.id === id) ?? null
      if (!row) {
        row = await lookupTagRowById(id)
        if (row) cache.push(row)
      }
      if (!row) throw new Error('선택한 태그를 찾을 수 없습니다.')
      seen.add(row.id)
      links.push({
        tag_id: row.id,
        name: row.name,
        color_index: row.color_index,
        parent_id: row.parent_id ?? null,
      })
      continue
    }
    const label = normalizeTagInput(input.name)
    if (!label) continue
    const ensured = await ensureTagId(label, userId, cache)
    if (seen.has(ensured.id)) continue
    seen.add(ensured.id)
    links.push({
      tag_id: ensured.id,
      name: label,
      color_index: ensured.color_index,
      parent_id: ensured.parent_id ?? null,
    })
  }
  return links
}

async function ensureTagId(
  name: string,
  userId: string,
  cache: TagRow[],
): Promise<{ id: string; color_index: number; parent_id?: string | null }> {
  const label = normalizeTagInput(name)
  if (!label) throw new Error('태그 이름이 비었습니다.')

  const hit = cache.find(
    (t) => t.name.toLowerCase() === label.toLowerCase() || t.name === label,
  )
  if (hit) {
    return {
      id: hit.id,
      color_index: hit.color_index,
      parent_id: hit.parent_id ?? null,
    }
  }

  const existing = await lookupTagRowByName(userId, label)
  if (existing) {
    cache.push(existing)
    return {
      id: existing.id,
      color_index: existing.color_index,
      parent_id: existing.parent_id ?? null,
    }
  }

  const color_index = pickColorIndex(label, cache)

  const { data, error } = await supabase
    .from('tags')
    .insert({
      user_id: userId,
      name: label,
      color_index,
    })
    .select('id, color_index, parent_id')
    .single()

  if (error) {
    if (error.code === '23505') {
      const row = await lookupTagRowByName(userId, label)
      if (!row) {
        logNoteSaveError('create', '태그 중복인데 행 없음', { tagName: label, userId }, error)
        throw error
      }
      cache.push(row)
      return {
        id: row.id,
        color_index: row.color_index,
        parent_id: row.parent_id ?? null,
      }
    }
    logNoteSaveError('create', '태그 insert', { tagName: label, userId, color_index }, error)
    throw error
  }

  const created = data as {
    id: string
    color_index: number
    parent_id?: string | null
  }
  cache.push({
    id: created.id,
    name: label,
    color_index: created.color_index,
    parent_id: created.parent_id ?? null,
  })
  return {
    id: created.id,
    color_index: created.color_index,
    parent_id: created.parent_id ?? null,
  }
}

/** 첫 진입 시 태그가 없으면 넣는 시작용 태그(사용자가 나중에 삭제 가능). */
const STARTER_TAG_NAMES = ['일상', '아이디어', '읽을거리'] as const

export async function ensureStarterTagsIfEmpty(
  userId: string,
): Promise<TagRow[]> {
  const existing = await fetchTags()
  if (existing.length > 0) {
    return existing
  }

  const cache: TagRow[] = []
  for (const name of STARTER_TAG_NAMES) {
    await ensureTagId(name, userId, cache)
  }
  return fetchTags()
}

async function assertValidParentTag(parentId: string): Promise<TagRow> {
  const tags = await fetchTags()
  const links = await fetchTagParentLinks()
  const parent = tags.find((t) => t.id === parentId)
  if (!parent) {
    throw new Error('상위 태그를 찾을 수 없습니다.')
  }
  if (parent.parent_id) {
    throw new Error('상위 태그만 하위를 둘 수 있습니다.')
  }
  if (!parent.is_parent && !tagHasChildren(parent.id, tags, links)) {
    throw new Error('상위 태그만 하위를 둘 수 있습니다.')
  }
  return parent
}

/** tags.parent_id 컬럼에 넣을 수 있는 태그만 (DB 트리거·다중 상위는 링크 테이블) */
function canSetTagPrimaryParentId(
  tag: TagRow,
  tags: TagRow[],
  links: TagParentLink[],
): boolean {
  if (tag.parent_id) return false
  if (tag.is_parent) return false
  if (tagHasChildren(tag.id, tags, links)) return false
  return true
}

const GUIDE_FOLDER_SEEDED_KEY = 'guide_folder_seeded'

export function isGuideFolderSeeded(
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  return metadata?.[GUIDE_FOLDER_SEEDED_KEY] === true
}

/** 안내 폴더를 한 번 준 뒤에는 사용자가 지워도 다시 만들지 않는다. */
export async function markGuideFolderSeeded(): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    data: { [GUIDE_FOLDER_SEEDED_KEY]: true },
  })
  if (error) throw error
}

/** 상위 태그 추가 (parent_id 없음, is_parent=true) */
export async function createParentTag(
  rawName: string,
  userId: string,
  opts?: { existingTags?: TagRow[] },
): Promise<TagRow> {
  const label = normalizeTagInput(rawName)
  if (!label) throw new Error('태그 이름이 비었습니다.')

  const normalized = label.toLowerCase()

  const promoteOrReturnParent = async (hit: TagRow): Promise<TagRow> => {
    if (hit.parent_id) {
      throw new Error('이미 다른 상위 태그 아래에 있는 태그입니다.')
    }
    if (hit.is_parent) return hit

    const { data, error } = await supabase
      .from('tags')
      .update({ is_parent: true })
      .eq('id', hit.id)
      .select('id, name, color_index, parent_id, is_parent, created_at')
      .single()
    if (error) throw error
    return data as TagRow
  }

  const findByNormalizedName = async (): Promise<TagRow | null> => {
    const { data, error } = await supabase
      .from('tags')
      .select('id, name, color_index, parent_id, is_parent, created_at')
      .eq('user_id', userId)
      .eq('name_normalized', normalized)
      .maybeSingle()
    if (error) throw error
    return (data as TagRow | null) ?? null
  }

  const hitFromCache = opts?.existingTags?.find(
    (t) => t.name.toLowerCase() === normalized || t.name === label,
  )
  if (hitFromCache) {
    return promoteOrReturnParent(hitFromCache)
  }

  const insertNew = async (): Promise<TagRow> => {
    const { data, error } = await supabase
      .from('tags')
      .insert({
        user_id: userId,
        name: label,
        color_index: pickColorIndex(label, opts?.existingTags ?? []),
        parent_id: null,
        is_parent: true,
      })
      .select('id, name, color_index, parent_id, is_parent, created_at')
      .single()
    if (error) {
      if (error.code === '23505') {
        const existing = await findByNormalizedName()
        if (!existing) throw error
        return promoteOrReturnParent(existing)
      }
      throw error
    }
    return data as TagRow
  }

  if (opts?.existingTags) {
    return insertNew()
  }

  const hit = await findByNormalizedName()
  if (hit) {
    return promoteOrReturnParent(hit)
  }
  return insertNew()
}

/** 상위 태그 아래 새 하위 태그 */
export async function createChildTag(
  rawName: string,
  parentId: string,
  userId: string,
): Promise<TagRow> {
  await assertValidParentTag(parentId)
  const label = normalizeTagInput(rawName)
  if (!label) throw new Error('태그 이름이 비었습니다.')

  const existing = await fetchTags()
  const hit = existing.find(
    (t) => t.name.toLowerCase() === label.toLowerCase() || t.name === label,
  )
  if (hit) {
    throw new Error('같은 이름의 태그가 이미 있습니다.')
  }

  const color_index = pickColorIndex(label, existing)
  const { data, error } = await supabase
    .from('tags')
    .insert({
      user_id: userId,
      name: label,
      color_index,
      parent_id: parentId,
    })
    .select('id, name, color_index, parent_id, created_at')
    .single()
  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 태그가 이미 있습니다.')
    }
    throw error
  }
  return data as TagRow
}

/** 독립 태그를 상위 태그 아래로 이동 (다중 상위태그 지원) */
export async function assignTagsToParent(
  tagIds: string[],
  parentId: string,
): Promise<TagRow[]> {
  await assertValidParentTag(parentId)
  const tags = await fetchTags()
  const links = await fetchTagParentLinks()
  const uniqueIds = [...new Set(tagIds.filter(Boolean))]
  if (uniqueIds.length === 0) {
    throw new Error('넣을 태그를 선택하세요.')
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('로그인이 필요합니다.')

  for (const tagId of uniqueIds) {
    const tag = tags.find((t) => t.id === tagId)
    if (!tag) {
      throw new Error('태그를 찾을 수 없습니다.')
    }
    if (tagId === parentId) {
      throw new Error('상위 태그 자신은 넣을 수 없습니다.')
    }
  }

  const linkRows = uniqueIds.map((tagId) => ({
    user_id: user.id,
    tag_id: tagId,
    parent_tag_id: parentId,
  }))
  const { error: linkErr } = await supabase
    .from('tag_parent_links')
    .upsert(linkRows, { onConflict: 'tag_id,parent_tag_id' })
  if (
    linkErr &&
    linkErr.code !== 'PGRST205' &&
    linkErr.code !== '42P01' &&
    !linkErr.message.includes('tag_parent_links')
  ) {
    throw linkErr
  }

  const idsNeedParentId = uniqueIds.filter((tagId) => {
    const tag = tags.find((t) => t.id === tagId)
    return tag != null && canSetTagPrimaryParentId(tag, tags, links)
  })
  if (idsNeedParentId.length > 0) {
    const { error } = await supabase
      .from('tags')
      .update({ parent_id: parentId })
      .in('id', idsNeedParentId)
    if (error) {
      throw new Error(
        supabaseErrorMessage(
          error,
          '하위 태그를 연결하지 못했습니다. Supabase에 012_tag_parent_links 마이그레이션이 적용되었는지 확인하세요.',
        ),
      )
    }
  }

  const { data, error } = await supabase
    .from('tags')
    .select('id, name, color_index, parent_id, created_at')
    .in('id', uniqueIds)
  if (error) throw error
  return (data ?? []) as TagRow[]
}

/** 하위 태그를 상위태그에서 분리 (parentId 지정 시 해당 상위만) */
export async function unassignTagFromParent(
  tagId: string,
  parentId?: string,
): Promise<TagRow> {
  if (parentId) {
    const { error: linkErr } = await supabase
      .from('tag_parent_links')
      .delete()
      .eq('tag_id', tagId)
      .eq('parent_tag_id', parentId)
    if (
      linkErr &&
      linkErr.code !== 'PGRST205' &&
      linkErr.code !== '42P01' &&
      !linkErr.message.includes('tag_parent_links')
    ) {
      throw linkErr
    }

    const tags = await fetchTags()
    const tag = tags.find((t) => t.id === tagId)
    if (tag?.parent_id === parentId) {
      const { data, error } = await supabase
        .from('tags')
        .update({ parent_id: null })
        .eq('id', tagId)
        .select('id, name, color_index, parent_id, created_at')
        .single()
      if (error) throw error
      return data as TagRow
    }
    if (tag) return tag
    throw new Error('태그를 찾을 수 없습니다.')
  }

  const { error: linkErr } = await supabase
    .from('tag_parent_links')
    .delete()
    .eq('tag_id', tagId)
  if (
    linkErr &&
    linkErr.code !== 'PGRST205' &&
    linkErr.code !== '42P01' &&
    !linkErr.message.includes('tag_parent_links')
  ) {
    throw linkErr
  }

  const { data, error } = await supabase
    .from('tags')
    .update({ parent_id: null })
    .eq('id', tagId)
    .select('id, name, color_index, parent_id, created_at')
    .single()
  if (error) throw error
  return data as TagRow
}

/** 상위태그의 하위 태그 목록을 선택 상태와 동기화 */
export async function syncParentTagChildren(
  parentId: string,
  childTagIds: string[],
): Promise<{ tags: TagRow[]; links: TagParentLink[] }> {
  await assertValidParentTag(parentId)
  const tags = await fetchTags()
  const links = await fetchTagParentLinks()
  const desired = new Set(childTagIds.filter(Boolean))

  const current = new Set<string>()
  for (const t of tags) {
    if (t.parent_id === parentId) current.add(t.id)
  }
  for (const l of links) {
    if (l.parent_tag_id === parentId) current.add(l.tag_id)
  }

  for (const id of current) {
    if (!desired.has(id)) {
      await unassignTagFromParent(id, parentId)
    }
  }

  const toAdd = [...desired].filter((id) => !current.has(id))
  if (toAdd.length > 0) {
    await assignTagsToParent(toAdd, parentId)
  }

  return {
    tags: await fetchTags(),
    links: await fetchTagParentLinks(),
  }
}

export type BulkAddMainTagToNotesResult = {
  updatedNoteIds: string[]
  targetTag: TagRow
}

/**
 * 메인 태그 A가 붙은 메모에 메인 태그 B를 일괄 추가.
 * 이미 B가 붙은 메모는 건너뜁니다.
 */
export async function bulkAddMainTagToNotesWithTag(
  sourceTagId: string,
  targetMainTagId: string,
): Promise<BulkAddMainTagToNotesResult> {
  const tags = await fetchTags()
  const links = await fetchTagParentLinks()
  const source = tags.find((t) => t.id === sourceTagId)
  const target = tags.find((t) => t.id === targetMainTagId)
  if (!source) {
    throw new Error('메인 태그를 찾을 수 없습니다.')
  }
  if (!target) {
    throw new Error('적용할 메인 태그를 찾을 수 없습니다.')
  }
  if (!isBooksRailParentTag(source, tags, links)) {
    throw new Error('메인 태그만 일괄 적용할 수 있습니다.')
  }
  if (!isBooksRailParentTag(target, tags, links)) {
    throw new Error('메인 태그만 선택할 수 있습니다.')
  }
  if (sourceTagId === targetMainTagId) {
    throw new Error('같은 메인 태그는 선택할 수 없습니다.')
  }

  const { data, error } = await supabase.rpc('bulk_add_tag_to_tagged_notes', {
    source_tag: sourceTagId,
    target_tag: targetMainTagId,
  })
  if (error) {
    if (scaleMigrationRequired(error, 'bulk_add_tag_to_tagged_notes')) {
      throw scaleMigrationError('일괄 태그')
    }
    throw error
  }

  return {
    updatedNoteIds: (data ?? []).map((row: { note_id: string }) => row.note_id),
    targetTag: target,
  }
}

/** 태그의 상위 태그 변경 (null = 상위 없음) */
export async function updateTagParent(
  tagId: string,
  parentId: string | null,
): Promise<TagRow> {
  if (parentId === null) {
    return unassignTagFromParent(tagId)
  }
  await unassignTagFromParent(tagId)
  await assignTagsToParent([tagId], parentId)
  const tags = await fetchTags()
  const tag = tags.find((t) => t.id === tagId)
  if (!tag) {
    throw new Error('태그를 찾을 수 없습니다.')
  }
  return tag
}

const TAG_ROW_SELECT =
  'id, name, color_index, parent_id, is_parent, created_at'

export type PromoteTagToParentResult = {
  parent: TagRow
  assignedChildren: TagRow[]
}

/**
 * 독립 태그를 상위태그(책)로 승격.
 * - 이 태그가 붙은 메모는 그대로 유지
 * - 멀티태그는 자동 하위 편입하지 않음 (하위는 설정에서만 지정)
 */
export async function promoteTagToParent(
  tagId: string,
): Promise<PromoteTagToParentResult> {
  const tags = await fetchTags()
  const tag = tags.find((t) => t.id === tagId)
  if (!tag) {
    throw new Error('태그를 찾을 수 없습니다.')
  }
  if (tag.is_parent) {
    throw new Error('이미 메인태그입니다.')
  }

  if (tag.parent_id) {
    const { error: detachErr } = await supabase
      .from('tags')
      .update({ parent_id: null })
      .eq('id', tagId)
    if (detachErr) throw detachErr
  }

  const { data: parent, error: parentErr } = await supabase
    .from('tags')
    .update({ is_parent: true, parent_id: null })
    .eq('id', tagId)
    .select(TAG_ROW_SELECT)
    .single()
  if (parentErr) {
    throw new Error(
      supabaseErrorMessage(
        parentErr,
        '메인태그로 지정하지 못했습니다. Supabase에 011_tag_is_parent 마이그레이션이 적용되었는지 확인하세요.',
      ),
    )
  }

  return {
    parent: parent as TagRow,
    assignedChildren: [],
  }
}

/** 검색으로 새 태그만 만들 때 (메모 없이) */
export async function createStandaloneTag(
  rawName: string,
  userId: string,
): Promise<TagRow> {
  const existing = await fetchTags()
  const { id, color_index } = await ensureTagId(
    rawName,
    userId,
    [...existing],
  )
  const label = normalizeTagInput(rawName)
  return { id, name: label, color_index, parent_id: null }
}

export async function createNoteWithTags(
  body: string,
  tagNames: string[],
  userId: string,
  tagCache: TagRow[],
  source?: string,
  sourceCache: SourceRow[] = [],
  refs?: NoteSaveLinkRefs,
  isPinned = false,
): Promise<NoteWithTags> {
  const trimmed = body.trim()
  const sourceTrim = (source ?? '').trim()
  const tagInputs = refs?.tags?.length
    ? refs.tags
    : tagNames.map((name) => ({ name }))
  const labels = tagInputs
    .map((t) => normalizeTagInput(t.name))
    .filter(Boolean)
  const meta = noteSavePayloadMeta(body, source ?? '', labels)
  console.info('[태그노트] 메모 create 시작', { userId, ...meta })

  if (!trimmed) {
    const err = new Error('메모 내용을 입력하세요.')
    logNoteSaveError('create', '입력 검증', { userId, ...meta }, err)
    throw err
  }

  if (tagInputs.length === 0) {
    const err = new Error('태그를 하나 이상 추가하세요.')
    logNoteSaveError('create', '입력 검증', { userId, ...meta }, err)
    throw err
  }

  let tagLinks: {
    tag_id: string
    name: string
    color_index: number
    parent_id?: string | null
  }[]
  try {
    tagLinks = await resolveTagLinksForSave(tagInputs, userId, tagCache)
  } catch (error) {
    logNoteSaveError('create', '태그 ID 해석', { userId, ...meta }, error)
    throw error
  }

  let sourceRef: { id: string; title: string } | null = null
  if (refs?.sourceId || sourceTrim) {
    try {
      sourceRef = await ensureSourceRef(
        refs?.sourceId,
        sourceTrim,
        userId,
        sourceCache,
      )
    } catch (error) {
      logNoteSaveError('create', '출처 ID 해석', { userId, ...meta }, error)
      throw error
    }
  }

  const { data: note, error: nErr } = await supabase
    .from('notes')
    .insert({
      user_id: userId,
      body,
      source: sourceRef?.title ?? sourceTrim,
      source_id: sourceRef?.id ?? null,
      is_pinned: isPinned,
    })
    .select('id, body, source, source_id, created_at, updated_at, is_pinned')
    .single()
  if (nErr) {
    logNoteSaveError('create', 'notes insert', { userId, ...meta }, nErr)
    throw nErr
  }
  const noteRow = note as NoteRowCore

  const rows = tagLinks.map(({ tag_id }) => ({
    note_id: noteRow.id,
    tag_id,
    user_id: userId,
  }))
  try {
    await insertNoteTagRows(rows)
  } catch (jErr) {
    logNoteSaveError('create', 'note_tags insert', {
      userId,
      noteId: noteRow.id,
      tagIds: tagLinks.map((t) => t.tag_id),
      ...meta,
    }, jErr)
    throw jErr
  }
  console.info('[태그노트] 메모 create 성공', { noteId: noteRow.id, ...meta })
  return buildNoteWithTags(noteRow, tagLinks, sourceRef)
}

export async function updateNoteWithTags(
  noteId: string,
  body: string,
  tagNames: string[],
  userId: string,
  tagCache: TagRow[],
  source?: string,
  sourceCache: SourceRow[] = [],
  isPinned?: boolean,
  refs?: NoteSaveLinkRefs,
): Promise<NoteWithTags> {
  const trimmed = body.trim()
  const sourceTrim = (source ?? '').trim()
  const tagInputs = refs?.tags?.length
    ? refs.tags
    : tagNames.map((name) => ({ name }))
  const labels = tagInputs
    .map((t) => normalizeTagInput(t.name))
    .filter(Boolean)
  const meta = { noteId, userId, ...noteSavePayloadMeta(body, source ?? '', labels) }
  console.info('[태그노트] 메모 update 시작', meta)

  if (tagInputs.length === 0) {
    const err = new Error('태그를 하나 이상 유지하세요.')
    logNoteSaveError('update', '입력 검증', meta, err)
    throw err
  }

  if (!trimmed) {
    const err = new Error('메모 내용을 입력하세요.')
    logNoteSaveError('update', '입력 검증', meta, err)
    throw err
  }

  const tagCacheMut = [...tagCache]

  let sourceRef: { id: string; title: string } | null = null
  if (refs?.sourceId || sourceTrim) {
    try {
      sourceRef = await ensureSourceRef(
        refs?.sourceId,
        sourceTrim,
        userId,
        sourceCache,
      )
    } catch (error) {
      logNoteSaveError('update', '출처 ID 해석', meta, error)
      throw error
    }
  }

  const { data: note, error: uErr } = await supabase
    .from('notes')
    .update({
      body,
      source: sourceRef?.title ?? sourceTrim,
      source_id: sourceRef?.id ?? null,
      ...(typeof isPinned === 'boolean' ? { is_pinned: isPinned } : {}),
    })
    .eq('id', noteId)
    .select('id, body, source, source_id, created_at, updated_at, is_pinned')
    .maybeSingle()
  if (uErr) {
    logNoteSaveError('update', 'notes update', meta, uErr)
    throw new Error(
      supabaseErrorMessage(
        uErr,
        '메모 본문을 저장하지 못했습니다. 새로고침 후 다시 시도하세요.',
      ),
    )
  }
  if (!note) {
    const err = new Error(
      '메모를 수정하지 못했습니다. 로그인·구독 기간을 확인한 뒤 새로고침해 주세요.',
    )
    logNoteSaveError('update', 'notes update(행 없음)', meta, err)
    throw err
  }
  const noteRow = note as NoteRowCore

  let tagLinks: {
    tag_id: string
    name: string
    color_index: number
    parent_id?: string | null
  }[]
  try {
    tagLinks = await resolveTagLinksForSave(tagInputs, userId, tagCacheMut)
  } catch (error) {
    logNoteSaveError('update', '태그 ID 해석', meta, error)
    throw error
  }
  const newTagIds = new Set(tagLinks.map((t) => t.tag_id))

  const { data: currentLinks, error: qErr } = await supabase
    .from('note_tags')
    .select('tag_id')
    .eq('note_id', noteId)
  if (qErr) {
    logNoteSaveError('update', 'note_tags select', meta, qErr)
    throw qErr
  }
  const currentTagIds = new Set(
    (currentLinks ?? []).map((l) => (l as { tag_id: string }).tag_id),
  )

  const toAdd = tagLinks.filter((t) => !currentTagIds.has(t.tag_id))
  if (toAdd.length > 0) {
    try {
      await insertNoteTagRows(
        toAdd.map(({ tag_id }) => ({
          note_id: noteId,
          tag_id,
          user_id: userId,
        })),
      )
    } catch (jErr) {
      logNoteSaveError('update', 'note_tags insert', {
        ...meta,
        tagIds: toAdd.map((t) => t.tag_id),
      }, jErr)
      throw jErr
    }
  }

  const toRemove = [...currentTagIds].filter((id) => !newTagIds.has(id))
  if (toRemove.length > 0) {
    const { error: dErr } = await supabase
      .from('note_tags')
      .delete()
      .eq('note_id', noteId)
      .in('tag_id', toRemove)
    if (dErr) {
      logNoteSaveError('update', 'note_tags delete', {
        ...meta,
        tagIds: toRemove,
      }, dErr)
      throw dErr
    }
  }

  console.info('[태그노트] 메모 update 성공', meta)
  return buildNoteWithTags(noteRow, tagLinks, sourceRef)
}

export async function deleteNote(noteId: string): Promise<void> {
  /** 메모 삭제는 EditNoteModal에서만 호출 */
  await deleteNotePhotosForNote(noteId)
  const { error } = await supabase.from('notes').delete().eq('id', noteId)
  if (error) throw error
}

/** 태그 이름 수정 (본인 소유 행만 RLS) */
export async function updateTag(tagId: string, rawName: string): Promise<TagRow> {
  const label = normalizeTagInput(rawName)
  if (!label) throw new Error('태그 이름이 비었습니다.')
  const write = (columns: string) =>
    supabase.from('tags').update({ name: label }).eq('id', tagId).select(columns).single()
  let { data, error } = await write(TAG_LIST_SELECT_WITH_SHELF)
  if (
    error &&
    isMissingColumn(error, 'folder_bookshelf_id')
  ) {
    ;({ data, error } = await write(TAG_LIST_SELECT))
  }
  if (error) {
    if (error.code === '23505') {
      throw new Error('같은 이름의 태그가 이미 있습니다.')
    }
    throw error
  }
  return data as unknown as TagRow
}

/** 폴더 수정 저장 — 이름·책장 id만. 칩을 누르는 동안에는 호출하지 않는다. */
export async function updateParentFolder(
  tagId: string,
  patch: { name?: string; folder_bookshelf_id?: string | null },
): Promise<TagRow> {
  const updates: { name?: string; folder_bookshelf_id?: string | null } = {}
  if (patch.name !== undefined) {
    const label = normalizeTagInput(patch.name)
    if (!label) throw new Error('태그 이름이 비었습니다.')
    updates.name = label
  }
  if (patch.folder_bookshelf_id !== undefined) {
    const shelfId = patch.folder_bookshelf_id?.trim() || null
    updates.folder_bookshelf_id = shelfId
  }
  if (Object.keys(updates).length === 0) {
    throw new Error('변경된 내용이 없습니다.')
  }
  const { data, error } = await supabase
    .from('tags')
    .update(updates)
    .eq('id', tagId)
    .select(TAG_LIST_SELECT_WITH_SHELF)
    .single()
  if (error) {
    if (isMissingColumn(error, 'folder_bookshelf_id')) {
      throw new Error('폴더 책장을 쓰려면 데이터베이스를 업데이트하세요.')
    }
    if (error.code === '23505') {
      throw new Error('같은 이름의 태그가 이미 있습니다.')
    }
    throw error
  }
  return data as unknown as TagRow
}

export type TagDeleteResult = {
  deletedTagId: string
  deletedNoteIds: string[]
}

/**
 * 태그 삭제 — 메모는 유지하고 note_tags·상위 연결만 제거.
 * 메모 삭제는 EditNoteModal의 deleteNote만 사용합니다.
 */
export async function deleteTag(tagId: string): Promise<TagDeleteResult> {
  const { error: noteLinkErr } = await supabase
    .from('note_tags')
    .delete()
    .eq('tag_id', tagId)
  if (noteLinkErr) throw noteLinkErr

  const { error: parentLinkErr } = await supabase
    .from('tag_parent_links')
    .delete()
    .or(`tag_id.eq.${tagId},parent_tag_id.eq.${tagId}`)
  if (
    parentLinkErr &&
    parentLinkErr.code !== 'PGRST205' &&
    parentLinkErr.code !== '42P01' &&
    !parentLinkErr.message.includes('tag_parent_links')
  ) {
    throw parentLinkErr
  }

  const { error: tErr } = await supabase.from('tags').delete().eq('id', tagId)
  if (tErr) throw tErr

  return { deletedTagId: tagId, deletedNoteIds: [] }
}

/** @deprecated deleteTag 사용 — 메모는 삭제하지 않습니다 */
export const deleteTagAndLinkedNotes = deleteTag

/** 상위태그 삭제 — 메모는 유지, note_tags·하위 parent_id만 DB cascade/set null */
export async function deleteParentTag(tagId: string): Promise<TagDeleteResult> {
  const { error: tErr } = await supabase.from('tags').delete().eq('id', tagId)
  if (tErr) throw tErr

  return { deletedTagId: tagId, deletedNoteIds: [] }
}

function dropPendingTagsMatchingName(
  byId: Map<string, TagRow>,
  name: string,
): void {
  const norm = normalizeTagInput(name)
  for (const [id, row] of byId) {
    if (id.startsWith('pending-') && normalizeTagInput(row.name) === norm) {
      byId.delete(id)
    }
  }
}

function hasPersistedTagNamed(
  byId: Map<string, TagRow>,
  name: string,
): boolean {
  const norm = normalizeTagInput(name)
  return [...byId.values()].some(
    (row) =>
      isPersistedTagId(row.id) && normalizeTagInput(row.name) === norm,
  )
}

/** note에 붙은 태그 메타를 allTags 맵에 반영 — 기존 카탈로그(서버) 이름·색은 유지 */
export function mergeTagsFromNoteIntoAllTags(
  prev: TagRow[],
  note: NoteWithTags,
): TagRow[] {
  const byId = new Map(prev.map((t) => [t.id, { ...t }]))
  for (const nt of note.note_tags) {
    const tg = nt.tags
    if (!tg?.id) continue
    if (isPersistedTagId(tg.id)) {
      dropPendingTagsMatchingName(byId, tg.name)
      const cur = byId.get(tg.id)
      if (cur) {
        byId.set(tg.id, {
          ...cur,
          parent_id: tg.parent_id ?? cur.parent_id ?? null,
        })
      } else if (tg.name && !isUuidTagLabel(tg.name)) {
        byId.set(tg.id, {
          id: tg.id,
          name: tg.name,
          color_index: tg.color_index,
          parent_id: tg.parent_id ?? null,
          is_parent: undefined,
          created_at: undefined,
        })
      }
      continue
    }
    if (
      tg.id.startsWith('pending-') &&
      !hasPersistedTagNamed(byId, tg.name) &&
      !byId.has(tg.id)
    ) {
      byId.set(tg.id, {
        id: tg.id,
        name: tg.name,
        color_index: tg.color_index,
        parent_id: tg.parent_id ?? null,
        is_parent: undefined,
        created_at: undefined,
      })
    }
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

export type TagChipDisplay = {
  id: string
  name: string
  color_index: number
}

export function buildTagCatalogMap(tags: TagRow[]): Map<string, TagRow> {
  return new Map(tags.map((t) => [t.id, t]))
}

/** note_tags id → tags 테이블(카탈로그) 이름·색. note에 박힌 이름은 fallback만 */
export function resolveNoteTagChips(
  note: NoteWithTags,
  catalog: Map<string, TagRow> | TagRow[],
): TagChipDisplay[] {
  const map =
    catalog instanceof Map ? catalog : buildTagCatalogMap(catalog)
  const chips: TagChipDisplay[] = []
  for (const nt of note.note_tags) {
    const id = nt.tags?.id ?? nt.tag_id
    if (!id) continue
    const row = map.get(id)
    const name = (row?.name ?? nt.tags?.name ?? '').trim()
    if (!name || isUuidTagLabel(name)) continue
    chips.push({
      id,
      name,
      color_index: row?.color_index ?? nt.tags?.color_index ?? 0,
    })
  }
  return chips
}

export function refreshTagChipsFromCatalog(
  chips: TagChipDisplay[],
  catalog: Map<string, TagRow>,
): TagChipDisplay[] {
  return chips.flatMap((chip) => {
    const row = catalog.get(chip.id)
    const name = (row?.name ?? chip.name ?? '').trim()
    if (!name || isUuidTagLabel(name)) return []
    return [
      {
        id: row?.id ?? chip.id,
        name,
        color_index: row?.color_index ?? chip.color_index,
      },
    ]
  })
}

/** 메인 태그 일괄 적용 — source 태그가 붙은 메모에 target 태그 추가 */
export function mapNotesWithBulkAddedTag(
  notes: NoteWithTags[],
  sourceTagId: string,
  addedTag: Pick<TagRow, 'id' | 'name' | 'color_index'>,
): NoteWithTags[] {
  return notes.map((n) => {
    const hasSource = n.note_tags.some(
      (nt) => (nt.tags?.id ?? nt.tag_id) === sourceTagId,
    )
    const hasAdded = n.note_tags.some(
      (nt) => (nt.tags?.id ?? nt.tag_id) === addedTag.id,
    )
    if (!hasSource || hasAdded) return n
    return {
      ...n,
      note_tags: [
        ...n.note_tags,
        {
          tag_id: addedTag.id,
          tags: {
            id: addedTag.id,
            name: addedTag.name,
            color_index: addedTag.color_index,
          },
        },
      ],
    }
  })
}

/** 태그 이름 변경 시 모든 메모 카드에 반영 */
export function mapNotesWithRenamedTag(
  notes: NoteWithTags[],
  tagId: string,
  name: string,
  color_index: number,
): NoteWithTags[] {
  return notes.map((n) => ({
    ...n,
    note_tags: n.note_tags.map((nt) => {
      if (nt.tag_id !== tagId && nt.tags?.id !== tagId) return nt
      return {
        tag_id: tagId,
        tags: { id: tagId, name, color_index },
      }
    }),
  }))
}

function tagSearchKeys(raw: string): { plain: string; compact: string } {
  const plain = normalizeTagInput(raw).toLowerCase()
  return { plain, compact: plain.replace(/\s+/g, '') }
}

/** 태그 이름 검색: 검색어가 태그 이름에 들어있을 때만 (엄격). -1이면 제외. */
export function tagMainSearchScore(name: string, rawQuery: string): number {
  const query = tagSearchKeys(rawQuery)
  const tag = tagSearchKeys(name)
  if (!query.plain) return 0

  if (tag.plain === query.plain || tag.compact === query.compact) return 1000
  if (
    tag.plain.startsWith(query.plain) ||
    tag.compact.startsWith(query.compact)
  ) {
    return 900
  }
  if (
    tag.plain.includes(query.plain) ||
    tag.compact.includes(query.compact)
  ) {
    return 800
  }
  return -1
}

function rankTagsByMainSearch(all: TagRow[], raw: string): TagRow[] {
  return all
    .map((t) => ({ t, score: tagMainSearchScore(t.name, raw) }))
    .filter((x) => x.score >= 0)
    .sort(
      (a, b) =>
        b.score - a.score || a.t.name.localeCompare(b.t.name, 'ko'),
    )
    .map((x) => x.t)
}

export function filterTagsByQuery(all: TagRow[], q: string, excludeIds: string[]): TagRow[] {
  const raw = normalizeTagInput(q)
  if (!raw) return []
  return rankTagsByMainSearch(
    all.filter((t) => !excludeIds.includes(t.id)),
    raw,
  )
}

/** 메인 태그 그리드: 검색어 없으면 전체, 있으면 일치도 순 */
export function filterTagsByMainSearch(all: TagRow[], q: string): TagRow[] {
  const persisted = all.filter((t) => isPersistedTagId(t.id))
  const raw = normalizeTagInput(q)
  if (!raw) {
    return [...persisted].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
  }
  return rankTagsByMainSearch(persisted, raw)
}

/** 메모 본문만 검색 (태그 이름·출처 제외) */
export function noteBodyMatchesMainSearch(
  note: NoteWithTags,
  q: string,
): boolean {
  const raw = normalizeTagInput(q)
  if (!raw) return false
  const needle = raw.toLowerCase()
  return (note.body ?? '').toLowerCase().includes(needle)
}

/** 메인 검색: 본문·출처·붙은 태그 이름 중 하나라도 맞으면 true */
export function noteMatchesMainSearch(note: NoteWithTags, q: string): boolean {
  const raw = normalizeTagInput(q)
  if (!raw) return false
  const needle = raw.toLowerCase()
  const body = (note.body ?? '').toLowerCase()
  const src = (note.source ?? '').toLowerCase()
  if (body.includes(needle) || src.includes(needle)) return true
  return note.note_tags.some((nt) => {
    if (!nt.tags?.name) return false
    return tagMainSearchScore(nt.tags.name, raw) >= 0
  })
}

/** 메인 검색: 메모 본문·출처·태그 이름 (클라이언트 캐시용) */
export function filterNotesByMainSearch(
  notes: NoteWithTags[],
  q: string,
): NoteWithTags[] {
  const raw = normalizeTagInput(q)
  if (!raw) return []
  return notes.filter((n) => noteMatchesMainSearch(n, raw))
}

/** 로컬 날짜에 작성된 메모 */
export async function fetchNotesForDateKey(
  dateKey: string,
): Promise<NoteWithTags[]> {
  const range = dateKeyLocalRange(dateKey)
  if (!range) return []
  const rows = await queryNoteRows((select) =>
    supabase
      .from('notes')
      .select(select)
      .gte('created_at', range.start)
      .lt('created_at', range.end)
      .order('created_at', { ascending: true })
      .limit(500),
  )
  return mapListNotesWithPhotos(rows)
}

async function fetchNotesByIds(ids: string[]): Promise<NoteWithTags[]> {
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length === 0) return []
  const rows = await queryNoteRows((select) =>
    supabase
      .from('notes')
      .select(select)
      .in('id', unique)
      .order('created_at', { ascending: false }),
  )
  return mapListNotesWithPhotos(rows)
}

/** 메인 검색: FTS/pg_trgm RPC + 검색에 걸린 태그가 붙은 메모 (상한 있음) */
export async function fetchNotesForMainSearch(
  q: string,
  matchingTagIds: string[],
  opts?: { before?: string },
): Promise<NotesSearchResult> {
  const raw = normalizeTagInput(q)
  if (!raw) return { notes: [], hasMore: false }

  const byId = new Map<string, NoteWithTags>()
  const fetchLimit = NOTES_SEARCH_LIMIT + 1
  const isFirstPage = !opts?.before

  const rpcArgs: { q: string; lim: number; before?: string } = {
    q: raw,
    lim: fetchLimit,
  }
  if (opts?.before) rpcArgs.before = opts.before

  const { data: idRows, error: searchErr } = await supabase.rpc(
    'search_own_note_ids',
    rpcArgs,
  )
  if (searchErr) {
    if (scaleMigrationRequired(searchErr, 'search_own_note_ids')) {
      throw scaleMigrationError('검색')
    }
    throw searchErr
  }
  const searchedIds = (idRows ?? []).map((r: { id: string }) => r.id)
  for (const note of await fetchNotesByIds(searchedIds)) {
    byId.set(note.id, note)
  }

  if (isFirstPage && matchingTagIds.length > 0) {
    const persistedTagIds = matchingTagIds.filter(isPersistedTagId)
    if (persistedTagIds.length > 0) {
      const { data: links, error: e2 } = await supabase
        .from('note_tags')
        .select('note_id')
        .in('tag_id', persistedTagIds)
        .limit(fetchLimit)
      if (e2) throw e2
      const noteIds = [
        ...new Set(
          (links ?? []).map((l) => (l as { note_id: string }).note_id),
        ),
      ].filter((id) => !byId.has(id))
      for (const note of await fetchNotesByIds(noteIds.slice(0, fetchLimit))) {
        byId.set(note.id, note)
      }
    }
  }

  const sorted = sortNotesNewestFirst([...byId.values()])
  const hasMore = sorted.length > NOTES_SEARCH_LIMIT
  const slice = sorted.slice(0, NOTES_SEARCH_LIMIT)
  return { notes: slice, hasMore }
}

export function mergeNotesById(
  prev: NoteWithTags[],
  incoming: NoteWithTags[],
): NoteWithTags[] {
  const map = new Map(prev.map((n) => [n.id, n]))
  for (const n of incoming) {
    const cur = map.get(n.id)
    map.set(n.id, cur ? mergeNotePreferringFullTags(cur, n) : n)
  }
  return sortNotesNewestFirst([...map.values()])
}
