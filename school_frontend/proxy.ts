import { NextRequest, NextResponse } from 'next/server'

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Strip trailing slash before comparing so /login/ matches /login
  // (next.config.ts has trailingSlash: true, which causes Next.js to 308-redirect
  // /login → /login/; without this normalization the middleware never sees /login
  // and loops forever: /login → 308 /login/ → redirect /login → 308 /login/ …)
  const normalizedPathname = pathname.length > 1 && pathname.endsWith('/')
    ? pathname.slice(0, -1)
    : pathname

  const accessToken = request.cookies.get('accessToken')?.value
  const refreshToken = request.cookies.get('refreshToken')?.value
  const userRole = request.cookies.get('userRole')?.value

  const isPublic =
    normalizedPathname === '/login' ||
    normalizedPathname === '/forgot-password' ||
    normalizedPathname === '/reset-password' ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next') ||
    pathname.includes('.')

  if (isPublic) return NextResponse.next()

  const isAuthenticated = !!(accessToken || refreshToken)

  if (!isAuthenticated) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (pathname.startsWith('/admin') && userRole !== 'ADMIN') {
    return NextResponse.redirect(new URL('/login', request.url))
  }
  if (pathname.startsWith('/teacher') && userRole !== 'TEACHER') {
    return NextResponse.redirect(new URL('/login', request.url))
  }
  if (pathname.startsWith('/student') && userRole !== 'STUDENT') {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico).*)'],
}
