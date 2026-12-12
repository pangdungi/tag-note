/** 앱 글꼴 — SUIT. 페이지 뷰 본문만 명조.
 * 굵기는 CSS font-weight가 같은 숫자의 SUIT 파일을 고른다.
 * 300 Light, 400 Regular, 500 Medium, 600 SemiBold, 700 Bold, 800 ExtraBold.
 */

const SYSTEM_SANS = `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`
const SYSTEM_SERIF = `'Apple SD Gothic Neo', 'Malgun Gothic', serif`

export const APP_FONT_FAMILY = 'SUIT'
export const PAGE_MEMO_FONT_FAMILY = 'TagNote BookkMyungjo'

/** 화면에 실제로 쓰이는 굵기. 첫 화면 전에 이 파일만 기다린다. */
const APP_FONT_WEIGHTS = [300, 400, 500, 600, 700, 800] as const

export function appFontStack(): string {
  return `'${APP_FONT_FAMILY}', ${SYSTEM_SANS}`
}

export function pageMemoFontStack(): string {
  return `'${PAGE_MEMO_FONT_FAMILY}', ${SYSTEM_SERIF}`
}

export function applyAppFontToDocument(): void {
  const root = document.documentElement
  const appFont = appFontStack()
  root.classList.add('app-font')
  root.style.setProperty('--app-font-family', appFont)
  root.style.setProperty('--spine-font-family', appFont)
  root.style.setProperty('--tag-font-family', appFont)
  root.style.setProperty('--scroll-memo-font-family', appFont)
  root.style.setProperty('--memo-font-family', appFont)
  root.style.setProperty('--page-memo-font-family', pageMemoFontStack())
}

/** @deprecated applyAppFontToDocument 사용 */
export function applyAppFontsToDocument(): void {
  applyAppFontToDocument()
}

/** 첫 화면 전에 글꼴 로드 — 시스템 폰트 깜빡임 완화 */
export async function waitForAppFonts(timeoutMs = 12000): Promise<void> {
  if (!document.fonts?.load) return
  const loads = [
    ...APP_FONT_WEIGHTS.map((weight) =>
      document.fonts.load(`${weight} 16px "${APP_FONT_FAMILY}"`).catch(() => undefined),
    ),
    document.fonts.load(`400 16px "${PAGE_MEMO_FONT_FAMILY}"`).catch(() => undefined),
    document.fonts.load(`700 16px "${PAGE_MEMO_FONT_FAMILY}"`).catch(() => undefined),
  ]
  const ready = Promise.all(loads).then(() => document.fonts.ready)
  const timeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, timeoutMs)
  })
  await Promise.race([ready, timeout])
}

export function resetAppFontForSignedOut(): void {
  applyAppFontToDocument()
}
