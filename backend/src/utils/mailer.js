const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;
if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
}

async function sendReceiptEmail({ toEmail, riderName, ride, payment }) {
  const total = (payment?.amount ?? ride.finalFare ?? ride.estimatedFare).toFixed(2);
  const subject = `Your RideFlow Receipt (${payment?.receiptNumber || ride.id}) - $${total}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #0f172a; color: #fff; padding: 20px 24px;">
        <h2 style="margin: 0;">RideFlow Receipt</h2>
        <p style="margin: 4px 0 0; color: #94a3b8;">Receipt #${payment?.receiptNumber || ride.id}</p>
      </div>
      <div style="padding: 24px;">
        <p>Hi ${riderName}, thanks for riding with RideFlow!</p>
        <p><strong>Pickup:</strong> ${ride.pickupAddress}</p>
        <p><strong>Drop-off:</strong> ${ride.dropoffAddress}</p>
        <p><strong>Distance / Duration:</strong> ${ride.distanceKm} km • ${ride.durationMins} mins</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
        <p style="font-size: 18px;"><strong>Total Paid: $${total}</strong> (${payment?.method || ride.paymentMethod})</p>
        <p style="color: #64748b; font-size: 12px;">Transaction Ref: ${payment?.transactionRef || 'N/A'}</p>
      </div>
    </div>
  `;

  if (!transporter) {
    console.log(`[Email Receipt Simulated] To: ${toEmail} | Subject: ${subject}`);
    return { sent: true, simulated: true };
  }

  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: toEmail,
      subject,
      html,
    });
    return { sent: true, simulated: false };
  } catch (err) {
    console.warn('[Email Receipt Failed]', err.message);
    return { sent: false, error: err.message };
  }
}

module.exports = { sendReceiptEmail };
