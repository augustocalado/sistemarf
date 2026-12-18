import { z } from 'zod'

export const PASSWORD_MIN_LENGTH = 8

export interface PasswordRuleResult {
  id: string
  label: string
  passed: boolean
}

/**
 * Avalia cada requisito de senha forte:
 * - Mínimo de 8 caracteres
 * - Pelo menos 1 letra maiúscula
 * - Pelo menos 1 letra minúscula
 * - Pelo menos 1 número
 * - Pelo menos 1 caractere especial / pontuação ou acentuação (ex.: @ ! # $ % _ - . á ç)
 */
export function evaluatePasswordRules(password: string): PasswordRuleResult[] {
  const value = password ?? ''
  return [
    { id: 'length', label: `Mínimo de ${PASSWORD_MIN_LENGTH} caracteres`, passed: value.length >= PASSWORD_MIN_LENGTH },
    { id: 'upper', label: 'Pelo menos 1 letra maiúscula (A–Z)', passed: /[A-ZÀ-ÖØ-Þ]/.test(value) },
    { id: 'lower', label: 'Pelo menos 1 letra minúscula (a–z)', passed: /[a-zß-öø-ÿ]/.test(value) },
    { id: 'number', label: 'Pelo menos 1 número (0–9)', passed: /\d/.test(value) },
    { id: 'special', label: 'Pelo menos 1 caractere especial ou acentuação (@, !, #, ç, á...)', passed: /[^a-zA-Z0-9\s]/.test(value) },
  ]
}

export function validateStrongPassword(password: string): string | null {
  const value = (password ?? '').trim()
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`
  }
  if (!/[A-ZÀ-ÖØ-Þ]/.test(value)) {
    return 'A senha deve conter pelo menos 1 letra maiúscula.'
  }
  if (!/[a-zß-öø-ÿ]/.test(value)) {
    return 'A senha deve conter pelo menos 1 letra minúscula.'
  }
  if (!/\d/.test(value)) {
    return 'A senha deve conter pelo menos 1 número.'
  }
  if (!/[^a-zA-Z0-9\s]/.test(value)) {
    return 'A senha deve conter pelo menos 1 caractere especial ou acentuação (ex.: @, !, #, $).'
  }
  return null
}

export const strongPasswordSchema = z.string().superRefine((val, ctx) => {
  const err = validateStrongPassword(val)
  if (err) {
    ctx.addIssue({ code: 'custom', message: err })
  }
})

export function generateStrongPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghjkmnpqrstuvwxyz'
  const digits = '23456789'
  const symbols = '@#!$%&*'
  const all = upper + lower + digits
  const pick = (pool: string) => pool.charAt(Math.floor(Math.random() * pool.length))
  let out = `Pl${pick(symbols)}${pick(digits)}${pick(upper)}${pick(lower)}`
  for (let i = 0; i < 4; i += 1) {
    out += pick(all)
  }
  return out
}
