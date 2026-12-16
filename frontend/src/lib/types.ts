export type UserRole = 'RIDER' | 'DRIVER' | 'ADMIN';
export type RideType = 'MOTO' | 'GO' | 'PREMIER' | 'XL';
export type RideStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'ARRIVING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type PaymentMethodType = 'CARD' | 'WALLET' | 'UPI' | 'CASH';

export interface GeoPoint {
  address: string;
  lat: number;
  lng: number;
}

export interface DriverProfile {
  id: string;
  userId: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleColor: string;
  plateNumber: string;
  vehicleType: RideType;
  licenseNumber: string;
  isOnline: boolean;
  currentLat: number;
  currentLng: number;
  ratingAvg: number;
  totalRatings: number;
  totalEarnings: number;
  totalTrips: number;
  isVerified: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  avatarUrl?: string | null;
  walletBalance: number;
  authProvider: string;
  isActive: boolean;
  createdAt: string;
  driverProfile?: DriverProfile | null;
}

export interface PaymentMethodRecord {
  id: string;
  type: 'CARD' | 'UPI' | 'WALLET';
  label: string;
  brand?: string | null;
  last4?: string | null;
  upiId?: string | null;
  isDefault: boolean;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relation: string;
}

export interface FareTierOption {
  tier: RideType;
  name: string;
  tagline: string;
  capacity: number;
  baseFare: number;
  distanceFare: number;
  surgeMultiplier: number;
  subtotal: number;
  discountAmount: number;
  estimatedFare: number;
  etaMins: number;
  availableDrivers: number;
}

export interface PaymentRecord {
  id: string;
  rideId: string;
  amount: number;
  currency: string;
  method: PaymentMethodType;
  status: string;
  stripePaymentIntentId?: string | null;
  transactionRef: string;
  receiptNumber: string;
  receiptEmailSent: boolean;
  driverShare: number;
  platformFee: number;
  createdAt: string;
}

export interface ReviewRecord {
  id: string;
  rideId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  rider?: { name: string; avatarUrl?: string | null };
}

export interface Ride {
  id: string;
  riderId: string;
  driverId?: string | null;
  rider?: {
    id: string;
    name: string;
    email?: string;
    phone?: string | null;
    avatarUrl?: string | null;
  };
  driver?: {
    id: string;
    name: string;
    phone?: string | null;
    avatarUrl?: string | null;
    driverProfile?: DriverProfile | null;
  } | null;
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  dropoffAddress: string;
  dropoffLat: number;
  dropoffLng: number;
  stopsJson: string;
  rideType: RideType;
  status: RideStatus;
  otpCode: string;
  distanceKm: number;
  durationMins: number;
  surgeMultiplier: number;
  baseFare: number;
  distanceFare: number;
  discountAmount: number;
  cancellationFee: number;
  estimatedFare: number;
  finalFare?: number | null;
  promoCode?: string | null;
  paymentMethod: PaymentMethodType;
  paymentStatus: string;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  requestedAt: string;
  acceptedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  payment?: PaymentRecord | null;
  review?: ReviewRecord | null;
  pickupDistanceKm?: number;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscount?: number | null;
  minFare: number;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  expiresAt?: string | null;
}

export interface NotificationRecord {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  rideId?: string | null;
  createdAt: string;
}

export interface SosAlert {
  id: string;
  rideId: string;
  userId: string;
  lat: number;
  lng: number;
  message: string;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';
  sharedWithJson: string;
  resolvedBy?: string | null;
  createdAt: string;
  user?: { name: string; phone?: string | null; email?: string };
  ride?: Partial<Ride>;
}

export interface SupportTicket {
  id: string;
  userId: string;
  rideId?: string | null;
  category: string;
  subject: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  adminReply?: string | null;
  createdAt: string;
  updatedAt: string;
  user?: { name: string; email: string; role: string };
}
