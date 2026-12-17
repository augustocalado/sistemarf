import { settingsService } from '@/services/settings/settingsService'

export interface SeoMetaOptions {
  title: string
  description: string
  canonicalPath?: string
  image?: string
  robots?: string
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(href: string): void {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

function buildCanonicalUrl(canonicalPath?: string): string {
  const settings = settingsService.get()
  const rawBase = settings.canonicalBaseUrl?.trim() || window.location.origin
  const base = rawBase.replace(/\/+$/, '')
  const path = canonicalPath ?? `${window.location.pathname}${window.location.search}`
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

function trackVirtualPageView(title: string, url: string): void {
  const win = window as unknown as {
    gtag?: (...args: unknown[]) => void
    fbq?: (...args: unknown[]) => void
  }
  const settings = settingsService.get()
  if (settings.googleTagId && typeof win.gtag === 'function') {
    win.gtag('event', 'page_view', {
      page_title: title,
      page_location: url,
      page_path: window.location.pathname + window.location.search,
    })
  }
  if (settings.metaPixelId && typeof win.fbq === 'function') {
    win.fbq('track', 'PageView')
  }
}

export function applySeoMeta({
  title,
  description,
  canonicalPath,
  image,
  robots = 'index, follow',
  jsonLd,
}: SeoMetaOptions): () => void {
  document.title = title

  const canonicalUrl = buildCanonicalUrl(canonicalPath)
  const defaultImage = `${canonicalUrl.split('/').slice(0, 3).join('/')}/logo-portal-litoraneo.jpg`
  const resolvedImage = image || defaultImage

  upsertMeta('name', 'description', description)
  upsertMeta('name', 'robots', robots)
  upsertCanonical(canonicalUrl)

  upsertMeta('property', 'og:title', title)
  upsertMeta('property', 'og:description', description)
  upsertMeta('property', 'og:url', canonicalUrl)
  upsertMeta('property', 'og:image', resolvedImage)

  upsertMeta('name', 'twitter:title', title)
  upsertMeta('name', 'twitter:description', description)
  upsertMeta('name', 'twitter:image', resolvedImage)

  if (!robots.startsWith('noindex')) {
    trackVirtualPageView(title, canonicalUrl)
  }

  const scriptId = 'portallitoraneo-seo-jsonld'
  if (jsonLd) {
    let ldScript = document.getElementById(scriptId) as HTMLScriptElement | null
    if (!ldScript) {
      ldScript = document.createElement('script')
      ldScript.id = scriptId
      ldScript.type = 'application/ld+json'
      document.head.appendChild(ldScript)
    }
    ldScript.text = JSON.stringify(jsonLd)
  }

  return () => {
    document.getElementById(scriptId)?.remove()
  }
}
