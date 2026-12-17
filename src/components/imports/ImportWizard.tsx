import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleCheckBig, CloudUpload, Download, FileSpreadsheet, FileText, Image as ImageIcon, TriangleExclamationPoint, Upload } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Misc'
import { IMPORT_COLUMNS } from '@/config/app'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import { useQuery } from '@/hooks/useQuery'
import { repositories } from '@/repositories'
import { getDemoDataset, importService, parseCsvFile, suggestMapping, validateImport, type DemoDataset, type ValidatedRow } from '@/services/imports/importService'
import { datasetToCsv, parsePdfFile } from '@/services/imports/pdfImportService'
import type { ImportFileType, PropertyImport, Property } from '@/types'
import { cn } from '@/utils/cn'
import { downloadTextFile } from '@/utils/export'

const STEPS = ['Arquivo', 'Mapeamento', 'Validação', 'Confirmação', 'Relatório']

const FILE_TYPES: { type: ImportFileType; label: string; description: string }[] = [
  { type: 'pdf', label: 'PDF (.pdf)', description: 'Converte imóveis e fotos em planilha' },
  { type: 'csv', label: 'CSV', description: 'Arquivo de texto separado por ponto e vírgula' },
  { type: 'xlsx', label: 'Excel (.xlsx)', description: 'Planilha de tabela de preços' },
  { type: 'xml', label: 'XML', description: 'Integração com sistemas de construtoras' },
]

