import { docAddressProof, docBankProof, docGst, docIdProof, docPan, docShopLicense } from './shared';
import type { SellerTemplate } from './types';

export const barberTemplate: SellerTemplate = {
  icon: 'cut',
  label: ['Barber / Salon', 'नाई / सैलून'],
  keywords: ['barber', 'salon', 'saloon', 'hair cut', 'haircut', 'parlour', 'parlor', 'beauty', 'नाई', 'सैलून', 'पार्लर'],
  sellsServices: true,
  hasStock: false,
  hasAppointments: true,
  starter: [
    { name: ['Haircut', 'बाल कटाई'], price: 100 },
    { name: ['Shave', 'दाढ़ी'], price: 60 },
    { name: ['Hair colour', 'बाल रंगाई'], price: 300 },
    { name: ['Head massage', 'सिर की मालिश'], price: 150 },
  ],
  verificationDocs: [
    docIdProof(true),
    docShopLicense(false),
    docPan(false),
    docGst(false),
    docBankProof,
    docAddressProof,
  ],
};
