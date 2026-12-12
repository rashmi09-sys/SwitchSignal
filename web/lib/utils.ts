import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' }

/** Dates are shown in IST, the timezone the captures were made in, and labelled as such. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.toLocaleDateString('en-GB', { ...IST, day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-GB', { ...IST, hour: '2-digit', minute: '2-digit' })} IST`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-GB', { ...IST, day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatNumber(n: number | null | undefined): string {
  return n == null ? '—' : n.toLocaleString('en-US')
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function pathOf(url: string): string {
  try {
    const u = new URL(url)
    return u.pathname === '/' ? u.hostname.replace(/^www\./, '') : u.pathname.replace(/\/$/, '')
  } catch {
    return url
  }
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
}
