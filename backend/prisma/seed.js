const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding RideFlow Cab Booking database...');

  const passwordHash = await bcrypt.hash('Password123!', 10);

  // 1. Seed Users (Rider, Drivers, Admin)
  const rider = await prisma.user.upsert({
    where: { email: 'rider@rideflow.app' },
    update: {},
    create: {
      name: 'Alex Morgan',
      email: 'rider@rideflow.app',
      phone: '+15550101001',
      passwordHash,
      role: 'RIDER',
      walletBalance: 250.0,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Alex',
    },
  });

  const driver1 = await prisma.user.upsert({
    where: { email: 'driver@rideflow.app' },
    update: {},
    create: {
      name: 'Marcus Vance',
      email: 'driver@rideflow.app',
      phone: '+15550102001',
      passwordHash,
      role: 'DRIVER',
      walletBalance: 0,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Marcus',
      driverProfile: {
        create: {
          vehicleMake: 'Toyota',
          vehicleModel: 'Camry Hybrid',
          vehicleColor: 'Midnight Black',
          plateNumber: 'NYC-4829',
          vehicleType: 'GO',
          licenseNumber: 'DL-994821-NY',
          isOnline: true,
          currentLat: 40.7484,
          currentLng: -73.9857,
          ratingAvg: 4.9,
          totalRatings: 142,
          totalEarnings: 1840.5,
          totalTrips: 96,
          isVerified: true,
        },
      },
    },
  });

  const driver2 = await prisma.user.upsert({
    where: { email: 'driver.premier@rideflow.app' },
    update: {},
    create: {
      name: 'Elena Rostova',
      email: 'driver.premier@rideflow.app',
      phone: '+15550102002',
      passwordHash,
      role: 'DRIVER',
      walletBalance: 0,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Elena',
      driverProfile: {
        create: {
          vehicleMake: 'Tesla',
          vehicleModel: 'Model 3',
          vehicleColor: 'Pearl White',
          plateNumber: 'EV-9021',
          vehicleType: 'PREMIER',
          licenseNumber: 'DL-773104-NY',
          isOnline: true,
          currentLat: 40.758,
          currentLng: -73.9855,
          ratingAvg: 4.95,
          totalRatings: 210,
          totalEarnings: 3120.0,
          totalTrips: 134,
          isVerified: true,
        },
      },
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@rideflow.app' },
    update: {},
    create: {
      name: 'Sarah Chen',
      email: 'admin@rideflow.app',
      phone: '+15550109999',
      passwordHash,
      role: 'ADMIN',
      walletBalance: 0,
      avatarUrl: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sarah',
    },
  });

  // 2. Payment Methods for Rider
  const existingMethods = await prisma.paymentMethod.count({ where: { userId: rider.id } });
  if (existingMethods === 0) {
    await prisma.paymentMethod.createMany({
      data: [
        {
          userId: rider.id,
          type: 'CARD',
          label: 'Personal Visa',
          brand: 'Visa',
          last4: '4242',
          isDefault: true,
        },
        {
          userId: rider.id,
          type: 'UPI',
          label: 'Quick UPI',
          brand: 'UPI',
          upiId: 'alex.morgan@okaxis',
          isDefault: false,
        },
        {
          userId: rider.id,
          type: 'WALLET',
          label: 'RideFlow Wallet',
          brand: 'Wallet',
          isDefault: false,
        },
      ],
    });
  }

  // 3. Emergency Contacts for Rider
  const existingContacts = await prisma.emergencyContact.count({ where: { userId: rider.id } });
  if (existingContacts === 0) {
    await prisma.emergencyContact.createMany({
      data: [
        {
          userId: rider.id,
          name: 'Jordan Morgan',
          phone: '+15550107788',
          relation: 'Sibling',
        },
        {
          userId: rider.id,
          name: 'Priya Patel',
          phone: '+15550107799',
          relation: 'Trusted Friend',
        },
      ],
    });
  }

  // 4. Promo Codes
  const promos = [
    {
      code: 'WELCOME50',
      description: '50% off your ride (up to $15)',
      discountType: 'PERCENT',
      discountValue: 50,
      maxDiscount: 15,
      minFare: 8,
      usageLimit: 1000,
      isActive: true,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
    {
      code: 'SAVE10',
      description: '$10 flat off on rides above $20',
      discountType: 'FIXED',
      discountValue: 10,
      maxDiscount: 10,
      minFare: 20,
      usageLimit: 500,
      isActive: true,
      expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    },
    {
      code: 'RIDE20',
      description: '20% off any cab tier (up to $12)',
      discountType: 'PERCENT',
      discountValue: 20,
      maxDiscount: 12,
      minFare: 5,
      usageLimit: 1000,
      isActive: true,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
  ];

  for (const promo of promos) {
    await prisma.promoCode.upsert({
      where: { code: promo.code },
      update: {},
      create: promo,
    });
  }

  // 5. Sample Completed Ride + Payment + Review
  const existingRides = await prisma.ride.count();
  if (existingRides === 0) {
    const completedRide = await prisma.ride.create({
      data: {
        riderId: rider.id,
        driverId: driver1.id,
        pickupAddress: 'Times Square, Manhattan, NY',
        pickupLat: 40.758,
        pickupLng: -73.9855,
        dropoffAddress: 'Central Park South, New York, NY',
        dropoffLat: 40.7661,
        dropoffLng: -73.9776,
        stopsJson: JSON.stringify([]),
        rideType: 'GO',
        status: 'COMPLETED',
        otpCode: '4821',
        distanceKm: 3.4,
        durationMins: 12,
        surgeMultiplier: 1.0,
        baseFare: 3.5,
        distanceFare: 4.76,
        discountAmount: 0,
        estimatedFare: 11.86,
        finalFare: 11.86,
        paymentMethod: 'CARD',
        paymentStatus: 'PAID',
        requestedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        acceptedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 60000),
        startedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 300000),
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 1020000),
      },
    });

    await prisma.payment.create({
      data: {
        rideId: completedRide.id,
        userId: rider.id,
        amount: 11.86,
        currency: 'USD',
        method: 'CARD',
        status: 'SUCCEEDED',
        stripePaymentIntentId: 'pi_demo_seed_1001',
        transactionRef: 'TXN-RF-10001',
        receiptNumber: 'RCPT-2026-10001',
        receiptEmailSent: true,
        driverShare: 9.49,
        platformFee: 2.37,
      },
    });

    await prisma.review.create({
      data: {
        rideId: completedRide.id,
        riderId: rider.id,
        driverId: driver1.id,
        rating: 5,
        comment: 'Super smooth ride, clean Camry, arrived in 2 minutes!',
      },
    });

    await prisma.supportTicket.create({
      data: {
        userId: rider.id,
        rideId: completedRide.id,
        category: 'LOST_ITEM',
        subject: 'Left sunglasses in back seat',
        description: 'Hi team, I think I left my black sunglasses in the Toyota Camry after my Central Park ride.',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        adminReply: 'We have notified driver Marcus and he confirmed he found them! Please coordinate pickup via support.',
      },
    });
  }

  console.log('Seed completed successfully:');
  console.log('  Rider : rider@rideflow.app / Password123!');
  console.log('  Driver: driver@rideflow.app / Password123!');
  console.log('  Driver2: driver.premier@rideflow.app / Password123!');
  console.log('  Admin : admin@rideflow.app / Password123!');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
