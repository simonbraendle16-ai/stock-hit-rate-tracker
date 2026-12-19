import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'

export default async function Archive({searchParams}:{searchParams:Promise<{doc?:string}>}) {
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user) redirect('/sign-in')
  const {doc}=await searchParams
  const hash=typeof doc==='string' && /^[jwt][a-f0-9-]{1,36}$/i.test(doc) ? '#'+doc : ''
  return <iframe title="Archiv" src={"/desk-archive/index.html"+hash} className="fixed inset-0 z-10 h-dvh w-full border-0 bg-black" />
}
