# India Online Seller Compliance Reference

Reference data stored inside `src/templates/` (mirrored as typed constants in `compliance-guide.ts`) to guide category verification templates and storefront/product displays.

## 1. Universal Baseline (All Online Sellers)
- **GSTIN (Goods and Services Tax Identification Number):** Mandatory for selling on e-commerce marketplaces or shipping across state lines, regardless of annual turnover. *(Local-only intra-state sellers on their own website can sometimes operate under ₹20 lakh for services or ₹40 lakh for goods, though platforms almost always require GSTIN or an Enrolment ID for unregistered intra-state suppliers.)*
- **Business Entity / Registration:** Udyam (MSME) Registration (free, ~5 minutes online) or Shop & Establishment Act License (municipal/state authority) to open a current bank account.
- **Current Bank Account & Payment Gateway:** Tied to the business name (needed for UPI/card settlements via Razorpay, Cashfree, etc.).

## 2. Category-Specific Licenses

| Shop Category | Key Licenses & Registrations | Why / Important Notes |
| --- | --- | --- |
| Medical / Pharmacy | Drug License (Retail: Form 20 & 21) + Registered Pharmacist + GSTIN | Strictly regulated under the Drugs & Cosmetics Act. Must verify prescriptions for Schedule H/H1 drugs and cannot sell Schedule X drugs online. |
| Food, Grocery, Bakery, Sweet Shop, Restaurant | FSSAI Registration / License + GSTIN | Basic Registration under ₹12 lakh/year; State License for ₹12 lakh–₹20 crore/year. FSSAI number must be displayed on the website/app and invoice. |
| Meat, Fish & Poultry | FSSAI License + Municipal Trade License + Pollution Control NOC (if slaughtering on-site) | Strict hygiene and cold-chain requirements apply for delivery. |
| Toys & Kids' Products | GSTIN + BIS (ISI Mark) Compliance | Every toy sold in India must carry a BIS/ISI certification mark from the manufacturer (selling uncertified toys carries heavy fines). |
| Clothing, Footwear & General Retail | GSTIN + Legal Metrology (pre-packaged declarations) | No special license for clothes/shoes. Pre-packaged online listings must show MRP, country of origin, and manufacturer details. |
| Electronics & Mobile Shops | GSTIN + BIS / E-Waste compliance (for brands/importers) | Standard resellers only need GSTIN and proper tax invoices (with IMEI/serial numbers for warranty). |
| Beauty Salon / Spa / Barber | Shop & Establishment Act + Trade License + GSTIN (if turnover > ₹20 lakh) | No product license needed for services. Ensure branded cosmetics sold online have MRP/expiry labels. |
| Cosmetics & Skincare (Manufacturing/Repacking) | Cosmetics Manufacturing License (Form COS-8) + GSTIN | Reselling big brands only requires GSTIN. Homemade soaps/creams need a state drug controller license. |
| Jewellery (Gold/Silver) | GSTIN + BIS Hallmarking Registration | Mandatory HUID (Hallmark Unique Identification) on gold jewellery sold to consumers. |
| Books & Stationery | GSTIN (optional if selling only printed books) | Printed books are GST-exempt in India. GSTIN required for stationery items or selling via marketplaces. |
| Fertilizers, Seeds & Pesticides (Agri Shop) | Agri Input License (Seed / Fertilizer / Insecticide License) + GSTIN | Issued by State Agriculture Department; requires specific educational qualifications or a trained person for pesticides. |
| Alcohol / Wine Shop | State Excise License | Most Indian states prohibit general e-commerce delivery of alcohol unless explicitly permitted under a specific state excise policy. |

## 3. E-Commerce Rules (Legal Metrology)
For pre-packaged products, the online product page must legally display:
- **MRP** (inclusive of all taxes)
- **Net weight / quantity**
- **Country of Origin**
- **Best before / Expiry date** (for perishables and cosmetics)
- **Manufacturer / Importer name and address**
