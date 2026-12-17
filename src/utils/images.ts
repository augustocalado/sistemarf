/**
 * Placeholder local (SVG inline) usado quando uma imagem externa não carrega.
 * Mantém a interface apresentável mesmo sem conexão com a internet.
 */
export const FALLBACK_PROPERTY_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#142b4f"/>
        <stop offset="1" stop-color="#0b1f3c"/>
      </linearGradient>
    </defs>
    <rect width="800" height="520" fill="url(#g)"/>
    <g fill="none" stroke="#5e86bb" stroke-width="6" stroke-linejoin="round" opacity=".7">
      <path d="M250 330V200l150-80 150 80v130"/>
      <path d="M210 330h380"/>
      <rect x="330" y="250" width="50" height="80"/>
      <rect x="410" y="240" width="60" height="45"/>
    </g>
    <circle cx="630" cy="110" r="34" fill="#f97316" opacity=".85"/>
    <text x="400" y="420" text-anchor="middle" fill="#94b0d6" font-family="Arial, sans-serif" font-size="24" font-weight="600" letter-spacing="4">SISTEMA FR</text>
  </svg>`,
)}`

export const FALLBACK_AVATAR_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#142b4f"/><circle cx="100" cy="78" r="34" fill="#5e86bb"/><path d="M36 180c8-38 34-56 64-56s56 18 64 56" fill="#5e86bb"/></svg>`,
)}`
