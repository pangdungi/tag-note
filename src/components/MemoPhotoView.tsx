import type { NotePhoto } from '../lib/notePhotosApi'

export function MemoPhotoView({ photos }: { photos?: NotePhoto[] }) {
  if (!photos?.length) return null
  return (
    <>
      {photos.map((photo) => (
        <span
          key={photo.id}
          className={`memo-photo memo-photo--${photo.side}`}
          style={{ width: `${Math.round(photo.width_ratio * 1000) / 10}%` }}
        >
          <img
            src={photo.url}
            alt=""
            draggable={false}
            style={
              photo.image_width && photo.image_height
                ? { aspectRatio: `${photo.image_width} / ${photo.image_height}` }
                : undefined
            }
          />
        </span>
      ))}
    </>
  )
}
