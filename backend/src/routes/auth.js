const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { signToken } = require('../utils/jwt');
const { authenticate } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

const router = express.Router();

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function setAuthCookie(res, token) {
  res.cookie('rideflow_token', token, {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().email('Valid email is required').toLowerCase(),
  phone: z.string().min(7, 'Valid phone number is required').max(20).optional().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['RIDER', 'DRIVER']).default('RIDER'),
  vehicleMake: z.string().optional(),
  vehicleModel: z.string().optional(),
  vehicleColor: z.string().optional(),
  plateNumber: z.string().optional(),
  vehicleType: z.enum(['MOTO', 'GO', 'PREMIER', 'XL']).optional(),
  licenseNumber: z.string().optional(),
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: data.email },
          ...(data.phone ? [{ phone: data.phone }] : []),
        ],
      },
    });

    if (existing) {
      return res.status(409).json({ error: 'An account with that email or phone already exists.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        passwordHash,
        role: data.role,
        avatarUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(data.name)}`,
        ...(data.role === 'DRIVER'
          ? {
              driverProfile: {
                create: {
                  vehicleMake: data.vehicleMake || 'Toyota',
                  vehicleModel: data.vehicleModel || 'Prius',
                  vehicleColor: data.vehicleColor || 'Silver',
                  plateNumber: data.plateNumber || `RF-${Math.floor(1000 + Math.random() * 9000)}`,
                  vehicleType: data.vehicleType || 'GO',
                  licenseNumber: data.licenseNumber || `DL-${Math.floor(100000 + Math.random() * 900000)}`,
                  isOnline: true,
                  currentLat: 40.7484,
                  currentLng: -73.9857,
                },
              },
            }
          : {}),
      },
      include: { driverProfile: true },
    });

    // Seed default wallet payment method for riders
    if (user.role === 'RIDER') {
      await prisma.paymentMethod.create({
        data: {
          userId: user.id,
          type: 'WALLET',
          label: 'RideFlow Wallet',
          brand: 'Wallet',
          isDefault: true,
        },
      });
    }

    const token = signToken(user);
    setAuthCookie(res, token);

    res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  identifier: z.string().min(3, 'Email or phone is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { identifier, password } = loginSchema.parse(req.body);
    const normalized = identifier.trim().toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalized }, { phone: identifier.trim() }],
      },
      include: { driverProfile: true },
    });

    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact support.' });
    }

    const token = signToken(user);
    setAuthCookie(res, token);

    res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

const socialSchema = z.object({
  provider: z.enum(['GOOGLE', 'GITHUB']),
  email: z.string().email().toLowerCase(),
  name: z.string().min(2).max(80),
  role: z.enum(['RIDER', 'DRIVER']).default('RIDER'),
});

router.post('/social', authLimiter, async (req, res, next) => {
  try {
    const { provider, email, name, role } = socialSchema.parse(req.body);

    let user = await prisma.user.findUnique({
      where: { email },
      include: { driverProfile: true },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          name,
          email,
          role,
          authProvider: provider,
          avatarUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
          ...(role === 'DRIVER'
            ? {
                driverProfile: {
                  create: {
                    vehicleMake: 'Hyundai',
                    vehicleModel: 'Ioniq 5',
                    vehicleColor: 'Space Gray',
                    plateNumber: `EV-${Math.floor(1000 + Math.random() * 9000)}`,
                    vehicleType: 'GO',
                    licenseNumber: `DL-${Math.floor(100000 + Math.random() * 900000)}`,
                    isOnline: true,
                    currentLat: 40.752,
                    currentLng: -73.982,
                  },
                },
              }
            : {}),
        },
        include: { driverProfile: true },
      });

      if (user.role === 'RIDER') {
        await prisma.paymentMethod.create({
          data: {
            userId: user.id,
            type: 'WALLET',
            label: 'RideFlow Wallet',
            brand: 'Wallet',
            isDefault: true,
          },
        });
      }
    }

    const token = signToken(user);
    setAuthCookie(res, token);

    res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('rideflow_token');
  res.json({ message: 'Logged out successfully.' });
});

module.exports = router;
