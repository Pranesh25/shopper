import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

import type { SetupMode, ShopType } from './templates';

export type SubCategory = {
  id: string;
  label: [string, string];
  icon: ComponentProps<typeof Ionicons>['name'];
  /** Backing template used for inventory vs service mode and starter items. */
  type: ShopType;
};

/** 28 item/product sub-categories for sellers who stock and sell goods. */
export const ITEM_CATEGORIES: SubCategory[] = [
  { id: 'kirana', label: ['Kirana / Grocery', 'किराना / राशन'], icon: 'basket-outline', type: 'kirana' },
  { id: 'fruits', label: ['Fruits & Vegetables', 'फल और सब्ज़ी'], icon: 'nutrition-outline', type: 'fruits' },
  { id: 'dairy', label: ['Dairy & Milk', 'डेयरी और दूध'], icon: 'water-outline', type: 'dairy' },
  { id: 'pharmacy', label: ['Medical / Pharmacy', 'मेडिकल / दवा'], icon: 'medkit-outline', type: 'pharmacy' },
  { id: 'hardware', label: ['Hardware & Paint', 'हार्डवेयर और पेंट'], icon: 'hammer-outline', type: 'hardware' },
  { id: 'bakery', label: ['Bakery & Sweets', 'बेकरी और मिठाई'], icon: 'cafe-outline', type: 'general' },
  { id: 'electronics', label: ['Electronics & Mobile', 'इलेक्ट्रॉनिक्स / मोबाइल'], icon: 'phone-portrait-outline', type: 'general' },
  { id: 'clothing', label: ['Clothing & Garments', 'कपड़े / गारमेंट्स'], icon: 'shirt-outline', type: 'general' },
  { id: 'footwear', label: ['Footwear & Shoes', 'जूते-चप्पल'], icon: 'footsteps-outline', type: 'general' },
  { id: 'stationery', label: ['Stationery & Books', 'किताबें और स्टेशनरी'], icon: 'book-outline', type: 'general' },
  { id: 'general', label: ['General Store', 'जनरल स्टोर'], icon: 'storefront-outline', type: 'general' },
  { id: 'cosmetics', label: ['Cosmetics & Beauty', 'कॉस्मेटिक्स / ब्यूटी'], icon: 'sparkles-outline', type: 'general' },
  { id: 'jewellery', label: ['Jewellery & Gifts', 'ज्वेलरी और गिफ्ट्स'], icon: 'gift-outline', type: 'general' },
  { id: 'toys', label: ['Toys & Sports', 'खिलौने और खेल'], icon: 'football-outline', type: 'general' },
  { id: 'furniture', label: ['Furniture & Home', 'फ़र्नीचर और होम'], icon: 'bed-outline', type: 'general' },
  { id: 'kitchen', label: ['Kitchen & Utensils', 'बर्तन और किचन'], icon: 'restaurant-outline', type: 'general' },
  { id: 'optical', label: ['Optical & Eyewear', 'चश्मा / ऑप्टिकल'], icon: 'glasses-outline', type: 'general' },
  { id: 'meat', label: ['Meat & Poultry', 'मीट / चिकन'], icon: 'fast-food-outline', type: 'general' },
  { id: 'seafood', label: ['Fish & Seafood', 'मछली / सीफूड'], icon: 'fish-outline', type: 'general' },
  { id: 'flowers', label: ['Flowers & Nursery', 'फूल और नर्सरी'], icon: 'flower-outline', type: 'fruits' },
  { id: 'pets', label: ['Pet Supplies', 'पालतू पशु सामान'], icon: 'paw-outline', type: 'general' },
  { id: 'autoparts', label: ['Auto Parts & Oil', 'ऑटो पार्ट्स / ऑयल'], icon: 'car-outline', type: 'hardware' },
  { id: 'agro', label: ['Seeds & Agro', 'बीज और खाद'], icon: 'leaf-outline', type: 'general' },
  { id: 'beverages', label: ['Beverages & Snacks', 'ड्रिंक्स और स्नैक्स'], icon: 'beer-outline', type: 'kirana' },
  { id: 'puja', label: ['Puja & Samagri', 'पूजा सामग्री'], icon: 'flame-outline', type: 'general' },
  { id: 'homedecor', label: ['Home Decor', 'होम डेकोर'], icon: 'color-palette-outline', type: 'general' },
  { id: 'textile', label: ['Fabric & Textile', 'कपड़ा / टेक्सटाइल'], icon: 'layers-outline', type: 'general' },
  { id: 'spices', label: ['Dry Fruits & Spices', 'ड्राई फ्रूट्स और मसाले'], icon: 'bag-handle-outline', type: 'kirana' },
];

