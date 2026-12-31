import { Contact, ContactField, ContactsSortOrder, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';
import { Platform } from 'react-native';

export type DeviceContact = {
  id: string;
  name: string;
  phone: string;
  label?: string;
  email?: string;
};

export type LoadContactsResult =
  | { status: 'granted'; contacts: DeviceContact[]; limited?: boolean }
  | { status: 'denied'; contacts: []; canAskAgain?: boolean }
  | { status: 'unavailable'; contacts: [] }
  | { status: 'cancelled'; contacts: [] }
  | { status: 'error'; contacts: [] };

type WebContactRow = {
  name?: string[];
  tel?: string[];
  email?: string[];
};

type NavigatorWithContacts = Navigator & {
  contacts?: {
    getProperties?: () => Promise<string[]>;
    select?: (properties: string[], options?: { multiple?: boolean }) => Promise<WebContactRow[]>;
  };
};

/** Normalizes an Indian/international phone string to a 10-digit number when possible. */
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** True when the browser supports the W3C Contact Picker API (Android Chrome/Edge over HTTPS). */
export function canUseWebContactPicker(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithContacts;
  return typeof nav.contacts?.select === 'function';
}

/** Checks whether contacts permission is already granted without showing a prompt. */
export async function hasContactsPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const perm = await getPermissionsAsync();
    return perm.status === 'granted';
  } catch {
    return false;
  }
}

