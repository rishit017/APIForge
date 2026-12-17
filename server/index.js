import { port } from './config.js'
import { connect } from './database.js'
import { createApp } from './app.js'

await connect(process.env.MONGODB_URI)
export const { server } = createApp()
const host =
  process.env.NODE_ENV === 'production' && process.env.BIND_HOST === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1'
server.listen(port, host, () => console.log('APIForge listening on ' + host + ':' + port))