function firstImageFromValue(value: string | undefined): string {
  if (!value) return ''
  const first = value
    .split(/\s*\|\s*|\r?\n+/)
    .map((s) => s.trim())
    .find((s) => s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:image/'))
  return first ?? ''
}

const CSV_TEMPLATE = [
  'codigo;titulo;tipo;finalidade;preco;cidade;bairro;estado;endereco;proprietario;contato_proprietario;metragem;dormitorios;suites;vagas;construtora;empreendimento;status',
  'BC-3001;Apartamento modelo 2 suítes;apartamento;venda;1250000;Balneário Camboriú;Barra Sul;SC;Av. Atlântica, 1500 - Apto 802;Maria Silva;(47) 99999-1234;88;3;2;2;Construtora Atlântica;Residencial Vista Mar;disponivel',
].join('\n')

interface ImportWizardProps {
  open: boolean
  onClose: () => void
  /** Empresa fixa (perfil imobiliária/corretor). No master o usuário escolhe. */
  fixedCompanyId?: string | null
  initialMode?: 'default' | 'pdf'
  onImported?: (result: { record: PropertyImport; createdProperties: Property[] }) => void
}

export function ImportWizard({ open, onClose, fixedCompanyId, initialMode = 'default', onImported }: ImportWizardProps) {
  const { session } = useAuth()
  const { toast } = useToast()
  const isMaster = session?.role === 'master'
  const isBroker = session?.role === 'broker'
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pdfInputRef = useRef<HTMLInputElement | null>(null)

  const [step, setStep] = useState(0)
  const [dataset, setDataset] = useState<DemoDataset | null>(null)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [companyId, setCompanyId] = useState(fixedCompanyId ?? '')
  const [rowFilter, setRowFilter] = useState<'all' | ValidatedRow['status']>('all')
  const [result, setResult] = useState<{ record: PropertyImport; createdProperties: Property[] } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [parsingPdf, setParsingPdf] = useState(false)

  const { data: companies } = useQuery(() => (open && isMaster ? repositories.companies.listAll() : Promise.resolve([])), [open, isMaster])
  const { data: ownCompany } = useQuery(
    () => (open && !isMaster && (fixedCompanyId || session?.companyId) ? repositories.companies.getById(fixedCompanyId || session?.companyId || '') : Promise.resolve(null)),
    [open, isMaster, fixedCompanyId, session?.companyId],
  )
  const { data: allProperties } = useQuery(() => (open ? repositories.properties.listAll() : Promise.resolve([])), [open])
  const existingCodes = useMemo(() => new Set((allProperties ?? []).map((p) => p.code.toLowerCase())), [allProperties])

  const reset = useCallback(() => {
    setStep(0)
    setDataset(null)
    setMapping({})
    setRowFilter('all')
    setResult(null)
    setSubmitting(false)
    setParsingPdf(false)
    setCompanyId(fixedCompanyId ?? (isMaster ? '' : (session?.companyId ?? '')))
  }, [fixedCompanyId, isMaster, session?.companyId])

  useEffect(() => {
    if (open) reset()
  }, [open, reset])

  const loadDataset = (next: DemoDataset) => {
    setDataset(next)
    setMapping(suggestMapping(next.headers))
    setStep(1)
  }

  const updateRowField = (rowNumber: number, systemKey: string, value: string) => {
    setDataset((prev) => {
      if (!prev) return prev
      const existingHeader = mapping[systemKey]
      const targetHeader = existingHeader || systemKey
      const nextHeaders = prev.headers.includes(targetHeader) ? prev.headers : [...prev.headers, targetHeader]
      const nextRows = prev.rows.map((r) =>
        r.rowNumber === rowNumber ? { ...r, data: { ...r.data, [targetHeader]: value } } : r,
      )
      return { ...prev, headers: nextHeaders, rows: nextRows }
    })
    if (!mapping[systemKey]) {
      setMapping((prev) => ({ ...prev, [systemKey]: systemKey }))
    }
  }

  const downloadConvertedSpreadsheet = () => {
    if (!dataset) return
    const baseName = dataset.fileName.replace(/\.[^.]+$/, '')
    downloadTextFile(`${baseName}_planilha.csv`, datasetToCsv(dataset))
    toast.success('Planilha convertida baixada com sucesso.')
  }

  const handleDemoType = (type: ImportFileType) => {
    if (isMaster && !companyId) {
      toast.warning('Selecione a imobiliária de destino antes de escolher o arquivo.')
      return
    }
    loadDataset(getDemoDataset(type))
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    if (isMaster && !companyId) {
      toast.warning('Selecione a imobiliária de destino antes de enviar o arquivo.')
      return
    }
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (ext === 'pdf') {
      setParsingPdf(true)
      try {
        const parsed = await parsePdfFile(file)
        loadDataset(parsed)
        const photosCount = parsed.rows.filter((r) => Boolean(firstImageFromValue(r.data.foto ?? r.data.imagem))).length
        toast.success(
          `PDF convertido em planilha com ${parsed.rows.length} imóvel(is)${photosCount > 0 ? ` e ${photosCount} foto(s) extraída(s)` : ''}.`,
          'PDF convertido',
        )
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Não foi possível ler e converter o PDF.')
      } finally {
        setParsingPdf(false)
      }
      return
    }
    if (ext === 'csv') {
      try {
        const parsed = await parseCsvFile(file)
        loadDataset(parsed)
        toast.success(`Arquivo ${file.name} lido com ${parsed.rows.length} linha(s).`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Não foi possível ler o CSV.')
      }
      return
    }
    if (ext === 'xlsx' || ext === 'xml') {
      const demo = getDemoDataset(ext)
      loadDataset({ ...demo, fileName: file.name })
      toast.info(
        `O processamento real de ${ext.toUpperCase()} será ativado na etapa Supabase. Para demonstrar o fluxo, carregamos o conteúdo modelo de ${file.name}.`,
        'Arquivo de demonstração',
      )
      return
    }
    toast.error('Formato não suportado. Envie um arquivo .pdf, .xlsx, .csv ou .xml.')
  }

  const validatedRows = useMemo<ValidatedRow[]>(() => {
    if (!dataset) return []
    return validateImport(dataset, mapping, existingCodes)
  }, [dataset, mapping, existingCodes])

  const counts = useMemo(() => {
    const valid = validatedRows.filter((r) => r.status === 'valid').length
    const duplicate = validatedRows.filter((r) => r.status === 'duplicate').length
    const invalid = validatedRows.filter((r) => r.status === 'invalid').length
    const mappedRequired = IMPORT_COLUMNS.filter((c) => c.required && mapping[c.key]).length
    const requiredTotal = IMPORT_COLUMNS.filter((c) => c.required).length
    return { valid, duplicate, invalid, total: validatedRows.length, mappedRequired, requiredTotal }
  }, [validatedRows, mapping])

  const filteredRows = rowFilter === 'all' ? validatedRows : validatedRows.filter((r) => r.status === rowFilter)
  const companyName = isMaster
    ? (companies?.find((c) => c.id === companyId)?.name ?? '')
    : (ownCompany?.name ?? (isBroker ? (companyId ? 'Sua imobiliária' : 'Corretor autônomo') : 'Sua imobiliária'))

  const confirm = async () => {
    if (!session || !dataset) return
    setSubmitting(true)
    try {
      const res = await importService.confirmImport({ dataset, mapping, rows: validatedRows, companyId: companyId || null, actor: session })
      setResult(res)
      setStep(4)
      onImported?.(res)
      toast.success(`${res.record.importedRows} imóvel(is) importado(s) com sucesso.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível concluir a importação.')
    } finally {
      setSubmitting(false)
    }
  }

  const canGoNext = () => {
    if (step === 0) return Boolean(dataset) && (!isMaster || Boolean(companyId))
    if (step === 1) return counts.mappedRequired === counts.requiredTotal
    if (step === 2) return counts.valid > 0
    return true
  }

  const goNext = () => {
    if (step === 1 && counts.mappedRequired < counts.requiredTotal) {
      toast.warning('Mapeie todas as colunas obrigatórias para continuar.')
      return
    }
    if (step === 2 && counts.valid === 0) {
      toast.warning('Nenhum registro válido para importar. Ajuste o mapeamento ou escolha outro arquivo.')
      return
    }
    setStep((s) => Math.min(4, s + 1))
  }

  const statusBadge = (status: ValidatedRow['status']): { tone: BadgeTone; label: string } =>
    status === 'valid' ? { tone: 'green', label: 'Válido' } : status === 'duplicate' ? { tone: 'amber', label: 'Duplicado' } : { tone: 'red', label: 'Inválido' }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="2xl"
      title={initialMode === 'pdf' || dataset?.fileType === 'pdf' ? 'Importar PDF e converter em planilha' : 'Importar imóveis por planilha'}
      description={
        initialMode === 'pdf' || dataset?.fileType === 'pdf'
          ? 'Envie o PDF dos imóveis → conversão automática em planilha + extração das fotos → validação → importação.'
          : 'Upload → mapeamento de colunas → validação → pré-visualização → confirmação → relatório.'
      }
      footer={
        step === 4 ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {dataset && (
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} onClick={downloadConvertedSpreadsheet}>
                Baixar planilha convertida (.csv)
              </Button>
            )}
            <Button variant="primary" className="ml-auto" onClick={onClose}>
              Concluir
            </Button>
          </div>
        ) : (
          <>
            {dataset && (step === 1 || step === 2 || step === 3) ? (
              <Button variant="ghost" size="sm" className="mr-auto" leftIcon={<Download className="h-4 w-4" />} onClick={downloadConvertedSpreadsheet}>
                Baixar planilha (.csv)
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="mr-auto"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={() => downloadTextFile('modelo_importacao_sistemafr.csv', CSV_TEMPLATE)}
              >
                Baixar modelo CSV
              </Button>
            )}
            <Button variant="outline" onClick={step === 0 ? onClose : () => setStep((s) => Math.max(0, s - 1))} disabled={submitting || parsingPdf}>
              {step === 0 ? 'Cancelar' : 'Voltar'}
            </Button>
            {step < 3 && (
              <Button variant="accent" onClick={goNext} disabled={!canGoNext()} rightIcon={<ArrowRight className="h-4 w-4" />}>
                Continuar
              </Button>
            )}
            {step === 3 && (
              <Button variant="accent" onClick={() => void confirm()} loading={submitting} leftIcon={<Check className="h-4 w-4" />}>
                Confirmar importação ({counts.valid})
              </Button>
            )}
          </>
        )
      }
    >
      {/* Indicador de etapas */}
      <ol className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2">
        {STEPS.map((label, index) => {
          const state = index < step ? 'done' : index === step ? 'current' : 'todo'
          return (
            <li key={label} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition',
                  state === 'done' && 'bg-emerald-500 text-white',
                  state === 'current' && 'bg-navy-900 text-white ring-4 ring-navy-900/10',
                  state === 'todo' && 'bg-slate-100 text-slate-400',
                )}
              >
                {state === 'done' ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span className={cn('text-xs font-semibold', state === 'current' ? 'text-navy-900' : state === 'done' ? 'text-slate-600' : 'text-slate-400')}>{label}</span>
              {index < STEPS.length - 1 && <span className="mx-1 hidden h-px w-6 bg-line sm:block" />}
            </li>
          )
        })}
      </ol>

      {/* Etapa 0 — Arquivo */}
      {step === 0 && (
        <div className="space-y-5">
          {isMaster && (
            <Select
              label="Imobiliária de destino"
              required
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              options={(companies ?? []).map((c) => ({ value: c.id, label: `${c.name} — ${c.city}/${c.state}` }))}
              placeholder="Selecione a imobiliária..."
              hint="Os imóveis importados serão vinculados à carteira da imobiliária selecionada."
            />
          )}
          {!isMaster && (
            <div className="rounded-xl bg-navy-50/70 px-4 py-3 text-sm text-navy-800">
              {isBroker ? (
                companyId ? (
                  <>
                    Importando pela carteira de <strong>{companyName}</strong>. Endereço, nome e contato do proprietário ficam visíveis apenas para você.
                  </>
                ) : (
                  <>
                    Importando como <strong>corretor autônomo</strong>. Endereço, nome e contato do proprietário ficam visíveis apenas para você.
                  </>
                )
              ) : (
                <>
                  Importando para a carteira de <strong>{companyName}</strong>. Endereço, nome e contato do proprietário ficam visíveis apenas para quem realizou a importação.
                </>
              )}
            </div>
          )}

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              void handleFile(e.dataTransfer.files?.[0])
            }}
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-navy-200 bg-navy-50/40 px-6 py-9 text-center transition hover:border-accent-400 hover:bg-accent-50/30"
          >
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-accent-500 shadow-card">
              {parsingPdf ? <Spinner /> : <CloudUpload className="h-6 w-6" />}
            </span>
            <p className="text-sm font-bold text-navy-900">
              {parsingPdf
                ? 'Lendo PDF, convertendo informações em planilha e extraindo fotos...'
                : initialMode === 'pdf'
                  ? 'Envie o arquivo PDF com os imóveis'
                  : 'Arraste o arquivo aqui ou escolha no seu computador'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {initialMode === 'pdf'
                ? 'O sistema extrai automaticamente os dados dos imóveis e as fotos do PDF para planilha (.csv) e cadastro.'
                : 'Formatos aceitos: .pdf, .xlsx, .csv e .xml · Tamanho máximo: 10 MB'}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.csv,.xlsx,.xml"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <input
              ref={pdfInputRef}
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                variant={initialMode === 'pdf' ? 'accent' : 'primary'}
                size="sm"
                leftIcon={<FileText className="h-4 w-4" />}
                disabled={parsingPdf}
                onClick={() => pdfInputRef.current?.click()}
              >
                Importar PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Upload className="h-4 w-4" />}
                disabled={parsingPdf}
                onClick={() => fileInputRef.current?.click()}
              >
                Selecionar planilha (CSV / XLSX / XML)
              </Button>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[13px] font-semibold text-navy-800">Ou use um arquivo de demonstração</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {FILE_TYPES.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  disabled={parsingPdf}
                  onClick={() => handleDemoType(item.type)}
                  className="group flex items-start gap-3 rounded-xl border border-line bg-white p-3.5 text-left transition hover:border-accent-400 hover:shadow-card disabled:opacity-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition group-hover:bg-accent-50 group-hover:text-accent-600">
                    {item.type === 'xml' || item.type === 'pdf' ? <FileText className="h-5 w-5" /> : <FileSpreadsheet className="h-5 w-5" />}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-navy-900">{item.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{item.description}</span>
                    <span className="mt-1.5 block text-[11px] font-semibold text-navy-600">{getDemoDataset(item.type).rows.length} imóveis de exemplo</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Dica: o envio de PDF e CSV reais já funciona agora (com extração automática para planilha e fotos no PDF). XLSX e XML reais serão processados na etapa Supabase.
            </p>
          </div>
        </div>
      )}

      {/* Etapa 1 — Mapeamento */}
      {step === 1 && dataset && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-slate-50/70 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-accent-600 shadow-card">
                <FileSpreadsheet className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-navy-900">{dataset.fileName}</p>
                <p className="text-xs text-slate-500">
                  {dataset.fileType.toUpperCase()} · {dataset.rows.length} linhas · {dataset.headers.length} colunas · {dataset.sizeKb} KB
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset}>
              Trocar arquivo
            </Button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <h4 className="section-title mb-1">Mapeamento de colunas</h4>
              <p className="mb-3 text-xs text-slate-500">
                Relacione cada campo do Sistema FR com uma coluna do arquivo. {counts.mappedRequired}/{counts.requiredTotal} obrigatórios mapeados.
              </p>
              <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {IMPORT_COLUMNS.map((col) => {
                  const mapped = mapping[col.key]
                  return (
                    <div key={col.key} className="grid grid-cols-[1fr_1.2fr] items-center gap-3 rounded-xl border border-line bg-white px-3 py-2">
                      <span className="text-[13px] font-semibold text-navy-800">
                        {col.label}
                        {col.required && <span className="ml-0.5 text-accent-500">*</span>}
                      </span>
                      <select
                        value={mapped}
                        onChange={(e) => setMapping((prev) => ({ ...prev, [col.key]: e.target.value }))}
                        className={cn(
                          'w-full rounded-lg border bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-navy-500',
                          mapped ? 'border-emerald-300 text-navy-900' : col.required ? 'border-accent-300 text-slate-500' : 'border-line text-slate-500',
                        )}
                      >
                        <option value="">— Ignorar coluna —</option>
                        {dataset.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </div>
            </div>

            <div>
              <h4 className="section-title mb-1">Pré-visualização do arquivo</h4>
              <p className="mb-3 text-xs text-slate-500">Primeiras 5 linhas exatamente como estão no arquivo.</p>
              <div className="max-h-[340px] overflow-auto rounded-xl border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr>
                      <th className="border-b border-line px-2.5 py-2 font-bold text-slate-500">#</th>
                      {dataset.headers.map((h) => (
                        <th key={h} className="border-b border-line px-2.5 py-2 font-bold whitespace-nowrap text-navy-800">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {dataset.rows.slice(0, 5).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-2.5 py-2 text-slate-400">{row.rowNumber}</td>
                        {dataset.headers.map((h) => {
                          const cell = row.data[h] ?? ''
                          const thumb = firstImageFromValue(cell)
                          return (
                            <td key={h} className="max-w-[160px] truncate px-2.5 py-2 whitespace-nowrap text-slate-600" title={thumb ? 'Foto extraída' : cell}>
                              {thumb ? (
                                <img src={thumb} alt="Foto extraída" className="h-9 w-12 rounded-md border border-line object-cover" />
                              ) : (
                                cell || '—'
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Etapa 2 — Validação */}
      {step === 2 && dataset && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Linhas no arquivo', value: counts.total, tone: 'bg-navy-50 text-navy-800' },
              { label: 'Válidas', value: counts.valid, tone: 'bg-emerald-50 text-emerald-700' },
              { label: 'Duplicadas', value: counts.duplicate, tone: 'bg-amber-50 text-amber-700' },
              { label: 'Com erro', value: counts.invalid, tone: 'bg-red-50 text-red-700' },
            ].map((item) => (
              <div key={item.label} className={cn('rounded-xl px-4 py-3.5', item.tone)}>
                <p className="text-[11px] font-bold tracking-wide uppercase opacity-80">{item.label}</p>
                <p className="font-display mt-1 text-2xl font-extrabold">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              value={rowFilter}
              onChange={(v) => setRowFilter(v as typeof rowFilter)}
              items={[
                { id: 'all', label: 'Todas', count: counts.total },
                { id: 'valid', label: 'Válidas', count: counts.valid },
                { id: 'duplicate', label: 'Duplicadas', count: counts.duplicate },
                { id: 'invalid', label: 'Com erro', count: counts.invalid },
              ]}
            />
            <p className="text-xs text-slate-500">Você pode ajustar os campos diretamente na tabela antes de importar. Duplicadas e inválidas não serão importadas.</p>
          </div>

          <div className="max-h-[320px] overflow-auto rounded-xl border border-line">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Linha</th>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Foto</th>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Código</th>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Título</th>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Cidade / Bairro / UF</th>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Preço</th>
                  <th className="border-b border-line px-3 py-2.5 font-bold text-slate-500">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {filteredRows.map((row) => {
                  const badge = statusBadge(row.status)
                  const thumb = firstImageFromValue(row.mapped.images)
                  return (
                    <tr key={row.rowNumber} className={row.status === 'valid' ? 'bg-white' : 'bg-red-50/30'}>
                      <td className="px-3 py-2.5 text-slate-400">{row.rowNumber}</td>
                      <td className="px-3 py-2.5">
                        {thumb ? (
                          <img src={thumb} alt={row.mapped.title || 'Foto'} className="h-10 w-14 rounded-lg border border-line object-cover" />
                        ) : (
                          <span className="flex h-10 w-14 items-center justify-center rounded-lg border border-dashed border-line bg-slate-50 text-slate-300" title="Sem foto extraída">
                            <ImageIcon className="h-4 w-4" />
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          value={row.mapped.code ?? ''}
                          onChange={(e) => updateRowField(row.rowNumber, 'code', e.target.value)}
                          aria-label={`Código da linha ${row.rowNumber}`}
                          className="w-24 rounded-md border border-line bg-white px-2 py-1 text-xs font-semibold text-navy-900 uppercase outline-none focus:border-navy-500"
                        />
                      </td>
                      <td className="max-w-[230px] px-3 py-2.5">
                        <input
                          value={row.mapped.title ?? ''}
                          onChange={(e) => updateRowField(row.rowNumber, 'title', e.target.value)}
                          aria-label={`Título da linha ${row.rowNumber}`}
                          className="w-full rounded-md border border-line bg-white px-2 py-1 text-xs font-medium text-navy-900 outline-none focus:border-navy-500"
                        />
                        {row.errors.length > 0 && (
                          <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-red-600">
                            <TriangleExclamationPoint className="mt-0.5 h-3 w-3 shrink-0" />
                            {row.errors.join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          <input
                            value={row.mapped.city ?? ''}
                            placeholder="Cidade"
                            onChange={(e) => updateRowField(row.rowNumber, 'city', e.target.value)}
                            aria-label={`Cidade da linha ${row.rowNumber}`}
                            className="w-28 rounded-md border border-line bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-navy-500"
                          />
                          <input
                            value={row.mapped.neighborhood ?? ''}
                            placeholder="Bairro"
                            onChange={(e) => updateRowField(row.rowNumber, 'neighborhood', e.target.value)}
                            aria-label={`Bairro da linha ${row.rowNumber}`}
                            className="w-24 rounded-md border border-line bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-navy-500"
                          />
                          <input
                            value={row.mapped.state ?? ''}
                            placeholder="UF"
                            maxLength={2}
                            onChange={(e) => updateRowField(row.rowNumber, 'state', e.target.value.toUpperCase())}
                            aria-label={`Estado da linha ${row.rowNumber}`}
                            className="w-10 rounded-md border border-line bg-white px-1.5 py-1 text-center text-xs text-slate-700 uppercase outline-none focus:border-navy-500"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          value={row.mapped.price ?? ''}
                          placeholder="Valor"
                          onChange={(e) => updateRowField(row.rowNumber, 'price', e.target.value)}
                          aria-label={`Preço da linha ${row.rowNumber}`}
                          className="w-24 rounded-md border border-line bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-navy-500"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </td>
                    </tr>
                  )
                })}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Nenhuma linha nesta situação.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Etapa 3 — Confirmação */}
      {step === 3 && dataset && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-line bg-white p-5">
            <h4 className="section-title mb-3">Resumo da importação</h4>
            <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              {[
                ['Arquivo', `${dataset.fileName} (${dataset.fileType.toUpperCase()})`],
                [isMaster || companyId ? 'Imobiliária de destino' : 'Vínculo', companyName || '—'],
                ['Total de linhas', String(counts.total)],
                ['Registros que serão importados', `${counts.valid} imóveis`],
                ['Duplicados ignorados', String(counts.duplicate)],
                ['Inválidos ignorados', String(counts.invalid)],
                ['Responsável', session?.name ?? '—'],
                ['Colunas mapeadas', `${Object.values(mapping).filter(Boolean).length} de ${IMPORT_COLUMNS.length}`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-b border-dashed border-line pb-2">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="text-right font-semibold text-navy-900">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800">
            <CircleCheckBig className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              Ao confirmar, os <strong>{counts.valid} imóveis válidos</strong> serão cadastrados na carteira e ficarão disponíveis para pesquisa e
              compartilhamento. Dados privados (endereço, proprietário e contato do proprietário) ficarão visíveis apenas para você.
            </p>
          </div>
          {submitting && (
            <div className="flex items-center justify-center gap-2 text-sm text-slate-500">
              <Spinner /> Importando registros...
            </div>
          )}
        </div>
      )}

      {/* Etapa 4 — Relatório */}
      {step === 4 && result && (
        <div className="space-y-5">
          <div className="flex flex-col items-center rounded-2xl bg-emerald-50 px-6 py-7 text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
              <CircleCheckBig className="h-7 w-7" />
            </span>
            <h4 className="font-display text-xl font-extrabold text-navy-900">Importação concluída!</h4>
            <p className="mt-1 text-sm text-emerald-800">
              {result.record.importedRows} de {result.record.rows} linhas foram importadas do arquivo {result.record.fileName}.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Importados', value: result.record.importedRows, color: 'text-emerald-600' },
              { label: 'Válidos no arquivo', value: result.record.validRows, color: 'text-navy-900' },
              { label: 'Duplicados', value: result.record.duplicateRows, color: 'text-amber-600' },
              { label: 'Inválidos', value: result.record.invalidRows, color: 'text-red-600' },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-line bg-white px-4 py-3.5 text-center">
                <p className={cn('font-display text-2xl font-extrabold', item.color)}>{item.value}</p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{item.label}</p>
              </div>
            ))}
          </div>

          {result.createdProperties.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2.5 font-bold text-slate-500">Foto</th>
                    <th className="px-3 py-2.5 font-bold text-slate-500">Código</th>
                    <th className="px-3 py-2.5 font-bold text-slate-500">Imóvel importado</th>
                    <th className="px-3 py-2.5 font-bold text-slate-500">Cidade</th>
                    <th className="px-3 py-2.5 text-right font-bold text-slate-500">Preço</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {result.createdProperties.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5">
                        <img src={p.images[0]} alt={p.title} className="h-9 w-12 rounded-md border border-line object-cover" />
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-navy-900">{p.code}</td>
                      <td className="max-w-[280px] truncate px-3 py-2.5 text-navy-800">{p.title}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                        {p.city}/{p.state}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-600">
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(p.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-center">
            <Button variant="outline" size="sm" onClick={reset} leftIcon={<Upload className="h-4 w-4" />}>
              Importar outro arquivo
            </Button>
          </div>
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
            <ArrowLeft className="h-3 w-3" /> O relatório completo ficou salvo no histórico de importações.
          </p>
        </div>
      )}
    </Modal>
  )
}
