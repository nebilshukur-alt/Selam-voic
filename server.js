const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
app.get('/', (req, res) => res.sendFile(__dirname + '/index.html'));
const server = http.createServer(app);
const io = new Server(server);
const rooms = new Map(); // ክፍል -> Map(socket.id -> {name, seat, muted})

const clean = (v, n) => String(v ?? '').trim().slice(0, n);
const users = r => [...rooms.get(r)].map(([id, u]) => ({ id, ...u }));
const update = r => io.to(r).emit('users', users(r));

io.on('connection', socket => {
  let room = null;
  const me = () => rooms.get(room)?.get(socket.id);

  socket.on('join', (data, reply) => {
    if (room || typeof reply !== 'function') return;
    const name = clean(data?.name, 20), r = clean(data?.room, 30);
    if (!name || !r) return;
    if (!rooms.has(r)) rooms.set(r, new Map());
    if (rooms.get(r).size >= 20) return reply({ error: 'ክፍሉ ሞልቷል' });
    const peers = [...rooms.get(r).keys()];
    room = r;
    rooms.get(r).set(socket.id, { name, seat: null, muted: false });
    socket.join(r);
    reply({ peers });
    update(r);
  });

  socket.on('seat', seat => {
    const u = me();
    if (!u) return;
    const free = Number.isInteger(seat) && seat >= 0 && seat < 8 &&
      !users(room).some(x => x.seat === seat);
    if (seat !== null && !free) return;
    u.seat = seat; u.muted = false;
    update(room);
  });

  socket.on('mute', m => { const u = me(); if (u) { u.muted = !!m; update(room); } });

  socket.on('chat', text => {
    const u = me(), t = clean(text, 300);
    if (u && t) io.to(room).emit('chat', { name: u.name, text: t });
  });

  socket.on('signal', msg => {
    if (room && rooms.get(room).has(msg?.to))
      io.to(msg.to).emit('signal', { from: socket.id, data: msg.data });
  });

  socket.on('disconnect', () => {
    if (!room) return;
    rooms.get(room).delete(socket.id);
    io.to(room).emit('left', socket.id);
    if (rooms.get(room).size) update(room); else rooms.delete(room);
  });
});

server.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
