import arrowrightIcon from '../assets/memo-emojis/arrowright.svg'
import bookiconIcon from '../assets/memo-emojis/bookicon.png'
import checkIcon from '../assets/memo-emojis/check.svg'
import faceIcon from '../assets/memo-emojis/face.svg'
import musicIcon from '../assets/memo-emojis/music.svg'
import noIcon from '../assets/memo-emojis/no.svg'
import okIcon from '../assets/memo-emojis/ok.svg'
import startIcon from '../assets/memo-emojis/start.svg'
import thinkingIcon from '../assets/memo-emojis/thinking.svg'
import uncheckIcon from '../assets/memo-emojis/uncheck.svg'

export type MemoQuickEmoji = {
  id: string
  label: string
  iconSrc: string
  /** 예전에 유니코드로 저장된 메모 — 읽기 전용 표시용 */
  legacyUnicode?: string
}

export const MEMO_QUICK_EMOJIS: MemoQuickEmoji[] = [
  { id: 'start', label: '별', iconSrc: startIcon, legacyUnicode: '💡' },
  { id: 'arrowright', label: '가리키기', iconSrc: arrowrightIcon, legacyUnicode: '👉🏻' },
  { id: 'music', label: '음악', iconSrc: musicIcon, legacyUnicode: '🎧' },
  { id: 'uncheck', label: '빈 칸', iconSrc: uncheckIcon, legacyUnicode: '◽️' },
  { id: 'check', label: '체크', iconSrc: checkIcon, legacyUnicode: '✔️' },
  { id: 'ok', label: '동그라미', iconSrc: okIcon, legacyUnicode: '⭕️' },
  { id: 'no', label: '거절', iconSrc: noIcon, legacyUnicode: '❌' },
  { id: 'thinking', label: '생각', iconSrc: thinkingIcon, legacyUnicode: '💭' },
  { id: 'face', label: '얼굴', iconSrc: faceIcon },
  { id: 'bookicon', label: '책', iconSrc: bookiconIcon },
]

export const MEMO_CIRCLED_NUMBERS = [
  { char: '①', label: '1' },
  { char: '②', label: '2' },
  { char: '③', label: '3' },
  { char: '④', label: '4' },
  { char: '⑤', label: '5' },
  { char: '⑥', label: '6' },
  { char: '⑦', label: '7' },
  { char: '⑧', label: '8' },
  { char: '⑨', label: '9' },
] as const

const MEMO_EMOJI_LEGACY_IDS: Record<string, string> = {
  lightbulb: 'start',
  pencil: 'thinking',
  book: 'face',
}

const MEMO_EMOJI_BY_ID = new Map(MEMO_QUICK_EMOJIS.map((e) => [e.id, e]))

const MEMO_EMOJI_TOKEN_IDS = [
  ...MEMO_QUICK_EMOJIS.map((e) => e.id),
  ...Object.keys(MEMO_EMOJI_LEGACY_IDS),
].join('|')

export const MEMO_EMOJI_TOKEN_RE = new RegExp(
  `:m\\/(${MEMO_EMOJI_TOKEN_IDS}):`,
  'g',
)

/** 형광펜 — :m/hi:내용:/m/hi: */
export const MEMO_HIGHLIGHT_OPEN = ':m/hi:'
export const MEMO_HIGHLIGHT_CLOSE = ':/m/hi:'
const MEMO_HIGHLIGHT_PARSE_MAX_DEPTH = 24

export function memoEmojiToken(id: string): string {
  return `:m/${id}:`
}

export function memoEmojiById(id: string): MemoQuickEmoji | undefined {
  const resolved = MEMO_EMOJI_LEGACY_IDS[id] ?? id
  return MEMO_EMOJI_BY_ID.get(resolved)
}

/** DB에 남은 레거시 enter 토큰·빈 형광펜만 제거 */
export function normalizeMemoBodyStorage(body: string): string {
  return body
    .replace(/:m\/enter:/g, '')
    .replace(/\u200B/g, '')
    .replaceAll(`${MEMO_HIGHLIGHT_OPEN}${MEMO_HIGHLIGHT_CLOSE}`, '')
}

export type MemoBodySegment =
  | { type: 'text'; value: string }
  | { type: 'emoji'; id: string; emoji: MemoQuickEmoji }
  | { type: 'highlight'; children: MemoBodySegment[] }

