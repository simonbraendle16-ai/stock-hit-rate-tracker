import { DeskDialog } from '@/components/desk-dialog'
import { AnalysisWorkspace } from "@/components/analysis-workspace";
import { getFibonacciData } from "@/app/actions/fibonacci";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  getOverallStats,
  getStocksWithStats,
  getHitRateTimeline,
} from "@/app/actions/stocks";
import { getInstrumentCards } from "@/app/actions/instruments";
import { getSettings } from "@/app/actions/settings";

export default async function AnalysisPage({searchParams}:{searchParams:Promise<{details?:string}>}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/sign-in");

  const desk = <iframe title="Wellen" src="/desk/4.html" className="fixed inset-0 h-dvh w-full border-0 bg-black" />
  if ((await searchParams).details !== '1') return desk
  const [stats, stocks, timeline, instruments, settings, fibonacci] =
    await Promise.all([
      getOverallStats(),
      getStocksWithStats(),
      getHitRateTimeline(),
      getInstrumentCards(),
      getSettings(),
      getFibonacciData(),
    ]);

  return <>{desk}<DeskDialog title="Wellen und Beobachtungen" back="/analysis">
      <AnalysisWorkspace
        fibonacci={fibonacci}
        stats={stats}
        timeline={timeline}
        stocks={stocks}
        instrumentData={instruments}
        currency={settings.currency}
      />
    </DeskDialog></>
}
