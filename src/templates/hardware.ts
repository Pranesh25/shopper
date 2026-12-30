import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const hardwareTemplate: SellerTemplate = {
  icon: 'construct',
  label: ['Hardware', 'हार्डवेयर'],
  keywords: ['hardware', 'paint', 'pipe', 'cement', 'sanitary', 'electric', 'tools', 'हार्डवेयर', 'पेंट', 'सीमेंट'],
  sellsServices: false,
  hasStock: true,
  hasAppointments: false,
  starter: [
    { name: ['Nails (1 kg)', 'कील (1 किलो)'], price: 90 },
    { name: ['PVC pipe (10 ft)', 'PVC पाइप (10 फ़ुट)'], price: 220 },
    { name: ['LED bulb', 'LED बल्ब'], price: 100 },
  ],
  // Hardware sellers MUST provide their GSTIN number to verify (shown publicly on their store).
  verificationDocs: [
    docGst(true),
    docPan(true),
    docIdProof(true),
    docShopLicense(false),
    docBankProof,
    docAddressProof,
  ],
};
