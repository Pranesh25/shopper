import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, styles } from './ui';

export type Suggestion = {
  id: string;
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  value?: string;
  onSelect: () => void;
};

/**
 * Prefix-first match score:
 * 0 = starts with query (e.g. "s" -> "Sharma", "Sunita", "Sugar")
 * 1 = a word starts with query (e.g. "s" -> "Baby Spinach")
 * -1 = no prefix match
 */
export function prefixScore(text: string, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return -1;
  const hay = text.trim().toLowerCase();
  if (hay.startsWith(q)) return 0;
  const words = hay.split(/[\s\-_/.,()]+/);
  if (words.some((w) => w.startsWith(q))) return 1;
  return -1;
}

/** Returns ranked, deduplicated suggestions prioritized by startsWith -> word-start. */
export function rankSuggestions(items: Suggestion[], rawQuery: string, limit = 6): Suggestion[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const scored: { item: Suggestion; score: number }[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const score = prefixScore(item.label, q);
    if (score < 0) continue;
    const key = `${item.icon}:${item.label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    scored.push({ item, score });
  }

  return scored
    .sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label))
    .slice(0, limit)
    .map((entry) => entry.item);
}

/** Clean live autocomplete dropdown highlighting the matching prefix in bold. */
export function SearchSuggestions({ items, query }: { items: Suggestion[]; query: string }) {
  const q = query.trim();
  if (!q || items.length === 0) return null;

  return (
    <View style={own.box}>
      {items.map((item, idx) => {
        const lowerLabel = item.label.toLowerCase();
        const lowerQ = q.toLowerCase();
        const matchAt = lowerLabel.indexOf(lowerQ);
        const before = matchAt >= 0 ? item.label.slice(0, matchAt) : item.label;
        const match = matchAt >= 0 ? item.label.slice(matchAt, matchAt + q.length) : '';
        const after = matchAt >= 0 ? item.label.slice(matchAt + q.length) : '';

        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={item.onSelect}
            style={({ pressed }) => [
              own.row,
              idx < items.length - 1 && own.rowBorder,
              pressed && styles.pressed,
            ]}
          >
            <View style={own.iconWrap}>
              <Ionicons name={item.icon} size={15} color="#111827" />
            </View>
            <View style={styles.flex}>
              <Text style={own.label} numberOfLines={1}>
                {before}
                {!!match && <Text style={own.bold}>{match}</Text>}
                {after}
              </Text>
              {!!item.subtitle && (
                <Text style={own.sub} numberOfLines={1}>{item.subtitle}</Text>
              )}
            </View>
            <Ionicons name="arrow-forward" size={14} color={colors.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const own = StyleSheet.create({
  box: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowBorder: { borderBottomWidth: 1, borderColor: '#f1f5f9' },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 14, color: '#4b5563', fontWeight: '500' },
  bold: { color: '#111827', fontWeight: '900' },
  sub: { fontSize: 11, color: colors.muted, fontWeight: '600' },
});
