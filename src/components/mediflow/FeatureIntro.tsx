// Feature header block: numbered badge, one-sentence purpose, and the problem it solves with real numbers.
import type { FeatureText } from './featureCopy'

interface FeatureIntroProps {
  badge: string
  problemLabel: string
  text: FeatureText
}

export function FeatureIntro({ badge, problemLabel, text }: FeatureIntroProps) {
  return (
    <div className="mt-2">
      <span className="inline-block rounded-full bg-violet-100 px-3 py-1 text-xs font-bold text-violet-950">
        {badge}
      </span>
      <p className="mt-2 text-sm font-semibold text-gray-800">{text.purpose}</p>
      <p className="mt-2 rounded-2xl bg-lime-100 px-4 py-2 text-xs font-bold text-gray-950">
        <span>{problemLabel}: </span>
        {text.problem}
      </p>
    </div>
  )
}
