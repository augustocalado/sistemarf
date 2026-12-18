export interface DetectedLocation {
  city: string
  state: string | null
  source: 'vercel_ip' | 'gps'
}

const SESSION_CACHE_KEY = 'portallitoraneo:geo:v1'
const DISMISSED_KEY = 'portallitoraneo:geo:all-cities'

function normalizeCity(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * Encontra o nome exato da cidade no catálogo (ex.: "Praia Grande") correspondente
 * à cidade detectada pelo IP ou GPS (sem depender de acentuação ou maiúsculas).
 */
export function matchCatalogCity(detectedCity: string | null | undefined, availableCities: string[]): string | null {
  if (!detectedCity || availableCities.length === 0) return null
  const target = normalizeCity(detectedCity)
  if (!target) return null
  return availableCities.find((c) => normalizeCity(c) === target) ?? null
}

export const geoService = {
  isAllCitiesPreferred(): boolean {
    try {
      return window.sessionStorage.getItem(DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  },

  setAllCitiesPreferred(value: boolean): void {
    try {
      if (value) window.sessionStorage.setItem(DISMISSED_KEY, '1')
      else window.sessionStorage.removeItem(DISMISSED_KEY)
    } catch {
      // ignora
    }
  },

  getCached(): DetectedLocation | null {
    try {
      const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as DetectedLocation
      return parsed?.city ? parsed : null
    } catch {
      return null
    }
  },

  saveCache(loc: DetectedLocation): void {
    try {
      window.sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(loc))
    } catch {
      // ignora
    }
  },

  /** Detecção silenciosa e instantânea por IP via header nativo da Vercel (/api/geo). */
  async detectByIp(): Promise<DetectedLocation | null> {
    const cached = this.getCached()
    if (cached) return cached

    try {
      const res = await fetch('/api/geo', { cache: 'no-store' })
      if (!res.ok) return null
      const data = (await res.json()) as { city?: string | null; state?: string | null }
      if (!data.city) return null
      const loc: DetectedLocation = {
        city: data.city,
        state: data.state ?? null,
        source: 'vercel_ip',
      }
      this.saveCache(loc)
      return loc
    } catch {
      return null
    }
  },

  /** Detecção precisa sob demanda usando GPS do navegador (quando o usuário clica no botão). */
  async detectByGps(): Promise<DetectedLocation> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error('Seu navegador não suporta geolocalização por GPS.')
    }

    const coords = await new Promise<GeolocationCoordinates>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve(pos.coords),
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reject(new Error('Permissão de localização negada no navegador.'))
          } else {
            reject(new Error('Não foi possível obter sua localização agora.'))
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 300_000 },
      )
    })

    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(coords.latitude)}&longitude=${encodeURIComponent(coords.longitude)}&localityLanguage=pt`
    const res = await fetch(url)
    if (!res.ok) {
      throw new Error('Não foi possível identificar sua cidade pela localização.')
    }
    const geo = (await res.json()) as {
      city?: string
      locality?: string
      principalSubdivisionCode?: string
    }
    const city = (geo.city || geo.locality || '').trim()
    if (!city) {
      throw new Error('Não foi possível identificar o nome da sua cidade.')
    }
    const state = geo.principalSubdivisionCode ? geo.principalSubdivisionCode.replace(/^BR-/, '').slice(0, 2) : null
    const loc: DetectedLocation = { city, state, source: 'gps' }
    this.saveCache(loc)
    this.setAllCitiesPreferred(false)
    return loc
  },
}
