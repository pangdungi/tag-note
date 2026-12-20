import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import deleteIconUrl from '../assets/memo-photo-delete.png'
import {
  clampPhotoWidth,
  type NotePhotoDraft,
  type NotePhotoSide,
} from '../lib/notePhotosApi'

type Props = {
  photos: NotePhotoDraft[]
  onChange: (next: NotePhotoDraft[]) => void
  disabled?: boolean
  part?: 'button' | 'photos'
}

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se'

const RESIZE_CORNERS: ResizeCorner[] = ['nw', 'ne', 'sw', 'se']

export function MemoPhotoEditor({
  photos,
  onChange,
  disabled = false,
  part = 'photos',
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const knownIdsRef = useRef<string[] | null>(null)
  const dragRef = useRef<{
    id: string
    startX: number
    startRatio: number
    width: number
    corner: ResizeCorner
    side: NotePhotoSide
  } | null>(null)

  useEffect(() => {
    const ids = photos.map((photo) => photo.id)
    if (knownIdsRef.current === null) {
      knownIdsRef.current = ids
      return
    }
    const known = new Set(knownIdsRef.current)
    const added = photos.find((photo) => !known.has(photo.id))
    if (added) setSelectedId(added.id)
    if (selectedId && !photos.some((photo) => photo.id === selectedId)) {
      setSelectedId(null)
    }
    knownIdsRef.current = ids
  }, [photos, selectedId])

  useEffect(() => {
    if (part !== 'photos' || !selectedId) return

    const clearIfOutside = (event: Event) => {
      const target = event.target
      if (!(target instanceof Node)) return
      const selected = document.querySelector('.memo-note-editor .memo-photo--selected')
      if (selected?.contains(target)) return
      setSelectedId(null)
    }

    const clearOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedId(null)
    }

    document.addEventListener('pointerdown', clearIfOutside, true)
    document.addEventListener('keydown', clearOnEscape)
    return () => {
      document.removeEventListener('pointerdown', clearIfOutside, true)
      document.removeEventListener('keydown', clearOnEscape)
    }
  }, [part, selectedId])

  const update = (id: string, patch: Partial<NotePhotoDraft>) => {
    onChange(photos.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)))
  }

  const onResizeStart = (
    event: ReactPointerEvent<HTMLButtonElement>,
    photo: NotePhotoDraft,
    corner: ResizeCorner,
  ) => {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    const editor = event.currentTarget.closest('.memo-note-editor')
    const width = editor instanceof HTMLElement ? editor.clientWidth : 1
    dragRef.current = {
      id: photo.id,
      startX: event.clientX,
      startRatio: photo.widthRatio,
      width: Math.max(1, width),
      corner,
      side: photo.side,
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* 일부 입력에서는 포인터 캡처가 없다 */
    }
  }

  const onResizeMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const delta = event.clientX - drag.startX
    const fromWest = drag.corner === 'nw' || drag.corner === 'sw'
    const signed = fromWest ? -delta : delta
    update(drag.id, {
      widthRatio: clampPhotoWidth(drag.startRatio + signed / drag.width),
    })
  }

  const onResizeEnd = () => {
    dragRef.current = null
  }

  return (
    <div className="memo-photo-editor">
      {photos.length > 0 ? (
        <div className="memo-photo-paper">
          {photos.map((photo) => {
            const selected = selectedId === photo.id
            const photoWidth = `${Math.round(photo.widthRatio * 1000) / 10}%`
            return (
              <div
                key={photo.id}
                className={`memo-photo memo-photo--${photo.side}${
                  selected ? ' memo-photo--selected' : ''
                }`}
                style={{
                  width: selected ? `max(${photoWidth}, 5.9rem)` : photoWidth,
                }}
              >
                <div
                  className="memo-photo-frame"
                  style={{ ['--memo-photo-pct' as string]: String(Math.round(photo.widthRatio * 1000) / 10) }}
                >
                <button
                  type="button"
                  className="memo-photo-hit"
                  aria-label="사진 선택"
                  onClick={() => setSelectedId(photo.id)}
                >
                  <img
                    src={photo.url}
                    alt=""
                    draggable={false}
                    style={
                      photo.imageWidth && photo.imageHeight
                        ? {
                            aspectRatio: `${photo.imageWidth} / ${photo.imageHeight}`,
                          }
                        : undefined
                    }
                  />
                </button>
                {selected ? (
                  <>
                    <div className="memo-photo-controls">
                      <button
                        type="button"
                        className={photo.side === 'left' ? 'is-on' : undefined}
                        aria-label="사진을 글 왼쪽에 두기"
                        onClick={() => update(photo.id, { side: 'left' })}
                      >
                        L
                      </button>
                      <button
                        type="button"
                        className={photo.side === 'right' ? 'is-on' : undefined}
                        aria-label="사진을 글 오른쪽에 두기"
                        onClick={() => update(photo.id, { side: 'right' })}
                      >
                        R
                      </button>
                      <button
                        type="button"
                        className="memo-photo-delete"
                        aria-label="사진 삭제"
                        onClick={() => {
                          onChange(photos.filter((item) => item.id !== photo.id))
                          setSelectedId(null)
                        }}
                      >
                        <img src={deleteIconUrl} alt="" />
                      </button>
                    </div>
                    {RESIZE_CORNERS.map((corner) => (
                      <button
                        key={corner}
                        type="button"
                        className={`memo-photo-resize memo-photo-resize--${corner}`}
                        aria-label="사진 크기 조절"
                        onPointerDown={(event) => onResizeStart(event, photo, corner)}
                        onPointerMove={onResizeMove}
                        onPointerUp={onResizeEnd}
                        onPointerCancel={onResizeEnd}
                      />
                    ))}
                  </>
                ) : null}
                </div>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
