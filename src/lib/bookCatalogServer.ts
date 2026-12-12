export type BookSearchHit = {
  isbn: string
  title: string
  author: string
  publisher: string
  category: string
  publishedYear: number | null
  coverUrl: string
  spineUrl: string
  yes24GoodsNo: string
  source: 'yes24'
  widthMm?: number | null
  lengthMm?: number | null
  heightMm?: number | null
}

export type Yes24BookPhysicalSize = {
  widthMm: number | null
  lengthMm: number | null
  heightMm: number | null
  itemFormat: string | null
}

const YES24_API_BASE = 'https://apis.yes24.com/v1'

export function extractIsbn13(raw: string | null | undefined): string | null {
  if (!raw) return null
  const compact = raw.replace(/[^0-9Xx]/g, '')
  const match = compact.match(/(?:978|979)\d{10}/)
  return match?.[0] ?? null
}

export function yes24SpineImageUrl(goodsNo: string | number): string {
  return `https://image.yes24.com/goods/${goodsNo}/SIDE/XL`
}

/**
 * 예스24 SIDE가 없으면 표지와 같은 「이미지 준비중」이 내려온다.
 * 실제 북스파인은 세로로 길고, 준비중 이미지는 정사각·가로형에 가깝다.
 */
export function isYes24MissingSpineImage(
  width: number,
  height: number,
): boolean {
  if (width < 1 || height < 1) return true
  if (height < 80) return true
  return width / height > 0.42
}

export function yes24CoverImageUrl(goodsNo: string | number): string {
  return `https://image.yes24.com/goods/${goodsNo}/XL`
}

