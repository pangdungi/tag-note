import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  resolveNoteSourceTitle,
  resolveNoteTagChips,
  type NoteWithTags,
  type SourceRow,
  type TagRow,
} from '../lib/notesApi'
import { displaySourceTitle } from '../lib/sourceUtils'
import { displayTagName, formatHashtagLabel } from '../lib/tagUtils'
import { MemoBodyContent } from './MemoBodyContent'
import { useOpenOnTap } from '../hooks/useOpenOnTap'
type Props = {
  notes: NoteWithTags[]
  loading: boolean
  folderTagId?: string
  sourceId?: string
  /** 방금 저장한 메모 — 그 장으로 연다 */
  focusNoteId?: string | null
  titleLabel?: string
  folderTab?: boolean
  emptyHint?: string
  hasMore?: boolean
  loadingMore?: boolean
  tagCatalog: Map<string, TagRow>
  sourceCatalog: Map<string, SourceRow>
  onEdit?: (note: NoteWithTags) => void
  onEditFolder?: () => void
  onTagFilter?: (tagId: string) => void
  onSourceFilter?: (sourceId: string) => void
  onFocusNoteConsumed?: () => void
  onLoadMore?: () => void | Promise<void>
  onEnsureNoteBody?: (note: NoteWithTags) => void | Promise<unknown>
}

type KkamjiSlice = {
  index: number
  offset: number
  height: number
  tail: boolean
  /** 이 칸 안에 메모 사이 빈 줄을 둔다. 칸 바닥에 넘치면 그리지 않는다. */
  gapAfter?: boolean
}

type KkamjiPage = KkamjiSlice[][]

function emptyKkamjiPage(columnCount = 3): KkamjiPage {
  return Array.from({ length: columnCount }, () => [])
}

function sliceKey(slice: KkamjiSlice) {
  return `${slice.index}:${Math.round(slice.offset)}:${Math.round(slice.height)}:${slice.tail ? 1 : 0}:${slice.gapAfter ? 1 : 0}`
}

function sameKkamjiPages(a: KkamjiPage[], b: KkamjiPage[]) {
  return (
    a.length === b.length &&
    a.every((page, index) => {
      const other = b[index]
      if (!other || page.length !== other.length) return false
      return page.every(
        (column, columnIndex) =>
          column.map(sliceKey).join() === other[columnIndex].map(sliceKey).join(),
      )
    })
  )
}

function pageHasNote(page: KkamjiPage, noteIndex: number) {
  return page.some((column) => column.some((slice) => slice.index === noteIndex))
}

type KkamjiMeasure = {
  height: number
  /** 글자가 잘리지 않는 경계. 줄 시작·메모 끝. */
  cuts: number[]
  /** 줄 상자. 칸 끝 창은 여기 바닥까지 포함해야 글자가 가로로 잘리지 않는다. */
  lines: { top: number; bottom: number }[]
}

/** 창 끝이 글자 줄 한가운데로 들어가지 않게, 줄 경계까지만 자른다. */
function lineSnapTake(offset: number, room: number, box: KkamjiMeasure) {
  const maxEnd = Math.min(offset + room, box.height)
  if (maxEnd <= offset + 0.5) return 0
  let best = 0
  for (const cut of box.cuts) {
    if (cut <= offset + 0.5) continue
    if (cut > maxEnd + 0.5) break
    best = cut
  }
  if (best <= offset + 0.5) return 0
  return Math.min(best, box.height) - offset
}

