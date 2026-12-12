// SYNTHETIC test sites. Every host uses the reserved .test TLD so none can be mistaken for a real company.
// Shapes imitate public patterns (Greenhouse board rows, Lever postings, product cards) but the content is invented.
import type { ReplayFixture } from '../../src/lib/olostep/replay.ts'

const scrape = (url: string, html: string | null, markdown: string | null, status = 200): ReplayFixture => ({
  label: 'synthetic',
  endpoint: 'scrapes',
  url,
  response: { id: 'scrape_synthetic', url_to_scrape: url, result: { html_content: html, markdown_content: markdown, page_metadata: { status_code: status } }, credits_consumed: 1 },
})

const home = (title: string, description: string, links: string[], h1: string) =>
  `<html><head><title>${title}</title><meta name="description" content="${description}"></head><body><nav>${links.map((l) => `<a href="${l}">${l}</a>`).join(' ')}</nav><h1>${h1}</h1></body></html>`

const NAV = '[Home](/)\n[Docs](/docs)\n[Pricing](/pricing)\n\n'
const FOOTER = '\n\nCopyright AgentDocs. All rights reserved. Built for teams who care about grounded answers everywhere.\n'

export function docPage(slug: string, title: string, para: string): string {
  return `${NAV}# ${title}\n\n${para}\n\n- [Next](/docs/next)\n${FOOTER}`
}

export const KNOWLEDGE_PAGES: Array<[string, string, string]> = [
  ['getting-started/install', 'Install the SDK', 'Install the AgentDocs SDK with your package manager, then set the API key as an environment variable before creating a client.'],
  ['getting-started/first-agent', 'Build your first agent', 'An agent combines a model, a set of tools and a memory store. This guide walks through creating one that answers questions from your docs.'],
  ['concepts/retrieval', 'How retrieval works', 'Retrieval splits documents into passages, embeds each passage and returns the closest matches to a query together with their source links.'],
  ['concepts/tools', 'Tools and actions', 'Tools let an agent call external systems. Each tool declares a name, a description and a JSON schema for the arguments it accepts.'],
  ['guides/evaluation', 'Evaluating answers', 'Evaluation compares agent answers with reference answers and flags responses that cite no source or cite a page that does not support the claim.'],
]

/**
 * Configured samples. Since Phase 2C a recruiting platform's own careers board and a pricing tool's own catalog are
 * weak proofs, so the synthetic recruiting and pricing prospects are proven on another employer's board and a store
 * in their customers' market.
 */
export const SAMPLE_JOB_BOARDS = ['https://job-boards.greenhouse.io/northwindlabs']
export const SAMPLE_CATALOGS = ['https://homegoods.test/products']

export const SYNTHETIC: ReplayFixture[] = [
  // Knowledge: AI agent company with docs
  scrape('https://agentdocs.test/', home('AgentDocs | Knowledge infrastructure for AI agents', 'AgentDocs gives AI agents grounded answers from your documentation with RAG.', ['https://agentdocs.test/docs', 'https://agentdocs.test/pricing'], 'Grounded answers for AI agents'), null),
  { label: 'synthetic', endpoint: 'maps', url: 'https://agentdocs.test/docs', response: { id: 'map_synthetic', urls_count: 8, urls: ['https://agentdocs.test/docs', 'https://agentdocs.test/pricing', 'https://agentdocs.test/login', ...KNOWLEDGE_PAGES.map(([s]) => `https://agentdocs.test/docs/${s}`)], credits_consumed: 1 } },
  ...KNOWLEDGE_PAGES.map(([s, t, p]) => scrape(`https://agentdocs.test/docs/${s}`, null, docPage(s, t, p))),

  // Jobs: recruiting platform whose careers board is on Greenhouse (synthetic board name)
  scrape('https://hirewire.test/', home('HireWire | Recruiting software for fast-growing teams', 'HireWire helps recruiters source candidates and manage hiring.', [], 'Hiring, without the spreadsheets'), null),
  scrape(
    'https://job-boards.greenhouse.io/northwindlabs',
    `<html><body><table>
      <tr class="job-post"><td class="cell"><a href="https://job-boards.greenhouse.io/northwindlabs/jobs/1001"><p class="body body--medium">Senior Backend Engineer</p><p class="body body__secondary body--metadata">Bengaluru, India</p></a></td></tr>
      <tr class="job-post"><td class="cell"><a href="https://job-boards.greenhouse.io/northwindlabs/jobs/1002"><p class="body body--medium">Product Designer</p><p class="body body__secondary body--metadata">Remote - Europe</p></a></td></tr>
      <tr class="job-post"><td class="cell"><a href="https://job-boards.greenhouse.io/northwindlabs/jobs/1003"><p class="body body--medium">Account Executive</p><p class="body body__secondary body--metadata">London, United Kingdom</p></a></td></tr>
      <tr class="job-post"><td class="cell"><a href="https://job-boards.greenhouse.io/northwindlabs/jobs/1004"><p class="body body--medium">Data Analyst</p><p class="body body__secondary body--metadata">Lahore, Pakistan</p></a></td></tr>
    </table></body></html>`,
    null,
  ),

  // Pricing: e-commerce intelligence company with a public catalog
  scrape('https://pricepulse.test/', home('PricePulse | Competitor price monitoring for e-commerce', 'Price intelligence for retailers and marketplaces.', [], 'Know every competitor price change'), null),
  scrape(
    'https://homegoods.test/products',
    `<html><body><ol>
      <li><article class="product_pod"><h3><a href="/p/lamp" title="Brass Desk Lamp">Brass Desk...</a></h3><div class="product_price"><p class="price_color">£1,299.00</p><p class="availability">In stock</p></div></article></li>
      <li><article class="product_pod"><h3><a href="/p/chair" title="Oak Reading Chair">Oak Read...</a></h3><div class="product_price"><p class="price_color">Â£249.50</p><p class="availability">In stock</p></div></article></li>
      <li><article class="product_pod"><h3><a href="/p/rug" title="Wool Rug">Wool Rug</a></h3><div class="product_price"><p class="price_color">£89.99</p><p class="availability">Out of stock</p></div></article></li>
      <li><article class="product_pod"><h3><a href="/p/set" title="Bundle Set">Bundle Set</a></h3><div class="product_price"><p class="price_color">£10 – £20</p></div></article></li>
    </ol></body></html>`,
    null,
  ),

  // Irrelevant business
  scrape('https://sunrisebakery.test/', home('Sunrise Bakery | Fresh bread daily', 'Sourdough, croissants and cakes baked every morning.', [], 'Baked fresh every morning'), null),
]
