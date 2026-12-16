const RIDE_TIERS = {
  MOTO: {
    id: 'MOTO',
    name: 'RideFlow Moto',
    tagline: 'Quick & affordable 2-wheeler',
    capacity: 1,
    baseFare: 1.5,
    perKm: 0.75,
    perMin: 0.12,
    minFare: 3.0,
    speedKmh: 34,
  },
  GO: {
    id: 'GO',
    name: 'Cab Go',
    tagline: 'Everyday compact hatchbacks & sedans',
    capacity: 4,
    baseFare: 3.5,
    perKm: 1.4,
    perMin: 0.22,
    minFare: 6.0,
    speedKmh: 30,
  },
  PREMIER: {
    id: 'PREMIER',
    name: 'Cab Premier',
    tagline: 'Executive sedans & electric comfort',
    capacity: 4,
    baseFare: 6.0,
    perKm: 2.1,
    perMin: 0.35,
    minFare: 11.0,
    speedKmh: 30,
  },
  XL: {
    id: 'XL',
    name: 'Cab XL',
    tagline: 'Spacious SUVs for up to 6 passengers',
    capacity: 6,
    baseFare: 8.0,
    perKm: 2.6,
    perMin: 0.42,
    minFare: 14.0,
    speedKmh: 28,
  },
};

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function calculateRouteMetrics(pickup, dropoff, stops = [], overrideDistanceKm = null, overrideDurationMins = null) {
  const waypoints = [pickup, ...stops, dropoff];
  let totalKm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    totalKm += haversineKm(
      waypoints[i].lat,
      waypoints[i].lng,
      waypoints[i + 1].lat,
      waypoints[i + 1].lng
    );
  }
  // Road factor ~1.25x straight-line distance when OSRM override isn't passed
  const distanceKm = Number((overrideDistanceKm || Math.max(0.8, totalKm * 1.25)).toFixed(2));
  const durationMins = overrideDurationMins || Math.max(4, Math.round((distanceKm / 28) * 60) + stops.length * 3);
  return { distanceKm, durationMins };
}

function computeSurgeMultiplier(activeRequestsCount, onlineDriversCount) {
  if (onlineDriversCount <= 0) return 1.25;
  const ratio = activeRequestsCount / Math.max(1, onlineDriversCount);
  if (ratio >= 2.5) return 1.6;
  if (ratio >= 1.5) return 1.35;
  if (ratio >= 1.0) return 1.15;
  return 1.0;
}

function calculateTierFare({ tierKey, distanceKm, durationMins, surgeMultiplier = 1.0, stopCount = 0 }) {
  const tier = RIDE_TIERS[tierKey] || RIDE_TIERS.GO;
  const baseFare = tier.baseFare;
  const distanceFare = Number((distanceKm * tier.perKm).toFixed(2));
  const timeFare = Number((durationMins * tier.perMin).toFixed(2));
  const stopFee = Number((stopCount * 1.5).toFixed(2));
  const rawSubtotal = Math.max(tier.minFare, baseFare + distanceFare + timeFare + stopFee);
  const surgedTotal = Number((rawSubtotal * surgeMultiplier).toFixed(2));

  return {
    tier: tier.id,
    name: tier.name,
    tagline: tier.tagline,
    capacity: tier.capacity,
    baseFare,
    distanceFare: Number((distanceFare + timeFare + stopFee).toFixed(2)),
    surgeMultiplier,
    subtotal: surgedTotal,
  };
}

function applyPromoDiscount(subtotal, promo) {
  if (!promo || !promo.isActive) return { discountAmount: 0, error: null };
  if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) {
    return { discountAmount: 0, error: 'Promo code has expired.' };
  }
  if (promo.usedCount >= promo.usageLimit) {
    return { discountAmount: 0, error: 'Promo code usage limit reached.' };
  }
  if (subtotal < promo.minFare) {
    return { discountAmount: 0, error: `Minimum fare of $${promo.minFare.toFixed(2)} required for this promo.` };
  }

  let discount = 0;
  if (promo.discountType === 'PERCENT') {
    discount = (subtotal * promo.discountValue) / 100;
    if (promo.maxDiscount != null) {
      discount = Math.min(discount, promo.maxDiscount);
    }
  } else {
    discount = promo.discountValue;
  }

  discount = Number(Math.min(subtotal - 1, Math.max(0, discount)).toFixed(2));
  return { discountAmount: discount, error: null };
}

function calculateCancellationFee(ride) {
  if (ride.status === 'REQUESTED') return 0;
  if (ride.status === 'ACCEPTED' || ride.status === 'ARRIVING') {
    const acceptedTime = ride.acceptedAt ? new Date(ride.acceptedAt).getTime() : Date.now();
    const minutesSinceAccept = (Date.now() - acceptedTime) / (1000 * 60);
    // Free grace window of 2 minutes after driver accepts
    if (minutesSinceAccept <= 2 && ride.status !== 'ARRIVING') {
      return 0;
    }
    return 4.5;
  }
  return 0;
}

module.exports = {
  RIDE_TIERS,
  haversineKm,
  calculateRouteMetrics,
  computeSurgeMultiplier,
  calculateTierFare,
  applyPromoDiscount,
  calculateCancellationFee,
};
