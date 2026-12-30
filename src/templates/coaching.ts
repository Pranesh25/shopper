import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docRegistration, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const coachingTemplate: SellerTemplate = {
  icon: 'storefront',
  label: ['Coaching / Clinic', 'कोचिंग / क्लिनिक'],
  keywords: ['coaching', 'tuition', 'clinic', 'doctor', 'कोचिंग', 'क्लिनिक', 'डॉक्टर'],
  sellsServices: true,
  hasStock: false,
  hasAppointments: true,
  starter: [
    { name: ['Consultation', 'सलाह'], price: 300 },
    { name: ['Coaching session', 'कोचिंग सेशन'], price: 500 },
  ],
  verificationDocs: [
    docRegistration(
      'Registration / Qualification No.',
      'पंजीकरण / योग्यता नंबर',
      'Medical council reg. (for clinics) or institute/teaching registration',
      false,
    ),
    docIdProof(true),
    docPan(true),
    docGst(false),
    docShopLicense(false),
    docBankProof,
    docAddressProof,
  ],
};
