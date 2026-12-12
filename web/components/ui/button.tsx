import Link from 'next/link'
import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'
type Size = 'xs' | 'sm' | 'md'

const base =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-[background-color,border-color,color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-45 select-none'
const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-2 shadow-[0_1px_0_rgba(0,0,0,0.04)]',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-subtle hover:border-line-strong',
  ghost: 'text-ink-2 hover:bg-subtle hover:text-ink',
  danger: 'border border-bad-line bg-surface text-bad hover:bg-bad-soft',
  link: 'text-accent hover:text-accent-hover underline-offset-4 hover:underline px-0 h-auto',
}
const sizes: Record<Size, string> = {
  xs: 'h-6 px-2 text-xs',
  sm: 'h-7 px-2.5 text-[13px]',
  md: 'h-8 px-3 text-[13px]',
}

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], variant !== 'link' && sizes[size], className)
}

export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...props }, ref) {
    return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />
  },
)

export function ButtonLink({ href, variant = 'secondary', size = 'md', className, external, children, ...rest }: { href: string; variant?: Variant; size?: Size; className?: string; external?: boolean; children: React.ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  if (external)
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" className={buttonClass(variant, size, className)} {...rest}>
        {children}
      </a>
    )
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  )
}
