import { Check } from 'lucide-react'
import { groupPropertyFeatures } from '@/config/propertyFeatures'

export function PropertyFeaturesDisplay({ features }: { features: string[] }) {
  const groups = groupPropertyFeatures(features)
  if (groups.length === 0) return null

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.id}>
          <h3 className="mb-2.5 text-xs font-bold tracking-wider text-navy-700 uppercase">
            {group.label}
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2 rounded-xl bg-navy-50/60 px-3 py-2 text-[13px] font-medium text-navy-800"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <Check className="h-3 w-3" />
                </span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
