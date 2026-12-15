export type ValidationResult = true | string

function parseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

export function validateHttpsUrl(value: string | null | undefined): ValidationResult {
  if (!value) return true
  const url = parseUrl(value)
  if (!url || url.protocol !== 'https:') return 'Debe ser una URL completa que empiece con https://'
  if (!url.hostname.includes('.') || url.hostname === 'localhost') {
    return 'La URL debe apuntar a un dominio público.'
  }
  if (url.username || url.password) return 'La URL no debe incluir credenciales.'
  return true
}

export function validateSocialUrl(
  value: string | null | undefined,
  iconKey: string | null | undefined,
): ValidationResult {
  if (!value) return true
  if (iconKey === 'email') {
    const url = parseUrl(value)
    const address = url?.protocol === 'mailto:' ? decodeURIComponent(url.pathname) : ''
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
      ? true
      : 'Para «Correo» usa el formato mailto:nombre@dominio.com'
  }
  return validateHttpsUrl(value)
}

export function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date
}

export function validateNotFutureDate(
  value: string | null | undefined,
  now: Date = new Date(),
): ValidationResult {
  if (!value) return true
  const date = parseIsoDate(value)
  if (!date) return 'Fecha inválida (formato esperado: AAAA-MM-DD).'
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  return date.getTime() <= today.getTime() ? true : 'La fecha de emisión no puede ser futura.'
}

export function validateExpiryAfterIssue(
  issueDate: string | null | undefined,
  expiresAt: string | null | undefined,
): ValidationResult {
  if (!expiresAt) return true
  const expiry = parseIsoDate(expiresAt)
  if (!expiry) return 'Fecha inválida (formato esperado: AAAA-MM-DD).'
  const issue = parseIsoDate(issueDate)
  if (issue && expiry.getTime() <= issue.getTime()) {
    return 'El vencimiento debe ser posterior a la fecha de emisión.'
  }
  return true
}

export function validateYearRange(
  startYear: number | null | undefined,
  endYear: number | null | undefined,
): ValidationResult {
  if (endYear == null || startYear == null) return true
  return endYear >= startYear ? true : 'El año de fin debe ser igual o posterior al de inicio.'
}

export function validateDateOrder(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): ValidationResult {
  const start = parseIsoDate(startDate)
  const end = parseIsoDate(endDate)
  if (!start || !end) return true
  return end.getTime() >= start.getTime()
    ? true
    : 'La fecha de fin debe ser igual o posterior al de inicio.'
}

export function validatePdfFile(value: { mimeType?: string } | null | undefined): ValidationResult {
  if (!value?.mimeType) return true
  return value.mimeType === 'application/pdf' ? true : 'El CV debe ser un archivo PDF.'
}

export function validateAltText(
  alt: string | null | undefined,
  parent: { url?: string | null } | null | undefined,
): ValidationResult {
  if (!parent?.url) return true
  return alt && alt.trim().length > 0
    ? true
    : 'El texto alternativo es obligatorio (accesibilidad y SEO).'
}
