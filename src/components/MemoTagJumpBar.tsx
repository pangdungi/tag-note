import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  resolveNoteTagChips,
  type NoteWithTags,
  type TagRow,
} from '../lib/notesApi'
import { formatHashtagLabel } from '../lib/tagUtils'

export type JumpTagChip = { id: string; name: string }

export function collectContextJumpTags(
  notes: NoteWithTags[],
  tagCatalog: Map<string, TagRow>,
  hideTagIds?: string[],
): JumpTagChip[] {
  const hidden = new Set(hideTagIds?.filter(Boolean) ?? [])
  const seen = new Map<string, JumpTagChip>()
  for (const note of notes) {
    for (const tg of resolveNoteTagChips(note, tagCatalog)) {
      if (hidden.has(tg.id) || seen.has(tg.id)) continue
      seen.set(tg.id, { id: tg.id, name: tg.name })
    }
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

export function jumpTagsAttr(tagIds: string[]): string | undefined {
  const ids = [...new Set(tagIds.filter(Boolean))]
  return ids.length > 0 ? ids.join(' ') : undefined
}

export function scrollToMemoTag(
  root: ParentNode | null,
  tagId: string,
  cycleFrom?: Element | null,
): HTMLElement | null {
  if (!root) return null
  const nodes = [
    ...root.querySelectorAll<HTMLElement>(
      `[data-jump-tags~="${CSS.escape(tagId)}"]`,
    ),
  ]
  if (nodes.length === 0) return null
  let idx = 0
  if (cycleFrom) {
    const cur = nodes.indexOf(cycleFrom as HTMLElement)
    if (cur >= 0) idx = (cur + 1) % nodes.length
  }
  const target = nodes[idx]
  target.classList.remove('memo-tag-jump-flash')
  void target.offsetWidth
  target.classList.add('memo-tag-jump-flash')
  window.setTimeout(() => {
    target.classList.remove('memo-tag-jump-flash')
  }, 900)
  target.scrollIntoView({ behavior: 'auto', block: 'start' })
  return target
}

export function firstNoteIndexWithTag(
  notes: NoteWithTags[],
  tagCatalog: Map<string, TagRow>,
  tagId: string,
  currentIndex: number,
): number {
  const matches: number[] = []
  notes.forEach((note, index) => {
    if (resolveNoteTagChips(note, tagCatalog).some((tg) => tg.id === tagId)) {
      matches.push(index)
    }
  })
  if (matches.length === 0) return currentIndex
  const pos = matches.indexOf(currentIndex)
  if (pos >= 0) return matches[(pos + 1) % matches.length] ?? matches[0]
  return matches[0] ?? currentIndex
}

export function MemoTagJumpBar({
  tags,
  activeTagIds,
  ariaLabel = '이 목록에 쓰인 태그',
  onJump,
}: {
  tags: JumpTagChip[]
  activeTagIds?: ReadonlySet<string>
  ariaLabel?: string
  onJump: (tagId: string) => void
}) {
  if (tags.length === 0) return null
  return (
    <nav className="memo-tag-jump-bar" aria-label={ariaLabel}>
      <ul className="memo-tag-jump-list">
        {tags.map((tg) => {
          const label = formatHashtagLabel(tg.name)
          if (!label) return null
          const active = Boolean(activeTagIds?.has(tg.id))
          return (
            <li key={tg.id}>
              <button
                type="button"
                className={`memo-tag-jump-chip${
                  active ? ' memo-tag-jump-chip--active' : ''
                }`}
                aria-current={active ? 'true' : undefined}
                onClick={() => onJump(tg.id)}
              >
                {label}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

function collectMemoUnits(root: ParentNode): HTMLElement[] {
  const list = root.querySelector('.note-board-list')
  if (!list) return []
  const units: HTMLElement[] = []
  for (const child of list.children) {
    if (!(child instanceof HTMLElement)) continue
    const rows = [
      ...child.querySelectorAll<HTMLElement>('tr.note-board-sheet-body-row'),
    ]
    if (rows.length > 0) units.push(...rows)
    else units.push(child)
  }
  return units
}

function unitSpan(el: HTMLElement, next?: HTMLElement) {
  const top = el.getBoundingClientRect().top
  if (next) return Math.max(0, next.getBoundingClientRect().top - top)
  return Math.max(0, el.getBoundingClientRect().height)
}

/** 메모 하나가 남은 칸에 다 안 들어가면 그 메모 전체를 다음 장으로 넘긴다. */
function packMemoUnits(heights: number[], limit: number): number[][] {
  if (heights.length === 0) return [[]]
  if (limit <= 0) return [heights.map((_, index) => index)]
  const pages: number[][] = []
  let cur: number[] = []
  let used = 0
  heights.forEach((height, index) => {
    const span = Math.max(height, 1)
    if (cur.length > 0 && used + span > limit - 4) {
      pages.push(cur)
      cur = []
      used = 0
    }
    cur.push(index)
    used += span
  })
  if (cur.length > 0) pages.push(cur)
  return pages.length > 0 ? pages : [[]]
}

function samePacked(a: number[][], b: number[][]) {
  return (
    a.length === b.length &&
    a.every(
      (page, index) => page.join() === b[index]?.join(),
    )
  )
}

export function FolderScrollWithTagJump({
  notes,
  tagCatalog,
  hideTagIds,
  resetKey,
  header,
  binderEdge = false,
  children,
}: {
  notes: NoteWithTags[]
  tagCatalog: Map<string, TagRow>
  hideTagIds?: string[]
  resetKey?: string
  header?: ReactNode
  binderEdge?: boolean
  children: ReactNode
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const fitRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const lastTargetRef = useRef<HTMLElement | null>(null)
  const [activeTagId, setActiveTagId] = useState<string | null>(null)
  const [pageMode, setPageMode] = useState(false)
  const [page, setPage] = useState(0)
  const [packed, setPacked] = useState<number[][]>([[]])
  const [paperScale, setPaperScale] = useState(1)
  const jumpTags = useMemo(
    () => collectContextJumpTags(notes, tagCatalog, hideTagIds),
    [notes, tagCatalog, hideTagIds],
  )
  const measureKey = notes.map((note) => `${note.id}:${note.body?.length ?? 0}`).join('|')

  useEffect(() => {
    lastTargetRef.current = null
    setActiveTagId(null)
    setPage(0)
    setPageMode(false)
  }, [resetKey])
  const activeTagIds = useMemo(
    () => (activeTagId ? new Set([activeTagId]) : undefined),
    [activeTagId],
  )
  const pageCount = Math.max(packed.length, 1)

  useLayoutEffect(() => {
    if (!pageMode) return
    const fit = fitRef.current
    if (!fit) return
    const update = () => {
      const availW = fit.clientWidth - 8
      const availH = fit.clientHeight - 12
      if (availW <= 0 || availH <= 0) return
      const mm = 96 / 25.4
      const scale = Math.min(availW / (210 * mm), availH / (297 * mm))
      if (!Number.isFinite(scale) || scale <= 0) return
      setPaperScale((cur) => (Math.abs(cur - scale) < 0.002 ? cur : scale))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(fit)
    return () => observer.disconnect()
  }, [pageMode])

  useLayoutEffect(() => {
    if (!pageMode) return
    const measure = measureRef.current
    const body = bodyRef.current
    if (!measure || !body) return
    const update = () => {
      const units = collectMemoUnits(measure)
      const heights = units.map((el, index) => unitSpan(el, units[index + 1]))
      const next = packMemoUnits(heights, body.clientHeight)
      setPacked((cur) => (samePacked(cur, next) ? cur : next))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(measure)
    return () => observer.disconnect()
  }, [pageMode, measureKey])

  useLayoutEffect(() => {
    setPage((cur) => Math.min(cur, Math.max(0, packed.length - 1)))
  }, [packed])

  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!pageMode || !body) return
    const units = collectMemoUnits(body)
    const show = new Set(packed[page] ?? [])
    units.forEach((el, index) => {
      const on = show.has(index)
      el.style.display = on ? '' : 'none'
    })
    let pageStart = true
    body.querySelectorAll<HTMLElement>('.note-board-list > li').forEach((li) => {
      const rows = [
        ...li.querySelectorAll<HTMLElement>('tr.note-board-sheet-body-row'),
      ]
      if (rows.length === 0) {
        const index = units.indexOf(li)
        const on = index >= 0 && show.has(index)
        li.style.display = on ? '' : 'none'
        if (on) pageStart = false
        return
      }
      const any = rows.some((row) => row.style.display !== 'none')
      li.style.display = any ? '' : 'none'
      rows.forEach((row) => {
        const on = row.style.display !== 'none'
        row.classList.toggle('scroll-page-row-start', on && pageStart)
        if (on) pageStart = false
      })
    })
    body.style.overflowY =
      body.scrollHeight > body.clientHeight + 1 ? 'auto' : 'hidden'
  }, [pageMode, page, packed, measureKey])

  const jumpToTag = (tagId: string) => {
    setActiveTagId(tagId)
    if (!pageMode || !bodyRef.current) {
      lastTargetRef.current = scrollToMemoTag(
        scrollRef.current,
        tagId,
        lastTargetRef.current,
      )
      return
    }
    const root = bodyRef.current
    const nodes = [
      ...root.querySelectorAll<HTMLElement>(
        `[data-jump-tags~="${CSS.escape(tagId)}"]`,
      ),
    ]
    if (nodes.length === 0) return
    let idx = 0
    if (lastTargetRef.current) {
      const cur = nodes.indexOf(lastTargetRef.current)
      if (cur >= 0) idx = (cur + 1) % nodes.length
    }
    const target = nodes[idx]
    lastTargetRef.current = target
    const li = target.closest('li')
    const units = collectMemoUnits(root)
    const row = li?.querySelector<HTMLElement>('tr.note-board-sheet-body-row')
    const unit =
      row && units.includes(row) ? row : li && units.includes(li) ? li : null
    const index = unit ? units.indexOf(unit) : -1
    const nextPage = packed.findIndex((group) => group.includes(index))
    if (nextPage >= 0) setPage(nextPage)
  }

  return (
    <div
      className={`folder-memos-view folder-memos-view--scroll${
        pageMode ? ' folder-memos-view--scroll-page' : ''
      }${binderEdge ? ' folder-memos-view--binder' : ''}`}
    >
      {header}
      <div className="scroll-view-tools">
        <MemoTagJumpBar
          tags={jumpTags}
          activeTagIds={activeTagIds}
          onJump={jumpToTag}
        />
      </div>
      {pageMode ? (
        <div className="scroll-page-stage">
          <div className="scroll-page-fit" ref={fitRef}>
            <div
              className="scroll-page-slot"
              style={{
                width: `calc(210mm * ${paperScale})`,
                height: `calc(297mm * ${paperScale})`,
              }}
            >
              <div
                className="scroll-page-scale"
                style={{ transform: `scale(${paperScale})` }}
              >
                <div className="scroll-a4">
                  <div className="scroll-a4-body" ref={bodyRef}>
                    {children}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="folder-memos-scroll folder-memos-scroll--sheet"
        >
          {children}
        </div>
      )}
      {pageMode ? (
        <div
          className="tag-memos-flip-nav scroll-page-nav"
          style={{
            width: `min(calc(100% - 2.5rem), calc(210mm * ${paperScale}))`,
          }}
        >
          <button
            type="button"
            className="tag-memos-flip-nav-btn"
            disabled={page <= 0}
            onClick={() => setPage((cur) => Math.max(0, cur - 1))}
          >
            이전
          </button>
          <span className="tag-memos-flip-count">
            {page + 1} / {pageCount}
          </span>
          <button
            type="button"
            className="tag-memos-flip-nav-btn"
            disabled={page >= pageCount - 1}
            onClick={() =>
              setPage((cur) => Math.min(pageCount - 1, cur + 1))
            }
          >
            다음
          </button>
        </div>
      ) : null}
      {pageMode ? (
        <div ref={measureRef} className="scroll-a4-measure" aria-hidden inert>
          {children}
        </div>
      ) : null}
    </div>
  )
}
