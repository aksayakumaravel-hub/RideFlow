const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.use(authorize('ADMIN'));

router.get('/overview', async (_req, res, next) => {
  try {
    const [
      totalUsers,
      totalDrivers,
      onlineDrivers,
      totalRides,
      activeRides,
      completedRides,
      revenueAgg,
      activeSosCount,
      openTicketsCount,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'RIDER' } }),
      prisma.user.count({ where: { role: 'DRIVER' } }),
      prisma.driverProfile.count({ where: { isOnline: true } }),
      prisma.ride.count(),
      prisma.ride.count({ where: { status: { in: ['REQUESTED', 'ACCEPTED', 'ARRIVING', 'IN_PROGRESS'] } } }),
      prisma.ride.count({ where: { status: 'COMPLETED' } }),
      prisma.payment.aggregate({
        where: { status: 'SUCCEEDED' },
        _sum: { amount: true, platformFee: true },
      }),
      prisma.sosAlert.count({ where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } } }),
      prisma.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
    ]);

    const [recentRides, sosAlerts, supportTickets, users, promos] = await Promise.all([
      prisma.ride.findMany({
        include: {
          rider: { select: { name: true, email: true } },
          driver: { select: { name: true, email: true } },
          payment: true,
        },
        orderBy: { requestedAt: 'desc' },
        take: 15,
      }),
      prisma.sosAlert.findMany({
        include: {
          user: { select: { name: true, phone: true, email: true } },
          ride: { select: { id: true, pickupAddress: true, dropoffAddress: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.supportTicket.findMany({
        include: { user: { select: { name: true, email: true, role: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      }),
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
          driverProfile: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.promoCode.findMany({ orderBy: { createdAt: 'desc' } }),
    ]);

    res.json({
      stats: {
        totalUsers,
        totalDrivers,
        onlineDrivers,
        totalRides,
        activeRides,
        completedRides,
        grossVolume: Number((revenueAgg._sum.amount || 0).toFixed(2)),
        platformRevenue: Number((revenueAgg._sum.platformFee || 0).toFixed(2)),
        activeSosCount,
        openTicketsCount,
      },
      recentRides,
      sosAlerts,
      supportTickets,
      users,
      promos,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/toggle', async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.id === req.user.id) {
      return res.status(400).json({ error: 'Cannot deactivate your own admin account.' });
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { isActive: !user.isActive },
      select: { id: true, isActive: true },
    });
    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

const createPromoSchema = z.object({
  code: z.string().min(3).max(20).toUpperCase(),
  description: z.string().min(4).max(120),
  discountType: z.enum(['PERCENT', 'FIXED']),
  discountValue: z.number().positive(),
  maxDiscount: z.number().positive().optional().nullable(),
  minFare: z.number().min(0).default(0),
  usageLimit: z.number().int().positive().default(500),
});

router.post('/promos', async (req, res, next) => {
  try {
    const data = createPromoSchema.parse(req.body);
    const promo = await prisma.promoCode.create({
      data: {
        ...data,
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      },
    });
    res.status(201).json({ promo });
  } catch (err) {
    next(err);
  }
});

router.patch('/promos/:id/toggle', async (req, res, next) => {
  try {
    const promo = await prisma.promoCode.findUnique({ where: { id: req.params.id } });
    if (!promo) return res.status(404).json({ error: 'Promo code not found.' });
    const updated = await prisma.promoCode.update({
      where: { id: promo.id },
      data: { isActive: !promo.isActive },
    });
    res.json({ promo: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
