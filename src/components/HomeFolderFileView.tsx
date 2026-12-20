import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { TagRow } from '../lib/notesApi'
import {
  SOURCE_SHELF_NONE,
  type FolderBookshelfGroup,
} from '../lib/sourceUtils'
import { displayTagName } from '../lib/tagUtils'
import binderSpineUrl from '../assets/binder-spine.jpg'
import binderLabelUrl from '../assets/binder-label.jpg'
import binderRingUrl from '../assets/binder-ring.jpg'
import pencilIconUrl from '../assets/book-edit-pencil.png'

const binderShelfStyle = {
  '--binder-spine': `url("${binderSpineUrl}")`,
  '--binder-label': `url("${binderLabelUrl}")`,
  '--binder-ring': `url("${binderRingUrl}")`,
} as CSSProperties

type Props = {
  folders: TagRow[]
  /** 책장이 있을 때만. 없으면 폴더를 한 줄로 보여 준다. */
  shelves?: FolderBookshelfGroup<TagRow>[] | null
  memoCounts: Map<string, number>
  scrollRef: RefObject<HTMLDivElement | null>
  slotRef: (folderId: string, el: HTMLElement | null) => void
  emptyHint?: string
  /** 책 책장과 한 줄로 이어 붙일 때. 바깥 세로 스크롤은 책장이 맡는다. */
  sectionOnly?: boolean
  sectionTitle?: string | null
  onOpenFolder?: (folderId: string) => void
  onEditFolder?: (folder: TagRow) => void
}

export function HomeFolderFileView({
  folders,
  shelves = null,
  memoCounts,
  scrollRef,
  slotRef,
  emptyHint = '폴더가 없습니다. 위의 폴더 추가로 만드세요.',
  sectionOnly = false,
  sectionTitle = null,
  onOpenFolder,
  onEditFolder,
}: Props) {
  const [openFolderId, setOpenFolderId] = useState<string | null>(null)
  const laidRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    laidRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [openFolderId])

  function renderFolders(rows: TagRow[]) {
    return (
      <div className="folder-binder-scroll">
        <div className="folder-binder-stage">
          <ul
            className={`folder-binder-row${
              rows.some((folder) => folder.id === openFolderId)
                ? ' folder-binder-row--laid'
                : ''
            }`}
          >
            {rows.map((folder) => {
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
                    aria-expanded={openFolderId === folder.id}
                    title={label}
                    onClick={() =>
                      setOpenFolderId((cur) =>
                        cur === folder.id ? null : folder.id,
                      )
                    }
                  >
                    <span className="folder-binder-label">
                      <span className="folder-binder-label-text">{label}</span>
                    </span>
                    <span className="folder-binder-hole" aria-hidden="true" />
                  </button>
                  {openFolderId === folder.id ? (
                    <div className="folder-binder-laid-block">
                      {onEditFolder ? (
                        <button
                          type="button"
                          className="links-shelf-cover-edit"
                          aria-label="폴더 수정"
                          title="폴더 수정"
                          onClick={(event) => {
                            event.stopPropagation()
                            onEditFolder(folder)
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
                      <button
                        type="button"
                        ref={laidRef}
                        className="folder-binder-laid"
                        aria-label={`${label} 메모 보기`}
                        onClick={() => onOpenFolder?.(folder.id)}
                      >
                        <span className="folder-binder-laid-face" aria-hidden="true" />
                        <span className="folder-binder-laid-label">
                          <span className="folder-binder-laid-title">{label}</span>
                        </span>
                      </button>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
          <div className="folder-binder-ledge" aria-hidden="true" />
        </div>
      </div>
    )
  }

  if (sectionOnly) {
    return (
      <section
        className="folder-binder-shelf-section"
        style={binderShelfStyle}
        aria-label={sectionTitle ? `${sectionTitle} 책장` : '폴더 책장'}
      >
        {sectionTitle ? (
          <h3 className="folder-binder-shelf-heading">{sectionTitle}</h3>
        ) : null}
        {folders.length === 0 ? (
          <p className="notes-hint folder-binder-empty">{emptyHint}</p>
        ) : (
          renderFolders(folders)
        )}
      </section>
    )
  }

  const filledShelves = shelves?.filter((shelf) => shelf.folders.length > 0) ?? null
  if (filledShelves && filledShelves.length > 1) {
    return (
      <div
        className="folder-binder-shelf folder-binder-shelf--grouped folder-binder-shelf--stacked"
        style={binderShelfStyle}
      >
        <div
          ref={scrollRef}
          className="folder-binder-shelves"
          aria-label="책장별 폴더"
        >
          {filledShelves.map((shelf) => (
            <section
              key={shelf.id}
              className="folder-binder-shelf-section"
              aria-label={`${shelf.name} 책장`}
            >
              {shelf.name === SOURCE_SHELF_NONE ? null : (
                <h3 className="folder-binder-shelf-heading">{shelf.name}</h3>
              )}
              {renderFolders(shelf.folders)}
            </section>
          ))}
        </div>
      </div>
    )
  }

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
            <ul
              className={`folder-binder-row${
                folders.some((folder) => folder.id === openFolderId)
                  ? ' folder-binder-row--laid'
                  : ''
              }`}
            >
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
                      aria-expanded={openFolderId === folder.id}
                      title={label}
                      onClick={() =>
                        setOpenFolderId((cur) =>
                          cur === folder.id ? null : folder.id,
                        )
                      }
                    >
                      <span className="folder-binder-label">
                        <span className="folder-binder-label-text">{label}</span>
                      </span>
                      <span className="folder-binder-hole" aria-hidden="true" />
                    </button>
                    {openFolderId === folder.id ? (
                      <div className="folder-binder-laid-block">
                        {onEditFolder ? (
                          <button
                            type="button"
                            className="links-shelf-cover-edit"
                            aria-label="폴더 수정"
                            title="폴더 수정"
                            onClick={(event) => {
                              event.stopPropagation()
                              onEditFolder(folder)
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
                        <button
                          type="button"
                          ref={laidRef}
                          className="folder-binder-laid"
                          aria-label={`${label} 메모 보기`}
                          onClick={() => onOpenFolder?.(folder.id)}
                        >
                          <span className="folder-binder-laid-face" aria-hidden="true" />
                          <span className="folder-binder-laid-label">
                            <span className="folder-binder-laid-title">{label}</span>
                          </span>
                        </button>
                      </div>
                    ) : null}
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
