import type { CSSProperties, RefObject } from 'react'
import type { TagRow } from '../lib/notesApi'
import { displayTagName } from '../lib/tagUtils'
import binderSpineUrl from '../assets/binder-spine.jpg'
import binderLabelUrl from '../assets/binder-label.jpg'
import binderRingUrl from '../assets/binder-ring.jpg'

const binderShelfStyle = {
  '--binder-spine': `url("${binderSpineUrl}")`,
  '--binder-label': `url("${binderLabelUrl}")`,
  '--binder-ring': `url("${binderRingUrl}")`,
} as CSSProperties

type Props = {
  folders: TagRow[]
  memoCounts: Map<string, number>
  scrollRef: RefObject<HTMLDivElement | null>
  slotRef: (folderId: string, el: HTMLElement | null) => void
  onSelectFolder: (folderId: string) => void
  emptyHint?: string
}

export function HomeFolderFileView({
  folders,
  memoCounts,
  scrollRef,
  slotRef,
  onSelectFolder,
  emptyHint = '폴더가 없습니다. 위의 폴더 추가로 만드세요.',
}: Props) {
  return (
    <div className="folder-binder-shelf" style={binderShelfStyle}>
      <div
        ref={scrollRef}
        className="folder-binder-scroll"
        aria-label="폴더 목록"
      >
        {folders.length === 0 ? (
          <p className="notes-hint folder-binder-empty">{emptyHint}</p>
        ) : (
          <div className="folder-binder-stage">
            <ul className="folder-binder-row">
              {folders.map((folder) => {
                const label = displayTagName(folder.name)
                const memoCount = memoCounts.get(folder.id) ?? 0
                return (
                  <li
                    key={folder.id}
                    ref={(el) => slotRef(folder.id, el)}
                    data-folder-id={folder.id}
                    className="folder-binder-slot"
                  >
                    <button
                      type="button"
                      className="folder-binder"
                      aria-label={`${label}, 메모 ${memoCount}개`}
                      title={label}
                      onClick={() => onSelectFolder(folder.id)}
                    >
                      <span className="folder-binder-label">
                        <span className="folder-binder-label-text">{label}</span>
                      </span>
                      <span className="folder-binder-hole" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="folder-binder-ledge" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  )
}
