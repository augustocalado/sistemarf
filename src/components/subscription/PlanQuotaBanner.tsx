import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight, Lock, Sparkles } from 'lucide-react'
import { buttonStyles } from '@/components/ui/Button'
import { useAuth } from '@/contexts/AuthContext'
import { useQuery } from '@/hooks/useQuery'
import { subscriptionService } from '@/services/subscriptions/subscriptionService'
import { cn } from '@/utils/cn'

interface PlanQuotaBannerProps {
  /** 'properties' exibe o consumo de imóveis; 'team' exibe o consumo de membros na equipe */
  resource?: 'properties' | 'team'
  className?: string
}

export function PlanQuotaBanner({ resource = 'properties', className }: PlanQuotaBannerProps) {
  const { session } = useAuth()

  const { data: quota } = useQuery(
    () => (session && session.role !== 'master' ? subscriptionService.getUsageQuotaForSession(session) : Promise.resolve(null)),
    [session?.userId, session?.role, session?.companyId],
  )

  if (!session || session.role === 'master' || session.role === 'admin' || !quota) return null

  const isTeam = resource === 'team'
  const limit = isTeam ? quota.userLimit : quota.propertyLimit
  const used = isTeam ? quota.usersUsed : quota.propertiesUsed
  const isUnlimited = limit === 0
  const reached = quota.isBlockedBySubscription || (isTeam ? !quota.canAddUser : !quota.canCreateProperty)
  const pct = isUnlimited ? 0 : Math.min(100, Math.round((used / limit) * 100))

  const label = isTeam ? 'corretores na equipe' : 'imóveis cadastrados'

  return (
    <section
      aria-label="Limite do plano atual"
      className={cn(
        'mb-5 flex flex-col gap-3 rounded-2xl border p-4 shadow-card sm:flex-row sm:items-center sm:justify-between',
        reached
          ? 'border-red-300 bg-red-50/75 text-navy-900'
          : pct >= 80
            ? 'border-amber-300 bg-amber-50/70 text-navy-900'
            : 'border-line bg-white text-navy-900',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            reached ? 'bg-red-100 text-red-600' : pct >= 80 ? 'bg-amber-100 text-amber-700' : 'bg-navy-50 text-navy-700',
          )}
        >
          {reached ? <Lock className="h-5 w-5" /> : pct >= 80 ? <AlertTriangle className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-navy-900">
              {quota.isBlockedBySubscription
                ? `Plano ${quota.planName} bloqueado (${quota.subscriptionStatus === 'past_due' ? 'assinatura vencida' : 'assinatura cancelada'})`
                : reached
                  ? `Limite do plano ${quota.planName} atingido (${used}/${limit} ${label})`
                  : `Plano ${quota.planName}: ${isUnlimited ? `${used} ${label} (ilimitado)` : `${used} de ${limit} ${label}`}`}
            </p>
            <span className="rounded-full bg-navy-50 px-2 py-0.5 text-[11px] font-semibold text-navy-700">
              Até {quota.photoLimit} foto(s)/imóvel
            </span>
          </div>

          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            {quota.isBlockedBySubscription
              ? 'Novos cadastros estão bloqueados. Regularize o pagamento ou faça upgrade para liberar na hora.'
              : reached
                ? 'Novos cadastros estão bloqueados neste plano. Atualize e pague um plano maior para liberar novos cadastros imediatamente.'
                : 'Ao atualizar para um plano superior, os novos limites são liberados automaticamente após a confirmação do pagamento.'}
          </p>

          {!isUnlimited && !quota.isBlockedBySubscription && (
            <div className="mt-2 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-slate-200">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  reached ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-navy-900',
                )}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <Link
        to={quota.upgradeHref}
        className={buttonStyles({
          variant: reached ? 'accent' : 'outline',
          size: 'sm',
          className: 'shrink-0 self-end sm:self-center',
        })}
      >
        {reached ? 'Atualizar plano e liberar' : 'Ver / atualizar plano'}
        <ArrowUpRight className="h-4 w-4" />
      </Link>
    </section>
  )
}
