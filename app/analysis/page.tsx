import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function DeskPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  return <iframe title="Wellen" src="/desk/4.html" className="fixed inset-0 h-dvh w-full border-0 bg-black" />
}
