import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'

export default async function Archive() {
  const session=await auth.api.getSession({headers:await headers()})
  if(!session?.user) redirect('/sign-in')
  return <iframe title="Archiv" src="/desk-archive/index.html" className="fixed inset-0 z-10 h-dvh w-full border-0 bg-black" />
}
