import { auth } from '@/lib/auth'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { FibonacciPanel } from '@/components/fibonacci-panel'
import { getFibonacciData } from '@/app/actions/fibonacci'

export default async function Entry(){
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) redirect('/sign-in')
  const data = await getFibonacciData()
  return <main className="desk-entry wave-entry flex h-dvh flex-col bg-black p-4 text-white sm:p-6"><FibonacciPanel {...data} entryOnly /></main>
}
