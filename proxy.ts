import { NextResponse, type NextRequest } from 'next/server'
import { gift } from './lib/christmas'

export async function proxy(req: NextRequest) {
  if (/\.(css|js|woff2?|ttf|svg|ico|webp|png|jpg|mp3|mp4)$/i.test(req.nextUrl.pathname) && !req.nextUrl.pathname.startsWith('/api/')) return NextResponse.next()
  if (await gift(req.headers)) {
    if (req.method !== 'GET' || req.nextUrl.pathname.startsWith('/api/'))
      return NextResponse.json({error:'Geschenk zuerst öffnen'},{status:403})
    return NextResponse.redirect(new URL('/weihnachten', req.url))
  }
  return NextResponse.next()
}
export const config = { matcher: ['/((?!_next/|api/auth/|weihnachten$|gift-cat-first.mp4$|gift-laugh-only.mp3$|gift-reveal.mp3$|gift-grin.png$|john-call.mp3$|christmas-stack.mp3$|auth-bg-poster.webp$|favicon.ico).*)'] }
