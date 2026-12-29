// Only invalidations travel over SSE. A fresh authorized read supplies the actual data.
const rooms = new Map();

export function subscribe(assembly, res, manager = false) {
  if (res.destroyed) return;
  const key = String(assembly._id);
  const room = rooms.get(key) || new Set();
  rooms.set(key, room);
  const client = { res, manager };
  room.add(client);
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'private, no-store, no-transform',
    'X-Accel-Buffering': 'no'
  });
  const heartbeat = setInterval(() => {
    if (!res.write(': heartbeat\n\n')) res.end();
  }, 20000);
  // Renew authorization even when no events occur.
  const expiry = setTimeout(() => res.end(), 300000);
  res.once('close', () => {
    clearInterval(heartbeat);
    clearTimeout(expiry);
    room.delete(client);
    if (!room.size) rooms.delete(key);
  });
  res.write('event: session.connected\ndata: {}\n\n');
}

export function publish(id, event, managersOnly = false) {
  for (const { res, manager } of rooms.get(String(id)) || []) {
    if (res.writableEnded || (managersOnly && !manager)) continue;
    if (!res.write('event: ' + event + '\ndata: {}\n\n') || event === 'assembly.closed') res.end();
  }
}
