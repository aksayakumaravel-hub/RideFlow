const { Server } = require('socket.io');
const prisma = require('../config/prisma');
const { verifyToken } = require('../utils/jwt');
const env = require('../config/env');

let ioInstance = null;

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.FRONTEND_URL.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (token) {
        const decoded = verifyToken(token);
        socket.userId = decoded.sub;
        socket.userRole = decoded.role;
      }
    } catch (_err) {
      // Allow anonymous/public SOS tracking rooms if explicitly joined
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);
      if (socket.userRole === 'DRIVER') {
        socket.join('drivers:online');
      }
      if (socket.userRole === 'ADMIN') {
        socket.join('admins');
      }
    }

    socket.on('ride:join', (rideId) => {
      if (rideId) socket.join(`ride:${rideId}`);
    });

    socket.on('ride:leave', (rideId) => {
      if (rideId) socket.leave(`ride:${rideId}`);
    });

    socket.on('sos:join', (sosId) => {
      if (sosId) socket.join(`sos:${sosId}`);
    });

    // Real-time GPS location updates from driver
    socket.on('driver:location_update', async (payload) => {
      try {
        if (!socket.userId || socket.userRole !== 'DRIVER') return;
        const { lat, lng, rideId, etaMins } = payload || {};
        if (typeof lat !== 'number' || typeof lng !== 'number') return;

        await prisma.driverProfile.updateMany({
          where: { userId: socket.userId },
          data: { currentLat: lat, currentLng: lng },
        });

        if (rideId) {
          io.to(`ride:${rideId}`).emit('driver:location', {
            rideId,
            driverId: socket.userId,
            lat,
            lng,
            etaMins: etaMins ?? null,
            timestamp: Date.now(),
          });
        }
      } catch (err) {
        console.error('[Socket location_update error]', err.message);
      }
    });

    socket.on('driver:availability', (isOnline) => {
      if (!socket.userId || socket.userRole !== 'DRIVER') return;
      if (isOnline) {
        socket.join('drivers:online');
      } else {
        socket.leave('drivers:online');
      }
    });
  });

  ioInstance = io;
  return io;
}

function getIO() {
  return ioInstance;
}

async function createAndEmitNotification({ userId, title, message, type = 'RIDE', rideId = null }) {
  try {
    const notification = await prisma.notification.create({
      data: { userId, title, message, type, rideId },
    });
    if (ioInstance) {
      ioInstance.to(`user:${userId}`).emit('notification:new', notification);
    }
    return notification;
  } catch (err) {
    console.error('[Notification error]', err.message);
    return null;
  }
}

module.exports = { initSocket, getIO, createAndEmitNotification };
