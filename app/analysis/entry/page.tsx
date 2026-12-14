import { FibonacciPanel } from '@/components/fibonacci-panel'
import { getFibonacciData } from '@/app/actions/fibonacci'

export default async function Entry(){
  const data = await getFibonacciData()
  return <main className="min-h-svh bg-black p-4 text-white"><FibonacciPanel {...data} /></main>
}
