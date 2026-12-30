import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PublicItem, ViewedShop } from './backend';
import {
  discountPercent,
  openPostrama,
  safeColor,
  shareStorefront,
  slugify,
  softTint,
} from './brand';
import { AddButton, CartBar } from './cart';
import { canSellOnline } from './compliance';
import { callShop, money, openDirections, openWhatsApp } from './logic';
import { useStore } from './store';
import { getStoreDetails, templates } from './templates';
import { colors, Heading, Muted, styles } from './ui';

/** Instagram/Shopify-style public storefront view shared by /s/[slug] and /view-shop/[id]. */
export function StorefrontView({ shop }: { shop: ViewedShop }) {
  const { t, lang, cart } = useStore();
  const { bottom } = useSafeAreaInsets();
  const [selectedCategory, setSelectedCategory] = useState<string>('__all__');
  const [shareNote, setShareNote] = useState('');

  const accent = safeColor(shop.brandColor);
  const tint = softTint(accent, 0.12);
  const slug = shop.slug || slugify(shop.name);
  const sellsServices = shop.mode === 'service' || shop.mode === 'hybrid';
  const onlineAllowed = shop.sellMode === undefined ? true : canSellOnline(shop);
  const duration = shop.type === 'spa' ? '45 min' : shop.type === 'barber' ? '30 min' : '30–60 min';

  const featuredItems = useMemo(() => shop.items.filter((i) => i.featured), [shop.items]);
  const storeDetails = useMemo(
    () =>
      getStoreDetails(
        shop.type,
        {
          gstNumber: shop.gstNumber,
          fssaiNumber: shop.fssaiNumber,
          drugLicenseNumber: shop.drugLicenseNumber,
          pharmacistRegNumber: shop.pharmacistRegNumber,
          registrationNumber: shop.registrationNumber,
          shopLicenseNumber: shop.shopLicenseNumber,
        },
        lang,
      ),
    [shop.type, shop.gstNumber, shop.fssaiNumber, shop.drugLicenseNumber, shop.pharmacistRegNumber, shop.registrationNumber, shop.shopLicenseNumber, lang],
  );
  const categories = useMemo(() => {
    const unique = new Set<string>();
    for (const item of shop.items) {
      if (item.category?.trim()) unique.add(item.category.trim());
    }
    return [...unique];
  }, [shop.items]);

  const visibleItems = useMemo(() => {
    if (selectedCategory === '__all__') return shop.items;
    return shop.items.filter((item) => item.category?.trim() === selectedCategory);
  }, [shop.items, selectedCategory]);

  const onShare = async () => {
    const res = await shareStorefront(shop.name, slug);
    if (res === 'copied') {
      setShareNote(t('linkCopied'));
      setTimeout(() => setShareNote(''), 2200);
    }
  };

  const renderActionChip = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    filled = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        own.actionChip,
        filled ? { backgroundColor: accent, borderColor: accent } : { backgroundColor: tint, borderColor: softTint(accent, 0.25) },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={16} color={filled ? '#fff' : accent} />
      <Text style={[own.actionText, { color: filled ? '#fff' : accent }]}>{label}</Text>
    </Pressable>
  );

  const renderItemAction = (item: PublicItem) =>
    sellsServices ? (
      <Pressable
        accessibilityRole="button"
        disabled={!shop.phone}
        onPress={() =>
          shop.phone
            ? openWhatsApp(shop.phone, `${t('bookOrEnquire')}: ${item.name} at ${shop.name}`)
            : undefined
        }
        style={({ pressed }) => [own.bookBtn, { borderColor: accent, backgroundColor: tint }, pressed && styles.pressed]}
      >
        <Text style={[own.bookBtnText, { color: accent }]}>{t('bookOrEnquire')}</Text>
      </Pressable>
    ) : !onlineAllowed ? (
      <View style={own.visitOnlyPill}>
        <Ionicons name="storefront-outline" size={13} color="#b45309" />
        <Text style={own.visitOnlyText}>{t('visitShopOnlyBadge')}</Text>
      </View>
    ) : (
      <AddButton
        item={{
          shopId: shop.id,
          shopName: shop.name,
          shopSlug: slug,
          name: item.name,
          price: item.price,
          imageUrl: item.imageUrl,
        }}
      />
    );

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[own.scroll, { paddingBottom: (cart.length ? 110 : 40) + bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={own.container}>
          {/* Cover Banner */}
          <View style={[own.banner, { backgroundColor: accent }]}>
            {!!shop.bannerUrl && (
              <Image source={{ uri: shop.bannerUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            )}
            <LinearGradient
              colors={['rgba(0,0,0,0.08)', 'rgba(0,0,0,0.45)']}
              style={own.bannerOverlay}
            >
              <View style={[own.statusPill, { backgroundColor: shop.isOpen ? 'rgba(21,128,61,0.92)' : 'rgba(180,35,24,0.92)' }]}>
                <View style={own.statusDot} />
                <Text style={own.statusText}>{t(shop.isOpen ? 'openNow' : 'closedNow')}</Text>
              </View>
            </LinearGradient>
          </View>

          {/* Branded Profile Header */}
          <View style={own.profileCard}>
            <View style={own.profileTop}>
              <View style={[own.avatar, { borderColor: accent }]}>
                {shop.logoUrl ? (
                  <Image source={{ uri: shop.logoUrl }} style={own.avatarImg} resizeMode="cover" />
                ) : (
                  <Ionicons name={templates[shop.type].icon} size={32} color={accent} />
                )}
              </View>
              <View style={own.titleBlock}>
                <Text style={own.shopName}>{shop.name}</Text>
                <Text style={[own.handle, { color: accent }]}>{`@${slug}`}</Text>
              </View>
            </View>

            <Muted>
              {[templates[shop.type].label[lang === 'hi' ? 1 : 0], shop.openHours].filter(Boolean).join(' · ')}
            </Muted>
            {!!shop.bio && <Text style={own.bio}>{shop.bio}</Text>}
            {!!shop.address && (
              <View style={own.metaLine}>
                <Ionicons name="location-outline" size={15} color={colors.muted} />
                <Text style={styles.muted}>{shop.address}</Text>
              </View>
            )}

            {/* Fulfillment & Verification Badges */}
            <View style={own.badges}>
              {onlineAllowed ? (
                <View style={[own.badge, { backgroundColor: '#dcfce7' }]}>
                  <Ionicons name="shield-checkmark" size={13} color="#0c831f" />
                  <Text style={[own.badgeText, { color: '#0c831f' }]}>{t('verifiedOnlineBadge')}</Text>
                </View>
              ) : (
                <View style={[own.badge, { backgroundColor: '#fef3c7' }]}>
                  <Ionicons name="storefront-outline" size={13} color="#b45309" />
                  <Text style={[own.badgeText, { color: '#b45309' }]}>{t('visitShopOnlyBadge')}</Text>
                </View>
              )}
              {onlineAllowed && shop.offersPickup && (
                <View style={[own.badge, { backgroundColor: tint }]}>
                  <Ionicons name="bag-handle-outline" size={13} color={accent} />
                  <Text style={[own.badgeText, { color: accent }]}>{t('pickup')}</Text>
                </View>
              )}
              {shop.offersDelivery && (
                <View style={[own.badge, { backgroundColor: '#ecfdf3' }]}>
                  <Ionicons name="bicycle-outline" size={14} color={colors.good} />
                  <Text style={[own.badgeText, { color: colors.good }]}>
                    {shop.deliveryEta
                      ? t('deliveryBadge', { eta: shop.deliveryEta })
                      : shop.deliveryFee > 0
                        ? `${t('delivery')} · ${money(shop.deliveryFee)}`
                        : t('freeDelivery')}
                  </Text>
                </View>
              )}
            </View>

            {!onlineAllowed && (
              <View style={own.visitBanner}>
                <Ionicons name="information-circle-outline" size={17} color="#b45309" />
                <Text style={own.visitBannerText}>{t('visitShopBanner')}</Text>
              </View>
            )}

            {storeDetails.length > 0 && (
              <View style={own.credentialsBox}>
                {storeDetails.map((detail) => (
                  <View key={detail.key} style={own.credentialRow}>
                    <Ionicons name="document-text-outline" size={14} color={accent} />
                    <Text style={own.credentialLabel}>{`${detail.label}:`}</Text>
                    <Text style={own.credentialValue} selectable>{detail.value}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Quick Action Strip */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.actionRow}>
              {renderActionChip('share-social-outline', t('shareStorefront'), onShare, true)}
              {!!shop.phone && renderActionChip('call-outline', t('call'), () => callShop(shop.phone))}
              {!!shop.phone &&
                renderActionChip('logo-whatsapp', t('remind'), () =>
                  openWhatsApp(shop.phone, t('msgAskShop', { shop: shop.name })),
                )}
              {shop.lat !== null &&
                shop.lng !== null &&
                renderActionChip('navigate-outline', t('directions'), () => openDirections(shop.lat!, shop.lng!))}
              {renderActionChip('chatbubbles-outline', 'Postrama', openPostrama)}
            </ScrollView>
            {!!shareNote && <Text style={[own.shareToast, { color: accent }]}>{shareNote}</Text>}
          </View>

          {/* Featured Carousel */}
          {featuredItems.length > 0 && (
            <View style={own.section}>
              <Heading>{t('featuredHeading')}</Heading>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.featuredRow}>
                {featuredItems.map((item) => {
                  const off = discountPercent(item.price, item.mrp);
                  return (
                    <View key={`feat-${item.id}`} style={own.featuredCard}>
                      <View style={[own.featuredImageWrap, { backgroundColor: tint }]}>
                        {item.imageUrl ? (
                          <Image source={{ uri: item.imageUrl }} style={own.featuredImage} resizeMode="cover" />
                        ) : (
                          <Ionicons name={templates[shop.type].icon} size={32} color={accent} />
                        )}
                        {off > 0 && (
                          <View style={[own.offBadge, { backgroundColor: accent }]}>
                            <Text style={own.offText}>{t('offBadge', { n: off })}</Text>
                          </View>
                        )}
                      </View>
                      <View style={own.featuredBody}>
                        {!!item.brand && <Text style={[own.brandTag, { color: accent }]} numberOfLines={1}>{item.brand}</Text>}
                        <Text style={styles.title} numberOfLines={1}>{item.name}</Text>
                        <View style={own.priceRow}>
                          <Text style={own.price}>{money(item.price)}</Text>
                          {off > 0 && !!item.mrp && <Text style={own.mrp}>{money(item.mrp)}</Text>}
                        </View>
                        {renderItemAction(item)}
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Collection Filter Pills */}
          <View style={own.section}>
            <Heading>{sellsServices ? t('services') : t('itemsAndPrices')}</Heading>
            {categories.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={own.catRow}>
                {['__all__', ...categories].map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      accessibilityRole="button"
                      onPress={() => setSelectedCategory(cat)}
                      style={[
                        own.catChip,
                        active && { backgroundColor: accent, borderColor: accent },
                      ]}
                    >
                      <Text style={[own.catText, active && { color: '#fff' }]}>
                        {cat === '__all__' ? t('allCollection') : cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {visibleItems.length === 0 && <Muted>{t('noItems')}</Muted>}
            {visibleItems.map((item) => {
              const off = discountPercent(item.price, item.mrp);
              return (
                <View key={item.id} style={own.productCard}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={own.productImg} resizeMode="cover" />
                  ) : (
                    <View style={[own.productImg, { backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name={templates[shop.type].icon} size={24} color={accent} />
                    </View>
                  )}
                  <View style={own.productBody}>
                    {!!item.brand && <Text style={[own.brandTag, { color: accent }]}>{item.brand}</Text>}
                    <Text style={styles.title}>{item.name}</Text>
                    {!!item.description && (
                      <Text style={own.desc} numberOfLines={2}>{item.description}</Text>
                    )}
                    <View style={own.priceRow}>
                      <Text style={own.price}>
                        {sellsServices ? `${t('startingPrice')}: ${money(item.price)}` : money(item.price)}
                      </Text>
                      {off > 0 && !!item.mrp && <Text style={own.mrp}>{money(item.mrp)}</Text>}
                      {off > 0 && (
                        <Text style={[own.inlineOff, { color: accent, backgroundColor: tint }]}>
                          {t('offBadge', { n: off })}
                        </Text>
                      )}
                    </View>
                    {sellsServices && <Muted>{`${t('duration')}: ${duration}`}</Muted>}
                    <View style={own.actionAlign}>{renderItemAction(item)}</View>
                  </View>
                </View>
              );
            })}
          </View>
          {/* Postrama Community Card: encourage buyers to share their experience & join communities */}
          <View style={own.section}>
            <Pressable
              accessibilityRole="button"
              onPress={openPostrama}
              style={({ pressed }) => [own.communityCard, pressed && styles.pressed]}
            >
              <View style={own.communityIcon}>
                <Ionicons name="chatbubbles" size={22} color="#fff" />
              </View>
              <View style={styles.flex}>
                <Text style={own.communityTitle}>{t('postramaCommunityTitle')}</Text>
                <Text style={own.communitySub}>{t('postramaCommunitySub')}</Text>
              </View>
              <Ionicons name="open-outline" size={18} color="#9ca3af" />
            </Pressable>
          </View>
        </View>
      </ScrollView>
      <CartBar />
    </View>
  );
}

const own = StyleSheet.create({
  scroll: { alignItems: 'center' },
  container: { width: '100%', maxWidth: 600 },
  banner: { height: 170, width: '100%' },
  bannerOverlay: { flex: 1, padding: 14, alignItems: 'flex-end', justifyContent: 'flex-start' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  profileCard: {
    backgroundColor: colors.card,
    marginHorizontal: 12,
    marginTop: -28,
    borderRadius: 18,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  profileTop: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: -42 },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3.5,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  titleBlock: { flex: 1, paddingBottom: 4 },
  shopName: { fontSize: 22, fontWeight: '800', color: colors.text },
  handle: { fontSize: 14, fontWeight: '700' },
  bio: { fontSize: 15, color: colors.text, lineHeight: 21 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  actionRow: { gap: 8, paddingTop: 6 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionText: { fontSize: 13, fontWeight: '700' },
  shareToast: { fontSize: 13, fontWeight: '600' },
  section: { paddingHorizontal: 12, paddingTop: 14, gap: 10 },
  featuredRow: { gap: 12, paddingBottom: 4 },
  featuredCard: {
    width: 176,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  featuredImageWrap: { height: 126, alignItems: 'center', justifyContent: 'center' },
  featuredImage: { width: '100%', height: '100%' },
  featuredBody: { padding: 10, gap: 5 },
  offBadge: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  offText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  catRow: { gap: 8, paddingBottom: 2 },
  catChip: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  catText: { fontSize: 14, fontWeight: '600', color: colors.text },
  productCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  productImg: { width: 92, height: 92, borderRadius: 12, backgroundColor: colors.bg },
  productBody: { flex: 1, gap: 4 },
  brandTag: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  desc: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  priceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  price: { fontSize: 16, fontWeight: '800', color: colors.text },
  mrp: { fontSize: 13, color: colors.muted, textDecorationLine: 'line-through' },
  inlineOff: { fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5, overflow: 'hidden' },
  actionAlign: { alignItems: 'flex-start', marginTop: 6 },
  bookBtn: { borderWidth: 1.5, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
  bookBtnText: { fontSize: 14, fontWeight: '700' },
  visitOnlyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  visitOnlyText: { fontSize: 11, fontWeight: '800', color: '#b45309' },
  visitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  visitBannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#92400e', lineHeight: 17 },
  credentialsBox: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
  },
  credentialRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  credentialLabel: { fontSize: 12, fontWeight: '700', color: colors.muted },
  credentialValue: { fontSize: 12, fontWeight: '800', color: colors.text, letterSpacing: 0.3 },
  communityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#111827',
    borderRadius: 18,
    padding: 15,
  },
  communityIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#0c831f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  communityTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  communitySub: { color: '#9ca3af', fontSize: 12, lineHeight: 17 },
});
