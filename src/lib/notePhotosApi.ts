import { supabase } from './supabase'
import {
  deleteNotePhotoFiles,
  prepareNotePhoto,
  signNotePhotoPath,
  uploadNotePhoto,
} from './notePhotoStorage'

export type NotePhotoSide = 'left' | 'right'

export type NotePhoto = {
  id: string
  note_id: string
  storage_path: string
  side: NotePhotoSide
  width_ratio: number
  image_width: number | null
  image_height: number | null
  sort_order: number
  url: string
}

export type NotePhotoDraft = {
  id: string
  side: NotePhotoSide
  widthRatio: number
  url: string
  imageWidth: number | null
  imageHeight: number | null
  storagePath: string
  blob?: Blob
}

const PHOTO_SELECT =
  'id, note_id, storage_path, side, width_ratio, image_width, image_height, sort_order'

export type NotePhotoRevision = {
  id: string
  side: NotePhotoSide
  width_ratio: number
  storage_path: string
  sort_order: number
}

export function notePhotoRevisionKey(
  photos: NotePhotoRevision[] | undefined,
): string {
  return (photos ?? [])
    .map(
      (photo) =>
        `${photo.id}:${photoSide(photo.side)}:${clampPhotoWidth(Number(photo.width_ratio))}:${photo.storage_path}:${photo.sort_order}`,
    )
    .sort()
    .join('|')
}

function missingPhotoTable(error: { message?: string; code?: string } | null): boolean {
  const message = error?.message ?? ''
  return (
    error?.code === '42P01' ||
    error?.code === 'PGRST205' ||
    message.includes('note_photos')
  )
}

export const DEFAULT_PHOTO_WIDTH = 0.21

export function clampPhotoWidth(ratio: number): number {
  if (!Number.isFinite(ratio)) return DEFAULT_PHOTO_WIDTH
  return Math.min(1, Math.max(0.12, ratio))
}

export function photoSide(value: string | null | undefined): NotePhotoSide {
  return value === 'right' ? 'right' : 'left'
}

export async function fetchNotePhotoRevisions(
  noteIds: string[],
): Promise<Map<string, NotePhotoRevision[]>> {
  const ids = [...new Set(noteIds.filter(Boolean))]
  const out = new Map<string, NotePhotoRevision[]>()
  if (ids.length === 0) return out

  const { data, error } = await supabase
    .from('note_photos')
    .select('id, note_id, storage_path, side, width_ratio, sort_order')
    .in('note_id', ids)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) {
    if (missingPhotoTable(error)) return out
    throw error
  }

  for (const row of data ?? []) {
    const noteId = String(row.note_id)
    const photo: NotePhotoRevision = {
      id: String(row.id),
      side: photoSide(row.side),
      width_ratio: clampPhotoWidth(Number(row.width_ratio)),
      storage_path: String(row.storage_path ?? ''),
      sort_order: Number(row.sort_order) || 0,
    }
    const list = out.get(noteId) ?? []
    list.push(photo)
    out.set(noteId, list)
  }
  return out
}

export async function fetchNotePhotos(
  noteIds: string[],
): Promise<Map<string, NotePhoto[]>> {
  const ids = [...new Set(noteIds.filter(Boolean))]
  const out = new Map<string, NotePhoto[]>()
  if (ids.length === 0) return out

  const { data, error } = await supabase
    .from('note_photos')
    .select(PHOTO_SELECT)
    .in('note_id', ids)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) {
    if (missingPhotoTable(error)) return out
    throw error
  }

  for (const row of data ?? []) {
    const path = String(row.storage_path ?? '')
    const url = (await signNotePhotoPath(path)) ?? ''
    const photo: NotePhoto = {
      id: String(row.id),
      note_id: String(row.note_id),
      storage_path: path,
      side: photoSide(row.side),
      width_ratio: clampPhotoWidth(Number(row.width_ratio)),
      image_width: row.image_width == null ? null : Number(row.image_width),
      image_height: row.image_height == null ? null : Number(row.image_height),
      sort_order: Number(row.sort_order) || 0,
      url,
    }
    const list = out.get(photo.note_id) ?? []
    list.push(photo)
    out.set(photo.note_id, list)
  }
  return out
}

