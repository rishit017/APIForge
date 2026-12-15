import { identify } from './auth.js'
import { Workspace } from './database.js'

export function collaboration(io) {
  async function presence(id) {
    if (!id) return
    const sockets = await io.in(id).fetchSockets()
    const users = new Map()
    for (const { data } of sockets)
      users.set(data.uid, { id: data.uid, editing: data.editing || users.get(data.uid)?.editing })
    io.to(id).emit('presence', [...users.values()])
  }
  io.use(async (socket, next) => {
    try {
      const user = await identify(socket.handshake.headers)
      if (!user) throw Error()
      socket.data.uid = user.id
      socket.join('user:' + user.id)
      next()
    } catch {
      next(new Error('Authentication required'))
    }
  })
  io.on('connection', (socket) => {
    const data = socket.data
    let joins = 0,
      lastEdit = 0
    const leave = () => {
      const id = data.workspace
      if (!id) return
      socket.leave(id)
      data.workspace = null
      data.editing = null
      presence(id)
    }
    socket.on('join', async (id) => {
      const version = ++joins
      leave()
      if (typeof id !== 'string') return
      try {
        const user = await identify(socket.handshake.headers)
        if (
          !user ||
          !(await Workspace.exists({ _id: id, 'members.user': user.id })) ||
          version !== joins ||
          !socket.connected
        )
          return
        data.workspace = id
        socket.join(id)
        presence(id)
      } catch {
        socket.disconnect()
      }
    })
    socket.on('editing', async (id) => {
      const room = data.workspace
      if (!room || (id !== null && typeof id !== 'string') || (id && Date.now() - lastEdit < 150)) return
      lastEdit = Date.now()
      try {
        const ok = await Workspace.exists({
          _id: room,
          members: { $elemMatch: { user: data.uid, role: { $in: ['Owner', 'Editor'] } } },
          ...(id ? { 'nodes.id': id } : {}),
        })
        if (ok && room === data.workspace) {
          data.editing = id
          presence(room)
        }
      } catch {
        socket.disconnect()
      }
    })
    socket.on('disconnect', leave)
    const renewal = setInterval(async () => {
      try {
        if (!(await identify(socket.handshake.headers))) socket.disconnect()
      } catch {
        socket.disconnect()
      }
    }, 60000)
    socket.on('disconnect', () => clearInterval(renewal))
  })
  return {
    changed(ws, user, action) {
      io.to(ws.id).emit('changed', {
        workspace: ws.id,
        revision: ws.__v,
        user: user.id,
        name: user.name,
        action,
      })
    },
    revoke(id, uid) {
      const target = uid ? io.in('user:' + uid) : io.in(id)
      target.emit('revoked', id)
      target.socketsLeave(id)
      presence(id)
    },
    invited(uid) {
      io.to('user:' + uid).emit('invited')
    },
  }
}
