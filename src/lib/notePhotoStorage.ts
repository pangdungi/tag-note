import { supabase } from './supabase'

export const NOTE_PHOTO_BUCKET = 'note-photos'
const SIGNED_TTL_SEC = 60 * 60
const MAX_EDGE = 1600

const signedCache = new Map<string, { url: string; exp: number }>()

export type PreparedNotePhoto = {
  blob: Blob
  width: number
  height: number
  previewUrl: string
}

async function loadPhotoSource(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  close: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      }
    } catch {
      /* 아이폰 사진은 이 방식으로 못 읽는 경우가 있다 */
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('사진을 읽지 못했습니다.'))
      img.src = url
    })
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

export async function prepareNotePhoto(file: File): Promise<PreparedNotePhoto> {
  const loaded = await loadPhotoSource(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(loaded.width, loaded.height))
  const width = Math.max(1, Math.round(loaded.width * scale))
  const height = Math.max(1, Math.round(loaded.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    loaded.close()
    throw new Error('사진을 읽지 못했습니다.')
  }
  ctx.drawImage(loaded.source, 0, 0, width, height)
  loaded.close()
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (next) => (next ? resolve(next) : reject(new Error('사진을 저장하지 못했습니다.'))),
      'image/jpeg',
      0.86,
    )
  })
  return { blob, width, height, previewUrl: URL.createObjectURL(blob) }
}

export async function uploadNotePhoto(
  userId: string,
  noteId: string,
  photoId: string,
  blob: Blob,
): Promise<string> {
  const path = `${userId}/${noteId}/${photoId}.jpg`
  const { error } = await supabase.storage.from(NOTE_PHOTO_BUCKET).upload(path, blob, {
    upsert: true,
    contentType: 'image/jpeg',
    cacheControl: '31536000',
  })
  if (error) {
    throw new Error(
      error.message.includes('Bucket not found')
        ? '사진 저장소를 아직 만들지 않았습니다. 042 마이그레이션을 실행하세요.'
        : error.message,
    )
  }
  signedCache.delete(path)
  return path
}

export async function signNotePhotoPath(path: string): Promise<string | null> {
  const clean = path.replace(/^\/+/, '')
  if (!clean) return null
  const cached = signedCache.get(clean)
  if (cached && cached.exp > Date.now() + 30_000) return cached.url
  const { data, error } = await supabase.storage
    .from(NOTE_PHOTO_BUCKET)
    .createSignedUrl(clean, SIGNED_TTL_SEC)
  if (error || !data?.signedUrl) return null
  signedCache.set(clean, {
    url: data.signedUrl,
    exp: Date.now() + SIGNED_TTL_SEC * 1000,
  })
  return data.signedUrl
}

export async function deleteNotePhotoFiles(paths: string[]): Promise<void> {
  const clean = [...new Set(paths.map((path) => path.replace(/^\/+/, '')).filter(Boolean))]
  if (clean.length === 0) return
  const { error } = await supabase.storage.from(NOTE_PHOTO_BUCKET).remove(clean)
  if (error) throw error
  for (const path of clean) signedCache.delete(path)
}
