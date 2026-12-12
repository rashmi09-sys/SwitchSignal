import type { AnyNode } from 'domhandler'

/** Visible text of a node with a space between elements, so "£1.00</p><p>In stock" stays two words. */
export function textOf(node: AnyNode): string {
  const parts: string[] = []
  const walk = (n: AnyNode) => {
    if (n.type === 'text') parts.push((n as unknown as { data: string }).data)
    else if (n.type === 'tag' || n.type === 'root') {
      const name = (n as unknown as { name?: string }).name
      if (name === 'script' || name === 'style' || name === 'noscript') return
      for (const c of (n as unknown as { children: AnyNode[] }).children ?? []) walk(c)
      parts.push(' ')
    }
  }
  walk(node)
  return parts.join('').replace(/\s+/g, ' ').trim()
}