function measureKkamjiBlock(el: HTMLElement): KkamjiMeasure {
  const style = getComputedStyle(el)
  const borderTop = parseFloat(style.borderTopWidth) || 0
  const borderBottom = parseFloat(style.borderBottomWidth) || 0
  const padTop = parseFloat(style.paddingTop) || 0
  const padBottom = parseFloat(style.paddingBottom) || 0
  const tags = el.querySelector<HTMLElement>('.kkamji-memo-tags')
  let tagsBlock = 0
  if (tags) {
    const tagStyle = getComputedStyle(tags)
    tagsBlock =
      tags.offsetHeight +
      (parseFloat(tagStyle.marginTop) || 0) +
      (parseFloat(tagStyle.marginBottom) || 0)
  }
  const text = el.querySelector<HTMLElement>('.kkamji-memo-text')
  const textStyle = text ? getComputedStyle(text) : style
  let line = parseFloat(textStyle.lineHeight)
  if (!Number.isFinite(line) || line <= 0) {
    line = (parseFloat(textStyle.fontSize) || 16) * 1.45
  }
  const textTop = borderTop + padTop + tagsBlock
  const textBottom = Math.max(textTop, el.offsetHeight - borderBottom - padBottom)
  const height = el.offsetHeight
  const rootTop = el.getBoundingClientRect().top
  const spans: { top: number; bottom: number }[] = []
  const addSpan = (top: number, bottom: number) => {
    const start = top - rootTop
    const end = bottom - rootTop
    if (end - start < 1) return
    spans.push({ top: start, bottom: end })
  }
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) addSpan(rect.top, rect.bottom)
    node = walker.nextNode()
  }
  for (const media of el.querySelectorAll('img, br')) {
    const rect = media.getBoundingClientRect()
    addSpan(rect.top, rect.bottom)
  }
  spans.sort((a, b) => a.top - b.top)
  const bands: { top: number; bottom: number }[] = []
  for (const span of spans) {
    const last = bands[bands.length - 1]
    const sameLine =
      last !== undefined &&
      span.top <= last.top + Math.max(2, (last.bottom - last.top) * 0.45)
    if (last && sameLine) last.bottom = Math.max(last.bottom, span.bottom)
    else bands.push({ ...span })
  }
  const cuts = new Set<number>([height])
  const addCut = (value: number) => {
    if (value > 0.5 && value < height - 0.5) cuts.add(Math.round(value * 64) / 64)
  }
  const lines: { top: number; bottom: number }[] = []
  if (bands.length === 0) {
    addCut(textTop)
    if (line > 0) {
      for (let y = textTop + line; y < textBottom - 0.5; y += line) {
        addCut(y)
        lines.push({ top: y - line, bottom: y })
      }
    }
  } else {
    for (const band of bands) {
      addCut(band.top)
      lines.push({ top: band.top, bottom: band.bottom })
    }
  }
  return { height, cuts: [...cuts].sort((a, b) => a - b), lines }
}

/** 이 조각에 들어간 마지막 줄의 잉크 바닥. 다음 줄 시작보다 아래면 그 바닥까지 창을 연다. */
function inkEnd(box: KkamjiMeasure, start: number, end: number) {
  let bottom = end
  for (const line of box.lines) {
    if (line.top >= end - 0.5) break
    if (line.bottom > start + 0.5) bottom = Math.max(bottom, line.bottom)
  }
  return Math.min(box.height, bottom)
}