/** 20 service sub-categories for sellers who offer skills or appointments. */
export const SERVICE_CATEGORIES: SubCategory[] = [
  { id: 'teacher', label: ['Teacher / Tuition', 'टीचर / ट्यूशन'], icon: 'school-outline', type: 'coaching' },
  { id: 'repair', label: ['Home Repair', 'होम रिपेयर'], icon: 'build-outline', type: 'repair' },
  { id: 'plumber', label: ['Plumber', 'प्लंबर'], icon: 'water-outline', type: 'repair' },
  { id: 'electrician', label: ['Electrician', 'इलेक्ट्रीशियन'], icon: 'flash-outline', type: 'repair' },
  { id: 'cleaner', label: ['Home Cleaning', 'सफ़ाई सेवा'], icon: 'sparkles-outline', type: 'other-service' },
  { id: 'watchman', label: ['Watchman / Security', 'चौकीदार / सिक्योरिटी'], icon: 'shield-checkmark-outline', type: 'other-service' },
  { id: 'barber', label: ['Barber / Salon', 'नाई / सैलून'], icon: 'cut-outline', type: 'barber' },
  { id: 'spa', label: ['Spa & Massage', 'स्पा और मसाज'], icon: 'flower-outline', type: 'spa' },
  { id: 'mechanic', label: ['Bike / Car Mechanic', 'बाइक / कार मैकेनिक'], icon: 'car-sport-outline', type: 'repair' },
  { id: 'appliance', label: ['AC & Appliance Repair', 'AC / फ्रिज रिपेयर'], icon: 'snow-outline', type: 'repair' },
  { id: 'carpenter', label: ['Carpenter', 'बढ़ई / कारपेंटर'], icon: 'hammer-outline', type: 'repair' },
  { id: 'painter', label: ['Painter', 'पेंटर'], icon: 'brush-outline', type: 'repair' },
  { id: 'tailor', label: ['Tailor & Alterations', 'दर्ज़ी / टेलर'], icon: 'shirt-outline', type: 'other-service' },
  { id: 'laundry', label: ['Laundry & Ironing', 'लॉन्ड्री / इस्त्री'], icon: 'sunny-outline', type: 'other-service' },
  { id: 'photographer', label: ['Photographer', 'फ़ोटोग्राफ़र'], icon: 'camera-outline', type: 'other-service' },
  { id: 'driver', label: ['Driver / Cab', 'ड्राइवर / कैब'], icon: 'navigate-outline', type: 'other-service' },
  { id: 'cook', label: ['Cook / Tiffin Service', 'कुक / टिफ़िन सेवा'], icon: 'restaurant-outline', type: 'other-service' },
  { id: 'fitness', label: ['Fitness / Yoga Trainer', 'फ़िटनेस / योग ट्रेनर'], icon: 'barbell-outline', type: 'coaching' },
  { id: 'events', label: ['Event Decorator', 'इवेंट डेकोरेटर'], icon: 'balloon-outline', type: 'other-service' },
  { id: 'tech-repair', label: ['Phone / Laptop Repair', 'फ़ोन / लैपटॉप रिपेयर'], icon: 'laptop-outline', type: 'repair' },
];

export function categoriesForMode(mode: SetupMode): SubCategory[] {
  return mode === 'product' ? ITEM_CATEGORIES : SERVICE_CATEGORIES;
}