export function draftsFromPhotos(photos: NotePhoto[] | undefined): NotePhotoDraft[] {
  return (photos ?? []).map((photo) => ({
    id: photo.id,
    side: photo.side,
    widthRatio: photo.width_ratio,
    url: photo.url,
    imageWidth: photo.image_width,
    imageHeight: photo.image_height,
    storagePath: photo.storage_path,
  }))
}

export async function draftFromFile(file: File): Promise<NotePhotoDraft> {
  const prepared = await prepareNotePhoto(file)
  return {
    id: crypto.randomUUID(),
    side: 'left',
    widthRatio: DEFAULT_PHOTO_WIDTH,
    url: prepared.previewUrl,
    imageWidth: prepared.width,
    imageHeight: prepared.height,
    storagePath: '',
    blob: prepared.blob,
  }
}

export function photosFromDrafts(
  noteId: string,
  drafts: NotePhotoDraft[],
): NotePhoto[] {
  return drafts.map((draft, index) => ({
    id: draft.id,
    note_id: noteId,
    storage_path: draft.storagePath,
    side: draft.side,
    width_ratio: clampPhotoWidth(draft.widthRatio),
    image_width: draft.imageWidth,
    image_height: draft.imageHeight,
    sort_order: index,
    url: draft.url,
  }))
}

export async function saveNotePhotos(
  userId: string,
  noteId: string,
  drafts: NotePhotoDraft[],
): Promise<NotePhoto[]> {
  const { data: existing, error: readError } = await supabase
    .from('note_photos')
    .select('id, storage_path')
    .eq('note_id', noteId)
  if (readError) {
    if (missingPhotoTable(readError)) {
      throw new Error('사진 저장 칸을 아직 만들지 않았습니다. 042 마이그레이션을 실행하세요.')
    }
    throw readError
  }

  const keep = new Set(drafts.map((draft) => draft.id))
  const removed = (existing ?? []).filter((row) => !keep.has(String(row.id)))
  if (removed.length > 0) {
    const { error } = await supabase
      .from('note_photos')
      .delete()
      .in(
        'id',
        removed.map((row) => row.id),
      )
    if (error) throw error
    await deleteNotePhotoFiles(removed.map((row) => String(row.storage_path ?? '')))
  }

  const saved: NotePhoto[] = []
  for (const [index, draft] of drafts.entries()) {
    let path = draft.storagePath
    if (draft.blob) {
      path = await uploadNotePhoto(userId, noteId, draft.id, draft.blob)
    }
    if (!path) continue
    const row = {
      id: draft.id,
      user_id: userId,
      note_id: noteId,
      storage_path: path,
      side: draft.side,
      width_ratio: clampPhotoWidth(draft.widthRatio),
      image_width: draft.imageWidth,
      image_height: draft.imageHeight,
      sort_order: index,
    }
    const { error } = await supabase.from('note_photos').upsert(row)
    if (error) throw error
    const url = draft.blob ? draft.url : ((await signNotePhotoPath(path)) ?? draft.url)
    saved.push({
      id: draft.id,
      note_id: noteId,
      storage_path: path,
      side: draft.side,
      width_ratio: row.width_ratio,
      image_width: draft.imageWidth,
      image_height: draft.imageHeight,
      sort_order: index,
      url,
    })
  }
  const { error: touchError } = await supabase
    .from('notes')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', noteId)
  if (touchError) {
    console.error('[태그노트] 사진 저장 뒤 메모 수정 시각을 남기지 못했습니다', touchError)
  }
  return saved
}

export async function deleteNotePhotosForNote(noteId: string): Promise<void> {
  const { data, error } = await supabase
    .from('note_photos')
    .select('storage_path')
    .eq('note_id', noteId)
  if (error) {
    if (missingPhotoTable(error)) return
    throw error
  }
  await deleteNotePhotoFiles((data ?? []).map((row) => String(row.storage_path ?? '')))
}
