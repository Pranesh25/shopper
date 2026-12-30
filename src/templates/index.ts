// Central registry for all seller store templates.
// To add a new seller type, create a file in src/templates/ and register it below (plus add its id to ShopType in types.ts).
import { barberTemplate } from './barber';
import { coachingTemplate } from './coaching';
import { dairyTemplate } from './dairy';
import { fruitsTemplate } from './fruits';
import { generalTemplate } from './general';
import { hardwareTemplate } from './hardware';
import { kiranaTemplate } from './kirana';
import { otherServiceTemplate } from './other-service';
import { pharmacyTemplate } from './pharmacy';
import { repairTemplate } from './repair';
import { docNumberPatch, readDocNumber } from './shared';
import { spaTemplate } from './spa';
import type { SellerTemplate, ShopMode, ShopType, StoreDetailItem, StoreDetailValues } from './types';

export type { DocKey, DocRequirement, SellerTemplate, SetupMode, ShopMode, ShopType, StoreDetailItem, StoreDetailValues } from './types';
export { CATEGORY_LICENSE_RULES, LEGAL_METROLOGY_FIELDS, UNIVERSAL_BASELINE } from './compliance-guide';
export type { BaselineRequirement, CategoryLicenseRule, LegalMetrologyField } from './compliance-guide';
export { docNumberPatch, readDocNumber };

export const templates: Record<ShopType, SellerTemplate> = {
  kirana: kiranaTemplate,
  fruits: fruitsTemplate,
  dairy: dairyTemplate,
  hardware: hardwareTemplate,
  pharmacy: pharmacyTemplate,
  barber: barberTemplate,
  spa: spaTemplate,
  repair: repairTemplate,
  coaching: coachingTemplate,
  'other-service': otherServiceTemplate,
  general: generalTemplate,
};

export const shopTypes = Object.keys(templates) as ShopType[];

export function getTemplate(type: ShopType): SellerTemplate {
  return templates[type] ?? templates.general;
}

export function getShopMode(type: ShopType): ShopMode {
  if (type === 'repair') return 'hybrid';
  return getTemplate(type).sellsServices ? 'service' : 'inventory';
}

export function detectShopType(text: string): ShopType {
  const lower = text.toLowerCase();
  return shopTypes.find((type) => templates[type].keywords.some((word) => lower.includes(word))) ?? 'general';
}

/**
 * Returns the public credential details configured for this seller's template
 * that have values filled in (e.g. Drug License for pharmacy, GSTIN for hardware, FSSAI for dairy/kirana).
 */
export function getStoreDetails(
  type: ShopType,
  values: StoreDetailValues,
  lang: 'en' | 'hi' = 'en',
): StoreDetailItem[] {
  const li = lang === 'hi' ? 1 : 0;
  return getTemplate(type).verificationDocs.flatMap((doc) => {
    if (!doc.showOnStore) return [];
    const value = readDocNumber(doc.key, values).trim();
    if (!value) return [];
    return [
      {
        key: doc.key,
        label: doc.storeLabel ? doc.storeLabel[li] : li === 1 ? doc.hi : doc.label,
        value,
      },
    ];
  });
}
