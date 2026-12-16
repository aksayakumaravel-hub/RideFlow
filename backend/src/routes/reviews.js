const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate } = require('../middleware/auth');
const { createAndEmitNotification } = require('../socket');

const router = express.Router();

router.use(authenticate);

const reviewSchema = z.object({
  rideId: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});

router.post('/', async (req, res, next) => {
  try {
    const data = reviewSchema.parse(req.body);
    const ride = await prisma.ride.findUnique({
      where: { id: data.rideId },
      include: { review: true },
    });

    if (!ride) return res.status(404).json({ error: 'Ride not found.' });
    if (ride.riderId !== req.user.id) {
      return res.status(403).json({ error: 'Only the rider can review this trip.' });
    }
    if (ride.status !== 'COMPLETED') {
      return res.status(400).json({ error: 'You can only rate completed rides.' });
    }
    if (!ride.driverId) {
      return res.status(400).json({ error: 'No driver assigned to this ride.' });
    }
    if (ride.review) {
      return res.status(409).json({ error: 'You have already rated this ride.' });
    }

    const review = await prisma.review.create({
      data: {
        rideId: ride.id,
        riderId: req.user.id,
        driverId: ride.driverId,
        rating: data.rating,
        comment: data.comment || null,
      },
    });

    // Recompute driver's aggregate rating
    const agg = await prisma.review.aggregate({
      where: { driverId: ride.driverId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await prisma.driverProfile.updateMany({
      where: { userId: ride.driverId },
      data: {
        ratingAvg: Number((agg._avg.rating || data.rating).toFixed(2)),
        totalRatings: agg._count.rating,
      },
    });

    await createAndEmitNotification({
      userId: ride.driverId,
      title: `New ${data.rating}-Star Review`,
      message: data.comment
        ? `${req.user.name} rated you ${data.rating}/5: "${data.comment}"`
        : `${req.user.name} rated your trip ${data.rating}/5 stars.`,
      type: 'RIDE',
      rideId: ride.id,
    });

    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
});

router.get('/driver/:driverId', async (req, res, next) => {
  try {
    const reviews = await prisma.review.findMany({
      where: { driverId: req.params.driverId },
      include: { rider: { select: { name: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