/** 예스24 작은 규격(S/M/L)은 화면에서 키우면 흐려지므로 XL로 맞춘다 */
function preferYes24XlCover(url: string): string {
  return url.replace(
    /^(https?:\/\/image\.yes24\.com\/goods\/\d+)\/(?:S|M|L)(?=$|[?#])/i,
    '$1/XL',
  )
}

/** DB 표지 URL → 없으면 yes24_goods_no로 표지 URL 생성 */
export function resolveSourceCoverUrl(source: {
  cover_image_url?: string | null
  yes24_goods_no?: string | null
}): string | null {
  const direct = source.cover_image_url?.trim()
  if (direct) return preferYes24XlCover(direct)
  const goodsNo = source.yes24_goods_no?.trim()
  if (goodsNo) return yes24CoverImageUrl(goodsNo)
  return null
}

function isHttpUrl(raw: string | null | undefined): boolean {
  const value = raw?.trim() ?? ''
  return value.startsWith('http://') || value.startsWith('https://')
}

/** 이미 가진 책등만. yes24 SIDE 추정은 넣지 않음 */
export function resolveStoredSourceSpineUrl(source: {
  spine_signed_url?: string | null
  spine_image_path?: string | null
  spine_image_url?: string | null
}): string | null {
  const signed = source.spine_signed_url?.trim()
  if (signed) return signed
  const path = source.spine_image_path?.trim()
  if (path && isHttpUrl(path)) return path
  const direct = source.spine_image_url?.trim()
  if (direct && isHttpUrl(direct)) return direct
  return null
}

export function hasStoredSourceSpine(source: {
  spine_signed_url?: string | null
  spine_image_path?: string | null
  spine_image_url?: string | null
}): boolean {
  if (resolveStoredSourceSpineUrl(source)) return true
  const path = source.spine_image_path?.trim() ?? ''
  return path.length > 0 && !isHttpUrl(path)
}

const yes24SpinePresence = new Map<string, boolean>()

export function rememberYes24SpinePresence(
  goodsNo: string,
  ok: boolean,
): void {
  const key = goodsNo.trim()
  if (key) yes24SpinePresence.set(key, ok)
}

export function knownYes24SpinePresence(goodsNo: string): boolean | undefined {
  const key = goodsNo.trim()
  return key ? yes24SpinePresence.get(key) : undefined
}

/** signed URL · 원격 URL · yes24 SIDE. data URL·public Storage URL은 쓰지 않음 */
export function resolveSourceSpineUrl(source: {
  spine_signed_url?: string | null
  spine_image_path?: string | null
  spine_image_url?: string | null
  yes24_goods_no?: string | null
}): string | null {
  const stored = resolveStoredSourceSpineUrl(source)
  if (stored) return stored
  if (hasStoredSourceSpine(source)) return null
  const goodsNo = source.yes24_goods_no?.trim()
  if (goodsNo && knownYes24SpinePresence(goodsNo) === false) return null
  if (goodsNo) return yes24SpineImageUrl(goodsNo)
  return null
}

/** 예스24 goodsSortNm → 분야 (예: "국내도서-IT 모바일" → "IT 모바일") */
export function parseYes24CategoryField(goodsSortNm?: string | null): string {
  const raw = goodsSortNm?.trim() ?? ''
  if (!raw) return ''
  const parts = raw.split('-').map((p) => p.trim()).filter(Boolean)
  if (parts.length >= 2) return parts[1]
  return raw
}

type Yes24GoodsItem = {
  itemId?: number
  title?: string
  author?: string
  publisher?: string
  goodsSortNm?: string
  goodsType?: string
  isbn13?: string
  isbn10?: string
  cover?: string
  publishDate?: string
  link?: string
  width?: number | null
  length?: number | null
  height?: number | null
  itemFormat?: string | null
}

type Yes24ApiResponse = {
  success?: boolean
  message?: string
  errorCode?: string | null
  data?: {
    items?: Yes24GoodsItem[]
    currentPage?: number
    pageSize?: number
    totalCount?: number
  }
}

let yes24ApiKeyOverride: string | null = null

/** Vite dev 미들웨어 등에서 .env 키 주입 */
export function configureYes24ApiKey(key: string | null | undefined): void {
  yes24ApiKeyOverride = key?.trim() || null
}

export function getYes24ApiKey(): string {
  if (yes24ApiKeyOverride) return yes24ApiKeyOverride

  try {
    const env = (
      globalThis as unknown as { process?: { env?: Record<string, string> } }
    ).process?.env
    const key = env?.YES24_API_KEY ?? env?.VITE_YES24_API_KEY ?? ''
    const trimmed = key.trim()
    if (trimmed) return trimmed
  } catch {
    /* ignore */
  }

  throw new Error(
    'YES24_API_KEY가 설정되지 않았습니다. developers.yes24.com에서 API Key를 발급받아 .env에 추가하세요.',
  )
}

async function yes24ApiGet(
  path: string,
  params: Record<string, string | number>,
): Promise<Yes24ApiResponse> {
  const url = new URL(`${YES24_API_BASE}${path}`)
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value))
  }

  const res = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      'X-Api-Key': getYes24ApiKey(),
    },
  })

  let json: Yes24ApiResponse
  try {
    json = (await res.json()) as Yes24ApiResponse
  } catch {
    throw new Error(`예스24 API 응답을 읽지 못했습니다 (${res.status})`)
  }

  if (!res.ok) {
    throw new Error(json.message ?? `예스24 API 오류 (${res.status})`)
  }
  if (json.success === false) {
    throw new Error(json.message ?? '예스24 API 요청에 실패했습니다.')
  }

  return json
}

