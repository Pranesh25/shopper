// Turns what a buyer types into words to look for, and guesses which kind of shop would have it.
import { detectShopType, shopTypes, ShopType, templates } from './templates';

// Common things people ask for, in the spellings they use. The first spelling is the one shops are asked about.
// To teach the app a new word, add a line here.
const known: [ShopType, string[]][] = [
  ['kirana', ['potato', 'aloo', 'alu', 'आलू']],
  ['kirana', ['onion', 'pyaz', 'pyaaz', 'प्याज', 'प्याज़']],
  ['kirana', ['tomato', 'tamatar', 'टमाटर']],
  ['kirana', ['rice', 'chawal', 'चावल']],
  ['kirana', ['flour', 'atta', 'आटा']],
  ['kirana', ['sugar', 'cheeni', 'chini', 'चीनी']],
  ['kirana', ['salt', 'namak', 'नमक']],
  ['kirana', ['milk', 'doodh', 'दूध']],
  ['kirana', ['oil', 'tel', 'तेल']],
  ['kirana', ['dal', 'daal', 'दाल']],
  ['kirana', ['tea', 'chai', 'chai patti', 'चाय']],
  ['kirana', ['ghee', 'घी']],
  ['kirana', ['egg', 'anda', 'अंडा']],
  ['kirana', ['bread', 'ब्रेड']],
  ['kirana', ['soap', 'sabun', 'साबुन']],
  ['pharmacy', [
    'medicine', 'medicines', 'medics', 'medic', 'medical', 'pharmacy', 'chemist',
    'tablet', 'tablets', 'tab', 'capsule', 'capsules', 'syrup', 'drops', 'ointment',
    'cream', 'gel', 'injection', 'inhaler', 'bandage', 'ors', 'paracetamol', 'dolo',
    'crocin', 'aspirin', 'ibuprofen', 'azithromycin', 'amoxicillin', 'insulin',
    'metformin', 'pantoprazole', 'cetirizine', 'antacid', 'vitamin', 'zinc',
    'thermometer', 'oximeter', 'sanitizer', 'dawa', 'dawai', 'goli',
    'दवा', 'दवाई', 'गोली', 'मेडिकल', 'फार्मेसी',
  ]],
  ['hardware', ['nail', 'keel', 'कील']],
  ['hardware', ['paint', 'पेंट']],
  ['hardware', ['pipe', 'पाइप']],
  ['hardware', ['cement', 'सीमेंट']],
  ['hardware', ['bulb', 'बल्ब']],
  ['hardware', ['wire', 'तार']],
  ['hardware', ['screw', 'पेच']],
  ['hardware', ['hammer', 'हथौड़ा']],
  ['hardware', ['lock', 'ताला']],
  ['hardware', ['wrench', 'spanner', 'drill', 'switch', 'socket', 'putty', 'primer']],
  ['barber', ['haircut', 'hair cut', 'बाल कटाई']],
  ['barber', ['shave', 'shaving', 'दाढ़ी']],
  ['barber', ['hair colour', 'hair color', 'बाल रंगाई']],
  ['barber', ['massage', 'मालिश']],
];

// Pattern hints catch specific product names (e.g. "Dolo 650", "Cefixime 200mg", "eye drops").
const categoryPatterns: [ShopType, RegExp][] = [
  [
    'pharmacy',
    /\b(\d+\s?(mg|mcg|ml|iu)|tab|tabs|tablet|tablets|cap|caps|capsule|syrup|drop|drops|ointment|inhaler|injection|spray|sachet|dolo|crocin|calpol|combiflam|allegra|pan\s?d|pan\s?40|augmentin|electral|vicks|volini|betadine|digene|eno|azithral|cetrizine|paracetamol|amox|cefix|metform|insulin|bandage|gauze|antiseptic|serum)\b/i,
  ],
  [
    'hardware',
    /\b(pvc|cpvc|upvc|led|mcb|switch|socket|wrench|plier|bolt|nut|washer|hinge|sealant|silicone|thinner|varnish|trowel|sandpaper|faucet|tap)\b/i,
  ],
];

const singular = (word: string) =>
  word.replace(/(potat|tomat|mang)oes$/, '$1o').replace(/ies$/, 'y').replace(/([a-z]{2}[^s])s$/, '$1');

export type Search = {
  /** What shops are asked about. */
  word: string;
  /** Spellings to look for in shops' item names. */
  terms: string[];
  /** The kind of shop likely to have it, when we can tell. */
  type?: ShopType;
  /** The buyer typed a kind of shop ("kirana", "barber"), not a thing to buy. */
  shopKind: boolean;
};

export function readSearch(text: string): Search | null {
  const typed = text.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
  if (typed.length < 2) return null;
  const word = singular(typed);

  const bare = typed.replace(/ (shop|store|दुकान)$/, '');
  const kind = shopTypes.find((type) =>
    templates[type].keywords.includes(bare) || templates[type].keywords.includes(word),
  );
  if (kind) return { word, terms: templates[kind].keywords, type: kind, shopKind: true };

  const group = known.find(([, spellings]) => spellings.includes(typed) || spellings.includes(word));
  if (group) return { word: group[1][0], terms: group[1], type: group[0], shopKind: false };

  const byPattern = categoryPatterns.find(([, regex]) => regex.test(typed))?.[0];
  if (byPattern) {
    const words = typed.split(' ').filter((part) => part.length >= 2 && !/^\d+$/.test(part));
    return { word: typed, terms: [...new Set([typed, word, ...words])].slice(0, 10), type: byPattern, shopKind: false };
  }

  const guess = detectShopType(typed);
  return { word, terms: [...new Set([word, typed])], type: guess === 'general' ? undefined : guess, shopKind: false };
}
