const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate, authorize } = require('../middleware/auth');
const { haversineKm } = require('../utils/fare');
const { getIO, createAndEmitNotification } = require('../socket');

const router = express.Router();

router.use(authenticate);
router.use(authorize('DRIVER', 'ADMIN'));

const rideInclude = {
  rider: {
    select: { id: true, name: true, email: true, phone: true, avatarUrl: true },
  },
  driver: {
    select: {
      id: true,
      name: true,
      phone: true,
      avatarUrl: true,
      driverProfile: true,
    },
  },
  payment: true,
  review: true,
};

router.patch('/availability', async (req, res, next) => {
  try {
    const data = z
      .object({
        isOnline: z.boolean().optional(),
        lat: z.number().min(-90).max(90).optional(),
        lng: z.number().min(-180).max(180).optional(),
      })
      .parse(req.body);

    const profile = await prisma.driverProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (!profile) {
      return res.status(404).json({ error: 'Driver profile not found.' });
    }

    const updated = await prisma.driverProfile.update({
      where: { userId: req.user.id },
      data: {
        ...(data.isOnline !== undefined ? { isOnline: data.isOnline } : {}),
        ...(data.lat !== undefined ? { currentLat: data.lat } : {}),
        ...(data.lng !== undefined ? { currentLng: data.lng } : {}),
      },
    });

    res.json({ driverProfile: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/requests', async (req, res, next) => {
  try {
    const profile = await prisma.driverProfile.findUnique({
      where: { userId: req.user.id },
    });

    const pendingRides = await prisma.ride.findMany({
      where: { status: 'REQUESTED' },
      include: rideInclude,
      orderBy: { requestedAt: 'desc' },
      take: 25,
    });

    // Sort by proximity to driver
    const enriched = pendingRides
      .map((ride) => {
        const pickupDistKm = profile
          ? Number(
              haversineKm(
                profile.currentLat,
                profile.currentLng,
                ride.pickupLat,
                ride.pickupLng
              ).toFixed(2)
            )
          : 1.5;
        return { ...ride, pickupDistanceKm: pickupDistKm };
      })
      .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm);

    res.json({ requests: enriched });
  } catch (err) {
    next(err);
  }
});

router.get('/active', async (req, res, next) => {
  try {
    const ride = await prisma.ride.findFirst({
      where: {
        driverId: req.user.id,
        status: { in: ['ACCEPTED', 'ARRIVING', 'IN_PROGRESS'] },
      },
      include: rideInclude,
      orderBy: { acceptedAt: 'desc' },
    });
    res.json({ ride });
  } catch (err) {
    next(err);
  }
});

router.post('/rides/:id/accept', async (req, res, next) => {
  try {
    const existingDriverActive = await prisma.ride.findFirst({
      where: {
        driverId: req.user.id,
        status: { in: ['ACCEPTED', 'ARRIVING', 'IN_PROGRESS'] },
      },
    });
    if (existingDriverActive) {
      return res.status(409).json({
        error: 'You already have an active ride. Complete it before accepting another.',
      });
    }

    const result = await prisma.ride.updateMany({
      where: { id: req.params.id, status: 'REQUESTED' },
      data: {
        driverId: req.user.id,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    if (result.count === 0) {
      return res.status(409).json({ error: 'Ride has already been accepted or cancelled.' });
    }

    const ride = await prisma.ride.findUnique({
      where: { id: req.params.id },
      include: rideInclude,
    });

    const io = getIO();
    if (io) {
      io.to(`ride:${ride.id}`).emit('ride:updated', ride);
      io.to(`user:${ride.riderId}`).emit('ride:updated', ride);
      io.to('drivers:online').emit('ride:taken', { rideId: ride.id });
    }

    await createAndEmitNotification({
      userId: ride.riderId,
      title: 'Driver Assigned!',
      message: `${req.user.name} accepted your ride and is heading to your pickup.`,
      type: 'RIDE',
      rideId: ride.id,
    });

    res.json({ ride });
  } catch (err) {
    next(err);
  }
});

router.post('/rides/:id/decline', async (req, res) => {
  res.json({ message: 'Ride request declined.', rideId: req.params.id });
});

router.patch('/rides/:id/status', async (req, res, next) => {
  try {
    const { status, otpCode } = z
      .object({
        status: z.enum(['ARRIVING', 'IN_PROGRESS', 'COMPLETED']),
        otpCode: z.string().optional(),
      })
      .parse(req.body);

    const ride = await prisma.ride.findUnique({
      where: { id: req.params.id },
      include: rideInclude,
    });

    if (!ride) return res.status(404).json({ error: 'Ride not found.' });
    if (ride.driverId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'You are not assigned to this ride.' });
    }

    const allowedTransitions = {
      ACCEPTED: ['ARRIVING', 'IN_PROGRESS'],
      ARRIVING: ['IN_PROGRESS'],
      IN_PROGRESS: ['COMPLETED'],
    };

    if (!allowedTransitions[ride.status]?.includes(status)) {
      return res.status(400).json({
        error: `Invalid transition from '${ride.status}' to '${status}'.`,
      });
    }

    if (status === 'IN_PROGRESS' && otpCode && otpCode !== ride.otpCode) {
      return res.status(400).json({ error: 'Incorrect 4-digit Rider OTP code.' });
    }

    const updateData = { status };
    if (status === 'IN_PROGRESS') {
      updateData.startedAt = new Date();
    }
    if (status === 'COMPLETED') {
      updateData.completedAt = new Date();
      updateData.finalFare = ride.estimatedFare;
    }

    const updated = await prisma.ride.update({
      where: { id: ride.id },
      data: updateData,
      include: rideInclude,
    });

    // If paid in CASH upon completion, settle immediately
    if (status === 'COMPLETED' && updated.paymentMethod === 'CASH') {
      const amount = updated.finalFare ?? updated.estimatedFare;
      const driverShare = Number((amount * 0.8).toFixed(2));
      const platformFee = Number((amount - driverShare).toFixed(2));

      await prisma.$transaction([
        prisma.payment.create({
          data: {
            rideId: updated.id,
            userId: updated.riderId,
            amount,
            method: 'CASH',
            status: 'SUCCEEDED',
            transactionRef: `CASH-${Date.now()}`,
            receiptNumber: `RCPT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`,
            driverShare,
            platformFee,
          },
        }),
        prisma.ride.update({
          where: { id: updated.id },
          data: { paymentStatus: 'PAID' },
        }),
        prisma.driverProfile.updateMany({
          where: { userId: req.user.id },
          data: {
            totalEarnings: { increment: driverShare },
            totalTrips: { increment: 1 },
          },
        }),
      ]);
      updated.paymentStatus = 'PAID';
    }

    const io = getIO();
    if (io) {
      io.to(`ride:${ride.id}`).emit('ride:updated', updated);
      io.to(`user:${ride.riderId}`).emit('ride:updated', updated);
    }

    const statusMessages = {
      ARRIVING: {
        title: 'Driver is Arriving',
        message: `${req.user.name} has arrived near your pickup point. Share OTP ${ride.otpCode}.`,
      },
      IN_PROGRESS: {
        title: 'Ride Started',
        message: `You are on your way to ${ride.dropoffAddress}.`,
      },
      COMPLETED: {
        title: 'Ride Completed',
        message:
          updated.paymentMethod === 'CASH'
            ? `Arrived! Cash payment of $${(updated.finalFare ?? updated.estimatedFare).toFixed(2)} confirmed. Please rate your driver.`
            : `You have arrived! Complete your $${(updated.finalFare ?? updated.estimatedFare).toFixed(2)} payment and rate your driver.`,
      },
    };

    await createAndEmitNotification({
      userId: ride.riderId,
      title: statusMessages[status].title,
      message: statusMessages[status].message,
      type: 'RIDE',
      rideId: ride.id,
    });

    res.json({ ride: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/earnings', async (req, res, next) => {
  try {
    const profile = await prisma.driverProfile.findUnique({
      where: { userId: req.user.id },
    });

    const completedRides = await prisma.ride.findMany({
      where: { driverId: req.user.id, status: 'COMPLETED' },
      include: { payment: true, review: true, rider: { select: { name: true } } },
      orderBy: { completedAt: 'desc' },
      take: 25,
    });

    const reviews = await prisma.review.findMany({
      where: { driverId: req.user.id },
      include: { rider: { select: { name: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEarnings = completedRides
      .filter((r) => r.completedAt && new Date(r.completedAt) >= todayStart)
      .reduce((sum, r) => sum + (r.payment?.driverShare ?? (r.finalFare || 0) * 0.8), 0);

    res.json({
      profile,
      todayEarnings: Number(todayEarnings.toFixed(2)),
      completedRides,
      reviews,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
