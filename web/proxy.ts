import { NextResponse, type NextRequest } from 'next/server'

/**
 * Optional console password. When SWITCHSIGNAL_CONSOLE_PASSWORD is set, everything except approved public proof
 * pages and static assets needs HTTP basic auth (any user name, that password). Set it before deploying: the
 * console shows draft proof pages and drafts that must not be public.
 */
export function proxy(req: NextRequest) {
  const password = process.env.SWITCHSIGNAL_CONSOLE_PASSWORD?.trim()
  if (!password) return NextResponse.next()
  const path = req.nextUrl.pathname
  if (/^\/proof\/[^/]+(\/data\.(json|csv))?$/.test(path)) return NextResponse.next()
  const header = req.headers.get('authorization') ?? ''
  if (header.startsWith('Basic ')) {
    try {
      const [, pass] = atob(header.slice(6)).split(/:(.*)/s)
      if (pass === password) return NextResponse.next()
    } catch {
      /* fall through to 401 */
    }
  }
  return new NextResponse('Authentication required', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="SwitchSignal", charset="UTF-8"' } })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|icon.svg|favicon.ico).*)'],
}
