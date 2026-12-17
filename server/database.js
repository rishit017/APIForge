import mongoose, { Schema } from 'mongoose'
import { randomUUID } from 'node:crypto'
const id = () => ({ type: String, default: () => randomUUID() })
const sub = (paths) => new Schema(paths, { _id: false })
export const User = mongoose.model(
  'User',
  new Schema(
    {
      _id: id(),
      email: { type: String, unique: true, required: true },
      name: { type: String, required: true },
      hash: String,
      guest: Boolean,
      sessionVersion: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
)

// Workspace metadata, memberships and its bounded library commit atomically.
const member = sub({ user: String, role: { type: String, enum: ['Owner', 'Editor', 'Viewer'] } })
const node = sub({
  id: id(),
  parent: { type: String, default: null },
  kind: { type: String, enum: ['collection', 'folder', 'request'] },
  name: String,
  config: String,
  doc: String,
  revision: { type: Number, default: 1 },
})
const environment = sub({
  id: id(),
  name: String,
  variables: [
    sub({
      key: String,
      value: String,
      enabled: Boolean,
      sensitive: Boolean,
    }),
  ],
})
const workspace = new Schema(
  {
    _id: id(),
    name: String,
    team: Boolean,
    members: [member],
    nodes: [node],
    environments: [environment],
    activity: [sub({ actor: String, action: String, subject: String, at: Date })],
  },
  { timestamps: true, optimisticConcurrency: true },
)
workspace.index({ 'members.user': 1 })
export const Workspace = mongoose.model('Workspace', workspace)

const record = new Schema(
  {
    _id: id(),
    user: String,
    workspace: String,
    method: String,
    url: String,
    status: Number,
    duration: Number,
    request: Schema.Types.Mixed,
  },
  { timestamps: true },
)
record.index({ user: 1, workspace: 1, createdAt: -1 })
record.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 })
export const History = mongoose.model('History', record)
const saved = new Schema(
  {
    _id: id(),
    user: String,
    workspace: String,
    name: String,
    status: Number,
    method: String,
    url: String,
    payload: String,
  },
  { timestamps: true },
)
saved.index({ user: 1, workspace: 1, createdAt: -1 })
export const Saved = mongoose.model('Saved', saved)
export async function connect(uri) {
  if (!uri) throw new Error('MONGODB_URI is required outside npm run dev')
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 7000 })
  await Promise.all([User, Workspace, History, Saved].map((m) => m.init()))
}
