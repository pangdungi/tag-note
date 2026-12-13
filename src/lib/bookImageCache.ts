import { useEffect, useRef, useState } from 'react'

const SPINE_CACHE = 'tag-note-spine-bytes-v1'

type CachedSpine = {
  objectUrl: string
  updatedAt: string | null
}

const memory = new Map<string, CachedSpine>()

function cacheRequest(path: string): Request {
  return new Request(`https://tagnote.local/spine/${encodeURIComponent(path)}`)
}

async function readCachedSpine(path: string): Promise<CachedSpine | null> {
  const hit = memory.get(path)
  if (hit) return hit
  if (typeof caches === 'undefined') return null
  const cache = await caches.open(SPINE_CACHE)
  const stored = await cache.match(cacheRequest(path))
  if (!stored) return null
  const blob = await stored.blob()
  if (blob.size < 32) return null
  const next: CachedSpine = {
    objectUrl: URL.createObjectURL(blob),
    updatedAt: stored.headers.get('x-updated-at'),
  }
  memory.set(path, next)
  return next
}

async function writeCachedSpine(
  path: string,
  blob: Blob,
  updatedAt: string | null,
): Promise<string> {
  const objectUrl = URL.createObjectURL(blob)
  const prev = memory.get(path)
  if (prev) URL.revokeObjectURL(prev.objectUrl)
  memory.set(path, { objectUrl, updatedAt })
  if (typeof caches !== 'undefined') {
    const headers = new Headers({
      'Content-Type': blob.type || 'image/jpeg',
    })
    if (updatedAt) headers.set('x-updated-at', updatedAt)
    const cache = await caches.open(SPINE_CACHE)
    await cache.put(cacheRequest(path), new Response(blob, { headers }))
  }
  return objectUrl
}

async function stampCachedSpine(
  path: string,
  objectUrl: string,
  updatedAt: string,
): Promise<void> {
  if (typeof caches === 'undefined') return
  const blob = await (await fetch(objectUrl)).blob()
  const headers = new Headers({
    'Content-Type': blob.type || 'image/jpeg',
  })
  headers.set('x-updated-at', updatedAt)
  const cache = await caches.open(SPINE_CACHE)
  await cache.put(cacheRequest(path), new Response(blob, { headers }))
}

export async function dropCachedSpineBytes(path: string): Promise<void> {
  const clean = path.replace(/^\/+/, '')
  const prev = memory.get(clean)
  if (prev) {
    URL.revokeObjectURL(prev.objectUrl)
    memory.delete(clean)
  }
  if (typeof caches === 'undefined') return
  const cache = await caches.open(SPINE_CACHE)
  await cache.delete(cacheRequest(clean))
}

async function resolveCachedSpine(
  path: string,
  remoteUrl: string | null,
  updatedAt: string | null,
): Promise<string | null> {
  const cached = await readCachedSpine(path)
  if (cached) {
    const unchanged =
      !updatedAt || !cached.updatedAt || cached.updatedAt === updatedAt
    if (unchanged) {
      if (updatedAt && cached.updatedAt !== updatedAt) {
        cached.updatedAt = updatedAt
        void stampCachedSpine(path, cached.objectUrl, updatedAt)
      }
      return cached.objectUrl
    }
  }
  if (!remoteUrl) return cached?.objectUrl ?? null
  try {
    const res = await fetch(remoteUrl)
    if (!res.ok) return cached?.objectUrl ?? remoteUrl
    const blob = await res.blob()
    if (blob.size < 32) return cached?.objectUrl ?? remoteUrl
    return writeCachedSpine(path, blob, updatedAt)
  } catch {
    return cached?.objectUrl ?? remoteUrl
  }
}

/** 저장소 책등. 기기에 있으면 그 파일을 쓰고, 서버 시각이 더 새로울 때만 다시 받는다. */
export function useCachedStorageSpine(
  path: string | null,
  remoteUrl: string | null,
  updatedAt: string | null,
): string | null {
  const remoteRef = useRef(remoteUrl)
  remoteRef.current = remoteUrl
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!path) {
      setUrl(null)
      return
    }
    let cancel = false
    void resolveCachedSpine(path, remoteRef.current, updatedAt).then((next) => {
      if (!cancel) setUrl(next)
    })
    return () => {
      cancel = true
    }
  }, [path, remoteUrl, updatedAt])

  return url
}