function stripOrphanHighlightTokens(text: string): string {
  return text
    .split(MEMO_HIGHLIGHT_OPEN)
    .join('')
    .split(MEMO_HIGHLIGHT_CLOSE)
    .join('')
}

function findMatchingHighlightClose(text: string, afterOpen: number): number {
  let depth = 1
  let i = afterOpen
  while (i < text.length && depth > 0) {
    const nextOpen = text.indexOf(MEMO_HIGHLIGHT_OPEN, i)
    const nextClose = text.indexOf(MEMO_HIGHLIGHT_CLOSE, i)
    if (nextClose === -1) return -1
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1
      i = nextOpen + MEMO_HIGHLIGHT_OPEN.length
      continue
    }
    depth -= 1
    if (depth === 0) return nextClose
    i = nextClose + MEMO_HIGHLIGHT_CLOSE.length
  }
  return -1
}

function parseMemoBodyEmojiOnly(text: string): MemoBodySegment[] {
  text = stripOrphanHighlightTokens(text)
  if (!text) return []

  type Mark = { index: number; length: number; id: string }
  const marks: Mark[] = []

  MEMO_EMOJI_TOKEN_RE.lastIndex = 0
  let tokenMatch: RegExpExecArray | null
  while ((tokenMatch = MEMO_EMOJI_TOKEN_RE.exec(text)) !== null) {
    marks.push({
      index: tokenMatch.index,
      length: tokenMatch[0].length,
      id: tokenMatch[1],
    })
  }

  for (const emoji of MEMO_QUICK_EMOJIS) {
    if (!emoji.legacyUnicode) continue
    let from = 0
    while (from < text.length) {
      const idx = text.indexOf(emoji.legacyUnicode, from)
      if (idx === -1) break
      marks.push({ index: idx, length: emoji.legacyUnicode.length, id: emoji.id })
      from = idx + emoji.legacyUnicode.length
    }
  }

  marks.sort((a, b) => a.index - b.index || b.length - a.length)

  const picked: Mark[] = []
  let cursor = 0
  for (const mark of marks) {
    if (mark.index < cursor) continue
    picked.push(mark)
    cursor = mark.index + mark.length
  }

  const segments: MemoBodySegment[] = []
  let pos = 0
  for (const mark of picked) {
    if (mark.index > pos) {
      segments.push({ type: 'text', value: text.slice(pos, mark.index) })
    }
    const emoji = memoEmojiById(mark.id)
    if (emoji) {
      segments.push({ type: 'emoji', id: emoji.id, emoji })
    } else {
      segments.push({
        type: 'text',
        value: text.slice(mark.index, mark.index + mark.length),
      })
    }
    pos = mark.index + mark.length
  }
  if (pos < text.length) {
    segments.push({ type: 'text', value: text.slice(pos) })
  }
  return segments
}

function parseMemoBodySegments(text: string, depth = 0): MemoBodySegment[] {
  if (!text) return []
  if (depth > MEMO_HIGHLIGHT_PARSE_MAX_DEPTH) {
    return parseMemoBodyEmojiOnly(text)
  }

  const segments: MemoBodySegment[] = []
  let pos = 0

  while (pos < text.length) {
    const openIdx = text.indexOf(MEMO_HIGHLIGHT_OPEN, pos)
    if (openIdx === -1) {
      segments.push(...parseMemoBodyEmojiOnly(text.slice(pos)))
      break
    }

    if (openIdx > pos) {
      segments.push(...parseMemoBodyEmojiOnly(text.slice(pos, openIdx)))
    }

    const afterOpen = openIdx + MEMO_HIGHLIGHT_OPEN.length
    const closeIdx = findMatchingHighlightClose(text, afterOpen)
    if (closeIdx === -1) {
      segments.push({
        type: 'highlight',
        children: parseMemoBodySegments(text.slice(afterOpen), depth + 1),
      })
      break
    }

    const inner = text.slice(afterOpen, closeIdx)
    segments.push({
      type: 'highlight',
      children: parseMemoBodySegments(inner, depth + 1),
    })
    pos = closeIdx + MEMO_HIGHLIGHT_CLOSE.length
  }

  return segments
}

