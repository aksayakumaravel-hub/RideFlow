const express = require('express');
const Stripe = require('stripe');
const { z } = require('zod');
const prisma = require('../config/prisma');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { sendReceiptEmail } = require('../utils/mailer');
const { getIO, createAndEmitNotification } = require('../socket');

const router = express.Router();

const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;

router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    let event = req.body;
    if (stripe && env.STRIPE_WEBHOOK_SECRET) {
      const sig = req.headers['stripe-signature'];
      event = stripe.webhooks.constructEvent(req.body, sig, env.STRIPE_WEBHOOK_SECRET);
    }

    if (event && event.type === 'payment_intent.succeeded') {
      const pi = event.data?.object;
      if (pi?.metadata?.rideId) {
        await prisma.payment.updateMany({
          where: { rideId: pi.metadata.rideId },
          data: { status: 'SUCCEEDED', stripePaymentIntentId: pi.id },
        });
        await prisma.ride.updateMany({
          where: { id: pi.metadata.rideId },
          data: { paymentStatus: 'PAID' },
        });
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('[Stripe Webhook Error]', err.message);
    res.status(400).json({ error: `Webhook Error: ${err.message}` });
  }
});

router.use(authenticate);

router.post('/create-intent', async (req, res, next) => {
  try {
    const { rideId } = z.object({ rideId: z.string() }).parse(req.body);
    const ride = await prisma.ride.findUnique({ where: { id: rideId } });
    if (!ride) return res.status(404).json({ error: 'Ride not found.' });
    if (ride.riderId !== req.user.id) return res.status(403).json({ error: 'Unauthorized.' });

    const amount = ride.finalFare ?? ride.estimatedFare;
    const amountCents = Math.max(50, Math.round(amount * 100));

    if (stripe) {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amountCents,
        currency: 'usd',
        metadata: { rideId: ride.id, riderId: req.user.id },
      });
      return res.json({
        mode: 'stripe',
        clientSecret: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        amount,
      });
    }

    // Local Sandbox Mode when STRIPE_SECRET_KEY is not configured
    return res.json({
      mode: 'sandbox',
      clientSecret: `pi_sandbox_secret_${ride.id}`,
      paymentIntentId: `pi_sandbox_${Date.now()}`,
      amount,
    });
  } catch (err) {
    next(err);
  }
});

const processPaymentSchema = z.object({
  rideId: z.string(),
  method: z.enum(['CARD', 'WALLET', 'UPI', 'CASH']).default('CARD'),
  cardLast4: z.string().optional(),
  upiId: z.string().optional(),
  paymentIntentId: z.string().optional(),
});

router.post('/process', async (req, res, next) => {
  try {
    const data = processPaymentSchema.parse(req.body);
    const ride = await prisma.ride.findUnique({
      where: { id: data.rideId },
      include: {
        rider: true,
        driver: { include: { driverProfile: true } },
        payment: true,
      },
    });

    if (!ride) return res.status(404).json({ error: 'Ride not found.' });
    if (ride.riderId !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to pay for this ride.' });
    }
    if (ride.paymentStatus === 'PAID' || ride.payment?.status === 'SUCCEEDED') {
      return res.status(409).json({ error: 'This ride has already been paid.' });
    }

    const amount = Number((ride.finalFare ?? ride.estimatedFare).toFixed(2));
    const driverShare = Number((amount * 0.8).toFixed(2));
    const platformFee = Number((amount - driverShare).toFixed(2));

    if (data.method === 'WALLET') {
      if (ride.rider.walletBalance < amount) {
        return res.status(400).json({
          error: `Insufficient RideFlow Wallet balance ($${ride.rider.walletBalance.toFixed(2)}). Top up or choose Card/UPI.`,
        });
      }
    }

    if (data.method === 'UPI' && (!data.upiId || !data.upiId.includes('@'))) {
      return res.status(400).json({ error: 'Please enter a valid UPI ID (e.g., name@bank).' });
    }

    let stripePaymentIntentId = data.paymentIntentId || `pi_rf_${Date.now()}`;
    if (stripe && data.method === 'CARD' && !data.paymentIntentId) {
      const pi = await stripe.paymentIntents.create({
        amount: Math.max(50, Math.round(amount * 100)),
        currency: 'usd',
        confirm: true,
        payment_method: 'pm_card_visa',
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        metadata: { rideId: ride.id, riderId: ride.riderId },
      });
      stripePaymentIntentId = pi.id;
    }

    const receiptNumber = `RCPT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 89999)}`;
    const transactionRef = `TXN-RF-${Date.now().toString().slice(-8)}`;

    const [payment, updatedRide] = await prisma.$transaction(async (tx) => {
      if (data.method === 'WALLET') {
        await tx.user.update({
          where: { id: ride.riderId },
          data: { walletBalance: { decrement: amount } },
        });
      }

      const createdPayment = await tx.payment.upsert({
        where: { rideId: ride.id },
        update: {
          amount,
          method: data.method,
          status: 'SUCCEEDED',
          stripePaymentIntentId,
          transactionRef,
          driverShare,
          platformFee,
        },
        create: {
          rideId: ride.id,
          userId: ride.riderId,
          amount,
          currency: 'USD',
          method: data.method,
          status: 'SUCCEEDED',
          stripePaymentIntentId,
          transactionRef,
          receiptNumber,
          driverShare,
          platformFee,
        },
      });

      const r = await tx.ride.update({
        where: { id: ride.id },
        data: {
          paymentMethod: data.method,
          paymentStatus: 'PAID',
          finalFare: amount,
        },
        include: {
          rider: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, walletBalance: true } },
          driver: { select: { id: true, name: true, phone: true, avatarUrl: true, driverProfile: true } },
          payment: true,
          review: true,
        },
      });

      if (ride.driverId) {
        await tx.driverProfile.updateMany({
          where: { userId: ride.driverId },
          data: {
            totalEarnings: { increment: driverShare },
            totalTrips: { increment: 1 },
          },
        });
      }

      return [createdPayment, r];
    });

    const emailResult = await sendReceiptEmail({
      toEmail: ride.rider.email,
      riderName: ride.rider.name,
      ride: updatedRide,
      payment,
    });

    if (emailResult.sent) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { receiptEmailSent: true },
      });
    }

    const io = getIO();
    if (io) {
      io.to(`ride:${ride.id}`).emit('ride:updated', updatedRide);
      io.to(`user:${ride.riderId}`).emit('ride:updated', updatedRide);
      if (ride.driverId) io.to(`user:${ride.driverId}`).emit('ride:updated', updatedRide);
    }

    await createAndEmitNotification({
      userId: ride.riderId,
      title: 'Payment Successful',
      message: `$${amount.toFixed(2)} paid via ${data.method}. Receipt ${payment.receiptNumber} generated.`,
      type: 'PAYMENT',
      rideId: ride.id,
    });

    if (ride.driverId) {
      await createAndEmitNotification({
        userId: ride.driverId,
        title: 'Earnings Credited',
        message: `You earned $${driverShare.toFixed(2)} for ride #${ride.id.slice(0, 6)}.`,
        type: 'PAYMENT',
        rideId: ride.id,
      });
    }

    res.json({ payment, ride: updatedRide, emailSent: emailResult.sent });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
