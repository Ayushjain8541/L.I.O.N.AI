import { startDemo } from './server.ts'

if (process.env.CIRCLE_DEMO !== '1') {
  console.log('Local synthetic accounts disabled. Opt in with CIRCLE_DEMO=1.')
} else {
  const demo = await startDemo({
    port: Number(process.env.CIRCLE_PORT ?? 43207),
    companionPort: Number(process.env.CIRCLE_COMPANION_PORT ?? 43107),
  })
  console.log(`Simulation only: synthetic Trusted Circle at ${demo.url}`)
}
