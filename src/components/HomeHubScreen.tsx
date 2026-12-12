import { useNavigate } from 'react-router-dom'
import hubArchiveUrl from '../assets/home-hub-archive.jpg'
import hubPinClipUrl from '../assets/home-hub-pin-clip.png'
import { useAuth } from '../contexts/useAuth'
import { isAppAdminUser } from '../lib/adminAccess'
import type { HomeBrowseNavId } from './HomeBrowseNav'

type Props = {
  onSelectView: (id: HomeBrowseNavId) => void
  onOpenAccount: () => void
  onOpenSearch: () => void
  onOpenPins: () => void
}

export function HomeHubScreen({
  onSelectView,
  onOpenAccount,
  onOpenSearch,
  onOpenPins,
}: Props) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const showAdminEntry = isAppAdminUser(user)

  return (
    <div className="home-hub home-hub--archive">
      <div className="home-hub-picture">
        <img
          src={hubArchiveUrl}
          alt=""
          className="home-hub-picture-img"
          width={1024}
          height={1024}
          decoding="async"
          draggable={false}
        />
        <span className="home-hub-lamp home-hub-lamp--loft" aria-hidden="true" />
        <span className="home-hub-lamp home-hub-lamp--arch" aria-hidden="true" />
        <span className="home-hub-lamp home-hub-lamp--desk" aria-hidden="true" />
        <span className="home-hub-lamp home-hub-lamp--study-a" aria-hidden="true" />
        <span className="home-hub-lamp home-hub-lamp--study-b" aria-hidden="true" />
        <button
          type="button"
          className="home-hub-hit home-hub-hit--books"
          aria-label="책"
          onClick={() => onSelectView('links')}
        />
        <button
          type="button"
          className="home-hub-hit home-hub-hit--archive"
          aria-label="폴더"
          onClick={() => onSelectView('books')}
        />
        <button
          type="button"
          className="home-hub-hit home-hub-hit--search"
          aria-label="검색"
          onClick={onOpenSearch}
        />
        <button
          type="button"
          className="home-hub-hit home-hub-hit--study"
          aria-label="태그"
          onClick={() => onSelectView('tags')}
        />
        <button
          type="button"
          className="home-hub-hit home-hub-hit--account"
          aria-label="나의 계정"
          onClick={onOpenAccount}
        />
        <button
          type="button"
          className="home-hub-pin home-hub-pin--picture"
          aria-label="고정된 메모"
          onClick={onOpenPins}
        >
          <img
            src={hubPinClipUrl}
            alt=""
            className="home-hub-pin-icon"
            width={128}
            height={128}
            decoding="async"
          />
        </button>
      </div>
      {showAdminEntry ? (
        <button
          type="button"
          className="home-hub-admin-link"
          onClick={() => navigate('/admin')}
        >
          관리자페이지
        </button>
      ) : null}
    </div>
  )
}