/** 한 장에 메모를 이어서 넣는다. 세로는 3칸, 가로는 4칸. 칸이 차면 다음 줄부터 옆 칸, 장이 차면 다음 장으로 이어진다. */
function packKkamjiPages(
  blocks: KkamjiMeasure[],
  columnHeight: number,
  gap: number,
  columnCount = 3,
): KkamjiPage[] {
  const limit = Math.max(0, columnHeight)
  if (limit <= 0 || blocks.length === 0) {
    const page = emptyKkamjiPage(columnCount)
    page[0] = blocks.map((_, index) => ({
      index,
      offset: 0,
      height: 0,
      tail: true,
    }))
    return [page]
  }

  const pages: KkamjiPage[] = []
  let columns = emptyKkamjiPage(columnCount)
  let column = 0
  let used = 0

  const fresh = () => {
    columns = emptyKkamjiPage(columnCount)
    column = 0
    used = 0
  }
  const commit = () => {
    if (columns.some((items) => items.length > 0)) pages.push(columns)
    fresh()
  }
  const nextColumn = () => {
    column += 1
    used = 0
  }
  const pour = (index: number, box: KkamjiMeasure, placed: number) => {
    let done = placed
    let guard = 0
    while (done < box.height - 0.5 && column < columnCount && guard < 12) {
      guard += 1
      const room = limit - used
      if (room <= 0.5) {
        nextColumn()
        continue
      }
      let take = lineSnapTake(done, Math.min(room, box.height - done), box)
      if (take <= 0.5) {
        const nextCut = box.cuts.find((cut) => cut > done + 0.5)
        const lineH = nextCut !== undefined ? nextCut - done : box.height - done
        if (lineH > limit + 0.5 && room >= limit - 0.5) {
          take = Math.min(room, box.height - done)
        } else {
          nextColumn()
          continue
        }
      }
      let snappedEnd = Math.min(box.height, done + take)
      let visualEnd = inkEnd(box, done, snappedEnd)
      if (visualEnd - done > room + 0.5) {
        const overflow = visualEnd - (done + room)
        const shorter = lineSnapTake(
          done,
          Math.max(0, snappedEnd - done - overflow - 0.5),
          box,
        )
        if (shorter <= 0.5) {
          nextColumn()
          continue
        }
        snappedEnd = Math.min(box.height, done + shorter)
        visualEnd = inkEnd(box, done, snappedEnd)
        if (visualEnd - done > room + 0.5) {
          nextColumn()
          continue
        }
      }
      const sliceHeight = visualEnd - done
      if (sliceHeight <= 0.5) {
        nextColumn()
        continue
      }
      const bleed = done > 0 ? 2 : 0
      columns[column].push({
        index,
        offset: done,
        height: sliceHeight,
        tail: snappedEnd >= box.height - 0.5,
      })
      done = snappedEnd
      used += sliceHeight + bleed
    }
    return done
  }

  blocks.forEach((box, index) => {
    const height = Math.max(box.height, 1)
    let placed = 0
    let guard = 0
    while (placed < height - 0.5 && guard < 12) {
      guard += 1
      if (column >= columnCount) commit()
      const next = pour(index, { ...box, height }, placed)
      if (next <= placed + 0.5) {
        commit()
        continue
      }
      placed = next
      if (placed < height - 0.5 && column >= columnCount) commit()
    }
    if (gap > 0 && column < columnCount) {
      const col = columns[column]
      const last = col[col.length - 1]
      if (limit - used + 0.5 < gap) nextColumn()
      else if (last && last.index === index && last.tail) {
        used += gap
        last.gapAfter = true
      }
    }
  })
  commit()
  return pages.length > 0 ? pages : [emptyKkamjiPage(columnCount)]
}

/** 깜지 화면용. 저장 본문은 그대로 두고, 메모 안 줄바꿈만 없앤다. */
function kkamjiDisplayBody(body: string): string {
  return body
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ *\n+ */g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
}

