const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate, authorize } = require('../middleware/auth');
const {
  RIDE_TIERS,
  haversineKm,
  calculateRouteMetrics,
  computeSurgeMultiplier,
  calculateTierFare,
  applyPromoDiscount,
  calculateCancellationFee,
} = require('../utils/fare');
const { generateReceiptPdfBuffer } = require('../utils/receiptPdf');
const { getIO, createAndEmitNotification } = require('../socket');

const router = express.Router();

const pointSchema = z.object({
  address: z.string().min(2),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const estimateSchema = z.object({
  pickup: pointSchema,
  dropoff: pointSchema,
  stops: z.array(pointSchema).max(4).optional().default([]),
  promoCode: z.string().optional().nullable(),
  distanceKm: z.number().positive().optional(),
  durationMins: z.number().positive().optional(),
});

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

router.use(authenticate);

router.post('/estimate', async (req, res, next) => {
  try {
    const data = estimateSchema.parse(req.body);
    const { distanceKm, durationMins } = calculateRouteMetrics(
      data.pickup,
      data.dropoff,
      data.stops,
      data.distanceKm,
      data.durationMins
    );

    const [activeRequestsCount, onlineDrivers] = await Promise.all([
      prisma.ride.count({ where: { status: 'REQUESTED' } }),
      prisma.driverProfile.findMany({
        where: { isOnline: true },
        select: { currentLat: true, currentLng: true, vehicleType: true },
      }),
    ]);

    const surgeMultiplier = computeSurgeMultiplier(activeRequestsCount, onlineDrivers.length);

    let promo = null;
    let promoError = null;
    if (data.promoCode && data.promoCode.trim()) {
      promo = await prisma.promoCode.findUnique({
        where: { code: data.promoCode.trim().toUpperCase() },
      });
      if (!promo) {
        promoError = 'Promo code not found.';
      }
    }

    const tiers = Object.keys(RIDE_TIERS).map((tierKey) => {
      const calc = calculateTierFare({
        tierKey,
        distanceKm,
        durationMins,
        surgeMultiplier,
        stopCount: data.stops.length,
      });

      let discountAmount = 0;
      if (promo && !promoError) {
        const promoRes = applyPromoDiscount(calc.subtotal, promo);
        if (!promoRes.error) {
          discountAmount = promoRes.discountAmount;
        } else if (tierKey === 'GO') {
          promoError = promoRes.error;
        }
      }

      // Nearest online driver ETA for this tier (fallback 3-6 mins)
      const matchingDrivers = onlineDrivers.filter((d) => d.vehicleType === tierKey);
      const pool = matchingDrivers.length > 0 ? matchingDrivers : onlineDrivers;
      let etaMins = 4;
      if (pool.length > 0) {
        const minDist = Math.min(
          ...pool.map((d) => haversineKm(data.pickup.lat, data.pickup.lng, d.currentLat, d.currentLng))
        );
        etaMins = Math.max(2, Math.min(18, Math.round((minDist / 30) * 60) + 1));
      }

      return {
        ...calc,
        discountAmount,
        estimatedFare: Number((calc.subtotal - discountAmount).toFixed(2)),
        etaMins,
        availableDrivers: pool.length,
      };
    });

    res.json({
      distanceKm,
      durationMins,
      surgeMultiplier,
      onlineDriversCount: onlineDrivers.length,
      promoApplied: promo && !promoError ? promo.code : null,
      promoError,
      tiers,
    });
  } catch (err) {
    next(err);
  }
});

const createRideSchema = z.object({
  pickup: pointSchema,
  dropoff: pointSchema,
  stops: z.array(pointSchema).max(4).optional().default([]),
  rideType: z.enum(['MOTO', 'GO', 'PREMIER', 'XL']).default('GO'),
  paymentMethod: z.enum(['CARD', 'WALLET', 'UPI', 'CASH']).default('CARD'),
  promoCode: z.string().optional().nullable(),
  distanceKm: z.number().positive().optional(),
  durationMins: z.number().positive().optional(),
});

router.post('/', authorize('RIDER', 'ADMIN'), async (req, res, next) => {
  try {
    const data = createRideSchema.parse(req.body);

    const existingActive = await prisma.ride.findFirst({
      where: {
        riderId: req.user.id,
        status: { in: ['REQUESTED', 'ACCEPTED', 'ARRIVING', 'IN_PROGRESS'] },
      },
    });
    if (existingActive) {
      return res.status(409).json({
        error: 'You already have an active ride in progress. Complete or cancel it first.',
        activeRideId: existingActive.id,
      });
    }

    const { distanceKm, durationMins } = calculateRouteMetrics(
      data.pickup,
      data.dropoff,
      data.stops,
      data.distanceKm,
      data.durationMins
    );

    const [activeRequestsCount, onlineDriversCount] = await Promise.all([
      prisma.ride.count({ where: { status: 'REQUESTED' } }),
      prisma.driverProfile.count({ where: { isOnline: true } }),
    ]);

    const surgeMultiplier = computeSurgeMultiplier(activeRequestsCount, onlineDriversCount);
    const fareCalc = calculateTierFare({
      tierKey: data.rideType,
      distanceKm,
      durationMins,
      surgeMultiplier,
      stopCount: data.stops.length,
    });

    let discountAmount = 0;
    let appliedPromoCode = null;
    if (data.promoCode && data.promoCode.trim()) {
      const promo = await prisma.promoCode.findUnique({
        where: { code: data.promoCode.trim().toUpperCase() },
      });
      if (!promo) {
        return res.status(400).json({ error: 'Invalid promo code.' });
      }
      const promoResult = applyPromoDiscount(fareCalc.subtotal, promo);
      if (promoResult.error) {
        return res.status(400).json({ error: promoResult.error });
      }
      discountAmount = promoResult.discountAmount;
      appliedPromoCode = promo.code;

      await prisma.promoCode.update({
        where: { id: promo.id },
        data: { usedCount: { increment: 1 } },
      });
    }

    const estimatedFare = Number(Math.max(1, fareCalc.subtotal - discountAmount).toFixed(2));
    const otpCode = String(Math.floor(1000 + Math.random() * 9000));

    const ride = await prisma.ride.create({
      data: {
        riderId: req.user.id,
        pickupAddress: data.pickup.address,
        pickupLat: data.pickup.lat,
        pickupLng: data.pickup.lng,
        dropoffAddress: data.dropoff.address,
        dropoffLat: data.dropoff.lat,
        dropoffLng: data.dropoff.lng,
        stopsJson: JSON.stringify(data.stops),
        rideType: data.rideType,
        status: 'REQUESTED',
        otpCode,
        distanceKm,
        durationMins,
        surgeMultiplier,
        baseFare: fareCalc.baseFare,
        distanceFare: fareCalc.distanceFare,
        discountAmount,
        estimatedFare,
        promoCode: appliedPromoCode,
        paymentMethod: data.paymentMethod,
        paymentStatus: 'PENDING',
      },
      include: rideInclude,
    });

    const io = getIO();
    if (io) {
      io.to('drivers:online').emit('ride:new_request', ride);
    }

    await createAndEmitNotification({
      userId: req.user.id,
      title: 'Ride Requested',
      message: `Looking for nearby ${fareCalc.name} drivers. Est. fare $${estimatedFare.toFixed(2)}.`,
      type: 'RIDE',
      rideId: ride.id,
    });

    res.status(201).json({ ride });
  } catch (err) {
    next(err);
  }
});

router.get('/active', async (req, res, next) => {
  try {
    const whereClause =
      req.user.role === 'DRIVER'
        ? { driverId: req.user.id }
        : { riderId: req.user.id };

    // Prioritize active in-flight rides; otherwise return most recent completed unpaid/unreviewed ride for rider
    let ride = await prisma.ride.findFirst({
      where: {
        ...whereClause,
        status: { in: ['REQUESTED', 'ACCEPTED', 'ARRIVING', 'IN_PROGRESS'] },
      },
      include: rideInclude,
      orderBy: { requestedAt: 'desc' },
    });

    if (!ride && req.user.role === 'RIDER') {
      ride = await prisma.ride.findFirst({
        where: {
          riderId: req.user.id,
          status: 'COMPLETED',
          OR: [{ paymentStatus: 'PENDING' }, { review: null }],
        },
        include: rideInclude,
        orderBy: { completedAt: 'desc' },
      });
    }

    res.json({ ride });
  } catch (err) {
    next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const statusFilter = req.query.status;
    const where =
      req.user.role === 'DRIVER'
        ? { driverId: req.user.id }
        : req.user.role === 'ADMIN'
        ? {}
        : { riderId: req.user.id };

    if (statusFilter && statusFilter !== 'ALL') {
      where.status = statusFilter;
    }

    const rides = await prisma.ride.findMany({
      where,
      include: rideInclude,
      orderBy: { requestedAt: 'desc' },
      take: 50,
    });

    res.json({ rides });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const ride = await prisma.ride.findUnique({
      where: { id: req.params.id },
      include: rideInclude,
    });
    if (!ride) return res.status(404).json({ error: 'Ride not found.' });

    const isOwner = ride.riderId === req.user.id || ride.driverId === req.user.id;
    if (!isOwner && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'You are not authorized to view this ride.' });
    }

    res.json({ ride });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const { reason } = z
      .object({ reason: z.string().max(250).optional() })
      .parse(req.body || {});

    const ride = await prisma.ride.findUnique({
      where: { id: req.params.id },
      include: rideInclude,
    });
    if (!ride) return res.status(404).json({ error: 'Ride not found.' });

    const isRider = ride.riderId === req.user.id;
    const isDriver = ride.driverId === req.user.id;
    if (!isRider && !isDriver && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to cancel this ride.' });
    }

    if (!['REQUESTED', 'ACCEPTED', 'ARRIVING'].includes(ride.status)) {
      return res.status(400).json({
        error: `Cannot cancel a ride in '${ride.status}' state.`,
      });
    }

    const cancellationFee = isRider ? calculateCancellationFee(ride) : 0;
    const cancelledBy = isDriver ? 'DRIVER' : isRider ? 'RIDER' : 'SYSTEM';

    const updated = await prisma.ride.update({
      where: { id: ride.id },
      data: {
        status: 'CANCELLED',
        cancellationFee,
        finalFare: cancellationFee,
        cancelledBy,
        cancelReason: reason || `Cancelled by ${cancelledBy.toLowerCase()}`,
        cancelledAt: new Date(),
      },
      include: rideInclude,
    });

    const io = getIO();
    if (io) {
      io.to(`ride:${ride.id}`).emit('ride:updated', updated);
      io.to(`user:${ride.riderId}`).emit('ride:updated', updated);
      if (ride.driverId) io.to(`user:${ride.driverId}`).emit('ride:updated', updated);
      io.to('drivers:online').emit('ride:cancelled_request', { rideId: ride.id });
    }

    await createAndEmitNotification({
      userId: ride.riderId,
      title: 'Ride Cancelled',
      message:
        cancellationFee > 0
          ? `Ride cancelled. A $${cancellationFee.toFixed(2)} late cancellation fee applies.`
          : 'Your ride has been cancelled with no charge.',
      type: 'RIDE',
      rideId: ride.id,
    });

    if (ride.driverId) {
      await createAndEmitNotification({
        userId: ride.driverId,
        title: 'Ride Cancelled',
        message: `Ride #${ride.id.slice(0, 6)} was cancelled by ${cancelledBy.toLowerCase()}.`,
        type: 'RIDE',
        rideId: ride.id,
      });
    }

    res.json({ ride: updated, cancellationFee });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/receipt/pdf', async (req, res, next) => {
  try {
    const ride = await prisma.ride.findUnique({
      where: { id: req.params.id },
      include: rideInclude,
    });
    if (!ride) return res.status(404).json({ error: 'Ride not found.' });

    const isOwner = ride.riderId === req.user.id || ride.driverId === req.user.id;
    if (!isOwner && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to download this receipt.' });
    }

    const pdfBuffer = await generateReceiptPdfBuffer(ride, ride.payment);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="RideFlow-Receipt-${ride.id.slice(0, 8)}.pdf"`
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
