const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate, authorize } = require('../middleware/auth');
const { getIO, createAndEmitNotification } = require('../socket');

const router = express.Router();

// Public shareable tracking view for emergency contacts
router.get('/public/:id', async (req, res, next) => {
  try {
    const alert = await prisma.sosAlert.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { name: true, phone: true } },
        ride: {
          select: {
            id: true,
            pickupAddress: true,
            dropoffAddress: true,
            status: true,
            driver: {
              select: {
                name: true,
                phone: true,
                driverProfile: {
                  select: {
                    vehicleMake: true,
                    vehicleModel: true,
                    vehicleColor: true,
                    plateNumber: true,
                    currentLat: true,
                    currentLng: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!alert) return res.status(404).json({ error: 'SOS Alert not found.' });
    res.json({ alert });
  } catch (err) {
    next(err);
  }
});

router.use(authenticate);

router.post('/', async (req, res, next) => {
  try {
    const data = z
      .object({
        rideId: z.string(),
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        message: z.string().max(300).optional(),
      })
      .parse(req.body);

    const ride = await prisma.ride.findUnique({
      where: { id: data.rideId },
    });
    if (!ride) return res.status(404).json({ error: 'Ride not found.' });
    if (ride.riderId !== req.user.id && ride.driverId !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized.' });
    }

    const contacts = await prisma.emergencyContact.findMany({
      where: { userId: req.user.id },
    });

    const alert = await prisma.sosAlert.create({
      data: {
        rideId: ride.id,
        userId: req.user.id,
        lat: data.lat,
        lng: data.lng,
        message: data.message || 'Emergency SOS triggered during active ride!',
        status: 'ACTIVE',
        sharedWithJson: JSON.stringify(contacts.map((c) => ({ name: c.name, phone: c.phone }))),
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        ride: true,
      },
    });

    const io = getIO();
    if (io) {
      io.to('admins').emit('sos:alert', alert);
    }

    // Notify all admins
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
    await Promise.all(
      admins.map((admin) =>
        createAndEmitNotification({
          userId: admin.id,
          title: 'URGENT: SOS Emergency Alert',
          message: `${req.user.name} triggered SOS on Ride #${ride.id.slice(0, 6)}.`,
          type: 'SOS',
          rideId: ride.id,
        })
      )
    );

    res.status(201).json({
      alert,
      sharedContacts: contacts,
      trackingPath: `/sos/${alert.id}`,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/my', async (req, res, next) => {
  try {
    const alerts = await prisma.sosAlert.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', authorize('ADMIN'), async (req, res, next) => {
  try {
    const { status } = z
      .object({ status: z.enum(['ACKNOWLEDGED', 'RESOLVED']) })
      .parse(req.body);

    const updated = await prisma.sosAlert.update({
      where: { id: req.params.id },
      data: {
        status,
        resolvedBy: req.user.name,
        ...(status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
      },
    });

    res.json({ alert: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
