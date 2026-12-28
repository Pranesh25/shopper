import { Image } from 'react-native';

import type { FoundShop, ViewedShop } from './backend';
import { safeColor, slugify } from './brand';
import type { Shop, ShopData } from './store';
import { getShopMode } from './templates';

function imgUri(mod: unknown): string {
  if (typeof mod === 'string') return mod;
  if (mod && typeof mod === 'object' && 'uri' in mod && typeof (mod as { uri: unknown }).uri === 'string') {
    return (mod as { uri: string }).uri;
  }
  if (typeof Image.resolveAssetSource === 'function') {
    try {
      return Image.resolveAssetSource(mod as number)?.uri ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

const groceryImg = () => imgUri(require('../images/crops/grocery.jpg'));
const fruitsImg = () => imgUri(require('../images/crops/fruits.jpg'));
const dairyImg = () => imgUri(require('../images/crops/milk-dairy.jpg'));
const shopImg = () => imgUri(require('../images/crops/shop.jpg'));

type DemoShopSeed = Omit<ViewedShop, 'bannerUrl' | 'logoUrl' | 'items'> & {
  banner: () => string;
  logo: () => string;
  items: (Omit<ViewedShop['items'][number], 'imageUrl'> & { image?: () => string })[];
};

const SEEDS: DemoShopSeed[] = [
  {
    id: 'demo-sharma-fresh',
    slug: 'sharma-fresh',
    name: 'Sharma Fresh Mart',
    type: 'kirana',
    mode: 'inventory',
    sells: 'Kirana & Daily Needs',
    bio: 'Neighborhood kirana with farm-fresh staples, snacks, and doorstep delivery in 20 min.',
    brandColor: '#0f766e',
    banner: groceryImg,
    logo: groceryImg,
    instagram: '',
    website: '',
    address: 'Main Market, Sector 14',
    openHours: '7 AM – 10 PM',
    isOpen: true,
    offersPickup: true,
    offersDelivery: true,
    deliveryFee: 0,
    deliveryMin: 99,
    deliveryEta: '15–20 min',
    sellMode: 'online',
    verificationStatus: 'verified',
    gstNumber: '07AABCS1429B1Z5',
    taxPercent: 5,
    phone: '9876543210',
    lat: 28.6139,
    lng: 77.209,
    items: [
      { id: 'd1', name: 'Basmati Rice (1 kg)', price: 118, mrp: 145, brand: 'India Gate', category: 'Staples', description: 'Aged long-grain aromatic basmati rice.', featured: true, image: groceryImg },
      { id: 'd2', name: 'Toor Dal (1 kg)', price: 156, mrp: 180, brand: 'Tata Sampann', category: 'Staples', description: 'Unpolished high-protein yellow dal.', image: groceryImg },
      { id: 'd3', name: 'Potato (1 kg)', price: 32, mrp: 40, brand: 'Farm Fresh', category: 'Veggies', description: 'Fresh daily-picked potatoes.', featured: true, image: fruitsImg },
      { id: 'd4', name: 'Organic Honey (250g)', price: 199, mrp: 250, brand: 'Pure Hive', category: 'Breakfast', description: 'Raw forest multifloral honey.', image: groceryImg },
    ],
  },
  {
    id: 'demo-green-basket',
    slug: 'green-basket',
    name: 'Green Basket Produce',
    type: 'fruits',
    mode: 'inventory',
    sells: 'Fruits & Vegetables',
    bio: 'Handpicked orchard fruits and crisp morning greens straight from local growers.',
    brandColor: '#15803d',
    banner: fruitsImg,
    logo: fruitsImg,
    instagram: '',
    website: '',
    address: 'Near City Park Gate 2',
    openHours: '6 AM – 9 PM',
    isOpen: true,
    offersPickup: true,
    offersDelivery: true,
    deliveryFee: 19,
    deliveryMin: 149,
    deliveryEta: '18–25 min',
    sellMode: 'online',
    verificationStatus: 'verified',
    gstNumber: '07AABCG2201K1Z8',
    taxPercent: 0,
    phone: '9876543211',
    lat: 28.6175,
    lng: 77.2135,
    items: [
      { id: 'g1', name: 'Kashmiri Apple (1 kg)', price: 165, mrp: 210, brand: 'Orchard Select', category: 'Fruits', description: 'Crisp, sweet Himalayan apples.', featured: true, image: fruitsImg },
      { id: 'g2', name: 'Alphonso Mango (6 pcs)', price: 320, mrp: 390, brand: 'Ratnagiri Gold', category: 'Fruits', description: 'Naturally ripened seasonal mangoes.', featured: true, image: fruitsImg },
      { id: 'g3', name: 'Baby Spinach (250g)', price: 38, mrp: 45, brand: 'Morning Farm', category: 'Greens', description: 'Washed tender spinach leaves.', image: fruitsImg },
      { id: 'g4', name: 'Tomato (1 kg)', price: 42, mrp: 55, brand: 'Farm Fresh', category: 'Veggies', description: 'Firm red desi tomatoes.', image: fruitsImg },
    ],
  },
  {
    id: 'demo-kisan-dairy',
    slug: 'kisan-dairy',
    name: 'Kisan Pure Dairy',
    type: 'dairy',
    mode: 'inventory',
    sells: 'Milk, Paneer & Ghee',
    bio: 'Fresh A2 milk, thick malai curd, soft paneer, and bilona ghee delivered every morning.',
    brandColor: '#2563eb',
    banner: dairyImg,
    logo: dairyImg,
    instagram: '',
    website: '',
    address: 'Block C, Station Road',
    openHours: '5:30 AM – 8 PM',
    isOpen: true,
    offersPickup: true,
    offersDelivery: true,
    deliveryFee: 0,
    deliveryMin: 50,
    deliveryEta: '10–15 min',
    sellMode: 'online',
    verificationStatus: 'verified',
    gstNumber: '07AABCK9910D1Z2',
    taxPercent: 5,
    phone: '9876543212',
    lat: 28.6102,
    lng: 77.2045,
    items: [
      { id: 'k1', name: 'Fresh Full Cream Milk (1 L)', price: 66, mrp: 72, brand: 'Kisan Pure', category: 'Milk', description: 'Morning-bottled farm milk.', featured: true, image: dairyImg },
      { id: 'k2', name: 'Soft Malai Paneer (250g)', price: 110, mrp: 130, brand: 'Kisan Pure', category: 'Paneer', description: 'Made fresh twice daily.', featured: true, image: dairyImg },
      { id: 'k3', name: 'A2 Cow Ghee (500 ml)', price: 690, mrp: 799, brand: 'Bilona Craft', category: 'Ghee', description: 'Slow-churned cultured desi ghee.', image: dairyImg },
    ],
  },
  {
    id: 'demo-style-studio',
    slug: 'style-studio',
    name: 'Style Studio Salon',
    type: 'barber',
    mode: 'service',
    sells: 'Haircuts, Grooming & Spa',
    bio: 'Modern neighborhood studio for crisp fades, beard styling, and relaxing grooming.',
    brandColor: '#be185d',
    banner: shopImg,
    logo: shopImg,
    instagram: '',
    website: '',
    address: 'First Floor, Plaza Arcade',
    openHours: '10 AM – 9 PM',
    isOpen: true,
    offersPickup: true,
    offersDelivery: false,
    deliveryFee: 0,
    deliveryMin: 0,
    deliveryEta: '',
    sellMode: 'listing',
    verificationStatus: 'unverified',
    phone: '9876543213',
    lat: 28.6152,
    lng: 77.2015,
    items: [
      { id: 's1', name: 'Classic Haircut', price: 180, mrp: 250, brand: 'Studio Pro', category: 'Hair', description: 'Consultation, precision cut, and styling.', featured: true, image: shopImg },
      { id: 's2', name: 'Beard Trim & Hot Towel', price: 120, mrp: 160, brand: 'Studio Pro', category: 'Grooming', description: 'Clean line-up with aromatic hot towel finish.', image: shopImg },
      { id: 's3', name: 'Relaxing Head Massage', price: 220, mrp: 299, brand: 'Ayur Care', category: 'Spa', description: '25-minute soothing oil massage.', image: shopImg },
    ],
  },
];

const hydrate = (seed: DemoShopSeed): ViewedShop => ({
  id: seed.id,
  slug: seed.slug,
  name: seed.name,
  type: seed.type,
  mode: seed.mode,
  sells: seed.sells,
  bio: seed.bio,
  brandColor: seed.brandColor,
  bannerUrl: seed.banner(),
  logoUrl: seed.logo(),
  instagram: seed.instagram,
  website: seed.website,
  address: seed.address,
  openHours: seed.openHours,
  isOpen: seed.isOpen,
  offersPickup: seed.offersPickup,
  offersDelivery: seed.offersDelivery,
  deliveryFee: seed.deliveryFee,
  deliveryMin: seed.deliveryMin,
  deliveryEta: seed.deliveryEta,
  sellMode: seed.sellMode,
  verificationStatus: seed.verificationStatus,
  gstNumber: seed.gstNumber,
  taxPercent: seed.taxPercent,
  phone: seed.phone,
  lat: seed.lat,
  lng: seed.lng,
  items: seed.items.map((item) => ({
    id: item.id,
    name: item.name,
    price: item.price,
    mrp: item.mrp,
    brand: item.brand,
    category: item.category,
    description: item.description,
    featured: item.featured,
    imageUrl: item.image ? item.image() : '',
  })),
});

export function isDemoShopId(idOrSlug?: string | null) {
  if (!idOrSlug) return false;
  return SEEDS.some((s) => s.id === idOrSlug || s.slug === idOrSlug);
}

export function isDemoSlugTaken(slug: string) {
  const clean = slug.toLowerCase().trim();
  return SEEDS.some((s) => s.slug?.toLowerCase() === clean);
}

export function demoFoundShops(terms: string[] = []): FoundShop[] {
  const cleanTerms = terms.map((t) => t.toLowerCase().trim()).filter(Boolean);
  return SEEDS.map((seed, idx) => {
    const shop = hydrate(seed);
    const matches = cleanTerms.length
      ? shop.items.filter((item) => {
          const hay = `${item.name} ${item.brand ?? ''} ${item.category ?? ''}`.toLowerCase();
          return cleanTerms.some((term) => hay.includes(term));
        })
      : [];
    return {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      type: shop.type,
      mode: shop.mode,
      sells: shop.sells,
      bio: shop.bio,
      brandColor: shop.brandColor,
      logoUrl: shop.logoUrl,
      bannerUrl: shop.bannerUrl,
      address: shop.address,
      openHours: shop.openHours,
      isOpen: shop.isOpen,
      offersPickup: shop.offersPickup,
      offersDelivery: shop.offersDelivery,
      deliveryFee: shop.deliveryFee,
      deliveryEta: shop.deliveryEta,
      sellMode: shop.sellMode,
      verificationStatus: shop.verificationStatus,
      gstNumber: shop.gstNumber,
      taxPercent: shop.taxPercent,
      lat: shop.lat,
      lng: shop.lng,
      distance: Number((0.4 + idx * 0.3).toFixed(1)),
      matches: matches.slice(0, 5),
    };
  }).filter((shop) => {
    if (!cleanTerms.length) return true;
    const hay = `${shop.name} ${shop.slug ?? ''} ${shop.bio} ${shop.sells}`.toLowerCase();
    return shop.matches.length > 0 || cleanTerms.some((term) => hay.includes(term));
  });
}

export function demoViewShop(id: string): ViewedShop | null {
  const seed = SEEDS.find((s) => s.id === id);
  return seed ? hydrate(seed) : null;
}

export function demoViewShopBySlug(slug: string): ViewedShop | null {
  const clean = slug.toLowerCase().trim();
  const seed = SEEDS.find((s) => s.slug?.toLowerCase() === clean);
  return seed ? hydrate(seed) : null;
}

/** Flat list of mockup products for instant prefix autocomplete in /browse. */
export function demoSearchProducts() {
  return SEEDS.flatMap((seed) =>
    seed.items.map((item) => ({
      id: `${seed.id}-${item.id}`,
      shopId: seed.id,
      shopSlug: seed.slug,
      shopName: seed.name,
      name: item.name,
      brand: item.brand ?? '',
      price: item.price,
    })),
  );
}

/** Converts the user's locally saved shop into a public ViewedShop so edits preview live in mockup mode. */
export function localShopToViewed(data: ShopData & { shop: Shop }): ViewedShop {
  const s = data.shop;
  return {
    id: s.id ?? 'local-shop',
    slug: s.slug || slugify(s.name),
    name: s.name,
    type: s.type,
    mode: getShopMode(s.type),
    sells: s.sells,
    bio: s.bio ?? '',
    brandColor: safeColor(s.brandColor),
    logoUrl: s.logoUrl ?? '',
    bannerUrl: s.bannerUrl ?? '',
    instagram: s.instagram ?? '',
    website: s.website ?? '',
    address: s.address,
    openHours: s.openHours ?? '',
    isOpen: s.isOpen !== false,
    offersPickup: s.offersPickup !== false,
    offersDelivery: !!s.offersDelivery,
    deliveryFee: s.deliveryFee ?? 0,
    deliveryMin: s.deliveryMin ?? 0,
    deliveryEta: s.deliveryEta ?? '',
    sellMode: s.sellMode ?? 'listing',
    verificationStatus: s.verificationStatus ?? 'unverified',
    gstNumber: s.gstNumber,
    taxPercent: s.taxPercent ?? 0,
    phone: s.whatsapp || data.whatsapp || data.phone,
    lat: s.lat ?? 28.613,
    lng: s.lng ?? 77.2065,
    items: data.items
      .filter((item) => item.stock === undefined || item.stock > 0)
      .map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        mrp: item.mrp ?? null,
        brand: item.brand ?? '',
        category: item.category ?? '',
        description: item.description ?? '',
        imageUrl: item.imageUrl ?? '',
        featured: !!item.featured,
      })),
  };
}

