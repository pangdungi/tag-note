import { useRef } from 'react'
import photoAddIconUrl from '../assets/memo-photo-add.png'
import {
  MEMO_CIRCLED_NUMBERS,
  MEMO_QUICK_EMOJIS,
} from '../lib/memoQuickEmojis'

type Props = {
  onInsert: (emojiId: string) => void
  onInsertCircledNumber?: (char: string) => void
  onHighlight?: () => void
  onPhotoFile?: (file: File) => void
  highlightActive?: boolean
  disabled?: boolean
}

export function MemoEmojiBar({
  onInsert,
  onInsertCircledNumber,
  onHighlight,
  onPhotoFile,
  highlightActive = false,
  disabled = false,
}: Props) {
  const lastInsertAt = useRef(0)
  function once(run: () => void) {
    const now = Date.now()
    if (now - lastInsertAt.current < 160) return
    lastInsertAt.current = now
    run()
  }

  return (
    <div className="memo-emoji-bar-wrap">
      <div className="memo-emoji-bar" role="toolbar" aria-label="빠른 아이콘">
        {onPhotoFile ? (
          <label
            className={`memo-emoji-bar-btn memo-emoji-bar-btn--photo${disabled ? ' is-disabled' : ''}`}
            aria-label="사진 추가"
          >
            <img
              className="memo-emoji-bar-icon"
              src={photoAddIconUrl}
              alt=""
              width={22}
              height={22}
              draggable={false}
            />
            <input
              type="file"
              accept="image/*"
              disabled={disabled}
              className="memo-photo-file"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file || disabled) return
                onPhotoFile(file)
              }}
            />
          </label>
        ) : null}
        {MEMO_QUICK_EMOJIS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="memo-emoji-bar-btn"
            aria-label={`${item.label} 삽입`}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => once(() => onInsert(item.id))}
          >
            <img
              className="memo-emoji-bar-icon"
              src={item.iconSrc}
              alt=""
              width={22}
              height={22}
              draggable={false}
            />
          </button>
        ))}
        {onHighlight ? (
          <button
            type="button"
            className={`memo-emoji-bar-btn memo-emoji-bar-btn--highlight${highlightActive ? ' memo-emoji-bar-btn--highlight-on' : ''}`}
            aria-label={highlightActive ? '형광펜 끄기' : '선택 영역 형광펜'}
            title={highlightActive ? '형광펜 끄기' : '선택 영역 형광펜'}
            aria-pressed={highlightActive}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => once(() => onHighlight())}
          >
            <span className="memo-emoji-bar-highlight-icon" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {onInsertCircledNumber ? (
        <div
          className="memo-emoji-bar memo-emoji-bar--circled"
          role="toolbar"
          aria-label="번호"
        >
          {MEMO_CIRCLED_NUMBERS.map((item) => (
            <button
              key={item.char}
              type="button"
              className="memo-emoji-bar-btn memo-emoji-bar-btn--circled"
              aria-label={`${item.label}번 삽입`}
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => once(() => onInsertCircledNumber(item.char))}
            >
              {item.char}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
