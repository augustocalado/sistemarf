import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Compass, House } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { buttonStyles } from '@/components/ui/Button'
import { ROLE_HOME } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'

export function NotFoundPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const home = session ? ROLE_HOME[session.role] : '/login'

  return (
    <div className="flex min-h-[68vh] flex-col items-center justify-center px-4 py-10 text-center">
      {!session && (
        <div className="mb-8">
          <Logo size="md" to="/login" />
        </div>
      )}
      <div className="relative">
        <p className="font-display text-[96px] leading-none font-extrabold tracking-tight text-navy-900 sm:text-[132px]">
          4<span className="text-accent-500">0</span>4
        </p>
        <span className="absolute -right-4 -bottom-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-navy-800 shadow-pop ring-1 ring-line sm:-right-8">
          <Compass className="h-7 w-7" />
        </span>
      </div>
      <h1 className="mt-6 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">Página não encontrada</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
        O endereço que você tentou acessar não existe, foi movido ou você não tem permissão para visualizá-lo. Confira o link ou volte para o início da plataforma.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        <Link to={home} className={buttonStyles({ variant: 'primary', size: 'lg' })}>
          <House className="h-4.5 w-4.5" />
          Ir para o início
        </Link>
        <button type="button" onClick={() => navigate(-1)} className={buttonStyles({ variant: 'outline', size: 'lg' })}>
          <ArrowLeft className="h-4.5 w-4.5" />
          Voltar para a página anterior
        </button>
      </div>
      <p className="mt-8 text-xs text-slate-400">Portal Litorâneo — Seu novo imóvel, pertinho de você!</p>
    </div>
  )
}
