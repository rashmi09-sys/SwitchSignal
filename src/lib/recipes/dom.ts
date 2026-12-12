import type { AnyNode } from 'domhandler'

/** Visible text of a node with a space between elements, so "£1.00</p><p>In stock" stays two words. */
export function textOf(node: AnyNode, skip?: (n: AnyNode) => boolean): string {
  const parts: string[] = []
  const walk = (n: AnyNode) => {
    if (n.type === 'text') parts.push((n as unknown as { data: string }).data)
    else if (n.type === 'tag' || n.type === 'root') {
      const name = (n as unknown as { name?: string }).name
      if (name === 'script' || name === 'style' || name === 'noscript') return
      if (skip?.(n)) return
      for (const c of (n as unknown as { children: AnyNode[] }).children ?? []) walk(c)
      parts.push(' ')
    }
  }
  walk(node)
  return parts.join('').replace(/\s+/g, ' ').trim()
}

/**
 * Purchase widgets inside product cards (quick-shop panels, variant pickers, forms) list other variants'
 * prices that are not the price the card displays. Live Shopify store, 2026-12-12.
 */
export function isPurchaseWidget(n: AnyNode): boolean {
  const el = n as unknown as { name?: string; attribs?: Record<string, string> }
  const name = el.name ?? ''
  if (['form', 'select', 'option', 'template', 'dialog'].includes(name)) return true
  if (/^(quick-(shop|add)|product-form|variant-)/.test(name)) return true
  const cls = `${el.attribs?.class ?? ''} ${el.attribs?.id ?? ''}`
  return /quick-?(shop|add|view)|variant-?(picker|selector|radios)|product-form/i.test(cls)
}