function dedupeAndSort(list: DeviceContact[]): DeviceContact[] {
  const seen = new Set<string>();
  const out: DeviceContact[] = [];
  for (const item of list) {
    const key = `${item.name.toLowerCase()}|${item.phone}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

/** Reads contacts with phone numbers from the device address book (iOS/Android). */
export async function readDeviceContacts(): Promise<LoadContactsResult> {
  if (Platform.OS === 'web') {
    if (canUseWebContactPicker()) {
      return pickWebContacts();
    }
    return { status: 'unavailable', contacts: [] };
  }
  try {
    let perm = await getPermissionsAsync();
    if (perm.status !== 'granted') {
      perm = await requestPermissionsAsync();
    }
    if (perm.status !== 'granted') {
      return { status: 'denied', contacts: [], canAskAgain: perm.canAskAgain ?? false };
    }
    const rows = await Contact.getAllDetails(
      [
        ContactField.FULL_NAME,
        ContactField.GIVEN_NAME,
        ContactField.FAMILY_NAME,
        ContactField.PHONES,
        ContactField.EMAILS,
      ],
      { sortOrder: ContactsSortOrder.GivenName },
    );

    const list: DeviceContact[] = [];
    for (const row of rows) {
      const fullName =
        row.fullName?.trim() ||
        [row.givenName, row.familyName].filter(Boolean).join(' ').trim();
      const email = row.emails?.[0]?.address?.trim() || undefined;
      for (const entry of row.phones ?? []) {
        const phone = normalizePhone(entry.number ?? '');
        if (!phone) continue;
        list.push({
          id: `${row.id}-${entry.id}`,
          name: fullName || phone,
          phone,
          label: entry.label || undefined,
          email,
        });
      }
    }
    return {
      status: 'granted',
      contacts: dedupeAndSort(list),
      limited: perm.accessPrivileges === 'limited',
    };
  } catch (error) {
    console.warn('Could not read contacts', error);
    return { status: 'error', contacts: [] };
  }
}

/** Opens the iOS 18+ limited-access picker so the user can share more contacts, then reloads. */
export async function expandLimitedContacts(): Promise<LoadContactsResult> {
  if (Platform.OS !== 'ios') return readDeviceContacts();
  try {
    await Contact.presentAccessPicker();
    return readDeviceContacts();
  } catch (error) {
    console.warn('Could not expand contacts access', error);
    return readDeviceContacts();
  }
}

/** Opens the native OS single-contact picker (works without full address book read access). */
export async function pickSingleDeviceContact(): Promise<DeviceContact | null> {
  if (Platform.OS === 'web') return null;
  try {
    const picked = await Contact.presentPicker();
    if (!picked) return null;
    const details = await picked.getDetails([
      ContactField.FULL_NAME,
      ContactField.GIVEN_NAME,
      ContactField.FAMILY_NAME,
      ContactField.PHONES,
      ContactField.EMAILS,
    ]);
    const fullName =
      details.fullName?.trim() ||
      [details.givenName, details.familyName].filter(Boolean).join(' ').trim();
    const rawPhone = details.phones?.[0]?.number ?? '';
    const phone = normalizePhone(rawPhone);
    if (!phone) return null;
    const email = details.emails?.[0]?.address?.trim() || undefined;
    return {
      id: picked.id,
      name: fullName || phone,
      phone,
      label: details.phones?.[0]?.label || undefined,
      email,
    };
  } catch (error) {
    console.warn('Could not pick contact', error);
    return null;
  }
}

/** Opens the browser Contact Picker API on supported mobile browsers (HTTPS required). */
export async function pickWebContacts(): Promise<LoadContactsResult> {
  if (!canUseWebContactPicker()) {
    return { status: 'unavailable', contacts: [] };
  }
  const nav = navigator as NavigatorWithContacts;
  try {
    const supported = nav.contacts?.getProperties ? await nav.contacts.getProperties() : ['name', 'tel', 'email'];
    const wanted = ['name', 'tel', 'email'].filter((p) => supported.includes(p));
    if (!wanted.includes('tel')) {
      return { status: 'unavailable', contacts: [] };
    }
    const rows = (await nav.contacts!.select!(wanted, { multiple: true })) ?? [];
    if (rows.length === 0) {
      return { status: 'cancelled', contacts: [] };
    }
    const list: DeviceContact[] = [];
    rows.forEach((row, idx) => {
      const fullName = row.name?.[0]?.trim() || '';
      const email = row.email?.[0]?.trim() || undefined;
      (row.tel ?? []).forEach((raw, pIdx) => {
        const phone = normalizePhone(raw);
        if (!phone) return;
        list.push({
          id: `web-${idx}-${pIdx}-${phone}`,
          name: fullName || phone,
          phone,
          email,
        });
      });
    });
    return { status: 'granted', contacts: dedupeAndSort(list) };
  } catch (error) {
    console.warn('Web contact picker dismissed or failed', error);
    return { status: 'cancelled', contacts: [] };
  }
}

function parseVCard(text: string): DeviceContact[] {
  // Unfold RFC 6350 folded lines (CRLF/LF followed by space or tab)
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const list: DeviceContact[] = [];
  cards.forEach((card, cIdx) => {
    const lines = card.split(/\r?\n/);
    let fn = '';
    let n = '';
    let email: string | undefined;
    const phones: { phone: string; label?: string }[] = [];
    for (const rawLine of lines) {
      const colon = rawLine.indexOf(':');
      if (colon < 0) continue;
      const keyPart = rawLine.slice(0, colon);
      const val = rawLine.slice(colon + 1).trim();
      if (!val) continue;
      const key = keyPart.split(';')[0].toUpperCase();
      if (key === 'FN' && !fn) fn = val;
      else if (key === 'N' && !n) {
        const parts = val.split(';').map((p) => p.trim()).filter(Boolean);
        n = parts.length >= 2 ? `${parts[1]} ${parts[0]}`.trim() : parts.join(' ').trim();
      } else if (key === 'EMAIL' && !email) {
        email = val;
      } else if (key === 'TEL') {
        const phone = normalizePhone(val);
        if (!phone) continue;
        const typeMatch = /TYPE=([^;:]+)/i.exec(keyPart);
        phones.push({ phone, label: typeMatch?.[1]?.toLowerCase() });
      }
    }
    const name = fn || n;
    phones.forEach((entry, pIdx) => {
      list.push({
        id: `vcf-${cIdx}-${pIdx}-${entry.phone}`,
        name: name || entry.phone,
        phone: entry.phone,
        label: entry.label,
        email,
      });
    });
  });
  return dedupeAndSort(list);
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function parseCsvContacts(text: string): DeviceContact[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (preds: ((h: string) => boolean)[]) =>
    headers.findIndex((h) => preds.some((fn) => fn(h)));
  const nameIdx = findCol([(h) => h === 'name', (h) => h.includes('full name'), (h) => h.includes('display name')]);
  const firstIdx = findCol([(h) => h.includes('first name'), (h) => h.includes('given name')]);
  const lastIdx = findCol([(h) => h.includes('last name'), (h) => h.includes('family name')]);
  const emailIdx = findCol([(h) => h.includes('e-mail') && h.includes('value'), (h) => h.includes('email')]);
  const phoneIdxs = headers
    .map((h, i) => ({ h, i }))
    .filter(({ h }) => (h.includes('phone') || h.includes('mobile') || h === 'tel' || h.includes('number')) && !h.includes('type') && !h.includes('label'))
    .map(({ i }) => i);
  if (phoneIdxs.length === 0) return [];

  const list: DeviceContact[] = [];
  lines.slice(1).forEach((line, rIdx) => {
    const cols = splitCsvLine(line);
    const fullName =
      (nameIdx >= 0 ? cols[nameIdx] : '') ||
      [firstIdx >= 0 ? cols[firstIdx] : '', lastIdx >= 0 ? cols[lastIdx] : ''].filter(Boolean).join(' ').trim();
    const email = (emailIdx >= 0 ? cols[emailIdx] : '')?.trim() || undefined;
    phoneIdxs.forEach((pCol, pIdx) => {
      const raw = cols[pCol] ?? '';
      // Google Contacts CSV can separate multiple numbers with " ::: "
      raw.split(/\s*:::\s*/).forEach((part, subIdx) => {
        const phone = normalizePhone(part);
        if (!phone) return;
        list.push({
          id: `csv-${rIdx}-${pIdx}-${subIdx}-${phone}`,
          name: fullName || phone,
          phone,
          email,
        });
      });
    });
  });
  return dedupeAndSort(list);
}

/** On web, lets the user import a saved contacts export (.vcf / .vcard / .csv). */
export function pickAndParseContactsFile(): Promise<LoadContactsResult> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return Promise.resolve({ status: 'unavailable', contacts: [] });
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vcf,.vcard,.csv,text/vcard,text/x-vcard,text/csv';
    let settled = false;
    const finish = (res: LoadContactsResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(res);
    };
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return finish({ status: 'cancelled', contacts: [] });
      try {
        const text = await file.text();
        const isVCard = /\.(vcf|vcard)$/i.test(file.name) || /BEGIN:VCARD/i.test(text);
        const contacts = isVCard ? parseVCard(text) : parseCsvContacts(text);
        finish({ status: 'granted', contacts });
      } catch (error) {
        console.warn('Could not parse contacts file', error);
        finish({ status: 'error', contacts: [] });
      }
    };
    input.oncancel = () => finish({ status: 'cancelled', contacts: [] });
    input.style.display = 'none';
    document.body.appendChild(input);
    input.click();
  });
}
