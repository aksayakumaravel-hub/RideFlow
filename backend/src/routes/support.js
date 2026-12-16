const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate, authorize } = require('../middleware/auth');
const { createAndEmitNotification } = require('../socket');

const router = express.Router();

router.use(authenticate);

const ticketSchema = z.object({
  rideId: z.string().optional().nullable(),
  category: z.enum(['PAYMENT', 'LOST_ITEM', 'DRIVER', 'SAFETY', 'FARE', 'APP_BUG']),
  subject: z.string().min(4).max(120),
  description: z.string().min(10).max(2000),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
});

router.post('/', async (req, res, next) => {
  try {
    const data = ticketSchema.parse(req.body);
    const ticket = await prisma.supportTicket.create({
      data: {
        userId: req.user.id,
        rideId: data.rideId || null,
        category: data.category,
        subject: data.subject,
        description: data.description,
        priority: data.priority,
        status: 'OPEN',
      },
    });
    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { userId: req.user.id };
    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        ride: { select: { id: true, pickupAddress: true, dropoffAddress: true, requestedAt: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/reply', authorize('ADMIN'), async (req, res, next) => {
  try {
    const { status, adminReply } = z
      .object({
        status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
        adminReply: z.string().min(2).max(2000),
      })
      .parse(req.body);

    const updated = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: { status, adminReply },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    await createAndEmitNotification({
      userId: updated.userId,
      title: 'Support Ticket Updated',
      message: `Your ticket "${updated.subject}" is now ${status}.`,
      type: 'SUPPORT',
    });

    res.json({ ticket: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
