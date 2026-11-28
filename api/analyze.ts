import type { IncomingMessage, ServerResponse } from 'node:http'
import { runPolicyAnalysis, type AnalyzeRequestBody } from '../server/analyzeHandler.js'

async function readJsonBody(req: IncomingMessage): Promise<AnalyzeRequestBody> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? (JSON.parse(raw) as AnalyzeRequestBody) : {}
}

export default async function handler(
  req: IncomingMessage & { body?: AnalyzeRequestBody },
  res: ServerResponse
) {
  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  try {
    const body = req.body ?? (await readJsonBody(req))
    const result = await runPolicyAnalysis(
      req.headers.authorization,
      body,
      process.env
    )
    res.statusCode = result.status
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(result.body))
  } catch {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Unexpected server error during analysis.' }))
  }
}
