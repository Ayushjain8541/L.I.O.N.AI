import { startDemo } from './server.ts'

if (process.env.CIRCLE_DEMO !== '1') {
  console.log('Local synthetic accounts disabled. Opt in with CIRCLE_DEMO=1.')
} else {
  const mode = process.env.CIRCLE_DEMO_DELIVERY
  const demo = await startDemo({
    port: Number(process.env.CIRCLE_PORT ?? 43207),
    companionPort: Number(process.env.CIRCLE_COMPANION_PORT ?? 43107),
    provider: async request => {
      if (mode === 'unavailable') return new Response(null, { status: 503 })
      if (request.url === 'https://api.resend.com/emails') return Response.json({ id: crypto.randomUUID() })
      return new Response(null, { status: mode === 'push-failed' ? 410 : 201 })
    },
  })
  console.log(`Simulation only: synthetic Trusted Circle, push and email at ${demo.url}`)
}
