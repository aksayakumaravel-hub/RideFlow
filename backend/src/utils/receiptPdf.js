const PDFDocument = require('pdfkit');

function generateReceiptPdfBuffer(ride, payment) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(0, 0, doc.page.width, 95).fill('#0f172a');
      doc
        .fillColor('#ffffff')
        .fontSize(22)
        .font('Helvetica-Bold')
        .text('RIDEFLOW', 50, 30);
      doc
        .fontSize(10)
        .font('Helvetica')
        .fillColor('#94a3b8')
        .text('Official Ride Receipt & Tax Invoice', 50, 58);

      doc
        .fillColor('#38bdf8')
        .fontSize(11)
        .font('Helvetica-Bold')
        .text(payment?.receiptNumber || `RCPT-${ride.id.slice(0, 8).toUpperCase()}`, 360, 35, {
          align: 'right',
        });
      doc
        .fillColor('#cbd5e1')
        .fontSize(9)
        .font('Helvetica')
        .text(new Date(ride.completedAt || ride.requestedAt).toLocaleString(), 360, 54, {
          align: 'right',
        });

      doc.moveDown(3.5);
      doc.fillColor('#0f172a');

      // Trip Overview
      doc.fontSize(13).font('Helvetica-Bold').text('Trip Summary', 50, 120);
      doc.moveTo(50, 138).lineTo(545, 138).strokeColor('#e2e8f0').stroke();

      let y = 150;
      const writeRow = (label, value) => {
        doc.fontSize(10).font('Helvetica-Bold').fillColor('#475569').text(label, 50, y);
        doc.fontSize(10).font('Helvetica').fillColor('#0f172a').text(value, 180, y, { width: 365 });
        y += 20;
      };

      writeRow('Rider:', `${ride.rider?.name || 'Rider'} (${ride.rider?.email || ''})`);
      if (ride.driver) {
        const dp = ride.driver.driverProfile;
        const vehicleInfo = dp ? ` • ${dp.vehicleColor} ${dp.vehicleMake} ${dp.vehicleModel} (${dp.plateNumber})` : '';
        writeRow('Driver:', `${ride.driver.name}${vehicleInfo}`);
      }
      writeRow('Ride Tier:', `${ride.rideType} (${ride.distanceKm} km • ${ride.durationMins} mins)`);
      writeRow('Pickup:', ride.pickupAddress);

      const stops = JSON.parse(ride.stopsJson || '[]');
      stops.forEach((s, idx) => {
        writeRow(`Stop ${idx + 1}:`, s.address);
      });

      writeRow('Drop-off:', ride.dropoffAddress);
      writeRow('Status:', ride.status);

      y += 12;
      doc.fontSize(13).font('Helvetica-Bold').fillColor('#0f172a').text('Fare Breakdown', 50, y);
      y += 18;
      doc.moveTo(50, y).lineTo(545, y).strokeColor('#e2e8f0').stroke();
      y += 12;

      const writeMoneyRow = (label, amount, bold = false, color = '#0f172a') => {
        doc
          .fontSize(10)
          .font(bold ? 'Helvetica-Bold' : 'Helvetica')
          .fillColor('#475569')
          .text(label, 50, y);
        doc
          .fontSize(10)
          .font(bold ? 'Helvetica-Bold' : 'Helvetica')
          .fillColor(color)
          .text(amount, 400, y, { align: 'right', width: 145 });
        y += 20;
      };

      writeMoneyRow('Base Fare', `$${ride.baseFare.toFixed(2)}`);
      writeMoneyRow('Distance, Time & Stops', `$${ride.distanceFare.toFixed(2)}`);
      if (ride.surgeMultiplier > 1) {
        writeMoneyRow('Demand Surge Multiplier', `${ride.surgeMultiplier}x`);
      }
      if (ride.discountAmount > 0) {
        writeMoneyRow(
          `Promo Discount ${ride.promoCode ? `(${ride.promoCode})` : ''}`,
          `-$${ride.discountAmount.toFixed(2)}`,
          false,
          '#16a34a'
        );
      }
      if (ride.cancellationFee > 0) {
        writeMoneyRow('Cancellation Fee', `$${ride.cancellationFee.toFixed(2)}`);
      }

      doc.moveTo(50, y).lineTo(545, y).strokeColor('#cbd5e1').stroke();
      y += 10;

      const total = ride.finalFare ?? ride.estimatedFare;
      writeMoneyRow('Total Charged', `$${total.toFixed(2)}`, true, '#0f172a');

      y += 8;
      doc.fontSize(10).font('Helvetica').fillColor('#64748b');
      doc.text(
        `Payment Method: ${payment?.method || ride.paymentMethod}   |   Status: ${payment?.status || ride.paymentStatus}   |   Ref: ${payment?.transactionRef || 'PENDING'}`,
        50,
        y
      );

      doc
        .fontSize(9)
        .fillColor('#94a3b8')
        .text(
          'Thank you for riding with RideFlow. For support, visit Help & Support in the app.',
          50,
          750,
          { align: 'center', width: 495 }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateReceiptPdfBuffer };
