import { Linking, Platform, Share } from 'react-native';

export const DEFAULT_BRAND_COLOR = '#0f766e';
export const POSTRAMA_URL = 'https://postrama.com';

export const brandPalettes = [
  { name: 'Teal', hex: '#0f766e' },
  { name: 'Royal', hex: '#2563eb' },
  { name: 'Terracotta', hex: '#c2410c' },
  { name: 'Forest', hex: '#15803d' },
  { name: 'Plum', hex: '#7e22ce' },
  { name: 'Rose', hex: '#be185d' },
  { name: 'Amber', hex: '#b45309' },
  { name: 'Slate', hex: '#1e293b' },
] as const;

export const isValidHex = (value: string) => /^#[0-9A-Fa-f]{6}$/.test(value.trim());

export const safeColor = (value?: string) => (value && isValidHex(value) ? value.trim() : DEFAULT_BRAND_COLOR);

/** Soft RGBA surface tint derived from a #RRGGBB brand color. */
export function softTint(hex: string, alpha = 0.12) {
  const clean = safeColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Normalizes any shop name or typed handle into a URL-safe unique handle. */
export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export const isValidSlug = (slug: string) => /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug);

export function discountPercent(price: number, mrp?: number | null) {
  if (!mrp || mrp <= price || mrp <= 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

/** Opens Postrama — the social/community app for shopper stories, blogs & chat. */
export function openPostrama() {
  Linking.openURL(POSTRAMA_URL).catch((error) => console.warn('Could not open Postrama', error));
}

/** Shares a shop handle and invites people to share their experience on Postrama. */
export async function shareStorefront(shopName: string, slug: string): Promise<'shared' | 'copied' | 'cancelled'> {
  const message = `Find ${shopName} (@${slug}) on Shopper! Share your experience & join the community on Postrama: ${POSTRAMA_URL}`;
  if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
    if (navigator.share) {
      try {
        await navigator.share({ title: shopName, text: message, url: POSTRAMA_URL });
        return 'shared';
      } catch {
        // Fall through to clipboard when user cancels or browser rejects.
      }
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(message);
      return 'copied';
    }
    return 'cancelled';
  }
  const result = await Share.share({ message, title: shopName });
  return result.action === Share.sharedAction ? 'shared' : 'cancelled';
}
