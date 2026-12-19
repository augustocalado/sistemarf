import { useEffect, useMemo, useState } from 'react'
import { ArrowRightLeft, BuildingComplex, Check, Phone, Search, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { propertyService, type PropertyView } from '@/services/properties/propertyService'
import { cn } from '@/utils/cn'

interface TransferPropertyModalProps {
  open: boolean
  onClose: () => void
  property: PropertyView | null
  onTransferred: () => void
}

export function TransferPropertyModal({ open, onClose, property, onTransferred }: TransferPropertyModalProps) {
  const { session } = useAuth()
  const { toast } = useToast()
  const [targetType, setTargetType] = useState<'broker' | 'company'>('broker')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [syncWhatsApp, setSyncWhatsApp] = useState(true)
  const [saving, setSaving] = useState(false)

  const isAdmin = session?.role === 'master' || session?.role === 'admin'

  const { data, loading } = useQuery(async () => {
    if (!open || !isAdmin) return null
    const [usersPage, companies] = await Promise.all([
      repositories.users.list({ pageSize: 2000 }),
      repositories.companies.listAll(),
    ])
    const brokers = usersPage.data
      .filter((u) => u.role === 'broker' && !u.deletedAt && u.status !== 'suspended')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    const activeCompanies = companies
      .filter((c) => c.status !== 'suspended')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    const companyNameMap = new Map(companies.map((c) => [c.id, c.name]))
    return { brokers, companies: activeCompanies, companyNameMap }
  }, [open, isAdmin])

  useEffect(() => {
    if (!open) return
    setTargetType('broker')
    setSearch('')
    setSelectedId('')
    setSyncWhatsApp(true)
  }, [open, property?.id])

  const filteredBrokers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.brokers ?? []
    if (!q) return list
    return list.filter((u) =>
      [u.name, u.email, u.creci, u.city, u.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    )
  }, [data?.brokers, search])

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.companies ?? []
    if (!q) return list
    return list.filter((c) =>
      [c.name, c.email, c.cnpj, c.city, c.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    )
  }, [data?.companies, search])

  const selectedPhone = useMemo(() => {
    if (!selectedId || !data) return ''
    if (targetType === 'broker') {
      return data.brokers.find((b) => b.id === selectedId)?.phone ?? ''
    }
    return data.companies.find((c) => c.id === selectedId)?.phone ?? ''
  }, [selectedId, targetType, data])

  if (!isAdmin || !property) return null

  const handleConfirm = async () => {
    if (!session || !selectedId) {
      toast.warning(`Selecione ${targetType === 'broker' ? 'um corretor' : 'uma imobiliária'} para receber o imóvel.`)
      return
    }
    setSaving(true)
    try {
      await propertyService.transferOwnership({
        propertyId: property.id,
        targetType,
        targetUserId: targetType === 'broker' ? selectedId : undefined,
        targetCompanyId: targetType === 'company' ? selectedId : undefined,
        syncWhatsApp,
        actor: session,
      })
      toast.success(`Titularidade do imóvel ${property.code} transferida com sucesso!`)
      onTransferred()
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível transferir o imóvel.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transferir titularidade do imóvel"
      description="Defina o corretor ou a imobiliária que passará a ser o responsável e anunciante deste imóvel."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            variant="accent"
            loading={saving}
            disabled={!selectedId}
            leftIcon={<ArrowRightLeft className="h-4 w-4" />}
            onClick={() => void handleConfirm()}
          >
            Confirmar transferência
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Resumo do imóvel */}
        <div className="rounded-xl border border-line bg-slate-50/80 p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="navy">{property.code}</Badge>
            <span className="font-bold text-navy-900">{property.title}</span>
          </div>
          <p className="mt-1.5 text-slate-600">
            Responsável atual: <strong className="text-navy-900">{property.contactName}</strong>
            {property.contactCompanyName ? ` (${property.contactCompanyName})` : ''}
          </p>
        </div>

        {/* Tipo de destinatário */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setTargetType('broker')
              setSelectedId('')
            }}
            className={cn(
              'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition',
              targetType === 'broker'
                ? 'border-navy-900 bg-navy-900 text-white'
                : 'border-line bg-white text-navy-800 hover:bg-slate-50',
            )}
          >
            <UserRound className="h-4 w-4" />
            Corretor ({data?.brokers.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setTargetType('company')
              setSelectedId('')
            }}
            className={cn(
              'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition',
              targetType === 'company'
                ? 'border-navy-900 bg-navy-900 text-white'
                : 'border-line bg-white text-navy-800 hover:bg-slate-50',
            )}
          >
            <BuildingComplex className="h-4 w-4" />
            Imobiliária ({data?.companies.length ?? 0})
          </button>
        </div>

        {/* Busca */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              targetType === 'broker'
                ? 'Buscar corretor por nome, e-mail, CRECI ou cidade...'
                : 'Buscar imobiliária por nome, e-mail, CNPJ ou cidade...'
            }
            className="field-input pl-10"
          />
        </div>

        {/* Lista */}
        <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-white p-2">
          {loading ? (
            <div className="space-y-2 p-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : targetType === 'broker' ? (
            filteredBrokers.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">Nenhum corretor encontrado.</p>
            ) : (
              filteredBrokers.map((broker) => {
                const isSelected = selectedId === broker.id
                const isCurrent = property.createdByUserId === broker.id
                const companyName = broker.companyId ? data?.companyNameMap.get(broker.companyId) : undefined
                return (
                  <button
                    key={broker.id}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => setSelectedId(broker.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition',
                      isCurrent
                        ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                        : isSelected
                          ? 'border-accent-500 bg-accent-50/60 ring-1 ring-accent-500/30'
                          : 'border-transparent hover:border-line hover:bg-slate-50',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-navy-900">{broker.name}</p>
                        {isCurrent && <Badge tone="slate">Atual</Badge>}
                        {broker.creci && <span className="text-[11px] font-medium text-slate-500">CRECI {broker.creci}</span>}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {broker.email}
                        {companyName ? ` · ${companyName}` : ''}
                        {broker.phone ? ` · ${broker.phone}` : ''}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-500 text-white">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                )
              })
            )
          ) : filteredCompanies.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">Nenhuma imobiliária encontrada.</p>
          ) : (
            filteredCompanies.map((company) => {
              const isSelected = selectedId === company.id
              const isCurrent = property.companyId === company.id
              return (
                <button
                  key={company.id}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => setSelectedId(company.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition',
                    isCurrent
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                      : isSelected
                        ? 'border-accent-500 bg-accent-50/60 ring-1 ring-accent-500/30'
                        : 'border-transparent hover:border-line hover:bg-slate-50',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-navy-900">{company.name}</p>
                      {isCurrent && <Badge tone="slate">Atual</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {company.email}
                      {company.city ? ` · ${company.city}/${company.state}` : ''}
                      {company.phone ? ` · ${company.phone}` : ''}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-500 text-white">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>

        {/* Opção de atualizar WhatsApp do anunciante */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-slate-50/70 p-3 text-xs text-navy-800">
          <input
            type="checkbox"
            checked={syncWhatsApp}
            onChange={(e) => setSyncWhatsApp(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-navy-900 accent-navy-900"
          />
          <span>
            <strong className="block font-semibold text-navy-900">
              Atualizar também o WhatsApp do anunciante para o número do novo responsável
            </strong>
            <span className="mt-0.5 flex items-center gap-1 text-slate-500">
              <Phone className="h-3 w-3" />
              {selectedId
                ? selectedPhone
                  ? `Novo WhatsApp: ${selectedPhone}`
                  : 'O selecionado não tem telefone cadastrado (o número atual será mantido).'
                : 'Se desmarcado, o WhatsApp atual do anúncio será mantido.'}
            </span>
          </span>
        </label>
      </div>
    </Modal>
  )
}
