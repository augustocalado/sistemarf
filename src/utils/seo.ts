export interface SeoMetaOptions {
  title: string
  description: string
  jsonLd?: Record<string, unknown>
}

export function applySeoMeta({ title, description, jsonLd }: SeoMetaOptions): () => void {
  document.title = title

  let metaDesc = document.querySelector('meta[name="description"]')
  if (!metaDesc) {
    metaDesc = document.createElement('meta')
    metaDesc.setAttribute('name', 'description')
    document.head.appendChild(metaDesc)
  }
  metaDesc.setAttribute('content', description)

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
