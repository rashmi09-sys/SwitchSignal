// A local stand-in for api.olostep.com, for checking the three run modes end to end without spending
// real credits. Two accounts: the "hackathon" key and a visitor's "own" key, each with its own balance.
// Page content comes from the synthetic replay fixtures. Logs every call (never the key) to stdout.
import { createServer } from 'node:http'
import { replayFetcher } from '../../src/lib/olostep/replay.ts'
import { SYNTHETIC } from '../helpers/sites.ts'

const accounts: Record<string, { name: string; credits: number }> = {
  [process.env.FAKE_SHARED_KEY!]: { name: 'hackathon', credits: 1000 },
  [process.env.FAKE_OWN_KEY!]: { name: 'own', credits: 500 },
}
const replay = replayFetcher(SYNTHETIC)
createServer(async (req, res) => {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const body = Buffer.concat(chunks).toString()
  const acct = accounts[(req.headers.authorization ?? '').replace(/^Bearer /, '')]
  const send = (status: number, json: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(json)) }
  if (!acct) { console.log(`401 ${req.method} ${req.url}`); return send(401, { error: 'invalid key' }) }
  if (req.url === '/user/credits/info') { console.log(`${acct.name} balance ${acct.credits}`); return send(200, { credits: acct.credits, allow_usage: true, breakdown: [{ purchase_kind: 'Setup', remaining_units: acct.credits, expiry_date: 1830000000 }] }) }
  if (req.url === '/v1/searches') { acct.credits -= 5; console.log(`${acct.name} search`); return send(200, { id: 'search_fake', credits_consumed: 5, result: { links: [{ url: 'https://agentdocs.test/', title: 'AgentDocs', description: 'Grounded answers for AI agents serving healthcare clinics' }] } }) }
  const r = await replay(`https://api.olostep.com${req.url}`, { method: req.method, body })
  if (r.ok) acct.credits -= 1
  console.log(`${acct.name} ${req.method} ${req.url} ${r.status}`)
  res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(await r.text())
}).listen(Number(process.env.FAKE_PORT || 4010), () => console.log('fake olostep ready'))
