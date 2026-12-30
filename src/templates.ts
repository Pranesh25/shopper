// Each kind of shop gets its own template. To support a new kind, add one entry here
// (and its id to ShopType).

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

type Template = {
  icon: 'cut' | 'basket' | 'construct' | 'storefront';
  label: [string, string];
  keywords: string[];
  sellsServices: boolean;
  hasStock: boolean;
  hasAppointments: boolean;
  starter: { name: [string, string]; price: number }[];
};

export const templates: Record<ShopType, Template> = {
  kirana: {
    icon: 'basket',
    label: ['Kirana / Grocery', 'किराना / किराना सामान'],
    keywords: ['kirana', 'grocery', 'general store', 'ration', 'किराना', 'राशन'],
    sellsServices: false,
    hasStock: true,
    hasAppointments: false,
    starter: [
      { name: ['Rice (1 kg)', 'चावल (1 किलो)'], price: 60 },
      { name: ['Wheat flour (1 kg)', 'आटा (1 किलो)'], price: 45 },
      { name: ['Sugar (1 kg)', 'चीनी (1 किलो)'], price: 48 },
    ],
  },
  fruits: {
    icon: 'basket',
    label: ['Fruits & Veg', 'फल और सब्ज़ी'],
    keywords: ['fruit', 'vegetable', 'veg', 'फल', 'सब्ज़ी'],
    sellsServices: false,
    hasStock: true,
    hasAppointments: false,
    starter: [
      { name: ['Apple', 'सेब'], price: 120 },
      { name: ['Mango', 'आम'], price: 100 },
      { name: ['Tomato (1 kg)', 'टमाटर (1 किलो)'], price: 40 },
    ],
  },
  dairy: {
    icon: 'basket',
    label: ['Dairy / Milk', 'डेयरी / दूध'],
    keywords: ['dairy', 'milk', 'डेयरी', 'दूध'],
    sellsServices: false,
    hasStock: true,
    hasAppointments: false,
    starter: [
      { name: ['Milk (1 L)', 'दूध (1 लीटर)'], price: 60 },
      { name: ['Curd (500 g)', 'दही (500 ग्राम)'], price: 35 },
      { name: ['Butter (100 g)', 'मक्खन (100 ग्राम)'], price: 60 },
    ],
  },
  hardware: {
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
  },
  pharmacy: {
    icon: 'storefront',
    label: ['Pharmacy', 'फार्मेसी'],
    keywords: [
      'pharmacy',
      'medical',
      'medical store',
      'medics',
      'medic',
      'medicine',
      'medicines',
      'chemist',
      'drugstore',
      'dawa',
      'dawai',
      'फार्मेसी',
      'मेडिकल',
      'दवा',
      'दवाई',
      'केमिस्ट',
    ],
    sellsServices: false,
    hasStock: true,
    hasAppointments: false,
    starter: [],
  },
  barber: {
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
  },
  spa: {
    icon: 'cut',
    label: ['Spa & Massage', 'स्पा और मसाज'],
    keywords: ['spa', 'massage', 'मसाज', 'स्पा'],
    sellsServices: true,
    hasStock: false,
    hasAppointments: true,
    starter: [
      { name: ['Full Body Massage', 'फुल बॉडी मसाज'], price: 800 },
      { name: ['Facial', 'फेशियल'], price: 500 },
      { name: ['Head massage', 'सिर की मालिश'], price: 150 },
    ],
  },
  repair: {
    icon: 'construct',
    label: ['Repair & Tech', 'मरम्मत और टेक'],
    keywords: ['repair', 'tech', 'mobile', 'computer', 'मरम्मत', 'मोबाइल'],
    sellsServices: true,
    hasStock: false,
    hasAppointments: true,
    starter: [
      { name: ['Device check', 'डिवाइस जाँच'], price: 100 },
      { name: ['Repair visit', 'मरम्मत विज़िट'], price: 300 },
    ],
  },
  coaching: {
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
  },
  'other-service': {
    icon: 'storefront',
    label: ['Other service', 'अन्य सेवा'],
    keywords: [],
    sellsServices: true,
    hasStock: false,
    hasAppointments: true,
    starter: [],
  },
  general: {
    icon: 'storefront',
    label: ['Other shop', 'अन्य दुकान'],
    keywords: [],
    sellsServices: false,
    hasStock: true,
    hasAppointments: false,
    starter: [],
  },
};

export const shopTypes = Object.keys(templates) as ShopType[];

export type ShopMode = 'inventory' | 'service' | 'hybrid';

export function getShopMode(type: ShopType): ShopMode {
  if (type === 'repair') return 'hybrid';
  return templates[type].sellsServices ? 'service' : 'inventory';
}

export function detectShopType(text: string): ShopType {
  const lower = text.toLowerCase();
  return shopTypes.find((type) => templates[type].keywords.some((word) => lower.includes(word))) ?? 'general';
}
