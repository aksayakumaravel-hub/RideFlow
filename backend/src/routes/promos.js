const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate } = require('../middleware/auth');
const { applyPromoDiscount } = require('../utils/fare');

const router = express.Router();

router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const promos = await prisma.promoCode.findMany({
      where: {
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ promos });
  } catch (err) {
    next(err);
  }
});

router.post('/validate', async (req, res, next) => {
  try {
    const { code, fare } = z
      .object({
        code: z.string().min(2),
        fare: z.number().min(0).default(25),
      })
      .parse(req.body);

    const promo = await prisma.promoCode.findUnique({
      where: { code: code.trim().toUpperCase() },
    });

    if (!promo) {
      return res.status(404).json({ error: 'Promo code not found.' });
    }

    const { discountAmount, error } = applyPromoDiscount(fare, promo);
    if (error) {
      return res.status(400).json({ error });
    }

    res.json({
      valid: true,
      promo,
      discountAmount,
      finalFare: Number((fare - discountAmount).toFixed(2)),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
