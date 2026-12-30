// Reference guide for India online seller baseline, category licenses, and Legal Metrology rules.
// Kept inside src/templates/ so future verification & storefront templates can consume it directly.

export type BaselineRequirement = {
  id: 'gstin' | 'entity' | 'bank_gateway';
  title: string;
  details: string;
};

export type CategoryLicenseRule = {
  id: string;
  category: string;
  licenses: string[];
  notes: string;
};

export type LegalMetrologyField = {
  id: 'mrp' | 'net_weight' | 'country_of_origin' | 'expiry_date' | 'manufacturer';
  label: string;
  appliesTo: string;
};

export const UNIVERSAL_BASELINE: BaselineRequirement[] = [
  {
    id: 'gstin',
    title: 'GSTIN (Goods and Services Tax Identification Number)',
    details:
      'Mandatory for selling on e-commerce marketplaces or shipping across state lines, regardless of annual turnover. Local-only intra-state sellers on their own website can sometimes operate under ₹20 lakh (services) or ₹40 lakh (goods), though platforms almost always require GSTIN or an Enrolment ID for unregistered intra-state suppliers.',
  },
  {
    id: 'entity',
    title: 'Business Entity / Registration',
    details:
      'Udyam (MSME) Registration (free, takes ~5 minutes online) or Shop & Establishment Act License (issued by the municipal/state authority) to open a current bank account.',
  },
  {
    id: 'bank_gateway',
    title: 'Current Bank Account & Payment Gateway',
    details:
      'Tied to the business name (needed for UPI/card settlements via Razorpay, Cashfree, etc.).',
  },
];

export const CATEGORY_LICENSE_RULES: CategoryLicenseRule[] = [
  {
    id: 'pharmacy',
    category: 'Medical / Pharmacy',
    licenses: ['Drug License (Retail: Form 20 & 21)', 'Registered Pharmacist', 'GSTIN'],
    notes:
      'Strictly regulated under the Drugs & Cosmetics Act. Must verify prescriptions for Schedule H/H1 drugs and cannot sell Schedule X drugs online.',
  },
  {
    id: 'food_grocery',
    category: 'Food, Grocery, Bakery, Sweet Shop, Restaurant',
    licenses: ['FSSAI Registration / License', 'GSTIN'],
    notes:
      'Basic Registration under ₹12 lakh/year; State License for ₹12 lakh–₹20 crore/year. FSSAI number must be displayed on the website/app and invoice.',
  },
  {
    id: 'meat_fish',
    category: 'Meat, Fish & Poultry',
    licenses: ['FSSAI License', 'Municipal Trade License', 'Pollution Control NOC (if slaughtering on-site)'],
    notes: 'Strict hygiene and cold-chain requirements apply for delivery.',
  },
  {
    id: 'toys',
    category: "Toys & Kids' Products",
    licenses: ['GSTIN', 'BIS (ISI Mark) Compliance'],
    notes:
      'No special selling license for the shopkeeper, but every toy sold in India must carry a BIS/ISI certification mark from the manufacturer (selling uncertified toys carries heavy fines).',
  },
  {
    id: 'clothing_retail',
    category: 'Clothing, Footwear & General Retail',
    licenses: ['GSTIN', 'Legal Metrology (pre-packaged declarations)'],
    notes:
      'No special license needed for clothes or shoes. Pre-packaged online listings must show MRP, country of origin, and manufacturer details.',
  },
  {
    id: 'electronics',
    category: 'Electronics & Mobile Shops',
    licenses: ['GSTIN', 'BIS / E-Waste compliance (for brands/importers)'],
    notes: 'Standard resellers only need GSTIN and proper tax invoices (with IMEI/serial numbers for warranty).',
  },
  {
    id: 'salon_spa',
    category: 'Beauty Salon / Spa / Barber',
    licenses: ['Shop & Establishment Act', 'Trade License', 'GSTIN (if turnover > ₹20 lakh)'],
    notes:
      'No product license needed for services. If selling branded cosmetics online alongside services, ensure proper MRP/expiry labels.',
  },
  {
    id: 'cosmetics_mfg',
    category: 'Cosmetics & Skincare (Manufacturing/Repacking)',
    licenses: ['Cosmetics Manufacturing License (Form COS-8)', 'GSTIN'],
    notes:
      'Reselling established brands only requires GSTIN. Making homemade soaps/creams requires a state drug controller license.',
  },
  {
    id: 'jewellery',
    category: 'Jewellery (Gold/Silver)',
    licenses: ['GSTIN', 'BIS Hallmarking Registration'],
    notes: 'Mandatory HUID (Hallmark Unique Identification) on gold jewellery sold to consumers.',
  },
  {
    id: 'books_stationery',
    category: 'Books & Stationery',
    licenses: ['GSTIN (optional if selling only printed books)'],
    notes:
      'Printed books are GST-exempt in India. GSTIN is only required when selling stationery items (pens, notebooks, art supplies) or via marketplaces.',
  },
  {
    id: 'agri',
    category: 'Fertilizers, Seeds & Pesticides (Agri Shop)',
    licenses: ['Agri Input License (Seed / Fertilizer / Insecticide License)', 'GSTIN'],
    notes:
      'Issued by the State Agriculture Department; requires specific educational qualifications or a trained person for pesticides.',
  },
  {
    id: 'alcohol',
    category: 'Alcohol / Wine Shop',
    licenses: ['State Excise License'],
    notes:
      'Most Indian states prohibit general e-commerce delivery of alcohol unless explicitly permitted under a specific state excise policy.',
  },
];

export const LEGAL_METROLOGY_FIELDS: LegalMetrologyField[] = [
  { id: 'mrp', label: 'MRP (inclusive of all taxes)', appliesTo: 'All pre-packaged products' },
  { id: 'net_weight', label: 'Net weight / quantity', appliesTo: 'All pre-packaged products' },
  { id: 'country_of_origin', label: 'Country of Origin', appliesTo: 'All pre-packaged products' },
  { id: 'expiry_date', label: 'Best before / Expiry date', appliesTo: 'Perishables and cosmetics' },
  { id: 'manufacturer', label: 'Manufacturer / Importer name and address', appliesTo: 'All pre-packaged products' },
];
