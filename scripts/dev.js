if (process.env.NODE_ENV === 'production') throw Error('Use npm start for production.')
process.env.NODE_ENV = 'development'
await import('../server/config.js')
const { createServer } = await import('vite')
let mongo
if (!process.env.MONGODB_URI) {
  const { localMongo } = await import('./mongo.js')
  mongo = await localMongo(true)
  process.env.MONGODB_URI = mongo.getUri('apiforge')
}
try {
  await import('../server/index.js')
  const vite = await createServer()
  await vite.listen()
  vite.printUrls()
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, async () => {
      await vite.close()
      await mongo?.stop({ doCleanup: false })
      process.exit()
    })
} catch (e) {
  await mongo?.stop({ doCleanup: false })
  throw e
}
