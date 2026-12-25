const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');

let io = null;

// Socket.IO / BSON would otherwise serialise ObjectIds as binary buffers. Force plain JSON.
const plain = (x) => JSON.parse(JSON.stringify(x));

async function authenticate(socket, next) {
  try {
    const header = socket.handshake.headers.authorization || '';
    const token = socket.handshake.auth?.token || (header.startsWith('Bearer ') ? header.slice(7) : null);
    if (!token) return next(new Error('unauthorized'));
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) return next(new Error('unauthorized'));
    socket.data.user = { id: user.id, role: user.role };
    next();
  } catch {
    next(new Error('unauthorized'));
  }
}

function attach(httpServer) {
  io = new Server(httpServer, { cors: { origin: config.clientOrigin, credentials: true } });
  io.use(authenticate);
  io.on('connection', (socket) => {
    // Rooms are assigned by the server from the verified token. Clients cannot join rooms:
    // no client->server event handlers exist.
    const { id, role } = socket.data.user;
    socket.join(`user:${id}`);
    if (role === 'staff' || role === 'admin') socket.join('staff');
  });
  return io;
}

function close() {
  if (io) io.close();
  io = null;
}

const bookingPayload = (booking, equipment) =>
  plain({ ...booking.toJSON(), ...(equipment ? { equipment: { id: equipment.id, name: equipment.name } } : {}) });

/** name: 'booking.created' | 'booking.updated' | 'booking.cancelled'. Private: owner + staff room only. */
function emitBooking(name, booking, equipment) {
  if (!io) return;
  io.to(`user:${booking.student_id}`).to('staff').emit(name, bookingPayload(booking, equipment));
}

/** Public, anonymous stock info: contains NO booking or user data. */
function emitAvailability(equipment) {
  if (!io || !equipment) return;
  io.emit('availability.updated', plain({
    equipment_id: equipment.id,
    name: equipment.name,
    available_quantity: equipment.available_quantity,
    total_quantity: equipment.total_quantity,
    status: equipment.status,
  }));
}

function emitEquipmentRemoved(equipmentId) {
  if (!io) return;
  io.emit('availability.updated', { equipment_id: String(equipmentId), removed: true });
}

module.exports = { attach, close, emitBooking, emitAvailability, emitEquipmentRemoved };
