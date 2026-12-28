import { Contact, ContactField, requestPermissionsAsync } from 'expo-contacts';
import { Platform } from 'react-native';

export type DeviceContact = {
  id: string;
  name: string;
  phone: string;
  label?: string;
  email?: string;
};

export type LoadContactsResult =
  | { status: 'granted'; contacts: DeviceContact[] }
  | { status: 'denied'; contacts: [] }
  | { status: 'unavailable'; contacts: [] }
  | { status: 'error'; contacts: [] };

/** Normalizes an Indian/international phone string to a 10-digit number when possible. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** Reads contacts with phone numbers from the device address book (iOS/Android). */
export async function readDeviceContacts(): Promise<LoadContactsResult> {
  if (Platform.OS === 'web') {
    return { status: 'unavailable', contacts: [] };
  }
  try {
    const perm = await requestPermissionsAsync();
    if (perm.status !== 'granted') {
      return { status: 'denied', contacts: [] };
    }
    const rows = await Contact.getAllDetails(
      [
        ContactField.FULL_NAME,
        ContactField.GIVEN_NAME,
        ContactField.FAMILY_NAME,
        ContactField.PHONES,
        ContactField.EMAILS,
      ],
      { limit: 500 },
    );

    const seen = new Set<string>();
    const list: DeviceContact[] = [];
    for (const row of rows) {
      const fullName =
        row.fullName?.trim() ||
        [row.givenName, row.familyName].filter(Boolean).join(' ').trim();
      const email = row.emails?.[0]?.address?.trim() || undefined;
      for (const entry of row.phones ?? []) {
        const phone = normalizePhone(entry.number ?? '');
        if (!phone) continue;
        const name = fullName || phone;
        const key = `${name.toLowerCase()}|${phone}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          id: `${row.id}-${entry.id}`,
          name,
          phone,
          label: entry.label || undefined,
          email,
        });
      }
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    return { status: 'granted', contacts: list };
  } catch (error) {
    console.warn('Could not read contacts', error);
    return { status: 'error', contacts: [] };
  }
}

/** Explicitly labeled preview contacts shown only on Web when the user clicks Preview. */
export const WEB_PREVIEW_CONTACTS: DeviceContact[] = [
  { id: 'prev-1', name: 'Amit Verma', phone: '9876543210', label: 'mobile', email: 'amit.verma@example.com' },
  { id: 'prev-2', name: 'Priya Sharma', phone: '9812345678', label: 'mobile' },
  { id: 'prev-3', name: 'Suresh Yadav', phone: '9900112233', label: 'work' },
  { id: 'prev-4', name: 'Neha Singh', phone: '9123456780', label: 'mobile', email: 'neha.s@example.com' },
  { id: 'prev-5', name: 'Sanjay Gupta', phone: '9765432109', label: 'home' },
];
