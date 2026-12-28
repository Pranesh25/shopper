import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { online } from '../../backend';
import { isValidSlug, openPostrama, safeColor, shareStorefront, slugify } from '../../brand';
import { ColorPicker } from '../../color-picker';
import { canSellOnline, DocKey, missingRequiredDocs, requiredDocsFor, verificationDaysLeft } from '../../compliance';
import { isDemoSlugTaken } from '../../demo-shops';
import { currentPosition } from '../../location';
import { toNumber } from '../../logic';
import { PhotoSource, pickAndUploadPhoto } from '../../media';
import { UploadSourceModal } from '../../photo-picker';
import { Shop, useShop } from '../../store';
import { SetupMode, ShopType, templates } from '../../templates';
import { Button, Card, Chips, colors, Failure, Field, Heading, LanguageSwitch, Muted, Screen, styles } from '../../ui';
import { useNow } from '../../use-now';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

export default function MyShop() {
  const { t, lang, data, hasShop, update, logout } = useShop();
  const now = useNow();
  const [name, setName] = useState(data?.shop?.name ?? '');
  const [slug, setSlug] = useState(data?.shop?.slug ?? '');
  const [bio, setBio] = useState(data?.shop?.bio ?? '');
  const [brandColor, setBrandColor] = useState(safeColor(data?.shop?.brandColor));
  const [logoUrl, setLogoUrl] = useState(data?.shop?.logoUrl ?? '');
  const [bannerUrl, setBannerUrl] = useState(data?.shop?.bannerUrl ?? '');
  const [openHours, setOpenHours] = useState(data?.shop?.openHours ?? '');
  const [deliveryFee, setDeliveryFee] = useState(String(data?.shop?.deliveryFee ?? 0));
  const [deliveryMin, setDeliveryMin] = useState(String(data?.shop?.deliveryMin ?? 0));
  const [deliveryEta, setDeliveryEta] = useState(data?.shop?.deliveryEta ?? '');
  const [address, setAddress] = useState(data?.shop?.address ?? '');
  const [upiId, setUpiId] = useState(data?.shop?.upiId ?? '');
  const [message, setMessage] = useState('');
  const [isErr, setIsErr] = useState(false);
  const [locating, setLocating] = useState(false);
  const [uploading, setUploading] = useState<'logo' | 'banner' | ''>('');
  const [uploadTarget, setUploadTarget] = useState<{ kind: 'logo' | 'banner' } | { kind: 'doc'; key: DocKey } | null>(null);
  const [customTaxMode, setCustomTaxMode] = useState(() => {
    const p = data?.shop?.taxPercent ?? 0;
    return ![0, 5, 12, 18].includes(p);
  });
  const [customTaxText, setCustomTaxText] = useState(() => {
    const p = data?.shop?.taxPercent ?? 0;
    return p > 0 ? String(p) : '';
  });
  const [locationError, setLocationError] = useState('');
  if (!hasShop) return null;

  const shop = data.shop;
  const accent = safeColor(brandColor);
  const liveSlug = slugify(slug || shop.slug || name || 'my-shop');
  const share = (changed: Partial<Shop>) => update((d) => ({ ...d, shop: { ...d.shop!, ...changed } }));
  const mode: SetupMode = templates[shop.type].sellsServices ? 'service' : 'product';
  const setCategory = (type: ShopType) =>
    share({ type, sells: templates[type].label[lang === 'hi' ? 1 : 0] });
  const setMode = (next: SetupMode) => setCategory(next === 'product' ? 'kirana' : 'barber');

  const setLocation = async () => {
    setLocating(true);
    setLocationError('');
    try {
      share(await currentPosition());
    } catch (problem) {
      console.warn('No location', problem);
      setLocationError(t('errLocation'));
    } finally {
      setLocating(false);
    }
  };

  const pickPhoto = (kind: 'logo' | 'banner') => setUploadTarget({ kind });

  const handleSourceSelect = async (source: PhotoSource) => {
    const target = uploadTarget;
    if (!target) return;
    if (target.kind === 'doc') {
      const url = await pickAndUploadPhoto(shop.id ?? 'local', 'item', source);
      if (url) share({ documents: { ...(shop.documents ?? {}), [target.key]: url } });
      return;
    }
    const kind = target.kind;
    setUploading(kind);
    try {
      const url = await pickAndUploadPhoto(shop.id ?? 'local', kind, source);
      if (url) {
        if (kind === 'logo') {
          setLogoUrl(url);
          share({ logoUrl: url });
        } else {
          setBannerUrl(url);
          share({ bannerUrl: url });
        }
      }
    } finally {
      setUploading('');
    }
  };

  const onShare = async () => {
    const result = await shareStorefront(name.trim() || shop.name, liveSlug);
    if (result === 'copied') {
      setIsErr(false);
      setMessage(t('linkCopied'));
    }
  };

  const save = () => {
    const normalizedSlug = slugify(slug);
    if (!name.trim()) {
      setIsErr(true);
      return setMessage(t('errShop'));
    }
    if (normalizedSlug && !isValidSlug(normalizedSlug)) {
      setIsErr(true);
      return setMessage(t('errSlug'));
    }
    if (normalizedSlug && normalizedSlug !== shop.slug && isDemoSlugTaken(normalizedSlug)) {
      setIsErr(true);
      return setMessage(t('idTaken'));
    }
    const fee = deliveryFee.trim() === '' ? 0 : toNumber(deliveryFee);
    const min = deliveryMin.trim() === '' ? 0 : toNumber(deliveryMin);
    if (Number.isNaN(fee) || Number.isNaN(min)) {
      setIsErr(true);
      return setMessage(t('errAmount'));
    }
    share({
      name: name.trim(),
      slug: normalizedSlug || undefined,
      bio: bio.trim(),
      brandColor: accent,
      logoUrl,
      bannerUrl,
      openHours: openHours.trim(),
      deliveryFee: fee,
      deliveryMin: min,
      deliveryEta: deliveryEta.trim(),
      address: address.trim(),
      upiId: upiId.trim(),
    });
    setSlug(normalizedSlug);
    setIsErr(false);
    setMessage(t('saved'));
  };

  return (
    <View style={styles.flex}>
      <Screen>
      {/* Live Branded Storefront Preview with Camera Icon Buttons */}
      <View style={own.previewCard}>
        <View style={[own.previewBanner, { backgroundColor: accent }]}>
          {!!bannerUrl && <Image source={{ uri: bannerUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
          <View style={own.bannerOverlay}>
            <View style={[own.statusPill, { backgroundColor: shop.isOpen === false ? 'rgba(180,35,24,0.9)' : 'rgba(12,131,31,0.92)' }]}>
              <Text style={own.statusText}>{t(shop.isOpen === false ? 'closedNow' : 'openNow')}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('bannerPhoto')}
              disabled={!!uploading}
              onPress={() => pickPhoto('banner')}
              style={({ pressed }) => [own.bannerCamera, pressed && styles.pressed]}
            >
              <Ionicons name="camera" size={16} color="#fff" />
              <Text style={own.bannerCameraText}>{uploading === 'banner' ? t('wait') : t('bannerPhoto')}</Text>
            </Pressable>
          </View>
        </View>

        <View style={own.previewBody}>
          <View style={own.previewHeader}>
            <View style={own.avatarWrap}>
              <View style={[own.avatar, { borderColor: accent }]}>
                {logoUrl ? (
                  <Image source={{ uri: logoUrl }} style={own.avatarImg} resizeMode="cover" />
                ) : (
                  <Ionicons name={templates[shop.type].icon} size={28} color={accent} />
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('logoPhoto')}
                disabled={!!uploading}
                onPress={() => pickPhoto('logo')}
                style={({ pressed }) => [own.avatarCamera, { backgroundColor: accent }, pressed && styles.pressed]}
              >
                <Ionicons name="camera" size={14} color="#fff" />
              </Pressable>
            </View>
            <View style={styles.flex}>
              <Text style={styles.big}>{name || shop.name}</Text>
              <Text style={[own.handle, { color: accent }]}>{`@${liveSlug}`}</Text>
            </View>
          </View>

          <Muted>{t('tapCameraPhoto')}</Muted>
          {!!bio && <Muted>{bio}</Muted>}

          <View style={styles.row}>
            <View style={styles.flex}>
              <Button small label={t('shareStorefront')} onPress={onShare} />
            </View>
            {!!shop.id && (
              <View style={styles.flex}>
                <Button
                  small
                  kind="soft"
                  label={t('storefrontPreview')}
                  onPress={() => router.push(shop.slug ? `/s/${shop.slug}` : `/view-shop/${shop.id}`)}
                />
              </View>
            )}
          </View>

          {/* Shop ID is private to the shop owner only */}
          {!!shop.code && (
            <View style={own.privateIdBox}>
              <Ionicons name="lock-closed" size={14} color={colors.muted} />
              <Text style={own.privateIdText}>{`${t('shopId')}: ${shop.code}`}</Text>
              <Text style={own.privateIdNote}>{t('privateShopIdNote')}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Check our other app: Postrama */}
      <Pressable
        accessibilityRole="button"
        onPress={openPostrama}
        style={({ pressed }) => [own.postramaCard, pressed && styles.pressed]}
      >
        <View style={own.postramaIcon}>
          <Ionicons name="chatbubbles" size={22} color="#fff" />
        </View>
        <View style={styles.flex}>
          <Text style={own.postramaTitle}>{t('checkOtherApp')}</Text>
          <Text style={own.postramaSub}>{t('postramaOwnerSub')}</Text>
        </View>
        <View style={own.postramaBadge}>
          <Text style={own.postramaBadgeText}>postrama.com</Text>
        </View>
      </Pressable>

      {online && (
        <Card>
          <Heading>{t('visibleTitle')}</Heading>
          <Chips
            options={[
              { value: 'yes', label: t('yes') },
              { value: 'no', label: t('no') },
            ]}
            value={shop.visible ? 'yes' : 'no'}
            onChange={(value) => share({ visible: value === 'yes' })}
          />
          <Muted>{t('visibleNote')}</Muted>
          <Muted>{t(shop.lat === undefined ? 'addLocation' : 'locationSaved')}</Muted>
          <Failure>{locationError}</Failure>
          <Button kind="soft" label={t(locating ? 'wait' : 'setLocation')} onPress={setLocation} disabled={locating} />
        </Card>
      )}

      {/* Storefront Studio: Brand & Color Picker */}
      <Card>
        <Heading>{t('sellingModeTitle')}</Heading>
        <Chips
          options={[
            { value: 'listing', label: t('listOnlyMode') },
            { value: 'online', label: t('sellOnlineMode') },
          ]}
          value={shop.sellMode ?? 'listing'}
          onChange={(value) => share({ sellMode: value })}
        />
        <Muted>
          {t((shop.sellMode ?? 'listing') === 'online' ? 'sellOnlineDesc' : 'listOnlyDesc')}
        </Muted>

        {(shop.sellMode ?? 'listing') === 'online' && (() => {
          const reqs = requiredDocsFor(shop.type);
          const missing = missingRequiredDocs(shop.type, shop);
          const isVerified = canSellOnline(shop);
          const docValue = (key: DocKey) =>
            key === 'gst' ? (shop.gstNumber ?? '') :
            key === 'pan' ? (shop.panNumber ?? '') :
            key === 'fssai' ? (shop.fssaiNumber ?? '') :
            key === 'drugLicense' ? (shop.drugLicenseNumber ?? '') :
            key === 'shopLicense' ? (shop.shopLicenseNumber ?? '') : '';
          const setDocValue = (key: DocKey, val: string) => {
            if (key === 'gst') share({ gstNumber: val });
            else if (key === 'pan') share({ panNumber: val });
            else if (key === 'fssai') share({ fssaiNumber: val });
            else if (key === 'drugLicense') share({ drugLicenseNumber: val });
            else if (key === 'shopLicense') share({ shopLicenseNumber: val });
          };
          const uploadDocFile = (key: DocKey) => setUploadTarget({ kind: 'doc', key });
          const daysLeft = verificationDaysLeft(shop.verificationSubmittedAt, now);
          const presetTax = customTaxMode ? 'custom' : String(shop.taxPercent ?? 0);
          return (
            <View style={own.complianceWrap}>
              <View style={[own.statusBanner, isVerified ? own.bannerOk : shop.verificationStatus === 'pending' ? own.bannerPending : own.bannerWarn]}>
                <Ionicons
                  name={isVerified ? 'shield-checkmark' : shop.verificationStatus === 'pending' ? 'time-outline' : 'alert-circle-outline'}
                  size={18}
                  color={isVerified ? GREEN : shop.verificationStatus === 'pending' ? '#1d4ed8' : '#b45309'}
                />
                <Text style={[own.bannerText, { color: isVerified ? GREEN : shop.verificationStatus === 'pending' ? '#1d4ed8' : '#b45309' }]}>
                  {isVerified
                    ? t('verifiedOnlineBadge')
                    : shop.verificationStatus === 'pending'
                      ? t('verificationDaysLeft', { n: daysLeft })
                      : t('verificationUnverified')}
                </Text>
              </View>
              <Muted>{t('verificationWaitNote')}</Muted>

              {reqs.map((doc) => {
                const uploaded = !!shop.documents?.[doc.key];
                return (
                  <View key={doc.key} style={own.docRow}>
                    <View style={own.docHead}>
                      <View style={styles.flex}>
                        <Text style={styles.title}>{lang === 'hi' ? doc.hi : doc.label}</Text>
                        <Muted>{doc.hint}</Muted>
                      </View>
                      <Text style={[own.docTag, doc.required ? own.docReq : own.docOpt]}>
                        {t(doc.required ? 'requiredTag' : 'optionalTag')}
                      </Text>
                    </View>
                    {doc.numberPlaceholder && (
                      <Field
                        label={doc.numberPlaceholder}
                        value={docValue(doc.key)}
                        onChangeText={(val) => setDocValue(doc.key, val.toUpperCase())}
                        autoCapitalize="characters"
                      />
                    )}
                    <Button
                      small
                      kind={uploaded ? 'primary' : 'soft'}
                      label={uploaded ? `✓ ${t('docUploaded')}` : `${t('uploadDoc')} ${lang === 'hi' ? doc.hi : doc.label}`}
                      onPress={() => uploadDocFile(doc.key)}
                    />
                  </View>
                );
              })}

              <Text style={styles.label}>{t('taxRateOptional')}</Text>
              <Chips
                options={[
                  { value: '0', label: t('noneTax') },
                  { value: '5', label: '5%' },
                  { value: '12', label: '12%' },
                  { value: '18', label: '18%' },
                  { value: 'custom', label: t('customTaxBtn') },
                ]}
                value={presetTax}
                onChange={(val) => {
                  if (val === 'custom') {
                    setCustomTaxMode(true);
                  } else {
                    setCustomTaxMode(false);
                    setCustomTaxText(val === '0' ? '' : val);
                    share({ taxPercent: Number(val) });
                  }
                }}
              />
              {customTaxMode && (
                <Field
                  label={t('customTaxHint')}
                  value={customTaxText}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 2.5 or 18"
                  onChangeText={(raw) => {
                    setCustomTaxText(raw);
                    const parsed = Number(raw);
                    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 28) {
                      share({ taxPercent: parsed });
                    }
                  }}
                />
              )}

              <Muted>{t('complianceNote')}</Muted>

              {!isVerified && (
                <Button
                  label={t('submitForVerification')}
                  disabled={missing.length > 0}
                  onPress={() => share({ verificationStatus: 'pending', verificationSubmittedAt: now })}
                />
              )}

              {!online && (
                <Button
                  small
                  kind="soft"
                  label={t(isVerified ? 'mockRevertBtn' : 'mockApproveBtn')}
                  onPress={() => share({ verificationStatus: isVerified ? 'unverified' : 'verified' })}
                />
              )}
            </View>
          );
        })()}
      </Card>

      <Card>
        <Heading>{t('storefrontStudio')}</Heading>
        <Field label={t('shopName')} value={name} onChangeText={setName} />
        <Field
          label={t('shopHandle')}
          placeholder="sharma-fresh"
          value={slug}
          onChangeText={(value) => setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Muted>{t('shopHandleHint')}</Muted>
        <Field label={t('bio')} placeholder={t('bioHint')} value={bio} onChangeText={setBio} multiline />

        <Text style={styles.label}>{t('brandColor')}</Text>
        <ColorPicker value={brandColor} onChange={setBrandColor} />
      </Card>

      {/* Open Status & Fulfillment */}
      <Card>
        <Heading>{t('shopStatus')}</Heading>
        <Chips
          options={[
            { value: 'open', label: t('openNow') },
            { value: 'closed', label: t('closedNow') },
          ]}
          value={shop.isOpen === false ? 'closed' : 'open'}
          onChange={(value) => share({ isOpen: value === 'open' })}
        />
        <Field label={t('openHours')} placeholder={t('openHoursHint')} value={openHours} onChangeText={setOpenHours} />

        <Heading>{t('fulfillmentTitle')}</Heading>
        <View style={own.toggleRow}>
          <Button
            small
            kind={shop.offersPickup === false ? 'soft' : 'primary'}
            label={`${shop.offersPickup === false ? '○' : '✓'} ${t('pickup')}`}
            onPress={() => share({ offersPickup: shop.offersPickup === false })}
          />
          <Button
            small
            kind={shop.offersDelivery ? 'primary' : 'soft'}
            label={`${shop.offersDelivery ? '✓' : '○'} ${t('delivery')}`}
            onPress={() => share({ offersDelivery: !shop.offersDelivery })}
          />
        </View>
        {shop.offersDelivery && (
          <>
            <View style={own.toggleRow}>
              {[0, 19, 29, 49].map((fee) => (
                <Button
                  key={fee}
                  small
                  kind={Number(deliveryFee) === fee ? 'primary' : 'soft'}
                  label={fee === 0 ? t('freeChip') : `₹${fee}`}
                  onPress={() => {
                    setDeliveryFee(String(fee));
                    share({ deliveryFee: fee });
                  }}
                />
              ))}
            </View>
            <Field label={t('deliveryFee')} value={deliveryFee} onChangeText={setDeliveryFee} keyboardType="decimal-pad" />
            <Field label={t('deliveryMin')} value={deliveryMin} onChangeText={setDeliveryMin} keyboardType="decimal-pad" />
            <View style={own.toggleRow}>
              {['15 min', '25 min', '40 min'].map((eta) => (
                <Button
                  key={eta}
                  small
                  kind={deliveryEta === eta ? 'primary' : 'soft'}
                  label={eta}
                  onPress={() => {
                    setDeliveryEta(eta);
                    share({ deliveryEta: eta });
                  }}
                />
              ))}
            </View>
            <Field label={t('deliveryEta')} placeholder={t('deliveryEtaHint')} value={deliveryEta} onChangeText={setDeliveryEta} />
          </>
        )}
      </Card>

      <Card>
        <Heading>{mode === 'product' ? t('sellItems') : t('offerServices')}</Heading>
        <Chips
          options={[
            { value: 'product', label: `${t('sellItems')} · ${t('sellItemsLine')}` },
            { value: 'service', label: `${t('offerServices')} · ${t('offerServicesLine')}` },
          ]}
          value={mode}
          onChange={setMode}
        />
        <Muted>{t('chooseCategory')}</Muted>
        <Chips
          options={(mode === 'product'
            ? (['kirana', 'fruits', 'dairy', 'hardware', 'pharmacy', 'general'] as ShopType[])
            : (['barber', 'spa', 'repair', 'coaching', 'other-service'] as ShopType[])
          ).map((type) => ({ value: type, label: templates[type].label[lang === 'hi' ? 1 : 0] }))}
          value={shop.type}
          onChange={setCategory}
        />
      </Card>

      <Field label={t('address')} value={address} onChangeText={setAddress} />
      <Field label={t('upi')} value={upiId} onChangeText={setUpiId} autoCapitalize="none" />
      {!!message && (isErr ? <Failure>{message}</Failure> : <Text style={{ color: GREEN, fontWeight: '700' }}>{message}</Text>)}
      <Button label={t('save')} onPress={save} />
      <Heading>{t('language')}</Heading>
      <LanguageSwitch />
      <Button kind="soft" label={t('logout')} onPress={logout} />
      </Screen>
      <UploadSourceModal
        visible={!!uploadTarget}
        onClose={() => setUploadTarget(null)}
        onSelect={handleSourceSelect}
      />
    </View>
  );
}

const own = StyleSheet.create({
  previewCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  previewBanner: { height: 126 },
  bannerOverlay: { flex: 1, padding: 10, justifyContent: 'space-between', alignItems: 'flex-end' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  bannerCamera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(17,24,39,0.78)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  bannerCameraText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  previewBody: { padding: 14, gap: 10, marginTop: -30 },
  previewHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  avatarWrap: { position: 'relative', width: 72, height: 72 },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3.5,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarCamera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: { fontSize: 14, fontWeight: '700' },
  privateIdBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: colors.bg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  privateIdText: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  privateIdNote: { fontSize: 11, color: colors.muted },

  postramaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: OBSIDIAN,
    borderRadius: 18,
    padding: 14,
  },
  postramaIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postramaTitle: { color: '#fff', fontSize: 15, fontWeight: '800' },
  postramaSub: { color: '#9ca3af', fontSize: 12, lineHeight: 16 },
  postramaBadge: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  postramaBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  toggleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  complianceWrap: { gap: 10, paddingTop: 6 },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  bannerOk: { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' },
  bannerPending: { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' },
  bannerWarn: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a' },
  bannerText: { fontSize: 13, fontWeight: '800' },
  docRow: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  docHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  docTag: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  docReq: { color: '#b45309', backgroundColor: '#fef3c7' },
  docOpt: { color: colors.muted, backgroundColor: '#e5e7eb' },
});
