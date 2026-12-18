import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ExternalLink, MapPin, Plus, RotateCcw, Save, Trash, Waves } from 'lucide-react'
import { Button, buttonStyles } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/Misc'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { auditService } from '@/services/audit/auditService'
import { DEFAULT_COASTAL_REGIONS, settingsService, type PlatformSettings } from '@/services/settings/settingsService'

const coastalRegionSchema = z.object({
  id: z.string().min(1),
  region: z.string().trim().min(2, 'Informe o nome da região'),
  states: z.string().trim().min(2, 'Informe os estados (ex.: SP)'),
  cities: z.string().trim().min(3, 'Informe as cidades atendidas'),
})

const schema = z.object({
  aboutLead: z.string().trim().min(10, 'Informe o texto introdutório da página Sobre'),
  aboutCoverageTitle: z.string().trim().min(5, 'Informe o título do bloco de cobertura'),
  aboutCoverageDescription: z.string().trim().min(10, 'Informe a descrição da cobertura litorânea'),
  coastalRegions: z.array(coastalRegionSchema).min(1, 'Cadastre pelo menos uma região do litoral'),
})

type FormValues = z.infer<typeof schema>

function toValues(s: PlatformSettings): FormValues {
  return {
    aboutLead: s.aboutLead,
    aboutCoverageTitle: s.aboutCoverageTitle,
    aboutCoverageDescription: s.aboutCoverageDescription,
    coastalRegions: s.coastalRegions,
  }
}

export function AboutManagePage() {
  const { session } = useAuth()
  const { toast } = useToast()
  const [savedAt, setSavedAt] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toValues(settingsService.get()),
  })

  useEffect(() => {
    let active = true
    void settingsService.hydrateFromRemote().then((fresh) => {
      if (active && !isDirty) {
        reset(toValues(fresh))
      }
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'coastalRegions',
  })

  const onSubmit = handleSubmit(async (values) => {
    const current = settingsService.get()
    const next: PlatformSettings = {
      ...current,
      aboutLead: values.aboutLead.trim(),
      aboutCoverageTitle: values.aboutCoverageTitle.trim(),
      aboutCoverageDescription: values.aboutCoverageDescription.trim(),
      coastalRegions: values.coastalRegions.map((item) => ({
        id: item.id,
        region: item.region.trim(),
        states: item.states.trim(),
        cities: item.cities.trim(),
      })),
    }
    try {
      const saved = await settingsService.save(next)
      reset(toValues(saved))
      setSavedAt(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
      if (session) {
        await auditService.log(session, 'settings.about', 'settings', 'Atualizou a página Sobre e as cidades do litoral brasileiro').catch(() => undefined)
      }
      toast.success('Página Sobre e cidades do litoral atualizadas com sucesso!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar as alterações no banco de dados.')
    }
  })

  const handleRestoreDefaults = () => {
    const nextValues: FormValues = {
      aboutLead: settingsService.defaults.aboutLead,
      aboutCoverageTitle: settingsService.defaults.aboutCoverageTitle,
      aboutCoverageDescription: settingsService.defaults.aboutCoverageDescription,
      coastalRegions: structuredClone(DEFAULT_COASTAL_REGIONS),
    }
    reset(nextValues, { keepDefaultValues: true })
    toast.info('Lista padrão restaurada no formulário (inclui Santos, Praia Grande e Cubatão). Clique em "Salvar página Sobre" para publicar.')
  }

  return (
    <div>
      <PageHeader
        eyebrow="Conteúdo Público"
        title="Sobre e Cidades do Litoral"
        subtitle="Edite os textos da página Sobre e gerencie todas as regiões e cidades litorâneas exibidas aos visitantes (como Santos, Cubatão, Praia Grande e todo o litoral brasileiro)."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={handleRestoreDefaults}>
              Restaurar lista padrão
            </Button>
            <Link to="/sobre" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
              <ExternalLink className="h-3.5 w-3.5" />
              Ver página Sobre
            </Link>
          </div>
        }
      />

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <section className="card p-5 space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-accent-400">
              <Waves className="h-5 w-5" />
            </span>
            <div>
              <h2 className="section-title">Textos principais da página Sobre</h2>
              <p className="text-xs text-slate-500">Exibidos no topo e no destaque de cobertura nacional em /sobre.</p>
            </div>
          </div>

          <Textarea
            label="Texto introdutório (topo da página Sobre)"
            rows={2}
            required
            error={errors.aboutLead?.message}
            {...register('aboutLead')}
          />

          <Input
            label="Título do bloco de cobertura nacional"
            required
            error={errors.aboutCoverageTitle?.message}
            {...register('aboutCoverageTitle')}
          />

          <Textarea
            label="Descrição do bloco de cobertura nacional"
            rows={3}
            required
            error={errors.aboutCoverageDescription?.message}
            {...register('aboutCoverageDescription')}
          />
        </section>

        <section className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                <MapPin className="h-5 w-5" />
              </span>
              <div>
                <h2 className="section-title">Regiões e cidades atendidas ({fields.length})</h2>
                <p className="text-xs text-slate-500">
                  Inclua ou edite cidades como Santos, Praia Grande, Cubatão, São Vicente, Guarujá e qualquer município do litoral.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                append({
                  id: `reg-${Date.now()}`,
                  region: '',
                  states: '',
                  cities: '',
                })
              }
            >
              Adicionar região
            </Button>
          </div>

          <div className="space-y-3">
            {fields.map((field, index) => (
              <div key={field.id} className="rounded-2xl border border-line bg-surface/65 p-4">
                <div className="grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Input
                      label="Região / Litoral"
                      required
                      placeholder="Ex.: Baixada Santista & Litoral de SP"
                      error={errors.coastalRegions?.[index]?.region?.message}
                      {...register(`coastalRegions.${index}.region`)}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <Input
                      label="Estados (UF)"
                      required
                      placeholder="Ex.: SP"
                      error={errors.coastalRegions?.[index]?.states?.message}
                      {...register(`coastalRegions.${index}.states`)}
                    />
                  </div>
                  <div className="flex items-end sm:col-span-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={fields.length <= 1}
                      onClick={() => remove(index)}
                      className="w-full text-red-600 hover:bg-red-50 hover:text-red-700"
                      leftIcon={<Trash className="h-3.5 w-3.5" />}
                    >
                      Remover
                    </Button>
                  </div>
                </div>
                <div className="mt-3">
                  <Textarea
                    label="Cidades exibidas"
                    rows={2}
                    required
                    placeholder="Ex.: Santos, Praia Grande, Cubatão, São Vicente, Guarujá..."
                    error={errors.coastalRegions?.[index]?.cities?.message}
                    {...register(`coastalRegions.${index}.cities`)}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {savedAt && !isDirty && <span className="text-xs font-medium text-emerald-600">Alterações salvas às {savedAt}.</span>}
          <Button type="submit" variant="accent" size="lg" loading={isSubmitting} leftIcon={<Save className="h-4 w-4" />}>
            Salvar página Sobre
          </Button>
        </div>
      </form>
    </div>
  )
}
