export function trail(ws, node) {
  const parts = []
  while (node) {
    parts.unshift(node)
    node = ws.nodes.find((n) => n.id === node.parent)
  }
  return parts
}
