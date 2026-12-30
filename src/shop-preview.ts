import type { ViewedShop } from './backend';
import { safeColor, slugify } from './brand';
import type { Shop, ShopData } from './store';
import { getShopMode } from './templates';

/** Converts the logged-in seller's own shop into a ViewedShop for live "Preview as buyer". */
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
    fssaiNumber: s.fssaiNumber,
    drugLicenseNumber: s.drugLicenseNumber,
    pharmacistRegNumber: s.pharmacistRegNumber,
    registrationNumber: s.registrationNumber,
    shopLicenseNumber: s.shopLicenseNumber,
    taxPercent: s.taxPercent ?? 0,
    phone: s.whatsapp || data.whatsapp || data.phone,
    lat: s.lat ?? null,
    lng: s.lng ?? null,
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
