// Intercepted hosted-auth tests only. Use a fresh self-signed loopback certificate.
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:https'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import next from 'next'

const port = Number(process.argv[2])
const hostname = '127.0.0.1'
function credentials() {
  const cwd = mkdtempSync(join(tmpdir(), 'lion-https-'))
  try {
    const cert = execFileSync('openssl', [
      'req', '-newkey', 'rsa:2048', '-nodes', '-x509', '-days', '1', '-subj', '/CN=127.0.0.1', '-keyout', 'key.pem',
    ], { cwd, stdio: ['ignore', 'pipe', 'ignore'] })
    return { key: readFileSync(join(cwd, 'key.pem')), cert }
  } finally {
    rmSync(cwd, { recursive: true })
  }
}
const app = next({ dev: false, hostname, port })
await app.prepare()
createServer(credentials(), app.getRequestHandler()).listen(port, hostname)