export function localShopToFound(data: ShopData & { shop: Shop }, terms: string[] = []): FoundShop {
  const v = localShopToViewed(data);
  const cleanTerms = terms.map((t) => t.toLowerCase().trim()).filter(Boolean);
  const matches = cleanTerms.length
    ? v.items.filter((item) =>
        cleanTerms.some((term) => `${item.name} ${item.brand ?? ''} ${item.category ?? ''}`.toLowerCase().includes(term)),
      )
    : [];
  return {
    id: v.id,
    slug: v.slug,
    name: v.name,
    type: v.type,
    mode: v.mode,
    sells: v.sells,
    bio: v.bio,
    brandColor: v.brandColor,
    logoUrl: v.logoUrl,
    bannerUrl: v.bannerUrl,
    address: v.address,
    openHours: v.openHours,
    isOpen: v.isOpen,
    offersPickup: v.offersPickup,
    offersDelivery: v.offersDelivery,
    deliveryFee: v.deliveryFee,
    deliveryEta: v.deliveryEta,
    sellMode: v.sellMode,
    verificationStatus: v.verificationStatus,
    gstNumber: v.gstNumber,
    taxPercent: v.taxPercent,
    lat: v.lat,
    lng: v.lng,
    distance: 0.2,
    matches: matches.slice(0, 5),
  };
}