function KkamjiMemo({
  note,
  sourceId,
  tagCatalog,
  sourceCatalog,
  folderTagId,
  loading,
  onEdit,
  onTagFilter,
  onSourceFilter,
  measure,
}: {
  note: NoteWithTags
  sourceId?: string
  tagCatalog: Map<string, TagRow>
  sourceCatalog: Map<string, SourceRow>
  folderTagId?: string
  loading?: boolean
  onEdit?: (note: NoteWithTags) => void
  onTagFilter?: (tagId: string) => void
  onSourceFilter?: (sourceId: string) => void
  measure?: boolean
}) {
  const openNote = useOpenOnTap(() => {
    if (!measure && onEdit && !loading) onEdit(note)
  })
  const body = kkamjiDisplayBody(note.body ?? '')
  const canEdit = Boolean(onEdit) && !loading && !measure
  const tags = resolveNoteTagChips(note, tagCatalog).filter(
    (tg) => tg.id !== folderTagId && displayTagName(tg.name),
  )
  const src = resolveNoteSourceTitle(note, sourceCatalog)
  const srcId = note.source_id ?? note.sources?.id ?? null
  const hideSource = Boolean(sourceId && srcId === sourceId)

  return (
    <article
      className={`kkamji-memo${canEdit ? ' kkamji-memo--open' : ''}`}
      data-kkamji-measure={measure ? '' : undefined}
      data-jump-tags={measure ? undefined : tags.map((tg) => tg.id).join(' ')}
      {...(canEdit ? openNote : {})}
      onKeyDown={(event) => {
        if (!canEdit) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onEdit?.(note)
        }
      }}
      role={canEdit ? 'button' : undefined}
      tabIndex={canEdit ? 0 : undefined}
      aria-label={canEdit ? '메모 수정' : undefined}
    >
      {tags.length > 0 || (src && !hideSource) ? (
        <div className="kkamji-memo-tags">
          {tags.map((tg) =>
            onTagFilter && !measure ? (
              <button
                key={tg.id}
                type="button"
                className="kkamji-memo-tag"
                onClick={(event) => {
                  event.stopPropagation()
                  onTagFilter(tg.id)
                }}
              >
                {displayTagName(tg.name)}
              </button>
            ) : (
              <span key={tg.id} className="kkamji-memo-tag">
                {displayTagName(tg.name)}
              </span>
            ),
          )}
          {src && !hideSource ? (
            srcId && onSourceFilter && !measure ? (
              <button
                type="button"
                className="kkamji-memo-source"
                onClick={(event) => {
                  event.stopPropagation()
                  onSourceFilter(srcId)
                }}
              >
                {displaySourceTitle(src)}
              </button>
            ) : (
              <span className="kkamji-memo-source">{displaySourceTitle(src)}</span>
            )
          ) : null}
        </div>
      ) : null}
      <MemoBodyContent
        as="div"
        body={loading ? '' : body}
        className={`kkamji-memo-text${
          !body && !loading ? ' tag-memos-flip-text--empty' : ''
        }`}
        emptyLabel={loading ? '불러오는 중…' : '내용 없음'}
      />
    </article>
  )
}

const FOLDER_TAB_H = 40
const FOLDER_TAB_JOIN = 7
const FOLDER_TAB_CORNER = 9
const FOLDER_TAB_STROKE = 1.25
const FOLDER_TAB_PAD = 12

function folderPageTabPath(width: number, tabLeft: number, tabWidth: number) {
  const y = FOLDER_TAB_H - FOLDER_TAB_STROKE / 2
  const top = FOLDER_TAB_STROKE / 2
  const start = tabLeft
  const end = tabLeft + tabWidth
  const wallL = start + FOLDER_TAB_JOIN
  const wallR = end - FOLDER_TAB_JOIN
  return [
    `M 0 ${y}`,
    `H ${start}`,
    `Q ${wallL} ${y} ${wallL} ${y - FOLDER_TAB_JOIN}`,
    `L ${wallL} ${top + FOLDER_TAB_CORNER}`,
    `Q ${wallL} ${top} ${wallL + FOLDER_TAB_CORNER} ${top}`,
    `H ${wallR - FOLDER_TAB_CORNER}`,
    `Q ${wallR} ${top} ${wallR} ${top + FOLDER_TAB_CORNER}`,
    `L ${wallR} ${y - FOLDER_TAB_JOIN}`,
    `Q ${wallR} ${y} ${end} ${y}`,
    `H ${width}`,
  ].join(' ')
}

