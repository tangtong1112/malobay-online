const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
  maxHttpBufferSize: 16 *  1024,
});
const rooms = new Map();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

const clean = (v, max = 80) => String(v ?? '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
const validNum = (v, fallback = 0, min = -10000, max = 10000) =>
  Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
function roster(room) {
  const r = rooms.get(room);
  return r ? [...r.values()].map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: p.speed, vehicle: p.vehicle })) : [];
}
function leave(socket) {
  const room = socket.data.room;
  if (!room) return;
  const r = rooms.get(room);
  socket.data.room = null;
  if (!r) return;
  r.delete(socket.id);
  if (r.size === 0) rooms.delete(room);
  else {
    io.to(room).emit('player:left', { id: socket.id, count: r.size });
    io.to(room).emit('room:roster', { count: r.size });
  }
  socket.leave(room);
}

io.on('connection', socket => {
  socket.on('room:join', data => {
    const room = clean(data?.room || 'MALOBAY', 24).replace(/[^a-zA-Z0-9_-]/g, '') || 'MALOBAY';
    const name = clean(data?.name || '플레이어', 16) || '플레이어';
    let r = rooms.get(room);
    if (!r) { r = new Map(); rooms.set(room, r); }
    if (socket.data.room === room) return;
    if (r.size >= 8) {
      socket.emit('room:error', { message: '방이 가득 찼어요. (최대 8명)' });
      if (r.size === 0) rooms.delete(room);
      return;
    }
    leave(socket);
    r = rooms.get(room);
    let target = r;
    if (!target) { target = new Map(); rooms.set(room, target); }
    const player = { id: socket.id, name, x: 100, y: 0, z: 100, yaw: 0, speed: 0, vehicle: false };
    target.set(socket.id, player);
    socket.data.room = room;
    socket.join(room);
    socket.emit('room:joined', { room, count: target.size, players: roster(room) });
    socket.to(room).emit('player:state', player);
    io.to(room).emit('room:roster', { count: target.size });
  });

  socket.on('player:state', data => {
    const room = socket.data.room;
    const r = room && rooms.get(room);
    const p = r && r.get(socket.id);
    if (!p || !data || typeof data !== 'object') return;
    p.x = validNum(data.x, p.x);
    p.y = validNum(data.y, p.y, -100, 100);
    p.z = validNum(data.z, p.z);
    p.yaw = validNum(data.yaw, p.yaw, -1000, 1000);
    p.speed = validNum(data.speed, 0, 0, 20);
    p.vehicle = !!data.vehicle;
    socket.to(room).emit('player:state', p);
  });

  socket.on('chat:send', data => {
    const room = socket.data.room;
    const r = room && rooms.get(room);
    const p = r && r.get(socket.id);
    const text = clean(data?.text, 180);
    if (p && text) io.to(room).emit('chat:message', { id: socket.id, name: p.name, text });
  });

  socket.on('room:leave', () => leave(socket));
  socket.on('disconnect', () => leave(socket));
});

const port = Number(process.env.PORT) || 10000;
server.listen(port, '0.0.0.0', () => console.log(`MaloBay Socket.IO server listening on ${port}`));
