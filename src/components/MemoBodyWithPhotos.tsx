import { MemoBodyContent } from './MemoBodyContent'
import { MemoPhotoView } from './MemoPhotoView'
import type { NotePhoto } from '../lib/notePhotosApi'

type Props = {
  body: string
  photos?: NotePhoto[]
  className?: string
  emptyLabel?: string
  as?: 'span' | 'p' | 'div'
}

export function MemoBodyWithPhotos({
  body,
  photos,
  className,
  emptyLabel = '내용 없음',
  as = 'div',
}: Props) {
  const hasPhotos = Boolean(photos?.length)
  const trimmed = body.trim()
  if (!hasPhotos) {
    return (
      <MemoBodyContent
        as={as}
        body={body}
        className={className}
        emptyLabel={emptyLabel}
      />
    )
  }
  return (
    <div className={`memo-body-with-photos${className ? ` ${className}` : ''}`}>
      <MemoPhotoView photos={photos} />
      {trimmed ? (
        <MemoBodyContent as="div" body={body} emptyLabel={emptyLabel} />
      ) : null}
    </div>
  )
}
