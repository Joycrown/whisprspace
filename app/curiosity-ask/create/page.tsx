import { redirect } from 'next/navigation'
import PromptComposer from '@/components/features/prompts/PromptComposer'
import { getPromptSeries, getSeriesStep } from '@/lib/prompts/series'

interface CreatePromptPageProps {
  searchParams: Promise<{ series?: string; step?: string }>
}

export default async function CreatePromptPage({ searchParams }: CreatePromptPageProps) {
  const { series: seriesKey, step } = await searchParams
  const series = getPromptSeries(seriesKey)
  if (series) {
    const seriesStep = getSeriesStep(series, Number(step))
    redirect(seriesStep ? `${series.path}?post=${seriesStep.step}` : series.path)
  }

  return <PromptComposer />
}
