import { IMPORT_COLUMNS, PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import { can } from '@/config/permissions'
import { repositories } from '@/repositories'
import type { ImportQuery } from '@/repositories'
import type {
  ImportFileType,
  ImportRow,
  PaginatedResult,
  Property,
  PropertyImport,
  PropertyPurpose,
  PropertyType,
  Session,
} from '@/types'
import { auditService } from '@/services/audit/auditService'
import type { PropertyInput } from '@/services/properties/propertyService'

/**
 * Camada de importação de tabelas.
 *
 * Nesta versão os arquivos são simulados a partir de três conjuntos de dados
 * de demonstração (XLSX, CSV e XML). O fluxo (upload → mapeamento → validação →
 * pré-visualização → confirmação → relatório) é o mesmo que será usado na etapa 2,
 * quando o arquivo real será enviado ao Supabase Storage e processado por uma
 * Edge Function que gravará em `property_imports` e `properties`.
 */

export interface DemoDataset {
  fileName: string
  fileType: ImportFileType
  sizeKb: number
  headers: string[]
  rows: ImportRow[]
  /** Texto bruto exibido no preview de CSV/XML */
  rawPreview: string
}

export interface ValidatedRow {
  rowNumber: number
  raw: Record<string, string>
  mapped: Record<string, string>
  status: 'valid' | 'duplicate' | 'invalid'
  errors: string[]
}

export interface ImportResult {
  record: PropertyImport
  createdProperties: Property[]
}

/* ------------------------------------------------------------------ */
/* Dados de demonstração                                               */
/* ------------------------------------------------------------------ */

const CSV_HEADERS = [
  'codigo', 'titulo', 'tipo', 'finalidade', 'preco', 'cidade', 'bairro', 'estado',
  'endereco', 'proprietario', 'contato_proprietario',
  'metragem', 'dormitorios', 'suites', 'vagas', 'construtora', 'empreendimento', 'status',
]

const CSV_ROWS: string[][] = [
  ['BC-2001', 'Apartamento Vista Mar 2 suítes', 'apartamento', 'lancamento', '1450000', 'Balneário Camboriú', 'Barra Sul', 'SC', 'Av. Norma Tedesco, 1200 — Apto 1402', 'Carlos Eduardo Mendes', '(47) 99124-3301', '92', '3', '2', '2', 'Construtora Atlântica', 'Residencial Vista Mar', 'lancamento'],
  ['BC-2002', 'Cobertura Duplex no Centro', 'cobertura', 'venda', 'R$ 3.850.000,00', 'Balneário Camboriú', 'Centro', 'SC', 'Rua 1500, 480 — Cobertura 3201', 'Marta Regina Silva', '(47) 99832-1140', '210', '4', '3', '4', 'Construtora Atlântica', 'Torre Atlântica Prime', 'disponivel'],
  ['BC-1001', 'Apartamento Vista Mar com 2 suítes na Barra Sul', 'apartamento', 'lancamento', '1450000', 'Balneário Camboriú', 'Barra Sul', 'SC', 'Av. Norma Tedesco, 1200 — Apto 802', 'Roberto Almeida Filho', '(47) 99210-7755', '92', '3', '2', '2', 'Construtora Atlântica', 'Residencial Vista Mar', 'lancamento'],
  ['ITJ-2010', 'Casa em condomínio Aurora', 'casa', 'venda', '1250000', 'Itajaí', 'Cidade Nova', 'SC', 'Rua das Palmeiras, 340 — Casa 12', 'Juliana Pereira Costa', '(47) 99418-2090', '240', '3', '2', '3', 'Engenharia Litoral', '', 'disponivel'],
  ['ITJ-2011', 'Apartamento Solaris 118 m²', 'apartamento', 'lancamento', '1890000', 'Itajaí', 'Praia Brava', 'SC', 'Av. José Medeiros Vieira, 900 — Apto 501', 'Antônio Carlos Becker', '(47) 99633-1478', '118', '3', '2', '2', 'Construtora Solaris', 'Solaris Residence', 'lancamento'],
  ['FLN-3100', 'Studio novo no Centro', 'studio', 'venda', '390000', 'Florianópolis', 'Centro', 'SC', 'Rua Bocaiúva, 2120 — Studio 408', 'Fernanda Oliveira Ramos', '(48) 99641-8820', '34', '1', '0', '0', 'Grupo Terra Nova', '', 'disponivel'],
  ['CWB-4100', 'Sala comercial no Batel', 'sala comercial', 'locacao', '5200', 'Curitiba', 'Batel', 'PR', 'Av. do Batel, 1550 — Sala 904', 'Paulo Henrique Machado', '(41) 99755-6632', '58', '0', '0', '1', 'Construtora Monte Verde', '', 'disponivel'],
  ['PBO-2200', 'Terreno em Porto Belo', 'terreno', 'venda', 'sob consulta', 'Porto Belo', 'Perequê', 'SC', 'Rua Ilha de Porto Belo, Lote 14', 'Luciana Tavares Nunes', '(47) 99562-9084', '600', '0', '0', '0', 'Engenharia Litoral', '', 'disponivel'],
  ['BC-2002', 'Cobertura Duplex no Centro (repetida)', 'cobertura', 'venda', '3850000', 'Balneário Camboriú', 'Centro', 'SC', 'Rua 1500, 480 — Cobertura 3201', 'Marta Regina Silva', '(47) 99832-1140', '210', '4', '3', '4', 'Construtora Atlântica', '', 'disponivel'],
  ['NVT-2300', 'Sobrado em Navegantes', 'sobrado', 'venda', '980000', 'Navegantes', 'Centro', 'SC', 'Rua Hercílio Luz, 980 — Sobrado B', 'Sérgio Augusto Klein', '(47) 99187-4312', '170', '3', '1', '2', 'Engenharia Litoral', '', 'disponivel'],
]

function buildCsvDataset(): DemoDataset {
  const lines = [CSV_HEADERS.join(';'), ...CSV_ROWS.map((r) => r.join(';'))]
  return {
    fileName: 'tabela_litoral_dezembro.csv',
    fileType: 'csv',
    sizeKb: 4.2,
    headers: CSV_HEADERS,
    rows: CSV_ROWS.map((values, i) => ({
      rowNumber: i + 2,
      data: Object.fromEntries(CSV_HEADERS.map((h, idx) => [h, values[idx] ?? ''])),
    })),
    rawPreview: lines.join('\n'),
  }
}

const XLSX_HEADERS = [
  'Código do Imóvel', 'Título', 'Tipo', 'Finalidade', 'Valor (R$)', 'Cidade', 'Bairro', 'UF',
  'Endereço', 'Proprietário', 'Contato do Proprietário',
  'Área Privativa (m²)', 'Dormitórios', 'Suítes', 'Vagas', 'Construtora', 'Incorporadora',
  'Empreendimento', 'Status',
]

const XLSX_ROWS: string[][] = [
  ['BC-2101', 'Apartamento Garden com piscina privativa', 'apartamento', 'venda', '1780000', 'Balneário Camboriú', 'Barra Sul', 'SC', 'Rua 3700, 210 — Garden 01', 'Carlos Eduardo Mendes', '(47) 99124-3301', '132', '3', '2', '2', 'Construtora Solaris', 'Solaris Empreendimentos', '', 'disponivel'],
  ['BC-2102', 'Apartamento 3 dormitórios nos Pioneiros', 'apartamento', 'venda', '1090000', 'Balneário Camboriú', 'Pioneiros', 'SC', 'Rua José Francisco Vítor, 620 — Apto 701', 'Marta Regina Silva', '(47) 99832-1140', '96', '3', '1', '2', 'Grupo Terra Nova', '', '', 'disponivel'],
  ['ITJ-2101', 'Casa com piscina na Praia Brava', 'casa', 'venda', '2650000', 'Itajaí', 'Praia Brava', 'SC', 'Rua Delfim Mário de Pádua Peixoto, 450', 'Roberto Almeida Filho', '(47) 99210-7755', '310', '4', '3', '4', 'Construtora Solaris', 'Solaris Empreendimentos', '', 'disponivel'],
  ['ITJ-2102', 'Apartamento Village do Sol 102 m²', 'apartamento', 'venda', '950000', 'Itajaí', 'Cidade Nova', 'SC', 'Av. Ministro Luiz Gallotti, 1180 — Apto 304', 'Juliana Pereira Costa', '(47) 99418-2090', '102', '3', '1', '2', 'Engenharia Litoral', 'Solaris Empreendimentos', 'Village do Sol', 'disponivel'],
  ['FLN-3200', 'Cobertura duplex em Jurerê', 'cobertura', 'venda', '3450000', 'Florianópolis', 'Jurerê', 'SC', 'Av. dos Búzios, 1800 — Cobertura 601', 'Antônio Carlos Becker', '(48) 99904-5521', '190', '4', '3', '3', 'Grupo Terra Nova', 'Terra Nova Desenvolvimento Imobiliário', '', 'disponivel'],
  ['FLN-3201', 'Apartamento Ilha Bela Club 86 m²', 'apartamento', 'lancamento', '1320000', 'Florianópolis', 'Canasvieiras', 'SC', 'Rua Madre Maria Villac, 920 — Apto 402', 'Fernanda Oliveira Ramos', '(48) 99641-8820', '86', '2', '2', '1', 'Grupo Terra Nova', 'Terra Nova Desenvolvimento Imobiliário', 'Ilha Bela Club', 'lancamento'],
  ['FLN-3202', 'Sobrado no Campeche', 'sobrado', 'venda', '1480000', 'Florianópolis', 'Campeche', 'SC', 'Servidão das Flores, 145', 'Paulo Henrique Machado', '(48) 99187-4312', '180', '3', '1', '2', '', '', '', 'disponivel'],
  ['CWB-4200', 'Apartamento Mirante 360 — 130 m²', 'apartamento', 'lancamento', '1690000', 'Curitiba', 'Batel', 'PR', 'Rua Coronel Dulcídio, 820 — Apto 1801', 'Luciana Tavares Nunes', '(41) 99755-6632', '130', '3', '3', '2', 'Construtora Monte Verde', 'Monte Verde Incorporadora', 'Mirante 360', 'lancamento'],
  ['CWB-4201', 'Studio no Ecoville', 'studio', 'venda', '345000', 'Curitiba', 'Ecoville', 'PR', 'Rua Prof. Pedro Viriato Parigot de Souza, 2900', 'Sérgio Augusto Klein', '(41) 99562-9084', '32', '1', '0', '1', 'Construtora Monte Verde', '', '', 'disponivel'],
  ['CWB-1001', 'Apartamento Mirante 360 no Batel', 'apartamento', 'lancamento', '1290000', 'Curitiba', 'Batel', 'PR', 'Rua Coronel Dulcídio, 820 — Apto 902', 'Beatriz Helena Cardoso', '(41) 99633-1478', '98', '3', '2', '2', 'Construtora Monte Verde', '', 'Mirante 360', 'lancamento'],
  ['JVL-6100', 'Apartamento Horizonte Azul Tower 120 m²', 'apartamento', 'lancamento', '1280000', 'Joinville', 'Centro', 'SC', 'Rua Sete de Setembro, 150 — Apto 1202', 'Carlos Eduardo Mendes', '(47) 99124-3301', '120', '3', '2', '2', 'Construtora Horizonte Azul', 'Horizonte Azul Participações', 'Horizonte Azul Tower', 'lancamento'],
  ['', 'Imóvel sem código', 'apartamento', 'venda', '550000', 'Itajaí', 'Centro', 'SC', 'Rua Hercílio Luz, 200', 'Marta Regina Silva', '(47) 99832-1140', '60', '2', '1', '1', '', '', '', 'disponivel'],
]

function buildXlsxDataset(): DemoDataset {
  return {
    fileName: 'carteira_comercial_dezembro.xlsx',
    fileType: 'xlsx',
    sizeKb: 18.6,
    headers: XLSX_HEADERS,
    rows: XLSX_ROWS.map((values, i) => ({
      rowNumber: i + 2,
      data: Object.fromEntries(XLSX_HEADERS.map((h, idx) => [h, values[idx] ?? ''])),
    })),
    rawPreview: '',
  }
}

const XML_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<imoveis>
  <imovel>
    <codigo>BC-2201</codigo>
    <nome>Apartamento frente mar na Barra Sul</nome>
    <tipo>apartamento</tipo>
    <finalidade>venda</finalidade>
    <valor>2450000</valor>
    <cidade>Balneário Camboriú</cidade>
    <bairro>Barra Sul</bairro>
    <uf>SC</uf>
    <endereco>Av. Atlântica, 4200 — Apto 1901</endereco>
    <proprietario>Carlos Eduardo Mendes</proprietario>
    <contato_proprietario>(47) 99124-3301</contato_proprietario>
    <area>128</area>
    <dormitorios>3</dormitorios>
    <suites>3</suites>
    <vagas>2</vagas>
    <construtora>Construtora Solaris</construtora>
    <empreendimento>Solaris Residence</empreendimento>
    <status>disponivel</status>
  </imovel>
  <imovel>
    <codigo>BC-2202</codigo>
    <nome>Cobertura Vista Mar</nome>
    <tipo>cobertura</tipo>
    <finalidade>lancamento</finalidade>
    <valor>2950000</valor>
    <cidade>Balneário Camboriú</cidade>
    <bairro>Barra Sul</bairro>
    <uf>SC</uf>
    <endereco>Av. Norma Tedesco, 1200 — Cobertura 2802</endereco>
    <proprietario>Marta Regina Silva</proprietario>
    <contato_proprietario>(47) 99832-1140</contato_proprietario>
    <area>165</area>
    <dormitorios>3</dormitorios>
    <suites>3</suites>
    <vagas>3</vagas>
    <construtora>Construtora Atlântica</construtora>
    <empreendimento>Residencial Vista Mar</empreendimento>
    <status>lancamento</status>
  </imovel>
  <imovel>
    <codigo>ITJ-2203</codigo>
    <nome>Casa térrea em Navegantes</nome>
    <tipo>casa</tipo>
    <finalidade>venda</finalidade>
    <valor>690000</valor>
    <cidade>Navegantes</cidade>
    <bairro>Centro</bairro>
    <uf>SC</uf>
    <endereco>Rua João Sacavém, 310</endereco>
    <proprietario>Roberto Almeida Filho</proprietario>
    <contato_proprietario>(47) 99210-7755</contato_proprietario>
    <area>120</area>
    <dormitorios>2</dormitorios>
    <suites>1</suites>
    <vagas>2</vagas>
    <construtora>Engenharia Litoral</construtora>
    <empreendimento></empreendimento>
    <status>disponivel</status>
  </imovel>
  <imovel>
    <codigo>FLN-2204</codigo>
    <nome>Apartamento em Canasvieiras</nome>
    <tipo>apartamento</tipo>
    <finalidade>venda</finalidade>
    <valor>980000</valor>
    <cidade>Florianópolis</cidade>
    <bairro>Canasvieiras</bairro>
    <uf>SC</uf>
    <endereco>Rua Madre Maria Villac, 920 — Apto 204</endereco>
    <proprietario>Fernanda Oliveira Ramos</proprietario>
    <contato_proprietario>(48) 99641-8820</contato_proprietario>
    <area>74</area>
    <dormitorios>2</dormitorios>
    <suites>1</suites>
    <vagas>1</vagas>
    <construtora>Grupo Terra Nova</construtora>
    <empreendimento>Ilha Bela Club</empreendimento>
    <status>disponivel</status>
  </imovel>
  <imovel>
    <codigo>CWB-2205</codigo>
    <nome>Apartamento no Água Verde</nome>
    <tipo>apartamento</tipo>
    <finalidade>venda</finalidade>
    <valor>620000</valor>
    <cidade>Curitiba</cidade>
    <bairro>Água Verde</bairro>
    <uf>PR</uf>
    <endereco>Av. República Argentina, 1650 — Apto 704</endereco>
    <proprietario>Paulo Henrique Machado</proprietario>
    <contato_proprietario>(41) 99755-6632</contato_proprietario>
    <area>68</area>
    <dormitorios>2</dormitorios>
    <suites>1</suites>
    <vagas>1</vagas>
    <construtora>Construtora Monte Verde</construtora>
    <empreendimento></empreendimento>
    <status>disponivel</status>
  </imovel>
  <imovel>
    <codigo>ITJ-2206</codigo>
    <nome>Terreno em Itajaí</nome>
    <tipo>terreno</tipo>
    <finalidade>venda</finalidade>
    <valor>0</valor>
    <cidade>Itajaí</cidade>
    <bairro>São Vicente</bairro>
    <uf>SC</uf>
    <endereco>Rua Estefano José Vanolli, 1400</endereco>
    <proprietario>Luciana Tavares Nunes</proprietario>
    <contato_proprietario>(47) 99562-9084</contato_proprietario>
    <area>450</area>
    <dormitorios>0</dormitorios>
    <suites>0</suites>
    <vagas>0</vagas>
    <construtora>Engenharia Litoral</construtora>
    <empreendimento></empreendimento>
    <status>disponivel</status>
  </imovel>
</imoveis>`

const XML_TEXT_FIELDS = ['codigo', 'nome', 'tipo', 'finalidade', 'valor', 'cidade', 'bairro', 'uf', 'endereco', 'proprietario', 'contato_proprietario', 'area', 'dormitorios', 'suites', 'vagas', 'construtora', 'empreendimento', 'status']

function parseXmlSample(): DemoDataset {
  const blocks = [...XML_SAMPLE.matchAll(/<imovel>([\s\S]*?)<\/imovel>/g)].map((m) => m[1])
  const rows: ImportRow[] = blocks.map((block, i) => {
    const data: Record<string, string> = {}
    XML_TEXT_FIELDS.forEach((field) => {
      const match = block.match(new RegExp(`<${field}>([\\s\\S]*?)</${field}>`))
      data[field] = match ? match[1].trim() : ''
    })
    return { rowNumber: i + 1, data }
  })
  return {
    fileName: 'tabela_precos_solaris.xml',
    fileType: 'xml',
    sizeKb: 6.8,
    headers: XML_TEXT_FIELDS,
    rows,
    rawPreview: XML_SAMPLE,
  }
}

export function getDemoDataset(type: ImportFileType): DemoDataset {
  if (type === 'csv') return buildCsvDataset()
  if (type === 'xlsx') return buildXlsxDataset()
  if (type === 'xml') return parseXmlSample()
  return buildPdfDemoDataset()
}

function buildPdfDemoDataset(): DemoDataset {
  const headers = [
    'codigo', 'titulo', 'tipo', 'finalidade', 'preco', 'cidade', 'bairro', 'estado',
    'endereco', 'proprietario', 'contato_proprietario', 'metragem', 'dormitorios', 'suites', 'vagas',
    'construtora', 'empreendimento', 'status', 'foto',
  ]
  const rows: string[][] = [
    ['PDF-301', 'Apartamento frente mar 3 suítes', 'apartamento', 'venda', '2350000', 'Balneário Camboriú', 'Barra Sul', 'SC', 'Av. Atlântica, 3900 — Apto 1201', 'Ricardo Santos', '(47) 99111-2233', '142', '3', '3', '2', 'Construtora Atlântica', 'Residencial Vista Mar', 'disponivel', FALLBACK_IMAGES.apartamento[0]],
    ['PDF-302', 'Cobertura Duplex Vista Parque', 'cobertura', 'lancamento', '3490000', 'Itajaí', 'Praia Brava', 'SC', 'Av. José Medeiros Vieira, 1450', 'Patrícia Lima', '(47) 99222-3344', '215', '4', '3', '3', 'Construtora Solaris', 'Solaris Residence', 'lancamento', FALLBACK_IMAGES.cobertura[0]],
    ['PDF-303', 'Casa contemporânea com piscina', 'casa', 'venda', '1980000', 'Florianópolis', 'Jurerê', 'SC', 'Rua das Gaivotas, 520', 'Marcos Oliveira', '(48) 99333-4455', '260', '4', '2', '3', 'Grupo Terra Nova', '', 'disponivel', FALLBACK_IMAGES.casa[0]],
  ]
  return {
    fileName: 'catalogo_imoveis_litoral.pdf',
    fileType: 'pdf',
    sizeKb: 420.5,
    headers,
    rows: rows.map((values, i) => ({
      rowNumber: i + 1,
      data: Object.fromEntries(headers.map((h, idx) => [h, values[idx] ?? ''])),
    })),
    rawPreview: rows.map((r) => `${r[0]} — ${r[1]} (${r[6]}, ${r[5]}/${r[7]}) · R$ ${r[4]}`).join('\n'),
  }
}

/** Lê um arquivo CSV real do usuário (suporta separador ";" ou ","). */
export async function parseCsvFile(file: File): Promise<DemoDataset> {
  const text = await file.text()
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length < 2) throw new Error('O arquivo CSV precisa ter pelo menos o cabeçalho e uma linha de dados.')
  const separator = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const splitLine = (line: string): string[] => {
    const result: string[] = []
    let current = ''
    let inQuotes = false
    for (const ch of line) {
      if (ch === '"') inQuotes = !inQuotes
      else if (ch === separator && !inQuotes) {
        result.push(current.trim())
        current = ''
      } else current += ch
    }
    result.push(current.trim())
    return result
  }
  const headers = splitLine(lines[0])
  const rows: ImportRow[] = lines.slice(1).map((line, i) => {
    const values = splitLine(line)
    return { rowNumber: i + 2, data: Object.fromEntries(headers.map((h, idx) => [h, values[idx] ?? ''])) }
  })
  return {
    fileName: file.name,
    fileType: 'csv',
    sizeKb: Math.max(0.1, Math.round((file.size / 1024) * 10) / 10),
    headers,
    rows,
    rawPreview: lines.join('\n'),
  }
}

/* ------------------------------------------------------------------ */
/* Mapeamento automático                                               */
/* ------------------------------------------------------------------ */

const SYNONYMS: Record<string, string[]> = {
  code: ['codigo', 'codigo do imovel', 'codigo imovel', 'cod', 'referencia'],
  title: ['titulo', 'nome', 'nome do imovel', 'descricao'],
  type: ['tipo', 'tipo de imovel', 'tipo imovel'],
  purpose: ['finalidade', 'objetivo', 'venda ou lancamento'],
  price: ['preco', 'valor', 'valor de venda', 'preco de venda', 'preco r$'],
  state: ['estado', 'uf'],
  city: ['cidade', 'municipio'],
  neighborhood: ['bairro'],
  address: ['endereco', 'logradouro', 'rua'],
  ownerName: ['proprietario', 'dono', 'dono do imovel', 'nome do proprietario', 'proprietario nome'],
  ownerContact: ['contato do proprietario', 'contato proprietario', 'telefone do proprietario', 'telefone proprietario', 'contato dono', 'contato do dono', 'whatsapp proprietario', 'contato', 'telefone'],
  area: ['area', 'metragem', 'area privativa', 'area util', 'area m2', 'metragem m2'],
  bedrooms: ['dormitorios', 'quartos', 'dorms', 'qtd dormitorios', 'dormitorios qtd'],
  suites: ['suites', 'suite'],
  parking: ['vagas', 'garagem', 'vagas de garagem'],
  builder: ['construtora'],
  developer: ['incorporadora'],
  development: ['empreendimento', 'nome do empreendimento'],
  status: ['status', 'disponibilidade', 'status de disponibilidade'],
  images: ['foto', 'fotos', 'foto do imovel', 'imagem', 'imagens', 'url foto', 'url da foto'],
}

export function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Sugere o mapeamento coluna do sistema → coluna do arquivo. */
export function suggestMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {}
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeHeader(h) }))
  IMPORT_COLUMNS.forEach((col) => {
    const candidates = SYNONYMS[col.key] ?? [normalizeHeader(col.label)]
    const found = normalized.find((h) => candidates.includes(h.norm))
    mapping[col.key] = found?.raw ?? ''
  })
  return mapping
}

/* ------------------------------------------------------------------ */
/* Validação                                                           */
/* ------------------------------------------------------------------ */

export function parseNumeric(value: string | undefined): number | null {
  if (value === undefined) return null
  let cleaned = value.replace(/[^\d,.-]/g, '').trim()
  if (!cleaned) return null
  if (cleaned.includes(',') && cleaned.includes('.')) cleaned = cleaned.replace(/\./g, '').replace(',', '.')
  else if (cleaned.includes(',')) cleaned = cleaned.replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) cleaned = cleaned.replace(/\./g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

function parseType(value: string): PropertyType | null {
  const norm = normalizeHeader(value)
  if (!norm) return null
  const aliases: Record<string, PropertyType> = {
    apartamento: 'apartamento',
    casa: 'casa',
    cobertura: 'cobertura',
    studio: 'studio',
    sobrado: 'sobrado',
    terreno: 'terreno',
    'sala comercial': 'sala_comercial',
    galpao: 'galpao',
  }
  return aliases[norm] ?? null
}

function parsePurpose(value: string): PropertyPurpose | null {
  const norm = normalizeHeader(value)
  if (['venda', 'lancamento', 'locacao'].includes(norm)) return norm as PropertyPurpose
  return null
}

function parseStatus(value: string): Property['status'] {
  const norm = normalizeHeader(value)
  if (['reservado', 'vendido', 'lancamento', 'disponivel'].includes(norm)) return norm as Property['status']
  return 'disponivel'
}

function normalizeCode(value: string): string {
  return value.trim().toUpperCase()
}

export function validateImport(
  dataset: DemoDataset,
  mapping: Record<string, string>,
  existingCodes: Set<string>,
): ValidatedRow[] {
  const seen = new Set<string>()
  return dataset.rows.map((row) => {
    const mapped: Record<string, string> = {}
    const errors: string[] = []

    IMPORT_COLUMNS.forEach((col) => {
      const source = mapping[col.key]
      const value = source ? (row.data[source] ?? '').trim() : ''
      mapped[col.key] = value
      if (col.required && !value) errors.push(`"${col.label}" é obrigatório`)
    })

    if (mapped.price && parseNumeric(mapped.price) === null) errors.push('Preço inválido (use apenas números, ex.: 1450000 ou R$ 1.450.000,00)')
    else if (mapped.price && (parseNumeric(mapped.price) ?? 0) <= 0) errors.push('Preço deve ser maior que zero')
    if (mapped.type && !parseType(mapped.type)) errors.push(`Tipo de imóvel não reconhecido: "${mapped.type}"`)
    if (mapped.purpose && !parsePurpose(mapped.purpose)) errors.push(`Finalidade não reconhecida: "${mapped.purpose}"`)
    if (mapped.state && !/^[A-Za-z]{2}$/.test(mapped.state)) errors.push('Estado deve ter a sigla com 2 letras (ex.: SC)')
    if (mapped.area && parseNumeric(mapped.area) === null) errors.push('Metragem inválida')

    let status: ValidatedRow['status'] = 'valid'
    const code = normalizeCode(mapped.code ?? '')
    if (errors.length === 0) {
      if (code && existingCodes.has(code.toLowerCase())) {
        status = 'duplicate'
        errors.push('Código já cadastrado na base de imóveis')
      } else if (code && seen.has(code.toLowerCase())) {
        status = 'duplicate'
        errors.push('Código duplicado dentro do próprio arquivo')
      }
    }
    if (errors.length > 0 && status !== 'duplicate') status = 'invalid'
    if (code && !seen.has(code.toLowerCase())) seen.add(code.toLowerCase())

    return { rowNumber: row.rowNumber, raw: row.data, mapped, status, errors }
  })
}

/* ------------------------------------------------------------------ */
/* Conversão para imóvel                                               */
/* ------------------------------------------------------------------ */

const FALLBACK_IMAGES: Record<string, string[]> = {
  apartamento: ['https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=70', 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=70'],
  casa: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=70', 'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1200&q=70'],
  cobertura: ['https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=70', 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1200&q=70'],
  studio: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1200&q=70'],
  sobrado: ['https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=1200&q=70'],
  terreno: ['https://images.unsplash.com/photo-1449844908441-8829872d2607?auto=format&fit=crop&w=1200&q=70'],
  sala_comercial: ['https://images.unsplash.com/photo-1497366754035-f200968a6e72?auto=format&fit=crop&w=1200&q=70'],
  galpao: ['https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=70'],
}

async function buildPropertyInputs(rows: ValidatedRow[], companyId: string | null): Promise<PropertyInput[]> {
  const [builders, developers, developments] = await Promise.all([
    repositories.builders.listAll(),
    repositories.developers.listAll(),
    repositories.developments.listAll(),
  ])
  const findBuilder = (name: string) =>
    builders.find((b) => normalizeHeader(b.name) === normalizeHeader(name) || normalizeHeader(b.name).includes(normalizeHeader(name))) ?? builders[0]
  const findDeveloper = (name: string) =>
    developers.find((d) => normalizeHeader(d.name) === normalizeHeader(name) || normalizeHeader(d.name).includes(normalizeHeader(name)))
  const findDevelopment = (name: string) =>
    developments.find((d) => normalizeHeader(d.name) === normalizeHeader(name) || normalizeHeader(d.name).includes(normalizeHeader(name)))

  return rows.map((row) => {
    const m = row.mapped
    const type = parseType(m.type) ?? 'apartamento'
    const purpose = parsePurpose(m.purpose) ?? 'venda'
    const builder = findBuilder(m.builder ?? '')
    const developer = findDeveloper(m.developer ?? '')
    const development = findDevelopment(m.development ?? '')
    const city = m.city
    const neighborhood = m.neighborhood
    const state = (m.state || 'SC').toUpperCase()
    const area = parseNumeric(m.area) ?? 0
    const price = parseNumeric(m.price) ?? 0
    const title = m.title || `${PROPERTY_TYPE_LABELS[type]} em ${neighborhood}`
    const parsedImages = (m.images ?? '')
      .split(/\s*\|\s*|\r?\n+/)
      .map((s) => s.trim())
      .filter((s) => s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:image/'))
    return {
      code: normalizeCode(m.code),
      title,
      description: `${title}. Imóvel com ${area} m² em ${neighborhood}, ${city}/${state}. Cadastrado via importação de planilha.`,
      developmentId: development?.id ?? null,
      builderId: builder?.id ?? '',
      developerId: developer?.id ?? development?.developerId ?? null,
      companyId: companyId || null,
      ownerName: m.ownerName ?? '',
      ownerContact: m.ownerContact ?? '',
      state,
      city,
      neighborhood,
      address: m.address || `${neighborhood}, ${city}`,
      type,
      purpose,
      price,
      area,
      bedrooms: parseNumeric(m.bedrooms) ?? 0,
      suites: parseNumeric(m.suites) ?? 0,
      bathrooms: Math.max(1, parseNumeric(m.suites) ?? 0) + 1,
      parking: parseNumeric(m.parking) ?? 0,
      status: purpose === 'lancamento' ? 'lancamento' : parseStatus(m.status ?? ''),
      images: parsedImages.length > 0 ? parsedImages : (development?.images?.slice(0, 3) ?? FALLBACK_IMAGES[type] ?? FALLBACK_IMAGES.apartamento),
      features: ['Cadastro via importação', 'Portaria 24h', PROPERTY_PURPOSE_LABELS[purpose]],
    }
  })
}

/* ------------------------------------------------------------------ */
/* Serviço                                                             */
/* ------------------------------------------------------------------ */

export const importService = {
  getDemoDataset,
  suggestMapping,
  validateImport,
  parseCsvFile,

  async listImports(query: ImportQuery = {}): Promise<PaginatedResult<PropertyImport>> {
    return repositories.imports.list(query)
  },

  /** Confirma a importação: cria os imóveis válidos e grava o relatório. */
  async confirmImport(params: {
    dataset: DemoDataset
    mapping: Record<string, string>
    rows: ValidatedRow[]
    companyId: string | null
    actor: Session
  }): Promise<ImportResult> {
    const { dataset, mapping, rows, companyId, actor } = params
    const hasImportPerm = can(actor.role, 'master.imports') || can(actor.role, 'company.imports') || can(actor.role, 'broker.imports')
    if (!hasImportPerm || !can(actor.role, 'property.create')) {
      throw new Error('Você não tem permissão para importar tabelas de imóveis.')
    }
    const targetCompanyId = actor.role === 'master' ? companyId || null : actor.companyId ?? null
    if (actor.role === 'master' && !targetCompanyId) {
      throw new Error('Selecione a imobiliária de destino antes de importar.')
    }
    if (actor.role === 'company') {
      if (!targetCompanyId) throw new Error('Seu usuário não está vinculado a uma imobiliária.')
      if (companyId && actor.companyId !== companyId) throw new Error('Você só pode importar imóveis para a sua imobiliária.')
    }

    const valid = rows.filter((r) => r.status === 'valid')
    if (valid.length === 0) throw new Error('Nenhum registro válido para importar.')

    // Revalida os códigos no momento da confirmação para evitar duplicidades
    const existing = await repositories.properties.listAll()
    const existingCodes = new Set(existing.map((p) => p.code.toLowerCase()))
    const fresh = valid.filter((r) => !existingCodes.has(normalizeCode(r.mapped.code).toLowerCase()))
    if (fresh.length === 0) throw new Error('Todos os registros válidos já existem na base.')

    const inputs = await buildPropertyInputs(fresh, targetCompanyId)
    const created: Property[] = []
    for (const input of inputs) {
      try {
        // Quem importou o arquivo é o autor dos imóveis criados (único que vê endereço, proprietário e contato).
        created.push(await repositories.properties.create({ ...input, createdByUserId: actor.userId }))
      } catch {
        // Código duplicado detectado no momento da gravação — ignora o registro
      }
    }

    const duplicateRows = rows.filter((r) => r.status === 'duplicate').length + (fresh.length - created.length)
    const invalidRows = rows.filter((r) => r.status === 'invalid').length
    const activeMapping: Record<string, string> = {}
    Object.entries(mapping).forEach(([key, value]) => {
      if (value) activeMapping[key] = value
    })

    const record = await repositories.imports.create({
      fileName: dataset.fileName,
      fileType: dataset.fileType,
      rows: rows.length,
      validRows: rows.filter((r) => r.status === 'valid').length,
      duplicateRows,
      invalidRows,
      importedRows: created.length,
      status: 'completed',
      userId: actor.userId,
      userName: actor.name,
      companyId: targetCompanyId,
      mapping: activeMapping,
    })

    await auditService.log(actor, 'import.create', 'property_imports', `Importou ${created.length} imóveis do arquivo ${dataset.fileName}`, record.id)
    return { record, createdProperties: created }
  },
}
