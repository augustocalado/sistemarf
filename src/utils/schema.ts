import { APP_NAME, PROPERTY_PURPOSE_LABELS, PROPERTY_TYPE_LABELS } from '@/config/app'
import type { PropertyView } from '@/services/properties/propertyService'
import type { PlatformSettings } from '@/services/settings/settingsService'
import { buildPublicPropertyPath } from './slug'

const SCHEMA_TYPE_MAP: Record<string, string> = {
  apartamento: 'Apartment',
  cobertura: 'Apartment',
  studio: 'Apartment',
  casa: 'SingleFamilyResidence',
  sobrado: 'SingleFamilyResidence',
  terreno: 'Residence',
  sala_comercial: 'Place',
  galpao: 'Place',
}

function isHttpUrl(url?: string | null): url is string {
  return Boolean(url && (url.startsWith('http://') || url.startsWith('https://')))
}

export function buildPropertyJsonLd(property: PropertyView, siteUrl: string): Record<string, unknown>[] {
  const base = siteUrl.replace(/\/+$/, '')
  const canonicalUrl = `${base}${buildPublicPropertyPath(property)}`
  const httpImages = property.images.filter(isHttpUrl)
  const fallbackImage = `${base}/logo-portal-litoraneo.jpg`
  const images = httpImages.length > 0 ? httpImages : [fallbackImage]

  const accommodationType = SCHEMA_TYPE_MAP[property.type] ?? 'Residence'
  const purposeLabel = PROPERTY_PURPOSE_LABELS[property.purpose] ?? property.purpose
  const typeLabel = PROPERTY_TYPE_LABELS[property.type] ?? property.type

  const listing: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': ['RealEstateListing', accommodationType],
    '@id': canonicalUrl,
    url: canonicalUrl,
    name: property.title,
    description: property.description || `${typeLabel} para ${purposeLabel.toLowerCase()} em ${property.neighborhood}, ${property.city}/${property.state}.`,
    sku: property.code,
    datePosted: property.createdAt,
    dateModified: property.updatedAt,
    image: images,
    floorSize: {
      '@type': 'QuantitativeValue',
      value: property.area,
      unitCode: 'MTK',
    },
    ...(property.bedrooms > 0 ? { numberOfBedrooms: property.bedrooms, numberOfRooms: property.bedrooms } : {}),
    ...(property.bathrooms > 0 ? { numberOfBathroomsTotal: property.bathrooms } : {}),
    address: {
      '@type': 'PostalAddress',
      addressLocality: property.city,
      addressRegion: property.state,
      addressCountry: 'BR',
      ...(property.neighborhood ? { streetAddress: property.neighborhood } : {}),
    },
    ...(property.features.length > 0
      ? {
          amenityFeature: property.features.map((feat) => ({
            '@type': 'LocationFeatureSpecification',
            name: feat,
            value: true,
          })),
        }
      : {}),
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      price: property.price,
      priceCurrency: 'BRL',
      availability:
        property.status === 'disponivel' || property.status === 'lancamento'
          ? 'https://schema.org/InStock'
          : property.status === 'reservado'
            ? 'https://schema.org/LimitedAvailability'
            : 'https://schema.org/SoldOut',
      businessFunction:
        property.purpose === 'locacao'
          ? 'http://purl.org/goodrelations/v1#LeaseOut'
          : 'http://purl.org/goodrelations/v1#Sell',
      seller: {
        '@type': 'RealEstateAgent',
        name: property.contactName || APP_NAME,
        ...(property.contactPhone ? { telephone: property.contactPhone } : {}),
      },
    },
  }

  const breadcrumb: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Início', item: `${base}/` },
      { '@type': 'ListItem', position: 2, name: 'Imóveis', item: `${base}/imoveis` },
      {
        '@type': 'ListItem',
        position: 3,
        name: property.city,
        item: `${base}/imoveis?cidade=${encodeURIComponent(property.city)}`,
      },
      {
        '@type': 'ListItem',
        position: 4,
        name: property.neighborhood,
        item: `${base}/imoveis?cidade=${encodeURIComponent(property.city)}&bairro=${encodeURIComponent(property.neighborhood)}`,
      },
      { '@type': 'ListItem', position: 5, name: property.title, item: canonicalUrl },
    ],
  }

  return [listing, breadcrumb]
}

export function buildHomeJsonLd(siteUrl: string, cities: string[], settings: PlatformSettings): Record<string, unknown>[] {
  const base = siteUrl.replace(/\/+$/, '')
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: settings.platformName || APP_NAME,
      url: base,
      logo: `${base}/logo-portal-litoraneo.jpg`,
      email: settings.supportEmail,
      telephone: settings.supportPhone,
      description: settings.aboutLead,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'RealEstateAgent',
      name: settings.platformName || APP_NAME,
      url: base,
      image: `${base}/logo-portal-litoraneo.jpg`,
      telephone: settings.supportPhone,
      email: settings.supportEmail,
      areaServed: cities.map((cityName) => ({
        '@type': 'City',
        name: cityName,
        url: `${base}/imoveis?cidade=${encodeURIComponent(cityName)}`,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: settings.platformName || APP_NAME,
      url: base,
      inLanguage: 'pt-BR',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${base}/imoveis?term={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ]
}

export function buildPlansFaqJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Como anunciar imóveis no Portal Litorâneo como corretor ou imobiliária?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Basta escolher um plano na página de Planos do Portal Litorâneo e criar sua conta. Corretores autônomos podem começar no plano gratuito e imobiliárias contam com planos dedicados para gestão de equipe, importação de imóveis e destaque na vitrine.',
        },
      },
      {
        '@type': 'Question',
        name: 'Os dados do proprietário do imóvel ficam protegidos no Portal Litorâneo?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sim. O nome do proprietário, telefone do dono e endereço exato ficam isolados e visíveis apenas para o corretor ou imobiliária que cadastrou o imóvel.',
        },
      },
      {
        '@type': 'Question',
        name: 'Como o comprador entra em contato sobre um imóvel anunciado?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Em cada anúncio há um botão direto de WhatsApp que abre a conversa diretamente com o corretor ou imobiliária responsável pelo imóvel, sem intermediários.',
        },
      },
    ],
  }
}

export function buildAboutFaqJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Em quais cidades o Portal Litorâneo atua?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'O Portal Litorâneo atua em todas as cidades do litoral brasileiro, incluindo Baixada Santista (Santos, Praia Grande, Guarujá, São Vicente, Cubatão, Bertioga, Itanhaém, Mongaguá, Peruíbe), Litoral Norte de SP, Litoral Sul (Balneário Camboriú, Itapema, Florianópolis, Porto Belo, Itajaí) e litorais do RJ, ES, Nordeste e Norte.',
        },
      },
      {
        '@type': 'Question',
        name: 'O Portal Litorâneo vende imóveis à venda, locação e lançamentos?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sim. A vitrine reúne apartamentos, casas, coberturas, studios, sobrados, terrenos e imóveis comerciais para venda, locação e lançamentos de construtoras e imobiliárias parceiras.',
        },
      },
    ],
  }
}