function hitFromYes24Item(item: Yes24GoodsItem): BookSearchHit | null {
  const itemId = item.itemId
  if (itemId == null || !Number.isFinite(itemId)) return null

  const isbn =
    extractIsbn13(item.isbn13) ?? extractIsbn13(item.isbn10) ?? null
  if (!isbn) return null

  const title = item.title?.trim() ?? ''
  if (!title) return null

  const goodsNo = String(itemId)
  const yearMatch = item.publishDate?.match(/^(\d{4})/)

  return {
    isbn,
    title,
    author: item.author?.trim() ?? '',
    publisher: item.publisher?.trim() ?? '',
    category:
      parseYes24CategoryField(item.goodsSortNm) ||
      item.goodsType?.trim() ||
      '',
    publishedYear: yearMatch ? Number.parseInt(yearMatch[1], 10) : null,
    coverUrl: item.cover?.trim() || yes24CoverImageUrl(goodsNo),
    spineUrl: yes24SpineImageUrl(goodsNo),
    yes24GoodsNo: goodsNo,
    source: 'yes24',
  }
}

/** 예스24 Open API — 제목·ISBN 검색 */
export async function searchYes24Books(query: string): Promise<BookSearchHit[]> {
  const keyword = query.trim()
  if (!keyword) return []

  const json = await yes24ApiGet('/goods/itemList', {
    query: keyword,
    page: 1,
    pageSize: 20,
    detail: 'N',
  })

  const hits: BookSearchHit[] = []
  const seen = new Set<string>()

  for (const item of json.data?.items ?? []) {
    const hit = hitFromYes24Item(item)
    if (!hit || seen.has(hit.isbn)) continue
    seen.add(hit.isbn)
    hits.push(hit)
  }

  return hits
}

/** ISBN13으로 예스24 상품 조회 */
export async function lookupYes24ByIsbn(
  isbn: string,
): Promise<BookSearchHit | null> {
  const normalized = extractIsbn13(isbn) ?? isbn.trim()
  if (!normalized) return null

  const json = await yes24ApiGet('/goods/itemDetail', {
    searchType: 'ISBN13',
    query: normalized,
    detail: 'N',
  })

  const item = json.data?.items?.[0]
  if (!item) return null
  return hitFromYes24Item(item)
}

function positiveMm(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : null
}

function standingMmFromItemFormat(format?: string | null): number | null {
  const raw = format?.replace(/\s+/g, '') ?? ''
  if (!raw) return null
  if (raw.includes('문고')) return 174
  if (raw.includes('신국판')) return 223
  if (raw.includes('국판')) return 210
  if (raw.includes('사륙')) return 188
  if (/크라운/i.test(raw)) return 256
  if (/A5/i.test(raw)) return 210
  if (/B6/i.test(raw)) return 182
  if (/A4/i.test(raw)) return 297
  return null
}

export function physicalSizeFromYes24Item(
  item: Yes24GoodsItem,
): Yes24BookPhysicalSize {
  const widthMm = positiveMm(item.width)
  const lengthMm =
    positiveMm(item.length) ?? standingMmFromItemFormat(item.itemFormat)
  const heightMm = positiveMm(item.height)
  return {
    widthMm,
    lengthMm,
    heightMm,
    itemFormat: item.itemFormat?.trim() || null,
  }
}

/** 예스24 상품 실물 크기 (detail=Y) */
export async function fetchYes24BookPhysicalSize(opts: {
  goodsNo?: string
  isbn?: string
}): Promise<Yes24BookPhysicalSize | null> {
  const goodsNo = opts.goodsNo?.trim() ?? ''
  const isbn = extractIsbn13(opts.isbn) ?? opts.isbn?.trim() ?? ''
  if (!goodsNo && !isbn) return null

  const json = goodsNo
    ? await yes24ApiGet('/goods/itemDetail', {
        searchType: 'ItemId',
        query: goodsNo,
        detail: 'Y',
      })
    : await yes24ApiGet('/goods/itemDetail', {
        searchType: 'ISBN13',
        query: isbn,
        detail: 'Y',
      })

  const item = json.data?.items?.[0]
  if (!item) return null
  return physicalSizeFromYes24Item(item)
}

/** @deprecated searchYes24Books 사용 */
export async function searchBooksCatalog(query: string): Promise<BookSearchHit[]> {
  return searchYes24Books(query)
}