export function FolderPageTabHead({
  title,
  extraTags = [],
  onTagFilter,
  onEditFolder,
}: {
  title: string
  extraTags?: TagRow[]
  onTagFilter?: (tagId: string) => void
  onEditFolder?: () => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLHeadingElement>(null)
  const [geom, setGeom] = useState({ width: 0, textW: 80 })

  useLayoutEffect(() => {
    const box = boxRef.current
    const text = textRef.current
    if (!box || !text) return
    const update = () => {
      setGeom({
        width: box.clientWidth,
        textW: Math.ceil(text.getBoundingClientRect().width),
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    observer.observe(text)
    return () => observer.disconnect()
  }, [title])

  const tabWidth = Math.max(
    geom.textW + FOLDER_TAB_JOIN * 2 + FOLDER_TAB_PAD * 2,
    64,
  )
  const width = Math.max(geom.width, tabWidth + (onEditFolder ? 78 : 8))
  const tabLeft = 0
  const ready = geom.width > 0

  return (
    <div
      className={`folder-memos-page-tab${
        extraTags.length > 0 ? ' folder-memos-page-tab--tags' : ''
      }`}
      ref={boxRef}
    >
      <h2 ref={textRef} className="folder-memos-page-tab-probe">
        {title}
      </h2>
      {ready ? (
        <svg
          className="folder-memos-page-tab-svg"
          viewBox={`0 0 ${width} ${FOLDER_TAB_H}`}
          width={width}
          height={FOLDER_TAB_H}
          aria-hidden
        >
          <path
            d={folderPageTabPath(width, tabLeft, tabWidth)}
            fill="none"
            stroke="currentColor"
            strokeWidth={FOLDER_TAB_STROKE}
            strokeLinejoin="round"
            strokeLinecap="butt"
            shapeRendering="geometricPrecision"
          />
        </svg>
      ) : null}
      {ready ? (
        <h2
          className="folder-memos-page-tab-title"
          style={{
            left: tabLeft + FOLDER_TAB_JOIN + FOLDER_TAB_PAD,
            width: tabWidth - FOLDER_TAB_JOIN * 2 - FOLDER_TAB_PAD * 2,
          }}
        >
          {title}
        </h2>
      ) : null}
      {onEditFolder ? (
        <button
          type="button"
          className="folder-memos-page-tab-edit"
          style={ready ? { left: tabWidth + 8 } : undefined}
          onClick={onEditFolder}
        >
          폴더 수정
        </button>
      ) : null}
      {extraTags.length > 0 ? (
        <div className="folder-memos-page-tags folder-memos-page-tab-tags">
          {extraTags.map((tg) =>
            onTagFilter ? (
              <button
                key={tg.id}
                type="button"
                className="folder-memos-page-tag"
                onClick={() => onTagFilter(tg.id)}
              >
                {formatHashtagLabel(tg.name)}
              </button>
            ) : (
              <span key={tg.id} className="folder-memos-page-tag">
                {formatHashtagLabel(tg.name)}
              </span>
            ),
          )}
        </div>
      ) : null}
    </div>
  )
}

export function FolderMemosView({
  notes,
  loading,
  folderTagId,
  sourceId,
  focusNoteId,
  titleLabel,
  folderTab = false,
  emptyHint = '이 폴더의 메모가 아직 없습니다.',
  tagCatalog,
  sourceCatalog,
  onEdit,
  onEditFolder,
  onTagFilter,
  onSourceFilter,
  onFocusNoteConsumed,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onEnsureNoteBody,
}: Props) {
  const [page, setPage] = useState(0)
  const [pages, setPages] = useState<KkamjiPage[]>([emptyKkamjiPage()])
  const [columnBox, setColumnBox] = useState({ width: 0, height: 0 })
  const [fontReady, setFontReady] = useState(
    () => document.fonts?.status === 'loaded',
  )
  const sheetRef = useRef<HTMLDivElement>(null)
  const fitRef = useRef<HTMLDivElement>(null)
  const [orientLand, setOrientLand] = useState(
    () => window.innerWidth > window.innerHeight,
  )
  const [paper, setPaper] = useState({
    scale: 1,
    land: false,
    w: '210mm',
    h: '297mm',
  })
  const measureRef = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const skipEditClick = useRef(false)
  const openKey = `${folderTagId ?? ''}|${sourceId ?? ''}`
  const seededOpenKey = useRef('')
  const pendingNext = useRef(false)
  const pageCountRef = useRef(0)

  useLayoutEffect(() => {
    if (seededOpenKey.current === openKey) return
    seededOpenKey.current = openKey
    setPage(0)
  }, [openKey])

  useLayoutEffect(() => {
    const update = () => {
      const width = window.visualViewport?.width ?? window.innerWidth
      const height = window.visualViewport?.height ?? window.innerHeight
      setOrientLand(width > height)
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      window.visualViewport?.removeEventListener('resize', update)
    }
  }, [])

  useLayoutEffect(() => {
    const fit = fitRef.current
    if (!fit) return
    const update = () => {
      const style = getComputedStyle(fit)
      const padX =
        (parseFloat(style.paddingLeft) || 0) +
        (parseFloat(style.paddingRight) || 0)
      const padY =
        (parseFloat(style.paddingTop) || 0) +
        (parseFloat(style.paddingBottom) || 0)
      const availW = fit.clientWidth - padX - 4
      const availH = fit.clientHeight - padY - 4
      if (availW <= 0 || availH <= 0) return
      const mm = 96 / 25.4
      const wMm = orientLand ? 297 : 210
      const hMm = orientLand ? 210 : 297
      const next = {
        land: orientLand,
        scale: Math.min(availW / (wMm * mm), availH / (hMm * mm)),
        w: `${wMm}mm`,
        h: `${hMm}mm`,
      }
      if (!Number.isFinite(next.scale) || next.scale <= 0) return
      setPaper((cur) =>
        cur.land === next.land &&
        cur.w === next.w &&
        cur.h === next.h &&
        Math.abs(cur.scale - next.scale) < 0.002
          ? cur
          : next,
      )
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(fit)
    return () => observer.disconnect()
  }, [orientLand])

  useLayoutEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return
    const update = () => {
      const style = getComputedStyle(sheet)
      const padX =
        (parseFloat(style.paddingLeft) || 0) +
        (parseFloat(style.paddingRight) || 0)
      const padY =
        (parseFloat(style.paddingTop) || 0) +
        (parseFloat(style.paddingBottom) || 0)
      const columns = [...sheet.querySelectorAll<HTMLElement>('.kkamji-col')]
      const contentWidths = columns.map((col) => {
        const columnStyle = getComputedStyle(col)
        return (
          col.clientWidth -
          (parseFloat(columnStyle.paddingLeft) || 0) -
          (parseFloat(columnStyle.paddingRight) || 0)
        )
      })
      const width =
        contentWidths.length > 0
          ? Math.min(...contentWidths)
          : (sheet.clientWidth - padX) / (orientLand ? 4 : 3)
      const colPadBottom = columns[0]
        ? parseFloat(getComputedStyle(columns[0]).paddingBottom) || 0
        : 0
      const height = sheet.clientHeight - padY - colPadBottom
      setColumnBox((cur) =>
        Math.abs(cur.width - width) < 0.5 && Math.abs(cur.height - height) < 0.5
          ? cur
          : { width: Math.max(0, width), height: Math.max(0, height) },
      )
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(sheet)
    let cancelled = false
    void document.fonts?.ready.then(() => {
      if (cancelled) return
      setFontReady(true)
      update()
    })
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [notes.length, loading, orientLand])

  useLayoutEffect(() => {
    const root = measureRef.current
    if (!root || columnBox.height <= 0 || notes.length === 0) {
      const columnCount = orientLand ? 4 : 3
      const fallback: KkamjiPage[] = [emptyKkamjiPage(columnCount)]
      if (notes.length > 0) {
        fallback[0][0] = notes.map((_, index) => ({
          index,
          offset: 0,
          height: 0,
          tail: true,
        }))
      }
      setPages((cur) => (sameKkamjiPages(cur, fallback) ? cur : fallback))
      return
    }
    const blocks = [
      ...root.querySelectorAll<HTMLElement>('[data-kkamji-measure]'),
    ]
    if (blocks.length !== notes.length) return
    const measured = blocks.map((el) => measureKkamjiBlock(el))
    const tagGap = (11 * 1.2 * 96) / 72
    const next = packKkamjiPages(
      measured,
      columnBox.height,
      tagGap,
      orientLand ? 4 : 3,
    )
    setPages((cur) => (sameKkamjiPages(cur, next) ? cur : next))
  }, [notes, columnBox, fontReady, tagCatalog, folderTagId, sourceCatalog, sourceId, orientLand])

  useLayoutEffect(() => {
    if (!focusNoteId) return
    const noteIndex = notes.findIndex((n) => n.id === focusNoteId)
    if (noteIndex < 0) return
    const found = pages.findIndex((columns) => pageHasNote(columns, noteIndex))
    if (found < 0) return
    setPage(found)
    onFocusNoteConsumed?.()
  }, [focusNoteId, notes, pages, onFocusNoteConsumed])

  const pageColumns = pages[page] ?? emptyKkamjiPage()
  const pageIndexes = useMemo(() => {
    const indexes: number[] = []
    for (const column of pageColumns) {
      for (const slice of column) {
        if (!indexes.includes(slice.index)) indexes.push(slice.index)
      }
    }
    return indexes
  }, [pageColumns])

  useEffect(() => {
    if (!onEnsureNoteBody) return
    for (const index of pageIndexes) {
      const note = notes[index]
      if (note && note.body_complete === false) void onEnsureNoteBody(note)
    }
  }, [pageIndexes, notes, onEnsureNoteBody])

  useEffect(() => {
    if (!pendingNext.current) {
      pageCountRef.current = pages.length
      return
    }
    if (pages.length > pageCountRef.current) {
      pendingNext.current = false
      setPage(pageCountRef.current)
    }
    pageCountRef.current = pages.length
  }, [pages.length])

  useEffect(() => {
    setPage((cur) => Math.min(cur, Math.max(0, pages.length - 1)))
  }, [pages.length])

  const pageCount = Math.max(pages.length, notes.length > 0 ? 1 : 0)
  const hasPrev = page > 0
  const hasNext = page < pageCount - 1 || hasMore
  const showNav = notes.length > 0

  function goBy(delta: number) {
    setPage((cur) => {
      const next = cur + delta
      if (next < 0) return cur
      if (next >= pages.length) {
        if (hasMore && !loadingMore) {
          pendingNext.current = true
          void onLoadMore?.()
        }
        return cur
      }
      return next
    })
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, [contenteditable="true"]')
      ) {
        return
      }
      event.preventDefault()
      goBy(event.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pages.length, hasMore, loadingMore])

  return (
    <div
      className="folder-memos-view folder-memos-view--page folder-memos-view--flip"
      aria-busy={loading}
      aria-label="깜지"
      onTouchStart={(event) => {
        const t = event.changedTouches[0]
        if (!t) return
        touchStart.current = { x: t.clientX, y: t.clientY }
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current
        touchStart.current = null
        const t = event.changedTouches[0]
        if (!start || !t || pageCount < 2 && !hasMore) return
        const dx = t.clientX - start.x
        const dy = t.clientY - start.y
        if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.2) return
        skipEditClick.current = true
        goBy(dx < 0 ? 1 : -1)
      }}
      onClickCapture={(event) => {
        if (!skipEditClick.current) return
        skipEditClick.current = false
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      <div className="tag-memos-flip-dialog folder-memos-flip-dialog">
        {folderTab && titleLabel ? (
          <FolderPageTabHead
            title={titleLabel}
            onEditFolder={onEditFolder}
          />
        ) : titleLabel ? (
          <div className="tag-memos-flip-head folder-memos-page-head">
            <h2 className="tag-memos-flip-title">{titleLabel}</h2>
          </div>
        ) : null}
        <div className="tag-memos-flip-stage">
          <div
            className="tag-memos-flip-page tag-memos-flip-page--front"
            ref={fitRef}
          >
            <div
              className="kkamji-slot"
              style={{
                width: `calc(${paper.w} * ${paper.scale})`,
                height: `calc(${paper.h} * ${paper.scale})`,
              }}
            >
            <div
              className={`kkamji-scale${paper.land ? ' kkamji-scale--land' : ''}`}
              style={{
                width: paper.w,
                height: paper.h,
                transform: `scale(${paper.scale})`,
              }}
            >
            <div
              className={`kkamji-page${paper.land ? ' kkamji-page--land' : ''}`}
              style={{ width: paper.w, height: paper.h }}
            >
              <div
                ref={sheetRef}
                className={`kkamji-sheet${
                  notes.length === 0 ? ' kkamji-sheet--empty' : ''
                }${orientLand ? ' kkamji-sheet--land' : ''}`}
                style={{
                  gridTemplateColumns: `repeat(${orientLand ? 4 : 3}, minmax(0, 1fr))`,
                }}
              >
                {notes.length > 0
                  ? Array.from({ length: orientLand ? 3 : 2 }, (_, index) => (
                      <span
                        key={index}
                        className="kkamji-rule"
                        style={{
                          left: `calc(4pt + (100% - 8pt) * ${index + 1} / ${orientLand ? 4 : 3})`,
                        }}
                      />
                    ))
                  : null}
                {loading && notes.length === 0 ? (
                  <p className="tag-memos-flip-empty">불러오는 중…</p>
                ) : notes.length === 0 ? (
                  <p className="tag-memos-flip-empty">{emptyHint}</p>
                ) : (
                  pageColumns.map((slices, column) => (
                    <div className="kkamji-col" key={column}>
                      {slices.map((slice) => {
                        const item = notes[slice.index]
                        if (!item) return null
                        const memo = (
                          <KkamjiMemo
                            note={item}
                            sourceId={sourceId}
                            tagCatalog={tagCatalog}
                            sourceCatalog={sourceCatalog}
                            folderTagId={folderTagId}
                            loading={loading}
                            onEdit={onEdit}
                            onTagFilter={onTagFilter}
                            onSourceFilter={onSourceFilter}
                          />
                        )
                        if (slice.height <= 0) {
                          return (
                            <div key={item.id}>
                              {memo}
                              <div className="kkamji-memo-gap" />
                            </div>
                          )
                        }
                        const bleed = slice.offset > 0 ? 2 : 0
                        const top = Math.max(0, slice.offset - bleed)
                        return (
                          <div key={`${item.id}-${Math.round(slice.offset)}`}>
                            <div
                              className={`kkamji-memo-window${
                                slice.offset > 0 ? ' kkamji-memo-window--cont' : ''
                              }${slice.tail ? ' kkamji-memo-window--tail' : ''}`}
                              style={{ height: slice.height + (slice.offset - top) }}
                            >
                              <div style={{ marginTop: top ? -top : 0 }}>
                                {memo}
                              </div>
                            </div>
                            {slice.gapAfter ? <div className="kkamji-memo-gap" /> : null}
                          </div>
                        )
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
            </div>
            </div>
          </div>
        </div>
        <div
          ref={measureRef}
          className="kkamji-measure"
          style={{ width: columnBox.width > 0 ? columnBox.width : undefined }}
          aria-hidden
        >
          {notes.map((item) => (
            <KkamjiMemo
              key={item.id}
              note={item}
              sourceId={sourceId}
              tagCatalog={tagCatalog}
              sourceCatalog={sourceCatalog}
              folderTagId={folderTagId}
              measure
            />
          ))}
        </div>
        {showNav ? (
          <div
            className="tag-memos-flip-nav kkamji-flip-nav"
            style={{
              width: `min(100%, calc(${paper.w} * ${paper.scale}))`,
            }}
          >
            <button
              type="button"
              className="tag-memos-flip-nav-btn"
              disabled={!hasPrev || loading}
              onClick={() => goBy(-1)}
            >
              이전
            </button>
            <span className="tag-memos-flip-count" aria-live="polite">
              {loading && notes.length === 0
                ? '0 / 0'
                : `${page + 1} / ${pageCount}`}
            </span>
            <button
              type="button"
              className="tag-memos-flip-nav-btn"
              disabled={!hasNext || loading || loadingMore}
              onClick={() => goBy(1)}
            >
              {loadingMore && page >= pageCount - 1 ? '불러오는 중…' : '다음'}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
