import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { discountPercent } from '../../brand';
import { money } from '../../logic';
import { prefixScore, rankSuggestions, SearchSuggestions } from '../../search';
import { Item, useShop } from '../../store';
import { templates } from '../../templates';
import { Button, colors, Muted, Screen, styles } from '../../ui';

type Filter = 'all' | 'featured' | 'sale' | 'low' | 'out';

export default function Items() {
  const { t, data, hasShop, update } = useShop();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const hasStock = hasShop ? templates[data.shop.type].hasStock : false;
  const items = hasShop ? data.items : [];
  const q = query.trim().toLowerCase();
  const filtered = items
    .map((item) => {
      if (filter === 'featured' && !item.featured) return { item, score: -1 };
      if (filter === 'sale' && discountPercent(item.price, item.mrp) <= 0) return { item, score: -1 };
      if (filter === 'low' && !(hasStock && item.stock !== undefined && item.stock > 0 && item.stock <= 5)) return { item, score: -1 };
      if (filter === 'out' && !(hasStock && item.stock !== undefined && item.stock <= 0)) return { item, score: -1 };
      if (!q) return { item, score: 0 };
      const best = Math.min(
        ...[item.name, item.brand ?? '', item.category ?? '']
          .map((field) => prefixScore(field, q))
          .filter((s) => s >= 0),
      );
      return { item, score: Number.isFinite(best) ? best : -1 };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => a.score - b.score || a.item.name.localeCompare(b.item.name))
    .map((entry) => entry.item);

  const suggestions = rankSuggestions(
    items.map((item) => ({
      id: item.id,
      label: item.name,
      subtitle: [item.brand, money(item.price)].filter(Boolean).join(' · '),
      icon: 'pricetag-outline' as const,
      onSelect: () => {
        setQuery(item.name);
        router.push(`/item-form?id=${item.id}`);
      },
    })),
    query,
  );

  if (!hasShop) return null;

  const toggleFeatured = (item: Item) =>
    update((d) => ({
      ...d,
      items: d.items.map((i) => (i.id === item.id ? { ...i, featured: !i.featured } : i)),
    }));

  const bumpStock = (item: Item, delta: number) =>
    update((d) => ({
      ...d,
      items: d.items.map((i) =>
        i.id === item.id ? { ...i, stock: Math.max(0, (i.stock ?? 0) + delta) } : i,
      ),
    }));

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t('filterAll') },
    { value: 'featured', label: t('filterFeatured') },
    { value: 'sale', label: t('filterSale') },
    ...(hasStock
      ? [
          { value: 'low' as const, label: t('filterLow') },
          { value: 'out' as const, label: t('filterOut') },
        ]
      : []),
  ];

  return (
    <Screen>
      <Button label={t('addItem')} onPress={() => router.push('/item-form')} />

      {items.length > 0 && (
        <>
          <View style={own.searchBar}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              accessibilityLabel={t('searchItems')}
              placeholder={t('searchItems')}
              placeholderTextColor="#9aa19e"
              style={own.input}
              value={query}
              onChangeText={setQuery}
            />
            {!!query && (
              <Pressable accessibilityRole="button" onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            )}
          </View>
          <SearchSuggestions items={suggestions} query={query} />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.filterRow}>
            {filters.map((f) => {
              const active = filter === f.value;
              return (
                <Pressable
                  key={f.value}
                  accessibilityRole="button"
                  onPress={() => setFilter(f.value)}
                  style={[own.filterChip, active && own.filterChipOn]}
                >
                  <Text style={[own.filterText, active && own.filterTextOn]}>{f.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Muted>{t('tapStarTip')}</Muted>
        </>
      )}

      {filtered.length === 0 && <Muted>{t('noItems')}</Muted>}
      {filtered.map((item) => {
        const off = discountPercent(item.price, item.mrp);
        const out = hasStock && item.stock !== undefined && item.stock <= 0;
        const low = hasStock && item.stock !== undefined && item.stock > 0 && item.stock <= 5;
        const meta = [item.brand, item.category].filter(Boolean).join(' · ');
        return (
          <View key={item.id} style={own.itemCard}>
            <View style={own.itemTop}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/item-form?id=${item.id}`)}
                style={[own.itemMain, styles.flex]}
              >
                {item.imageUrl ? (
                  <Image source={{ uri: item.imageUrl }} style={own.thumb} resizeMode="cover" />
                ) : (
                  <View style={[own.thumb, own.thumbPlaceholder]}>
                    <Ionicons name="pricetag-outline" size={20} color={colors.muted} />
                  </View>
                )}
                <View style={styles.flex}>
                  <Text style={styles.title} numberOfLines={1}>{item.name}</Text>
                  {!!meta && <Muted>{meta}</Muted>}
                  <View style={own.priceRow}>
                    <Text style={own.price}>{money(item.price)}</Text>
                    {off > 0 && !!item.mrp && <Text style={own.mrp}>{money(item.mrp)}</Text>}
                    {off > 0 && <Text style={own.offPill}>{t('offBadge', { n: off })}</Text>}
                    {out && <Text style={own.outPill}>{t('outOfStock')}</Text>}
                    {low && <Text style={own.lowPill}>{t('left', { n: item.stock ?? 0 })}</Text>}
                  </View>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('featured')}
                hitSlop={8}
                onPress={() => toggleFeatured(item)}
                style={own.starBtn}
              >
                <Ionicons
                  name={item.featured ? 'star' : 'star-outline'}
                  size={22}
                  color={item.featured ? '#d97706' : '#9ca3af'}
                />
              </Pressable>
            </View>

            {hasStock && item.stock !== undefined && (
              <View style={own.stockBar}>
                <Text style={own.stockLabel}>{t('left', { n: item.stock })}</Text>
                <View style={own.stepper}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => bumpStock(item, -1)}
                    style={({ pressed }) => [own.stepBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="remove" size={16} color="#111827" />
                  </Pressable>
                  <Text style={own.stepVal}>{item.stock}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => bumpStock(item, 1)}
                    style={({ pressed }) => [own.stepBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="add" size={16} color="#111827" />
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        );
      })}
    </Screen>
  );
}

const own = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
  },
  input: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  filterChipOn: { backgroundColor: '#111827', borderColor: '#111827' },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.text },
  filterTextOn: { color: '#fff' },
  itemCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.bg },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  price: { fontSize: 15, fontWeight: '800', color: colors.text },
  mrp: { fontSize: 12, color: colors.muted, textDecorationLine: 'line-through' },
  offPill: {
    fontSize: 10,
    fontWeight: '800',
    color: '#2563eb',
    backgroundColor: '#eff6ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  outPill: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.danger,
    backgroundColor: '#fef2f2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  lowPill: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b45309',
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  starBtn: { padding: 4 },
  stockBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 8,
  },
  stockLabel: { fontSize: 13, fontWeight: '600', color: colors.muted },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  stepBtn: { paddingHorizontal: 12, paddingVertical: 6 },
  stepVal: { minWidth: 26, textAlign: 'center', fontSize: 14, fontWeight: '800', color: colors.text },
});