/** 메모 본문 파싱 — 텍스트·퀵 이모티콘·형광펜 */
export function parseMemoBody(body: string): MemoBodySegment[] {
  const normalized = normalizeMemoBodyStorage(body)
  if (!normalized) return []
  return parseMemoBodySegments(normalized)
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function segmentsToEditorHtml(segments: MemoBodySegment[]): string {
  return segments
    .map((seg) => {
      if (seg.type === 'text') {
        return escapeHtml(seg.value).replace(/\n/g, '<br>')
      }
      if (seg.type === 'highlight') {
        return `<mark class="memo-body-highlight" data-memo-highlight="1">${segmentsToEditorHtml(
          seg.children,
        )}</mark>`
      }
      const { emoji } = seg
      return `<img class="memo-body-inline-icon" data-memo-emoji="${emoji.id}" src="${emoji.iconSrc}" alt="${emoji.label}" draggable="false" contenteditable="false" />`
    })
    .join('')
}

/** 저장 문자열 → 에디터 HTML (열 때 1회) */
export function memoBodyToEditorHtml(body: string): string {
  return segmentsToEditorHtml(parseMemoBody(body))
}

function serializeEditorInlineNodes(nodes: NodeListOf<ChildNode> | ChildNode[]): string {
  let out = ''

  function walk(n: Node): void {
    if (n.nodeType === Node.TEXT_NODE) {
      out += n.textContent ?? ''
      return
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return
    const el = n as HTMLElement

    if (el.tagName === 'BR') {
      out += '\n'
      return
    }
    if (el.tagName === 'IMG' && el.dataset.memoEmoji) {
      out += memoEmojiToken(el.dataset.memoEmoji)
      return
    }
    if (
      el.tagName === 'MARK' &&
      el.classList.contains('memo-body-highlight')
    ) {
      out += MEMO_HIGHLIGHT_OPEN
      for (const child of el.childNodes) walk(child)
      out += MEMO_HIGHLIGHT_CLOSE
      return
    }

    for (const child of el.childNodes) walk(child)
  }

  for (const node of nodes) walk(node)
  return out
}

function cloneForPlainTextRead(root: HTMLElement): HTMLElement {
  const clone = root.cloneNode(true) as HTMLElement
  for (const photo of clone.querySelectorAll('[data-memo-photo], [data-memo-photo-host]')) {
    photo.remove()
  }
  for (const img of clone.querySelectorAll('img[data-memo-emoji]')) {
    const id = (img as HTMLImageElement).dataset.memoEmoji
    if (id) {
      img.replaceWith(document.createTextNode(memoEmojiToken(id)))
    }
  }
  for (const mark of [
    ...clone.querySelectorAll('mark.memo-body-highlight'),
  ]) {
    const serialized =
      MEMO_HIGHLIGHT_OPEN +
      serializeEditorInlineNodes(mark.childNodes) +
      MEMO_HIGHLIGHT_CLOSE
    mark.replaceWith(document.createTextNode(serialized))
  }
  return clone
}

function isEmptyEditorBlock(el: HTMLElement): boolean {
  if (el.tagName !== 'DIV' && el.tagName !== 'P') return false
  if (el.querySelector('img[data-memo-emoji], mark.memo-body-highlight')) {
    return false
  }
  const stripped = (el.textContent ?? '').replace(/\u200B/g, '').trim()
  return stripped.length === 0
}

/** contenteditable → 저장 문자열 (빈 줄·줄바꿈 유지) */
export function memoBodyFromEditor(root: HTMLElement): string {
  const prepared = cloneForPlainTextRead(root)
  let out = ''

  for (const child of prepared.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      out += child.textContent ?? ''
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue
    const el = child as HTMLElement

    if (el.tagName === 'BR') {
      out += '\n'
      continue
    }

    if (el.tagName === 'DIV' || el.tagName === 'P') {
      if (out.length > 0 && !out.endsWith('\n')) {
        out += '\n'
      }
      if (isEmptyEditorBlock(el)) {
        out += '\n'
      } else {
        out += serializeEditorInlineNodes(el.childNodes)
      }
      continue
    }

    out += serializeEditorInlineNodes([el])
  }

  return out
}

export function serializeMemoEditor(root: HTMLElement): string {
  return normalizeMemoBodyStorage(memoBodyFromEditor(root))
}

export function readMemoEditorBody(root: HTMLElement | null): string {
  if (!root) return ''
  return serializeMemoEditor(root)
}

export function isRangeInsideMemoEditor(root: HTMLElement, range: Range): boolean {
  return root.contains(range.startContainer) && root.contains(range.endContainer)
}

function createMemoEmojiImg(emoji: MemoQuickEmoji): HTMLImageElement {
  const img = document.createElement('img')
  img.src = emoji.iconSrc
  img.dataset.memoEmoji = emoji.id
  img.className = 'memo-body-inline-icon'
  img.draggable = false
  img.contentEditable = 'false'
  img.alt = emoji.label
  return img
}

function restoreEditorRange(root: HTMLElement, sel: Selection): Range {
  if (sel.rangeCount > 0 && isRangeInsideMemoEditor(root, sel.getRangeAt(0))) {
    return sel.getRangeAt(0)
  }
  const range = document.createRange()
  range.selectNodeContents(root)
  range.collapse(false)
  sel.removeAllRanges()
  sel.addRange(range)
  return range
}

export function insertMemoPlainTextInEditor(
  root: HTMLElement,
  text: string,
): boolean {
  if (!text) return false
  root.focus()
  const sel = window.getSelection()
  if (!sel) return false
  const range = restoreEditorRange(root, sel)
  if (!isRangeInsideMemoEditor(root, range)) return false
  sel.removeAllRanges()
  sel.addRange(range)
  const before = root.innerHTML
  if (typeof document.execCommand === 'function') {
    document.execCommand('insertText', false, text)
    if (root.innerHTML !== before) return true
  }
  range.deleteContents()
  range.insertNode(document.createTextNode(text))
  range.collapse(false)
  sel.removeAllRanges()
  sel.addRange(range)
  return true
}

function placeCaretAfterNode(sel: Selection, node: Node) {
  let tail = node.nextSibling
  if (!tail || tail.nodeType !== Node.TEXT_NODE) {
    tail = document.createTextNode('')
    node.parentNode?.insertBefore(tail, node.nextSibling)
  }
  const caret = document.createRange()
  caret.setStart(tail, 0)
  caret.collapse(true)
  sel.removeAllRanges()
  sel.addRange(caret)
}

function isIgnorableEditorText(node: Node): boolean {
  if (node.nodeType !== Node.TEXT_NODE) return false
  return !(node.textContent ?? '').replace(/\u200B/g, '')
}

function isMemoEmojiImg(node: Node | null): node is HTMLImageElement {
  return node instanceof HTMLImageElement && Boolean(node.dataset.memoEmoji)
}

function previousMeaningfulSibling(node: Node | null): Node | null {
  let prev = node
  while (prev && isIgnorableEditorText(prev)) {
    prev = prev.previousSibling
  }
  return prev
}

/** 커서가 퀵 이모티콘 바로 뒤에 있을 때만 그 이미지를 찾는다 */
function memoEmojiImmediatelyBeforeCaret(
  root: HTMLElement,
  range: Range,
): HTMLImageElement | null {
  if (!range.collapsed) return null

  const node = range.startContainer
  const offset = range.startOffset

  if (node.nodeType === Node.TEXT_NODE) {
    const before = (node.textContent ?? '').slice(0, offset).replace(/\u200B/g, '')
    if (before.length > 0) return null
    const prev = previousMeaningfulSibling(node.previousSibling)
    return isMemoEmojiImg(prev) ? prev : null
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return null
  const el = node as HTMLElement
  if (!root.contains(el)) return null

  if (offset > 0) {
    const prev = previousMeaningfulSibling(el.childNodes[offset - 1] ?? null)
    return isMemoEmojiImg(prev) ? prev : null
  }

  if (el === root) return null
  const prev = previousMeaningfulSibling(el.previousSibling)
  return isMemoEmojiImg(prev) ? prev : null
}

/** 백스페이스가 브라우저에서 img를 못 지울 때 — 바로 앞 퀵 이모티콘만 제거 */
export function deleteMemoEmojiBeforeCaret(root: HTMLElement): boolean {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return false
  const range = sel.getRangeAt(0)
  if (!isRangeInsideMemoEditor(root, range)) return false

  const img = memoEmojiImmediatelyBeforeCaret(root, range)
  if (!img || !root.contains(img)) return false

  const parent = img.parentNode
  if (!parent) return false

  const index = Array.prototype.indexOf.call(parent.childNodes, img)
  img.remove()

  const caret = document.createRange()
  const at = Math.max(0, Math.min(index, parent.childNodes.length))
  caret.setStart(parent, at)
  caret.collapse(true)
  sel.removeAllRanges()
  sel.addRange(caret)
  return true
}

export function insertMemoEmojiInEditor(root: HTMLElement, id: string): boolean {
  const emoji = memoEmojiById(id)
  if (!emoji) return false

  root.focus()
  const sel = window.getSelection()
  if (!sel) return false

  const range = restoreEditorRange(root, sel)
  range.collapse(false)
  range.deleteContents()
  const img = createMemoEmojiImg(emoji)
  range.insertNode(img)
  placeCaretAfterNode(sel, img)
  return true
}

/** 붙여넣기 — 브라우저 insertText 우선 (줄바꿈 그대로) */
export function insertPlainTextInMemoEditor(
  root: HTMLElement,
  range: Range,
  rawText: string,
): void {
  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  root.focus()

  const sel = window.getSelection()
  if (sel) {
    sel.removeAllRanges()
    sel.addRange(range)
  }

  if (!text) return

  if (typeof document.queryCommandSupported === 'function' && document.queryCommandSupported('insertText')) {
    document.execCommand('insertText', false, text)
    return
  }

  range.deleteContents()
  const frag = document.createDocumentFragment()
  const parts = text.split('\n')
  let last: Node | null = null
  for (let i = 0; i < parts.length; i++) {
    if (i > 0) {
      last = document.createElement('br')
      frag.appendChild(last)
    }
    if (parts[i]) {
      last = document.createTextNode(parts[i])
      frag.appendChild(last)
    }
  }
  range.insertNode(frag)
  if (last) {
    const caret = document.createRange()
    if (last.nodeType === Node.TEXT_NODE) {
      caret.setStart(last, (last as Text).length)
    } else {
      caret.setStartAfter(last)
    }
    caret.collapse(true)
    sel?.removeAllRanges()
    sel?.addRange(caret)
  }
}

function findHighlightMark(root: HTMLElement, node: Node): HTMLElement | null {
  let el: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement
  while (el && el !== root) {
    if (
      el.tagName === 'MARK' &&
      el.classList.contains('memo-body-highlight')
    ) {
      return el
    }
    el = el.parentElement
  }
  return null
}

function createHighlightMark(): HTMLElement {
  const mark = document.createElement('mark')
  mark.className = 'memo-body-highlight'
  mark.dataset.memoHighlight = '1'
  return mark
}

function removeEmptyHighlights(root: HTMLElement): void {
  for (const mark of [...root.querySelectorAll('mark.memo-body-highlight')]) {
    const hasEmoji = mark.querySelector('img[data-memo-emoji]')
    const text = (mark.textContent ?? '').replace(/\u200B/g, '')
    if (!hasEmoji && text.length === 0) mark.remove()
  }
}

function textOverlapsRange(text: Text, range: Range): boolean {
  if (!text.data || !range.intersectsNode(text)) return false
  const from = text === range.startContainer ? range.startOffset : 0
  const to = text === range.endContainer ? range.endOffset : text.data.length
  return from < to
}

function splitTextBoundaries(range: Range): void {
  const { startContainer, startOffset, endContainer, endOffset } = range

  if (endContainer.nodeType === Node.TEXT_NODE) {
    const text = endContainer as Text
    if (endOffset > 0 && endOffset < text.length) {
      text.splitText(endOffset)
    }
  }

  if (startContainer.nodeType === Node.TEXT_NODE) {
    const text = startContainer as Text
    if (startOffset > 0 && startOffset < text.length) {
      const after = text.splitText(startOffset)
      if (endContainer === startContainer) {
        range.setStart(after, 0)
        range.setEnd(after, Math.max(0, endOffset - startOffset))
      } else {
        range.setStart(after, 0)
      }
    }
  }
}

function textNodesInRange(root: HTMLElement, range: Range): Text[] {
  const out: Text[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    if (!textOverlapsRange(text, range)) continue
    out.push(text)
  }
  return out
}

function wrapTextInHighlight(root: HTMLElement, text: Text): void {
  if (findHighlightMark(root, text)) return
  const parent = text.parentNode
  if (!parent) return
  const mark = createHighlightMark()
  parent.insertBefore(mark, text)
  mark.appendChild(text)
}

function unwrapTextHighlight(root: HTMLElement, text: Text): void {
  const mark = findHighlightMark(root, text)
  if (!mark) return
  const parent = mark.parentNode
  if (!parent) return
  parent.insertBefore(text, mark)
  if (!mark.hasChildNodes()) mark.remove()
}

function mergeAdjacentHighlights(root: HTMLElement): void {
  for (const mark of [
    ...root.querySelectorAll('mark.memo-body-highlight'),
  ] as HTMLElement[]) {
    if (!mark.parentNode) continue
    let next = mark.nextSibling
    while (
      next &&
      next.nodeType === Node.TEXT_NODE &&
      !(next.textContent ?? '').replace(/\u200B/g, '')
    ) {
      const empty = next
      next = next.nextSibling
      empty.remove()
    }
    if (
      next instanceof HTMLElement &&
      next.tagName === 'MARK' &&
      next.classList.contains('memo-body-highlight')
    ) {
      while (next.firstChild) mark.appendChild(next.firstChild)
      next.remove()
    }
  }
}

function placeCaretInText(text: Text, offset: number): void {
  const caret = document.createRange()
  caret.setStart(text, Math.max(0, Math.min(offset, text.length)))
  caret.collapse(true)
  const sel = window.getSelection()
  sel?.removeAllRanges()
  sel?.addRange(caret)
}

function placeCaretOutsideMark(mark: HTMLElement, after: boolean): void {
  const parent = mark.parentNode
  if (!parent) return
  const sibling = after ? mark.nextSibling : mark.previousSibling
  if (sibling && sibling.nodeType === Node.TEXT_NODE) {
    const text = sibling as Text
    placeCaretInText(text, after ? text.length : 0)
    return
  }
  const text = document.createTextNode('\u200B')
  if (after) {
    parent.insertBefore(text, mark.nextSibling)
    placeCaretInText(text, text.length)
  } else {
    parent.insertBefore(text, mark)
    placeCaretInText(text, 0)
  }
}

function isCollapsedAtMarkEdge(
  mark: HTMLElement,
  range: Range,
  edge: 'start' | 'end',
): boolean {
  const probe = document.createRange()
  probe.selectNodeContents(mark)
  probe.collapse(edge === 'start')
  return range.compareBoundaryPoints(Range.START_TO_START, probe) === 0
}

/** 커서만 있을 때 형광펜을 끊고, 다음 글자는 칠하지 않는다 */
function exitHighlightAtCaret(root: HTMLElement, range: Range): boolean {
  const mark = findHighlightMark(root, range.startContainer)
  if (!mark || !mark.parentNode) return false

  if (isCollapsedAtMarkEdge(mark, range, 'end')) {
    placeCaretOutsideMark(mark, true)
    return true
  }
  if (isCollapsedAtMarkEdge(mark, range, 'start')) {
    placeCaretOutsideMark(mark, false)
    return true
  }

  const tailRange = document.createRange()
  tailRange.setStart(range.startContainer, range.startOffset)
  tailRange.setEnd(mark, mark.childNodes.length)
  const tail = tailRange.extractContents()
  if (tail.hasChildNodes()) {
    const afterMark = createHighlightMark()
    afterMark.appendChild(tail)
    mark.parentNode.insertBefore(afterMark, mark.nextSibling)
  }

  placeCaretOutsideMark(mark, true)
  removeEmptyHighlights(root)
  return true
}

export function isMemoHighlightActiveInEditor(root: HTMLElement): boolean {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return false
  const range = sel.getRangeAt(0)
  if (!isRangeInsideMemoEditor(root, range)) return false
  return findHighlightMark(root, range.startContainer) != null
}

/** 선택 영역 형광펜 — 줄을 쪼개지 않고 글자만 칠하거나 끈다 */
export function toggleMemoHighlightInEditor(root: HTMLElement): boolean {
  const sel = window.getSelection()
  if (!sel || sel.rangeCount === 0) return false
  const range = sel.getRangeAt(0)
  if (!isRangeInsideMemoEditor(root, range)) return false

  root.focus()

  if (range.collapsed) {
    return exitHighlightAtCaret(root, range)
  }

  splitTextBoundaries(range)
  const texts = textNodesInRange(root, range)
  if (texts.length === 0) return false

  const fullyHighlighted = texts.every((text) => findHighlightMark(root, text))
  if (fullyHighlighted) {
    for (const text of texts) unwrapTextHighlight(root, text)
    mergeAdjacentHighlights(root)
    removeEmptyHighlights(root)
    const last = texts[texts.length - 1]
    if (last?.parentNode) {
      placeCaretInText(last, last.length)
    }
    return true
  }

  for (const text of texts) wrapTextInHighlight(root, text)
  mergeAdjacentHighlights(root)
  removeEmptyHighlights(root)
  const last = texts[texts.length - 1]
  const mark = last ? findHighlightMark(root, last) : null
  if (mark) {
    placeCaretOutsideMark(mark, true)
  }
  return true
}
