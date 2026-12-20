import { useNavigate } from 'react-router-dom'
import hubArchiveUrl from '../assets/home-hub-archive.png'
import { useAuth } from '../contexts/useAuth'
import { isAppAdminUser } from '../lib/adminAccess'
import { useCachedHubImage } from '../lib/hubImageCache'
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
}: Props) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const showAdminEntry = isAppAdminUser(user)
  const hubImageUrl = useCachedHubImage(hubArchiveUrl)

  return (
    <div className="home-hub home-hub--archive">
      <div className="home-hub-picture">
        {hubImageUrl ? (
          <img
            src={hubImageUrl}
            alt=""
            className="home-hub-picture-img"
            width={4336}
            height={5832}
            decoding="async"
            draggable={false}
          />
        ) : null}
        <div className="home-hub-fit">
          <button
            type="button"
            className="home-hub-hit home-hub-hit--account"
            aria-label="나의 계정"
            onClick={onOpenAccount}
          />
        </div>
        <span className="home-hub-top-shade" aria-hidden="true" />
        <span className="home-hub-bottom-shade" aria-hidden="true" />
        <span className="home-hub-side-shade home-hub-side-shade--left" aria-hidden="true" />
        <span className="home-hub-side-shade home-hub-side-shade--right" aria-hidden="true" />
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
          className="home-hub-tag-link"
          onClick={() => onSelectView('tags')}
        >
          태그
        </button>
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
    </div>
  )
}
