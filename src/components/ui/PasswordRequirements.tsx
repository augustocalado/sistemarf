import { Check, Circle } from 'lucide-react'
import { evaluatePasswordRules } from '@/utils/password'
import { cn } from '@/utils/cn'

export function PasswordRequirements({ password, className }: { password: string; className?: string }) {
  const rules = evaluatePasswordRules(password)
  return (
    <div className={cn('rounded-xl border border-line bg-slate-50/80 px-3 py-2.5', className)}>
      <p className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase">Requisitos da senha</p>
      <ul className="space-y-1">
        {rules.map((rule) => (
          <li
            key={rule.id}
            className={cn(
              'flex items-center gap-1.5 text-[11px] transition-colors',
              rule.passed ? 'font-semibold text-emerald-700' : 'text-slate-500',
            )}
          >
            {rule.passed ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-3 w-3 shrink-0 text-slate-300" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
