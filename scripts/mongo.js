import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { MongoMemoryServer } from 'mongodb-memory-server-core'

export async function localMongo(persistent = false) {
  const dbPath = resolve('.local/data')
  if (persistent) mkdirSync(dbPath, { recursive: true })
  return MongoMemoryServer.create({
    binary: { downloadDir: resolve('.local/bin'), version: '8.0.16' },
    instance: { ip: '127.0.0.1', storageEngine: 'wiredTiger', ...(persistent ? { dbPath } : {}) },
  })
}
