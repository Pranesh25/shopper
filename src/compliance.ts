// Verification & compliance helpers backed by per-category templates in src/templates/.
import { getTemplate, readDocNumber, type DocKey, type DocRequirement, type ShopType, type StoreDetailValues } from './templates';

export type { DocKey, DocRequirement };

export const VERIFICATION_WAIT_DAYS = 7;

/** Returns the verification checklist defined by this seller's category template. */
export function requiredDocsFor(type: ShopType): DocRequirement[] {
  return getTemplate(type).verificationDocs;
}

export type ComplianceState = StoreDetailValues & {
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
  verificationSubmittedAt?: number;
  documents?: Partial<Record<DocKey, string>>;
};

export function missingRequiredDocs(type: ShopType, state: ComplianceState): DocRequirement[] {
  const reqs = requiredDocsFor(type).filter((d) => d.required);
  return reqs.filter((doc) => {
    const hasFile = !!state.documents?.[doc.key];
    const hasNumber = !!readDocNumber(doc.key, state).trim();
    return !hasFile && !hasNumber;
  });
}

export function verificationDaysLeft(submittedAt?: number, now = Date.now()): number {
  if (!submittedAt) return VERIFICATION_WAIT_DAYS;
  const elapsedDays = Math.floor((now - submittedAt) / (24 * 60 * 60 * 1000));
  return Math.max(0, VERIFICATION_WAIT_DAYS - elapsedDays);
}

/** Buyers may only add to cart & order online if the shop chose online mode AND is verified. */
export function canSellOnline(shop: {
  sellMode?: 'listing' | 'online';
  verificationStatus?: 'unverified' | 'pending' | 'verified';
}): boolean {
  return shop.sellMode === 'online' && shop.verificationStatus === 'verified';
}
