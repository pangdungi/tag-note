import { useEffect, useState } from 'react'

const HUB_CACHE = 'tag-note-hub-image-v1'
const HUB_KEY = 'https://tagnote.local/hub/archive'

type CachedHub = {
  objectUrl: string
  identity: string
}

let memory: CachedHub | null = null
let pending: Promise<string> | null = null
let pendingIdentity: string | null = null

function assetIdentity(assetUrl: string): string {
  return assetUrl.split('?')[0]
}

function cacheRequest(): Request {
  return new Request(HUB_KEY)
}

async function readCachedHub(identity: string): Promise<string | null> {
  if (memory?.identity === identity) return memory.objectUrl
  if (typeof caches === 'undefined') return null
  const cache = await caches.open(HUB_CACHE)
  const stored = await cache.match(cacheRequest())
  if (!stored) return null
  if (stored.headers.get('x-asset-url') !== identity) return null
  const blob = await stored.blob()
  if (blob.size < 32) return null
  const objectUrl = URL.createObjectURL(blob)
  memory = { objectUrl, identity }
  return objectUrl
}

async function writeCachedHub(identity: string, blob: Blob): Promise<string> {
  const objectUrl = URL.createObjectURL(blob)
  if (memory) URL.revokeObjectURL(memory.objectUrl)
  memory = { objectUrl, identity }
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(HUB_CACHE)
    await cache.put(
      cacheRequest(),
      new Response(blob, {
        headers: {
          'Content-Type': blob.type || 'image/png',
          'x-asset-url': identity,
        },
      }),
    )
  }
  return objectUrl
}

async function loadHubImage(assetUrl: string): Promise<string> {
  const identity = assetIdentity(assetUrl)
  const cached = await readCachedHub(identity)
  if (cached) return cached
  const res = await fetch(assetUrl)
  if (!res.ok) return assetUrl
  const blob = await res.blob()
  if (blob.size < 32) return assetUrl
  return writeCachedHub(identity, blob)
}

function loadHubImageOnce(assetUrl: string): Promise<string> {
  const identity = assetIdentity(assetUrl)
  if (memory?.identity === identity) return Promise.resolve(memory.objectUrl)
  if (pending && pendingIdentity === identity) return pending
  pendingIdentity = identity
  pending = loadHubImage(assetUrl).finally(() => {
    if (pendingIdentity === identity) {
      pending = null
      pendingIdentity = null
    }
  })
  return pending
}

/** 메인 메뉴 사진. 같은 파일이면 기기에 둔 것을 쓰고, 파일이 바뀐 뒤에만 한 번 받는다. */
export function useCachedHubImage(assetUrl: string): string | null {
  const identity = assetIdentity(assetUrl)
  const [url, setUrl] = useState<string | null>(() =>
    memory?.identity === identity ? memory.objectUrl : null,
  )

  useEffect(() => {
    let cancel = false
    void loadHubImageOnce(assetUrl).then((next) => {
      if (!cancel) setUrl(next)
    })
    return () => {
      cancel = true
    }
  }, [assetUrl])

  return url
}
