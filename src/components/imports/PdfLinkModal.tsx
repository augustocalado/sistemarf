import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ExternalLink, Link2, Save } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { BRAZILIAN_STATES } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { isValidHttpUrl, pdfTableService } from '@/services/imports/pdfTableService'
import type { PdfTableLink } from '@/types'

const schema = z.object({
  title: z.string().trim().min(3, 'Informe o título da tabela ou PDF'),
  pdfUrl: z
    .string()
    .trim()
    .min(5, 'Informe o link do PDF')
    .refine((v) => isValidHttpUrl(v), 'Informe uma URL válida (ex.: https://...)'),
  builderName: z.string(),
  developmentName: z.string(),
  city: z.string(),
  state: z.string(),
  notes: z.string(),
})

type FormValues = z.infer<typeof schema>

const EMPTY_VALUES: FormValues = {
  title: '',
  pdfUrl: '',
  builderName: '',
  developmentName: '',
  city: '',
  state: 'SC',
  notes: '',
}

interface PdfLinkModalProps {
  open: boolean
  onClose: () => void
  item?: PdfTableLink | null
  onSaved?: (saved: PdfTableLink) => void
}

export function PdfLinkModal({ open, onClose, item, onSaved }: PdfLinkModalProps) {
  const { session } = useAuth()
  const { toast } = useToast()
  const isEdit = Boolean(item)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_VALUES,
  })

  useEffect(() => {
    if (!open) return
    if (item) {
      reset({
        title: item.title,
        pdfUrl: item.pdfUrl,
        builderName: item.builderName ?? '',
        developmentName: item.developmentName ?? '',
        city: item.city ?? '',
        state: item.state ?? 'SC',
        notes: item.notes ?? '',
      })
    } else {
      reset(EMPTY_VALUES)
    }
  }, [open, item, reset])

  const previewUrl = watch('pdfUrl')

  const onSubmit = handleSubmit(async (values) => {
    if (!session) return
    try {
      const saved = await pdfTableService.save(values, session, item?.id)
      toast.success(isEdit ? 'Link de PDF atualizado com sucesso.' : 'Link de PDF cadastrado com sucesso.')
      onSaved?.(saved)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o link do PDF.')
    }
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Editar link de PDF' : 'Cadastrar link de tabela / PDF'}
      description="Cadastre o link externo do PDF (Google Drive, site da construtora, etc.) para abrir diretamente sem carregar arquivos no servidor."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" form="pdf-link-form" variant="accent" loading={isSubmitting} leftIcon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Salvar alterações' : 'Cadastrar link PDF'}
          </Button>
        </>
      }
    >
      <form id="pdf-link-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input
          label="Título do PDF ou tabela"
          required
          placeholder="Ex.: Tabela de Preços — Residencial Vista Mar (Dez/2026)"
          error={errors.title?.message}
          {...register('title')}
        />
        <div>
          <Input
            label="Link do PDF (URL)"
            required
            type="url"
            leftIcon={<Link2 className="h-4 w-4" />}
            placeholder="https://drive.google.com/... ou https://construtora.com.br/tabela.pdf"
            hint="Ao clicar no botão Abrir PDF, o sistema abrirá este link diretamente."
            error={errors.pdfUrl?.message}
            {...register('pdfUrl')}
          />
          {previewUrl && isValidHttpUrl(previewUrl) && (
            <a
              href={previewUrl.startsWith('http') ? previewUrl : `https://${previewUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-600 hover:text-accent-700"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Testar abertura do PDF
            </a>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Construtora" placeholder="Ex.: Construtora Atlântica" error={errors.builderName?.message} {...register('builderName')} />
          <Input label="Empreendimento" placeholder="Ex.: Residencial Vista Mar" error={errors.developmentName?.message} {...register('developmentName')} />
          <Input label="Cidade" placeholder="Ex.: Balneário Camboriú" error={errors.city?.message} {...register('city')} />
          <Select label="Estado (UF)" options={BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }))} error={errors.state?.message} {...register('state')} />
        </div>
        <Textarea
          label="Observações"
          placeholder="Condições comerciais, validade da tabela ou detalhes adicionais..."
          error={errors.notes?.message}
          {...register('notes')}
        />
      </form>
    </Modal>
  )
}
