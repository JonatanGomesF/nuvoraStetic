export type DesignStyle = 'classico' | 'minimalista' | 'sofisticado';

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'revoked';

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface SteticProfile {
  id: string;
  email: string;
  owner_name: string | null;
  studio_name: string;
  slug: string;
  service_categories: string[];
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  design_style: DesignStyle;
  bio: string | null;
  whatsapp: string | null;
  address: string | null;
  instagram: string | null;
  opening_hours: string | null;
  created_at: string;
  updated_at: string;
}

export interface SteticService {
  id: string;
  profile_id: string;
  category_slug: string;
  name: string;
  description: string | null;
  price_brl: number;
  duration_minutes: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SteticAppointment {
  id: string;
  profile_id: string;
  service_id: string | null;
  service_name: string;
  service_price_brl: number | null;
  category_slug: string | null;
  client_name: string;
  client_phone: string;
  appointment_date: string;
  appointment_time: string;
  notes: string | null;
  status: AppointmentStatus;
  created_at: string;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  user_email: string;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  current_period_end: string | null;
  custom_price_brl: number;
  last_payment_id: string | null;
  last_payment_status: string | null;
  last_payment_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MasterAdminRow {
  userId: string;
  email: string;
  createdAt: string;
  ownerName: string | null;
  studioName: string;
  slug: string | null;
  serviceCategories: string[];
  whatsapp: string | null;
  logoUrl: string | null;
  subscription: SubscriptionRecord | null;
}

export interface PixPaymentResponse {
  paymentId: string;
  status: string;
  amount: number;
  qrCode: string;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
  expiresAt: string | null;
}

export interface PixCheckResponse {
  paymentId: string;
  status: string;
  approved: boolean;
  subscription: SubscriptionRecord | null;
}
