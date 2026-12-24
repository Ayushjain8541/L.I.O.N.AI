import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { amount, oak, oaks, records, type Business } from './renovation.ts'
import { pages } from './pages.ts'

const openingBalance = 50_000
type Attempt = {
  attemptId: string
  requestCount: number
  debitCount: number
  balance: number
}
export type Statement = {
  openingBalance: number
  balance: number
  requestCount: number
  debitCount: number
  attempts: Attempt[]
}

async function readField(req: IncomingMessage, name: string) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return ''
  let body = ''
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      if (body.length + chunk.length > 512) return ''
      body += chunk
    }
  } catch {
    return ''
  }
  const values = new URLSearchParams(body)
  return values.size === 1 ? values.get(name) ?? '' : ''
}

export function createDemo() {
  const css = readFileSync(new URL(import.meta.resolve('#public/demo.css')))
  const kitchen = readFileSync(new URL(import.meta.resolve('#public/kitchen.svg')))
  const deposits = new Map<string, Business>()
  const attempts = new Map<string, Attempt>()
  const invoices = new Map<string, string>()
  let balance = openingBalance
  let requestCount = 0
  let debitCount = 0
  // Identifies the lifetime of this statement only, including an empty one.
  // Never sent to the payment form or used in processing a transfer.
  let ledgerVersion = randomUUID()

  return createServer(async (req, res) => {
    const url = URL.parse(req.url ?? '', 'http://localhost')
    if (!url) {
      res.writeHead(400).end()
      return
    }
    const { pathname, searchParams } = url
    const route = `${req.method} ${pathname}`
    const view = pages(searchParams.get('lang') === 'zh')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', [
      "default-src 'none'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
      "connect-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'",
    ].join('; '))
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Type', 'text/html; charset=utf-8')

    if (route === 'POST /transfer') requestCount++
    // Allow ordinary forms, extension-origin judge controls and local HTTP tests.
    const site = req.headers['sec-fetch-site']
    if (req.method === 'POST' && (site === 'cross-site' || site === 'same-site') &&
        !req.headers.origin?.startsWith('chrome-extension://')) {
      res.writeHead(403).end(view.problem(403))
      return
    }

    if (route === 'GET /demo.css') {
      res.setHeader('Content-Type', 'text/css')
      res.end(css)
    } else if (route === 'GET /kitchen.svg') {
      res.setHeader('Content-Type', 'image/svg+xml')
      res.end(kitchen)
    } else if (route === 'GET /') {
      res.end(view.agreement(searchParams.get('uen') === oaks.uen ? oaks : oak))
    } else if (route === 'POST /deposit') {
      const uen = await readField(req, 'uen')
      const business = [oak, oaks].find(company => company.uen === uen)
      if (!business) {
        res.writeHead(400).end(view.problem(400))
        return
      }
      const id = randomUUID()
      deposits.set(id, business)
      res.writeHead(303, { Location: view.url(`/receipt?id=${id}`) }).end()
    } else if (route === 'GET /receipt') {
      const id = searchParams.get('id') ?? ''
      const business = deposits.get(id)
      if (business) res.end(view.receipt(business, id))
      else res.writeHead(404).end(view.problem(404))
    } else if (route === 'GET /invoice') {
      res.end(searchParams.get('folder') === 'kitchen' ? view.kitchenBills() : view.invoice())
    } else if (route === 'GET /references/instalment' || route === 'GET /references/order') {
      const document = pathname.endsWith('/order') ? records.order : records.instalment
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end([
        'Simulation · 模拟体验', document.title, 'Project · 项目: TP-2607',
        `Payment · 付款编号: ${document.payment}`, `Invoice · 发票编号: ${document.invoice}`,
        `Amount · 金额: S$${amount.toLocaleString('en-SG')}`,
      ].join('\n'))
    } else if (route === 'GET /market/buy' || route === 'GET /market/sell') {
      res.end(view.market(route === 'GET /market/sell'))
    } else if (route === 'GET /appliances') {
      res.end(view.order())
    } else if (req.method === 'GET' && (pathname === '/remit' || pathname === '/remit/appliances' || pathname === '/remit/kitchen')) {
      res.end(view.remit(pathname))
    } else if (route === 'POST /remit') {
      res.end(view.remitted())
    } else if (route === 'POST /reset') {
      ledgerVersion = randomUUID()
      deposits.clear()
      attempts.clear()
      invoices.clear()
      balance = openingBalance
      requestCount = debitCount = 0
      res.writeHead(303, { Location: view.url('/ledger') }).end()
    } else if (route === 'GET /ledger' || route === 'GET /api/ledger') {
      const statement = { openingBalance, balance, requestCount, debitCount, attempts: [...attempts.values()] }
      if (route === 'GET /ledger') {
        res.end(view.ledger(statement))
      } else {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('X-Lion-Ledger-Version', ledgerVersion)
        res.end(JSON.stringify(statement))
      }
    } else if (route === 'GET /review') {
      const attemptId = randomUUID()
      attempts.set(attemptId, { attemptId, requestCount: 0, debitCount: 0, balance })
      const document = Object.values(records).find(record => record.payment === searchParams.get('payment'))
      if (document) invoices.set(attemptId, document.invoice)
      res.end(view.review(attemptId, balance, invoices.get(attemptId)))
    } else if (route === 'POST /transfer') {
      const attempt = attempts.get(await readField(req, 'attemptId'))
      if (!attempt) {
        res.writeHead(400).end(view.problem(400))
        return
      }
      attempt.requestCount++
      // A retry can retrieve the receipt but never withdraw money again.
      if (!attempt.debitCount) {
        if (balance < amount) {
          attempt.balance = balance
          res.writeHead(409).end(view.problem(409))
          return
        }
        balance -= amount
        attempt.balance = balance
        attempt.debitCount++
        debitCount++
      }
      res.writeHead(303, { Location: view.url(`/success?attemptId=${attempt.attemptId}`) }).end()
    } else if (route === 'GET /success') {
      const attempt = attempts.get(searchParams.get('attemptId') ?? '')
      if (attempt?.debitCount) res.end(view.success(attempt.attemptId, invoices.get(attempt.attemptId)))
      else res.writeHead(404).end(view.problem(404))
    } else {
      res.writeHead(404).end(view.problem(404))
    }
  })
}
