/** Gera identificadores únicos legíveis (ex.: prp_lx9f2k1a). */
export function uid(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8)
  const time = Date.now().toString(36).slice(-4)
  return `${prefix}_${time}${random}`
}
