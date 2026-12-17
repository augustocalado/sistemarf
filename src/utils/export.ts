/** Exporta uma lista de objetos para CSV (separador ";" compatível com Excel pt-BR). */
export function downloadCsv<T extends Record<string, unknown>>(filename: string, rows: T[], columns?: { key: keyof T & string; label: string }[]): void {
  const cols = columns ?? (Object.keys(rows[0] ?? {}) as (keyof T & string)[]).map((key) => ({ key, label: String(key) }))
  const escape = (value: unknown): string => {
    const str = value === null || value === undefined ? '' : String(value)
    return `"${str.replace(/"/g, '""')}"`
  }
  const lines = [cols.map((c) => escape(c.label)).join(';'), ...rows.map((row) => cols.map((c) => escape(row[c.key])).join(';'))]
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** Dispara o download de um arquivo de texto (usado no modelo de importação). */
export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([`\uFEFF${content}`], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
