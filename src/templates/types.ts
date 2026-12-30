export type ShopType =
  | 'kirana'
  | 'fruits'
  | 'dairy'
  | 'hardware'
  | 'pharmacy'
  | 'barber'
  | 'spa'
  | 'repair'
  | 'coaching'
  | 'other-service'
  | 'general';

export type SetupMode = 'product' | 'service';
export type ShopMode = 'inventory' | 'service' | 'hybrid';

export type DocKey =
  | 'pan'
  | 'idProof'
  | 'gst'
  | 'bankProof'
  | 'addressProof'
  | 'fssai'
  | 'drugLicense'
  | 'pharmacistReg'
  | 'registration'
  | 'shopLicense';

export type DocRequirement = {
  key: DocKey;
  label: string;
  hi: string;
  hint: string;
  required: boolean;
  /** Placeholder shown when this credential also accepts a license/ID number. */
  numberPlaceholder?: string;
  /** Whether to display this number publicly on the seller's storefront (e.g. Drug License, GSTIN, FSSAI). */
  showOnStore?: boolean;
  /** Short [English, Hindi] label used on the public storefront badge. */
  storeLabel?: [string, string];
};

export type StoreDetailValues = {
  gstNumber?: string;
  panNumber?: string;
  fssaiNumber?: string;
  drugLicenseNumber?: string;
  pharmacistRegNumber?: string;
  registrationNumber?: string;
  shopLicenseNumber?: string;
};

export type StoreDetailItem = {
  key: DocKey;
  label: string;
  value: string;
};

export type SellerTemplate = {
  icon: 'cut' | 'basket' | 'construct' | 'storefront';
  label: [string, string];
  keywords: string[];
  sellsServices: boolean;
  hasStock: boolean;
  hasAppointments: boolean;
  starter: { name: [string, string]; price: number }[];
  /** Verification & credential fields tailored to this seller category. */
  verificationDocs: DocRequirement[];
};
