import { port } from './config.js'
import { connect } from './database.js'
import { createApp } from './app.js'

await connect(process.env.MONGODB_URI)
export const { server } = createApp()
server.listen(port, '127.0.0.1', () => console.log('APIForge listening on http://127.0.0.1:' + port))
