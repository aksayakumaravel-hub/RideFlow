const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/prisma');

describe('RideFlow Cab Booking API Integration Tests', () => {
  let riderToken = '';
  let driverToken = '';
  let adminToken = '';
  let createdRideId = '';
  let cancelledRideId = '';
  let sosId = '';

  const riderEmail = `test.rider.${Date.now()}@rideflow.app`;
  const driverEmail = `test.driver.${Date.now()}@rideflow.app`;

  before(async () => {
    // Ensure admin user from seed exists or log in
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin@rideflow.app', password: 'Password123!' });
    if (adminRes.status === 200) {
      adminToken = adminRes.body.token;
    }
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it('GET /api/health returns healthy status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('Registers a new Rider and Driver and prevents duplicate emails', async () => {
    const riderRes = await request(app).post('/api/auth/register').send({
      name: 'Test Rider',
      email: riderEmail,
      phone: `+1555${Math.floor(1000000 + Math.random() * 8999999)}`,
      password: 'Password123!',
      role: 'RIDER',
    });
    assert.equal(riderRes.status, 201);
    assert.ok(riderRes.body.token);
    assert.equal(riderRes.body.user.role, 'RIDER');
    riderToken = riderRes.body.token;

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Dup Rider',
      email: riderEmail,
      password: 'Password123!',
      role: 'RIDER',
    });
    assert.equal(dupRes.status, 409);

    const driverRes = await request(app).post('/api/auth/register').send({
      name: 'Test Driver',
      email: driverEmail,
      phone: `+1555${Math.floor(1000000 + Math.random() * 8999999)}`,
      password: 'Password123!',
      role: 'DRIVER',
      vehicleMake: 'Honda',
      vehicleModel: 'Accord',
      vehicleColor: 'Blue',
      plateNumber: 'TST-901',
      vehicleType: 'GO',
    });
    assert.equal(driverRes.status, 201);
    assert.equal(driverRes.body.user.role, 'DRIVER');
    assert.ok(driverRes.body.user.driverProfile);
    driverToken = driverRes.body.token;
  });

  it('Updates Rider profile, payment methods, and emergency contacts', async () => {
    const profileRes = await request(app)
      .patch('/api/users/profile')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ name: 'Test Rider Updated' });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.user.name, 'Test Rider Updated');

    const pmRes = await request(app)
      .post('/api/users/payment-methods')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ type: 'CARD', label: 'Work Card', brand: 'Mastercard', last4: '8888', isDefault: true });
    assert.equal(pmRes.status, 201);
    assert.equal(pmRes.body.paymentMethod.last4, '8888');

    const ecRes = await request(app)
      .post('/api/users/emergency-contacts')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ name: 'Emergency Mom', phone: '+15559990000', relation: 'Mother' });
    assert.equal(ecRes.status, 201);
    assert.equal(ecRes.body.contact.name, 'Emergency Mom');
  });

  it('Estimates multi-stop ride fare and validates promo code WELCOME50', async () => {
    const res = await request(app)
      .post('/api/rides/estimate')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickup: { address: 'Times Square, NY', lat: 40.758, lng: -73.9855 },
        stops: [{ address: 'Bryant Park, NY', lat: 40.7536, lng: -73.9832 }],
        dropoff: { address: 'SoHo, NY', lat: 40.7233, lng: -74.003 },
        promoCode: 'WELCOME50',
      });
    assert.equal(res.status, 200);
    assert.equal(res.body.tiers.length, 4);
    assert.equal(res.body.promoApplied, 'WELCOME50');
    const goTier = res.body.tiers.find((t) => t.tier === 'GO');
    assert.ok(goTier.discountAmount > 0);
  });

  it('Creates a ride and allows Rider to cancel it cleanly', async () => {
    const createRes = await request(app)
      .post('/api/rides')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickup: { address: 'Times Square, NY', lat: 40.758, lng: -73.9855 },
        dropoff: { address: 'Brooklyn Bridge, NY', lat: 40.7061, lng: -73.9969 },
        rideType: 'GO',
        paymentMethod: 'CARD',
      });
    assert.equal(createRes.status, 201);
    cancelledRideId = createRes.body.ride.id;

    const cancelRes = await request(app)
      .post(`/api/rides/${cancelledRideId}/cancel`)
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ reason: 'Changed plans' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.ride.status, 'CANCELLED');
    assert.equal(cancelRes.body.cancellationFee, 0);
  });

  it('Completes full Ride Lifecycle: Book -> Driver Accept -> Arrive -> OTP Start -> SOS -> Complete -> Stripe/Wallet Pay -> PDF Receipt -> Rate', async () => {
    // 1. Book ride with promo
    const bookRes = await request(app)
      .post('/api/rides')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        pickup: { address: 'Grand Central, NY', lat: 40.7527, lng: -73.9772 },
        stops: [{ address: 'Empire State, NY', lat: 40.7484, lng: -73.9857 }],
        dropoff: { address: 'Wall Street, NY', lat: 40.7074, lng: -74.0113 },
        rideType: 'GO',
        paymentMethod: 'WALLET',
        promoCode: 'WELCOME50',
      });
    assert.equal(bookRes.status, 201);
    createdRideId = bookRes.body.ride.id;
    const otpCode = bookRes.body.ride.otpCode;
    assert.equal(bookRes.body.ride.status, 'REQUESTED');

    // 2. Driver sees pending request & accepts
    const pendingRes = await request(app)
      .get('/api/driver/requests')
      .set('Authorization', `Bearer ${driverToken}`);
    assert.equal(pendingRes.status, 200);
    assert.ok(pendingRes.body.requests.some((r) => r.id === createdRideId));

    const acceptRes = await request(app)
      .post(`/api/driver/rides/${createdRideId}/accept`)
      .set('Authorization', `Bearer ${driverToken}`);
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.ride.status, 'ACCEPTED');

    // 3. Driver arrives
    const arriveRes = await request(app)
      .patch(`/api/driver/rides/${createdRideId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'ARRIVING' });
    assert.equal(arriveRes.status, 200);
    assert.equal(arriveRes.body.ride.status, 'ARRIVING');

    // 4. Driver starts ride with OTP
    const startRes = await request(app)
      .patch(`/api/driver/rides/${createdRideId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'IN_PROGRESS', otpCode });
    assert.equal(startRes.status, 200);
    assert.equal(startRes.body.ride.status, 'IN_PROGRESS');

    // 5. Rider triggers Emergency SOS during ride
    const sosRes = await request(app)
      .post('/api/sos')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ rideId: createdRideId, lat: 40.73, lng: -74.0, message: 'Test SOS alert' });
    assert.equal(sosRes.status, 201);
    sosId = sosRes.body.alert.id;
    assert.equal(sosRes.body.alert.status, 'ACTIVE');

    // 6. Driver completes ride
    const completeRes = await request(app)
      .patch(`/api/driver/rides/${createdRideId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'COMPLETED' });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.body.ride.status, 'COMPLETED');

    // 7. Rider pays via Wallet
    const payRes = await request(app)
      .post('/api/payments/process')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ rideId: createdRideId, method: 'WALLET' });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.body.ride.paymentStatus, 'PAID');
    assert.ok(payRes.body.payment.receiptNumber);

    // 8. Rider downloads PDF receipt
    const pdfRes = await request(app)
      .get(`/api/rides/${createdRideId}/receipt/pdf`)
      .set('Authorization', `Bearer ${riderToken}`);
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers['content-type'], 'application/pdf');

    // 9. Rider rates driver 5 stars
    const reviewRes = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ rideId: createdRideId, rating: 5, comment: 'Great test ride!' });
    assert.equal(reviewRes.status, 201);
    assert.equal(reviewRes.body.review.rating, 5);
  });

  it('Creates Support Ticket and lets Admin resolve SOS and Ticket', async () => {
    const ticketRes = await request(app)
      .post('/api/support')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({
        rideId: createdRideId,
        category: 'FARE',
        subject: 'Question about promo calculation',
        description: 'Testing support ticket submission for completed ride.',
        priority: 'LOW',
      });
    assert.equal(ticketRes.status, 201);
    const ticketId = ticketRes.body.ticket.id;

    if (adminToken) {
      const sosResolve = await request(app)
        .patch(`/api/sos/${sosId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'RESOLVED' });
      assert.equal(sosResolve.status, 200);
      assert.equal(sosResolve.body.alert.status, 'RESOLVED');

      const replyRes = await request(app)
        .patch(`/api/support/${ticketId}/reply`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'RESOLVED', adminReply: 'Promo was applied accurately!' });
      assert.equal(replyRes.status, 200);
      assert.equal(replyRes.body.ticket.status, 'RESOLVED');
    }
  });
});
