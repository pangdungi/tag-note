import { useEffect, useState } from 'react'
import pencilIconUrl from '../assets/book-edit-pencil.png'
import type { SourceRow } from '../lib/notesApi'
import { resolveSourceCoverUrl } from '../lib/bookCatalogServer'
import {
  resolveTextSpineColor,
  sourceBookColorStyle,
} from '../lib/sourceBookColor'
import {
  bookStandingHeightMm,
  displaySourceTitle,
  normalizeSourceRating,
  normalizeSourceReview,
} from '../lib/sourceUtils'
import { SourceStars } from './SourceStars'

type SourceCoverPreviewProps = {
  source: SourceRow
  spineHeight: number
  opening?: boolean
  onOpen: () => void
  onEdit?: () => void
}

const COVER_RATIO = 0.68

function coverRatio(source: SourceRow, imageRatio: number | null) {
  if (imageRatio && imageRatio > 0) return imageRatio
  const standingMm = bookStandingHeightMm(source)
  const faceMm = source.book_width_mm && source.book_width_mm > 0
    ? source.book_width_mm
    : null
  if (standingMm && faceMm && standingMm > 0) return faceMm / standingMm
  return COVER_RATIO
}

export function SourceCoverPreview({
  source,
  spineHeight,
  opening = false,
  onOpen,
  onEdit,
}: SourceCoverPreviewProps) {
  const label = displaySourceTitle(source.title)
  const coverUrl = resolveSourceCoverUrl(source)
  const [imageBroken, setImageBroken] = useState(false)
  const [imageRatio, setImageRatio] = useState<number | null>(null)
  const showCover = Boolean(coverUrl) && !imageBroken
  const bookColor = showCover ? null : resolveTextSpineColor(source)
  const tintBlank = Boolean(bookColor)
  const height = Math.max(48, spineHeight || 160)
  const width = Math.max(24, height * coverRatio(source, imageRatio))
  const rating = normalizeSourceRating(source.rating)
  const review = normalizeSourceReview(source.review)
  const meta = [source.author, source.publisher, source.published_year]
    .map((part) => (part == null ? '' : String(part).trim()))
    .filter(Boolean)
    .join(' · ')

  useEffect(() => {
    setImageBroken(false)
    setImageRatio(null)
  }, [coverUrl])

  return (
    <div className="links-shelf-cover-block">
      {onEdit && !opening ? (
        <button
          type="button"
          className="links-shelf-cover-edit"
          aria-label="책 수정"
          title="책 수정"
          onClick={(event) => {
            event.stopPropagation()
            onEdit()
          }}
        >
          <img
            src={pencilIconUrl}
            alt=""
            width={20}
            height={20}
            decoding="async"
          />
        </button>
      ) : null}
      <div
        className={`links-shelf-cover-hinge${
          opening ? ' links-shelf-cover-hinge--opening' : ''
        }`}
        style={{ width, height }}
      >
        <span className="links-shelf-cover-inside" aria-hidden="true" />
        <button
          type="button"
          className={`links-shelf-cover${
            tintBlank ? ' links-shelf-cover--book-color' : ''
          }`}
          aria-label={`${label} 메모 보기`}
          disabled={opening}
          onClick={onOpen}
          style={tintBlank && bookColor ? sourceBookColorStyle(bookColor) : undefined}
        >
          {showCover && coverUrl ? (
            <img
              className="links-shelf-cover-image"
              src={coverUrl}
              alt=""
              draggable={false}
              referrerPolicy="no-referrer"
              onLoad={(event) => {
                const img = event.currentTarget
                if (img.naturalWidth < 1 || img.naturalHeight < 1) return
                setImageRatio(img.naturalWidth / img.naturalHeight)
              }}
              onError={() => setImageBroken(true)}
            />
          ) : (
            <span
              className={`links-shelf-cover-blank${
                tintBlank ? ' links-shelf-cover-blank--book-color' : ''
              }`}
            >
              <span className="links-shelf-cover-title">{label}</span>
            </span>
          )}
        </button>
        {!opening ? (
          <div className="links-shelf-cover-info" aria-live="polite">
            <p className="links-shelf-cover-info-title">
              {label}
              {source.is_life_book ? (
                <span className="links-shelf-cover-info-life">인생책</span>
              ) : null}
            </p>
            {meta ? <p className="links-shelf-cover-info-sub">{meta}</p> : null}
            {source.category?.trim() ? (
              <p className="links-shelf-cover-info-sub">
                {source.category.trim()}
              </p>
            ) : null}
            {rating ? (
              <SourceStars value={rating} />
            ) : (
              <p className="links-shelf-cover-info-empty">별점 없음</p>
            )}
            {review ? (
              <p className="links-shelf-cover-info-review">{review}</p>
            ) : (
              <p className="links-shelf-cover-info-empty">도서평 없음</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
