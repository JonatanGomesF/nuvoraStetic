import type {
  ServiceCategory,
  SteticAppointment,
  SteticProfile,
  SteticService,
} from '../types';

export const DEMO_STUDIO_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ff2e88"/>
          <stop offset="100%" stop-color="#fb7185"/>
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="28" fill="#0d0a12"/>
      <rect x="4" y="4" width="112" height="112" rx="25" fill="none" stroke="url(#g)" stroke-width="3"/>
      <text x="60" y="72" text-anchor="middle" font-family="Georgia, serif" font-size="46" font-weight="700" fill="url(#g)">SL</text>
    </svg>`
  );

export const DEMO_CATEGORIES: ServiceCategory[] = [
  {
    id: 'demo-cat-1',
    name: 'Sobrancelha',
    slug: 'sobrancelha',
    is_active: true,
    sort_order: 1,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-cat-2',
    name: 'Unha',
    slug: 'unha',
    is_active: true,
    sort_order: 2,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-cat-3',
    name: 'Cílios',
    slug: 'cilios',
    is_active: true,
    sort_order: 3,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-cat-4',
    name: 'Maquiagem',
    slug: 'maquiagem',
    is_active: true,
    sort_order: 4,
    created_at: new Date().toISOString(),
  },
];

export const INITIAL_DEMO_PROFILE: SteticProfile = {
  id: 'demo-profile-id',
  email: 'demo@studiolumiere.com',
  owner_name: 'Helena Duarte',
  studio_name: 'Studio Lumière Beauty',
  slug: 'studio-lumiere-demo',
  service_categories: ['sobrancelha', 'unha', 'cilios', 'maquiagem'],
  logo_url: DEMO_STUDIO_LOGO,
  primary_color: '#ff2e88',
  accent_color: '#fb7185',
  design_style: 'sofisticado',
  bio: 'Realçando sua beleza natural com técnicas exclusivas em sobrancelhas, cílios, unhas em gel e maquiagem social.',
  whatsapp: '(11) 99876-5432',
  address: 'Jardins • São Paulo - SP',
  instagram: '@studiolumiere.beauty',
  opening_hours: 'Seg a Sáb • 09:00 às 19:30',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const INITIAL_DEMO_SERVICES: SteticService[] = [
  {
    id: 'demo-svc-1',
    profile_id: 'demo-profile-id',
    category_slug: 'sobrancelha',
    name: 'Design de Sobrancelha com Henna',
    description: 'Mapeamento facial personalizado, higienização, design estratégico e aplicação de henna natural.',
    price_brl: 65,
    duration_minutes: 45,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-svc-2',
    profile_id: 'demo-profile-id',
    category_slug: 'sobrancelha',
    name: 'Brow Lamination Luxo',
    description: 'Alinhamento dos fios com nutrição profunda e finalização efeito natural encorpado.',
    price_brl: 145,
    duration_minutes: 60,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-svc-3',
    profile_id: 'demo-profile-id',
    category_slug: 'cilios',
    name: 'Extensão de Cílios Volume Brasileiro',
    description: 'Fios tecnológicos em Y para um olhar marcante, leve e com retenção prolongada.',
    price_brl: 180,
    duration_minutes: 120,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-svc-4',
    profile_id: 'demo-profile-id',
    category_slug: 'unha',
    name: 'Alongamento em Fibra de Vidro',
    description: 'Acabamento ultrafino com curvatura natural, resistência e esmaltação em gel inclusa.',
    price_brl: 190,
    duration_minutes: 120,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-svc-5',
    profile_id: 'demo-profile-id',
    category_slug: 'unha',
    name: 'Esmaltação em Gel + Cuticulagem',
    description: 'Brilho espelhado por até 21 dias sem descascar, com cutilagem cuidadosa.',
    price_brl: 95,
    duration_minutes: 60,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'demo-svc-6',
    profile_id: 'demo-profile-id',
    category_slug: 'maquiagem',
    name: 'Maquiagem Social Glow',
    description: 'Pele blindada de longa duração, acabamento sofisticado e cílios postiços inclusos.',
    price_brl: 220,
    duration_minutes: 75,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const getDemoOffsetDate = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const todayIso = getDemoOffsetDate(0);

export const INITIAL_DEMO_APPOINTMENTS: SteticAppointment[] = [
  {
    id: 'demo-appt-1',
    profile_id: 'demo-profile-id',
    service_id: 'demo-svc-3',
    service_name: 'Extensão de Cílios Volume Brasileiro',
    service_price_brl: 180,
    category_slug: 'cilios',
    client_name: 'Mariana Oliveira',
    client_phone: '(11) 99123-4567',
    appointment_date: todayIso,
    appointment_time: '10:30',
    notes: 'Prefere curvatura bem natural',
    status: 'confirmed',
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-appt-2',
    profile_id: 'demo-profile-id',
    service_id: 'demo-svc-1',
    service_name: 'Design de Sobrancelha com Henna',
    service_price_brl: 65,
    category_slug: 'sobrancelha',
    client_name: 'Beatriz Santos',
    client_phone: '(11) 98765-1122',
    appointment_date: todayIso,
    appointment_time: '14:00',
    notes: 'Henna castanho claro',
    status: 'pending',
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-appt-3',
    profile_id: 'demo-profile-id',
    service_id: 'demo-svc-4',
    service_name: 'Alongamento em Fibra de Vidro',
    service_price_brl: 190,
    category_slug: 'unha',
    client_name: 'Juliana Costa',
    client_phone: '(11) 98444-7788',
    appointment_date: todayIso,
    appointment_time: '09:00',
    notes: 'Formato amendoado rosé',
    status: 'completed',
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-appt-4',
    profile_id: 'demo-profile-id',
    service_id: 'demo-svc-6',
    service_name: 'Maquiagem Social Glow',
    service_price_brl: 220,
    category_slug: 'maquiagem',
    client_name: 'Larissa Almeida',
    client_phone: '(11) 99210-3344',
    appointment_date: getDemoOffsetDate(1),
    appointment_time: '17:00',
    notes: null,
    status: 'completed',
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-appt-5',
    profile_id: 'demo-profile-id',
    service_id: 'demo-svc-2',
    service_name: 'Brow Lamination Luxo',
    service_price_brl: 145,
    category_slug: 'sobrancelha',
    client_name: 'Fernanda Lima',
    client_phone: '(11) 98111-9090',
    appointment_date: getDemoOffsetDate(2),
    appointment_time: '15:30',
    notes: null,
    status: 'completed',
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-appt-6',
    profile_id: 'demo-profile-id',
    service_id: 'demo-svc-3',
    service_name: 'Extensão de Cílios Volume Brasileiro',
    service_price_brl: 180,
    category_slug: 'cilios',
    client_name: 'Camila Rocha',
    client_phone: '(11) 99655-4411',
    appointment_date: getDemoOffsetDate(4),
    appointment_time: '11:00',
    notes: null,
    status: 'completed',
    created_at: new Date().toISOString(),
  },
];

export const NEON_PALETTE_PRESETS = [
  { name: 'Rose Neon (Padrão)', primary: '#ff2e88', accent: '#fb7185' },
  { name: 'Fúcsia Cyber', primary: '#ec4899', accent: '#f472b6' },
  { name: 'Ametista Glow', primary: '#a855f7', accent: '#ec4899' },
  { name: 'Champagne Gold', primary: '#f59e0b', accent: '#fbbf24' },
  { name: 'Esmeralda Lux', primary: '#10b981', accent: '#34d399' },
  { name: 'Rubi Velvet', primary: '#e11d48', accent: '#fb7185' },
];
