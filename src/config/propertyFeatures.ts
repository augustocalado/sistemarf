export interface PropertyFeatureGroup {
  id: 'lazer' | 'internos' | 'infraestrutura' | 'localizacao' | 'seguranca' | 'outros'
  label: string
  items: readonly string[]
}

export const PROPERTY_FEATURE_GROUPS: readonly PropertyFeatureGroup[] = [
  {
    id: 'lazer',
    label: 'Área de Lazer',
    items: [
      'Academia',
      'Beauty Care',
      'Bicicletário',
      'Brinquedoteca',
      'Cinema',
      'Coworking',
      'Espaço Gourmet / Churrasqueira',
      'Espaço Pet',
      'Espaço Teen',
      'Espaço Zen',
      'Jardim Interno / Inverno',
      'Market (Mercadinho)',
      'Piscina Adulto',
      'Piscina Aquecida',
      'Piscina com Deck',
      'Piscina Infantil',
      'Pista de Cooper',
      'Playground',
      'Quadra Poliesportiva',
      'Redário',
      'Sala de Estudo',
      'Sala de jogos Adulto',
      'Sala de jogos Juvenil',
      'Salão de festas',
      'Sauna',
      'Solarium',
      'Spa / hidromassagem',
      'Surf Lounge',
    ],
  },
  {
    id: 'internos',
    label: 'Diferenciais Internos',
    items: [
      'Aquecimento a gás',
      'Aquecimento de Água Solar',
      'Ar-condicionado instalado',
      'Área de Serviço / Lavanderia',
      'Área Técnica',
      'Automação residencial (Alexa, Google Home etc.)',
      'Banheira de Hidromassagem',
      'Closet',
      'Cozinha Americana',
      'Cozinha Planejada',
      'Despensa de Alimentos',
      'Fechadura digital',
      'Frente mar',
      'Iluminação em Gesso / LED',
      'Infra para Ar-Condicionado',
      'Janelas de alumínio',
      'Mobiliado',
      'Móveis Planejados',
      'Piso de Madeira / Laminado',
      'Piso porcelanato',
      'Quintal',
      'Semi-Mobiliado',
      'Varanda',
      'Varanda com churrasqueira carvão',
      'Varanda Envidraçada',
      'Varanda Gourmet',
      'Vista livre',
      'Vista para o mar',
    ],
  },
  {
    id: 'infraestrutura',
    label: 'Infraestrutura',
    items: [
      'Acessibilidade PNE',
      'Água Individualizada',
      'Box / Depósito',
      'Cerca Elétrica',
      'Controle de Acesso por facial',
      'Elevador de Serviço',
      'Elevador Social',
      'Gás Encanado',
      'Gerador de Energia (Áreas Comuns)',
      'Hall de Entrada',
      'Interfone',
      'Monitoramento por Câmeras',
      'Portão Eletrônico',
      'Portaria 24h',
      'Portaria Virtual',
      'Vaga com Carregamento Elétrico',
      'Vaga de Garagem Coberta',
      'Wi-fi',
      'Zeladoria',
    ],
  },
  {
    id: 'localizacao',
    label: 'Localização',
    items: [
      'Fácil acesso a avenidas principais',
      'Perto de shopping',
      'Próximo a Escolas',
      'Próximo a Farmácia',
      'Próximo a hospitais',
      'Próximo à Orla da Praia',
      'Próximo a Padaria',
      'Próximo a Restaurantes',
      'Próximo a Supermercados',
      'Próximo a transporte público',
    ],
  },
  {
    id: 'seguranca',
    label: 'Segurança',
    items: [
      'Alarme Monitorado 24h',
      'Cerca Elétrica de Alta Voltagem',
      'Circuito Interno de TV (CCTV)',
      'Interfone com Câmera',
      'Portão Eletrônico Rápido',
      'Ronda Interna',
      'Sensores de Movimento',
    ],
  },
] as const

function normalizeKey(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const CANONICAL_FEATURE_MAP = new Map<string, { groupId: PropertyFeatureGroup['id']; label: string }>()
for (const group of PROPERTY_FEATURE_GROUPS) {
  for (const item of group.items) {
    CANONICAL_FEATURE_MAP.set(normalizeKey(item), { groupId: group.id, label: item })
  }
}

/** Separa os diferenciais salvos em itens conhecidos (checkboxes) e diferenciais extras livres. */
export function splitPropertyFeatures(features: string[]): { selected: string[]; custom: string[] } {
  const selectedSet = new Set<string>()
  const custom: string[] = []
  for (const raw of features) {
    const clean = raw.trim()
    if (!clean) continue
    const match = CANONICAL_FEATURE_MAP.get(normalizeKey(clean))
    if (match) {
      selectedSet.add(match.label)
    } else if (!custom.includes(clean)) {
      custom.push(clean)
    }
  }
  return { selected: Array.from(selectedSet), custom }
}

/** Agrupa os diferenciais de um imóvel por categoria para exibição na ficha do anúncio. */
export function groupPropertyFeatures(features: string[]): Array<{ id: PropertyFeatureGroup['id']; label: string; items: string[] }> {
  const buckets = new Map<PropertyFeatureGroup['id'], string[]>()
  for (const g of PROPERTY_FEATURE_GROUPS) buckets.set(g.id, [])
  const others: string[] = []

  for (const raw of features) {
    const clean = raw.trim()
    if (!clean) continue
    const match = CANONICAL_FEATURE_MAP.get(normalizeKey(clean))
    if (match) {
      const list = buckets.get(match.groupId)!
      if (!list.includes(match.label)) list.push(match.label)
    } else if (!others.includes(clean)) {
      others.push(clean)
    }
  }

  const result: Array<{ id: PropertyFeatureGroup['id']; label: string; items: string[] }> = []
  for (const g of PROPERTY_FEATURE_GROUPS) {
    const items = buckets.get(g.id) ?? []
    if (items.length > 0) result.push({ id: g.id, label: g.label, items })
  }
  if (others.length > 0) {
    result.push({ id: 'outros', label: 'Outros diferenciais', items: others })
  }
  return result
}
