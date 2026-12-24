import { createDemo } from './server.ts'

const port = Number(process.env.PORT ?? 4173)
createDemo().listen(port, '127.0.0.1', () => {
  console.log(`Renovation simulation: http://localhost:${port}/`)
})
