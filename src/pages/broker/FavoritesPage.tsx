import { Link } from 'react-router-dom'
import { Heart, House, Search, Trash } from 'lucide-react'
import { Button, buttonStyles } from '@/components/ui/Button'
import { CardSkeleton, EmptyState, ErrorState } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/Misc'
import { PropertyCard } from '@/components/property/PropertyCard'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import { formatCurrency, formatRelative, pluralize } from '@/utils/format'

export function FavoritesPage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const userId = session?.userId ?? ''

  const { data, loading, error, reload } = useQuery(
    () => (userId ? propertyService.listFavorites(userId) : Promise.resolve([])),
    [userId],
  )

  const removeFavorite = async (property: PropertyView) => {
    if (!session) return
    try {
      await propertyService.toggleFavorite(session.userId, property.id)
      toast.success(`${property.code} removido dos seus favoritos.`, 'Favorito removido')
      reload()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível remover o favorito.')
    }
  }

  const favorites = data ?? []
  const saleTotal = favorites
    .filter((f) => f.property.purpose !== 'locacao' && f.property.status !== 'vendido')
    .reduce((sum, f) => sum + f.property.price, 0)

  return (
    <div>
      <PageHeader
        eyebrow="Minha conta"
        title="Meus favoritos"
        subtitle="Os imóveis que você salvou para acompanhar e apresentar aos seus clientes."
        actions={
          <Link to="/corretor/busca" className={buttonStyles({ variant: 'accent' })}>
            <Search className="h-4 w-4" />
            Buscar mais imóveis
          </Link>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && favorites.length === 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Heart className="h-7 w-7" />}
            title="Você ainda não tem favoritos"
            description="Toque no coração dos imóveis que deseja acompanhar. Eles ficarão salvos aqui para consulta rápida e compartilhamento."
            action={
              <Link to="/corretor/busca" className={buttonStyles({ variant: 'primary' })}>
                <Search className="h-4 w-4" />
                Explorar imóveis
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                <Heart className="h-5 w-5 fill-current" />
              </span>
              <div>
                <p className="text-sm font-bold text-navy-900">
                  {favorites.length} {pluralize(favorites.length, 'imóvel favorito', 'imóveis favoritos')}
                </p>
                <p className="text-xs text-slate-500">
                  {saleTotal > 0
                    ? `Valor somado dos imóveis à venda (excluindo locação e vendidos): ${formatCurrency(saleTotal)}`
                    : 'Compartilhe seus favoritos com clientes pelo WhatsApp em um clique.'}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" leftIcon={<House className="h-4 w-4" />} onClick={() => reload()}>
              Atualizar lista
            </Button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {favorites.map(({ property, favoritedAt }) => (
              <div key={property.id} className="flex flex-col">
                <PropertyCard
                  property={property}
                  isFavorite
                  showFavorite
                  onToggleFavorite={(p) => void removeFavorite(p)}
                />
                <div className="mt-2 flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] text-slate-400">Favoritado {formatRelative(favoritedAt)}</span>
                  <button
                    type="button"
                    onClick={() => void removeFavorite(property)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash className="h-3.5 w-3.5" />
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
