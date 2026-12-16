const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

const profileSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  phone: z.string().min(7).max(20).optional().nullable(),
  avatarUrl: z.string().url().optional().or(z.literal('')),
  vehicleMake: z.string().min(1).max(40).optional(),
  vehicleModel: z.string().min(1).max(40).optional(),
  vehicleColor: z.string().min(1).max(30).optional(),
  plateNumber: z.string().min(2).max(20).optional(),
  vehicleType: z.enum(['MOTO', 'GO', 'PREMIER', 'XL']).optional(),
  licenseNumber: z.string().min(3).max(30).optional(),
});

router.patch('/profile', async (req, res, next) => {
  try {
    const data = profileSchema.parse(req.body);
    const {
      name,
      phone,
      avatarUrl,
      vehicleMake,
      vehicleModel,
      vehicleColor,
      plateNumber,
      vehicleType,
      licenseNumber,
    } = data;

    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(phone !== undefined ? { phone: phone || null } : {}),
        ...(avatarUrl !== undefined && avatarUrl !== '' ? { avatarUrl } : {}),
      },
      include: { driverProfile: true },
    });

    if (
      req.user.role === 'DRIVER' &&
      req.user.driverProfile &&
      (vehicleMake || vehicleModel || vehicleColor || plateNumber || vehicleType || licenseNumber)
    ) {
      await prisma.driverProfile.update({
        where: { userId: req.user.id },
        data: {
          ...(vehicleMake ? { vehicleMake } : {}),
          ...(vehicleModel ? { vehicleModel } : {}),
          ...(vehicleColor ? { vehicleColor } : {}),
          ...(plateNumber ? { plateNumber } : {}),
          ...(vehicleType ? { vehicleType } : {}),
          ...(licenseNumber ? { licenseNumber } : {}),
        },
      });
    }

    const fresh = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { driverProfile: true },
    });
    const { passwordHash, ...safe } = fresh;
    res.json({ user: safe });
  } catch (err) {
    next(err);
  }
});

// Payment Methods CRUD
router.get('/payment-methods', async (req, res, next) => {
  try {
    const methods = await prisma.paymentMethod.findMany({
      where: { userId: req.user.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ paymentMethods: methods });
  } catch (err) {
    next(err);
  }
});

const addPaymentMethodSchema = z.object({
  type: z.enum(['CARD', 'UPI', 'WALLET']),
  label: z.string().min(2).max(60),
  brand: z.string().max(30).optional(),
  last4: z.string().regex(/^\d{4}$/).optional(),
  upiId: z.string().min(3).max(80).optional(),
  isDefault: z.boolean().optional(),
});

router.post('/payment-methods', async (req, res, next) => {
  try {
    const data = addPaymentMethodSchema.parse(req.body);

    if (data.type === 'CARD' && !data.last4) {
      return res.status(400).json({ error: 'Last 4 digits are required for card payment methods.' });
    }
    if (data.type === 'UPI' && !data.upiId) {
      return res.status(400).json({ error: 'UPI ID is required for UPI payment methods.' });
    }

    if (data.isDefault) {
      await prisma.paymentMethod.updateMany({
        where: { userId: req.user.id },
        data: { isDefault: false },
      });
    }

    const method = await prisma.paymentMethod.create({
      data: {
        userId: req.user.id,
        type: data.type,
        label: data.label,
        brand: data.brand || (data.type === 'CARD' ? 'Visa' : data.type),
        last4: data.last4 || null,
        upiId: data.upiId || null,
        isDefault: Boolean(data.isDefault),
      },
    });

    res.status(201).json({ paymentMethod: method });
  } catch (err) {
    next(err);
  }
});

router.patch('/payment-methods/:id/default', async (req, res, next) => {
  try {
    const existing = await prisma.paymentMethod.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!existing) return res.status(404).json({ error: 'Payment method not found.' });

    await prisma.paymentMethod.updateMany({
      where: { userId: req.user.id },
      data: { isDefault: false },
    });
    const updated = await prisma.paymentMethod.update({
      where: { id: existing.id },
      data: { isDefault: true },
    });

    res.json({ paymentMethod: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/payment-methods/:id', async (req, res, next) => {
  try {
    const existing = await prisma.paymentMethod.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!existing) return res.status(404).json({ error: 'Payment method not found.' });

    await prisma.paymentMethod.delete({ where: { id: existing.id } });
    res.json({ message: 'Payment method removed.' });
  } catch (err) {
    next(err);
  }
});

router.post('/wallet/topup', async (req, res, next) => {
  try {
    const { amount } = z.object({ amount: z.number().min(5).max(1000) }).parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { walletBalance: { increment: amount } },
      select: { id: true, walletBalance: true },
    });
    res.json({ walletBalance: updated.walletBalance });
  } catch (err) {
    next(err);
  }
});

// Emergency Contacts CRUD
router.get('/emergency-contacts', async (req, res, next) => {
  try {
    const contacts = await prisma.emergencyContact.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ contacts });
  } catch (err) {
    next(err);
  }
});

const contactSchema = z.object({
  name: z.string().min(2).max(60),
  phone: z.string().min(7).max(20),
  relation: z.string().min(2).max(40),
});

router.post('/emergency-contacts', async (req, res, next) => {
  try {
    const data = contactSchema.parse(req.body);
    const contact = await prisma.emergencyContact.create({
      data: { userId: req.user.id, ...data },
    });
    res.status(201).json({ contact });
  } catch (err) {
    next(err);
  }
});

router.delete('/emergency-contacts/:id', async (req, res, next) => {
  try {
    const existing = await prisma.emergencyContact.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!existing) return res.status(404).json({ error: 'Emergency contact not found.' });

    await prisma.emergencyContact.delete({ where: { id: existing.id } });
    res.json({ message: 'Emergency contact removed.' });
  } catch (err) {
    next(err);
  }
});

// Notifications
router.get('/notifications', async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
    const unreadCount = await prisma.notification.count({
      where: { userId: req.user.id, isRead: false },
    });
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.patch('/notifications/read-all', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
