import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { checkSlugAvailable } from '../backend';
import { DEFAULT_BRAND_COLOR, isValidSlug, slugify } from '../brand';
import { ColorPicker } from '../color-picker';
import { isDemoSlugTaken } from '../demo-shops';
import { Coords, currentPosition } from '../location';
import { newId, toNumber } from '../logic';
import { useStore } from '../store';
import { SetupMode, ShopType, templates } from '../templates';
import { Button, Card, Chips, colors, Failure, Field, Heading, LanguageSwitch, Muted, Screen, styles } from '../ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';
const HOUR_PRESETS = ['7 AM – 10 PM', '9 AM – 9 PM', '10 AM – 8 PM', '24 Hours'];
const FEE_PRESETS = [0, 19, 29, 49];

type Phase = 'profile' | 'prompt' | 'shop';

/** Seller onboarding: (1) Seller profile -> (2) "Set up shop now?" prompt -> (3) Shop setup form. */
export default function Setup() {
  const { t, lang, data, createShop, update, logout } = useStore();
  const li = lang === 'hi' ? 1 : 0;

  const [phase, setPhase] = useState<Phase>(data?.ownerName ? 'prompt' : 'profile');

  // Phase 1: Seller personal details
  const [ownerName, setOwnerName] = useState(data?.ownerName ?? '');
  const phone = (data?.phone ?? '').replace(/\D/g, '');
  const [sameWhatsapp, setSameWhatsapp] = useState(true);
  const [whatsapp, setWhatsapp] = useState(data?.whatsapp || data?.phone || '');
  const [email, setEmail] = useState(data?.email ?? '');

  // Phase 3: Shop setup fields
  const [shopName, setShopName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugCheck, setSlugCheck] = useState<{ slug: string; status: 'checking' | 'ok' | 'taken' }>();
  const [mode, setMode] = useState<SetupMode>('product');
  const [type, setType] = useState<ShopType>('kirana');
  const [openHours, setOpenHours] = useState('9 AM – 9 PM');
  const [bio, setBio] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<Coords>();
  const [locating, setLocating] = useState(false);
  const [offersPickup, setOffersPickup] = useState(true);
  const [offersDelivery, setOffersDelivery] = useState(true);
  const [feeText, setFeeText] = useState('0');
  const [deliveryEta, setDeliveryEta] = useState('25 min');
  const [brandColor, setBrandColor] = useState<string>(DEFAULT_BRAND_COLOR);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const liveSlug = slugify(slugEdited ? slug : shopName);
  const slugValid = !!liveSlug && isValidSlug(liveSlug);
  const slugState: 'idle' | 'checking' | 'ok' | 'taken' | 'invalid' =
    !liveSlug ? 'idle' : !slugValid ? 'invalid' : slugCheck?.slug === liveSlug ? slugCheck.status : 'idle';

  // Live availability check for the unique shop ID.
  useEffect(() => {
    if (phase !== 'shop' || !slugValid) return;
    let stale = false;
    const timer = setTimeout(() => {
      setSlugCheck({ slug: liveSlug, status: 'checking' });
      if (isDemoSlugTaken(liveSlug)) {
        if (!stale) setSlugCheck({ slug: liveSlug, status: 'taken' });
        return;
      }
      checkSlugAvailable(liveSlug).then((ok) => {
        if (stale) return;
        if (ok === null) setSlugCheck(undefined);
        else setSlugCheck({ slug: liveSlug, status: ok ? 'ok' : 'taken' });
      });
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [phase, liveSlug, slugValid]);

  const submitProfile = () => {
    const cleanPhone = phone.replace(/\D/g, '');
    const cleanWa = (sameWhatsapp ? cleanPhone : whatsapp).replace(/\D/g, '');
    if (!ownerName.trim()) return setError(t('errName'));
    if (!/^\d{10}$/.test(cleanWa)) return setError(t('errWhatsapp'));
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t('errEmail'));

    setError('');
    setWhatsapp(cleanWa);
    update((d) => ({
      ...d,
      ownerName: ownerName.trim(),
      phone: cleanPhone || d.phone,
      whatsapp: cleanWa,
      email: email.trim(),
    }));
    setPhase('prompt');
  };

  const grabLocation = async () => {
    setLocating(true);
    setError('');
    try {
      setCoords(await currentPosition());
    } catch (problem) {
      console.warn('No location', problem);
      setError(t('errLocation'));
    } finally {
      setLocating(false);
    }
  };

  const finishShop = async () => {
    if (!shopName.trim()) return setError(t('errShop'));
    if (!isValidSlug(liveSlug)) return setError(t('errSlug'));
    if (slugState === 'taken') return setError(t('idTaken'));
    const fee = feeText.trim() === '' ? 0 : toNumber(feeText);
    if (Number.isNaN(fee)) return setError(t('errAmount'));

    const template = templates[type];
    const starterItems = template.starter.map((item) => ({
      id: newId(),
      name: item.name[li],
      price: item.price,
    }));

    const cleanWa = (sameWhatsapp ? phone : whatsapp).replace(/\D/g, '');
    const shop = {
      name: shopName.trim(),
      slug: liveSlug,
      sells: template.label[li],
      type,
      bio: bio.trim(),
      brandColor,
      openHours: openHours.trim(),
      isOpen: true,
      visible: true,
      address: address.trim(),
      upiId: '',
      whatsapp: cleanWa,
      email: email.trim(),
      offersPickup,
      offersDelivery,
      deliveryFee: offersDelivery ? fee : 0,
      deliveryEta: offersDelivery ? deliveryEta.trim() : '',
      lat: coords?.lat,
      lng: coords?.lng,
    };

    setBusy(true);
    setError('');
    try {
      await createShop(ownerName.trim(), shop, starterItems);
    } catch (problem) {
      console.warn('Could not create the shop', problem);
      setError(t('errSetup'));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.flex}>
      <Screen>
        <LanguageSwitch />

        {phase === 'profile' && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>1 / 2</Text>
              <Text style={own.heroTitle}>{t('sellerDetailsTitle')}</Text>
              <Text style={own.heroSub}>{t('sellerDetailsSub')}</Text>
            </View>

            <Card>
              <Field label={t('yourName')} value={ownerName} onChangeText={setOwnerName} placeholder="Rahul Sharma" />
              {!!phone && <Muted>{`${t('phone')}: +91 ${phone}`}</Muted>}

              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: sameWhatsapp }}
                onPress={() => {
                  const next = !sameWhatsapp;
                  setSameWhatsapp(next);
                  if (next) setWhatsapp(phone);
                }}
                style={own.checkRow}
              >
                <Ionicons
                  name={sameWhatsapp ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={sameWhatsapp ? GREEN : colors.muted}
                />
                <Text style={own.checkLabel}>{t('sameAsPhone')}</Text>
              </Pressable>

              {!sameWhatsapp && (
                <Field
                  label={t('whatsappNumber')}
                  value={whatsapp}
                  onChangeText={(val) => setWhatsapp(val.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={10}
                />
              )}

              <Field
                label={t('emailOptional')}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="you@example.com"
              />

              <Failure>{error}</Failure>
              <Button label={t('continue')} onPress={submitProfile} />
            </Card>
            <Button kind="soft" label={t('logout')} onPress={logout} />
          </>
        )}

        {phase === 'prompt' && (
          <View style={own.promptCard}>
            <View style={own.promptIcon}>
              <Ionicons name="storefront" size={40} color={GREEN} />
            </View>
            <Text style={own.promptTitle}>{t('goSetupPromptTitle')}</Text>
            <Text style={own.promptSub}>{t('goSetupPromptSub')}</Text>
            <Button label={t('yesSetupNow')} onPress={() => setPhase('shop')} />
            <Button kind="soft" label={t('maybeLater')} onPress={() => router.push('/browse')} />
            <Button kind="soft" label={t('back')} onPress={() => setPhase('profile')} />
          </View>
        )}

        {phase === 'shop' && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>2 / 2</Text>
              <Text style={own.heroTitle}>{t('setupTitle')}</Text>
              <Text style={own.heroSub}>@{liveSlug || 'your-shop'}</Text>
            </View>

            <Card>
              <Field
                label={t('shopName')}
                value={shopName}
                onChangeText={setShopName}
                placeholder="Sharma Fresh Mart"
              />
              <Field
                label={t('shopHandle')}
                value={slugEdited ? slug : liveSlug}
                onChangeText={(value) => {
                  setSlugEdited(true);
                  setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                }}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="sharma-fresh"
              />
              {!!liveSlug && (
                <View style={own.slugStatusRow}>
                  {slugState === 'checking' && <Muted>{t('idChecking')}</Muted>}
                  {slugState === 'ok' && (
                    <Text style={own.slugOk}>✓ {t('idAvailable')} · @{liveSlug}</Text>
                  )}
                  {slugState === 'taken' && <Failure>✕ {t('idTaken')}</Failure>}
                  {slugState === 'invalid' && <Failure>{t('errSlug')}</Failure>}
                  {slugState === 'idle' && <Muted>{t('shopHandleHint')}</Muted>}
                </View>
              )}
            </Card>

            <Card>
              <Heading>{t('chooseCategory')}</Heading>
              <Chips
                options={[
                  { value: 'product', label: t('sellItems') },
                  { value: 'service', label: t('offerServices') },
                ]}
                value={mode}
                onChange={(value) => {
                  setMode(value);
                  setType(value === 'product' ? 'kirana' : 'barber');
                }}
              />
              <Chips
                options={(
                  mode === 'product'
                    ? (['kirana', 'fruits', 'dairy', 'hardware', 'pharmacy', 'general'] as ShopType[])
                    : (['barber', 'spa', 'repair', 'coaching', 'other-service'] as ShopType[])
                ).map((value) => ({ value, label: templates[value].label[li] }))}
                value={type}
                onChange={setType}
              />
            </Card>

            <Card>
              <Heading>{t('openHours')}</Heading>
              <View style={own.rowWrap}>
                {HOUR_PRESETS.map((preset) => (
                  <Pressable
                    key={preset}
                    accessibilityRole="button"
                    onPress={() => setOpenHours(preset)}
                    style={[own.preset, openHours === preset && own.presetOn]}
                  >
                    <Text style={[own.presetText, openHours === preset && own.presetTextOn]}>{preset}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label={t('openHours')} value={openHours} onChangeText={setOpenHours} placeholder="9 AM – 9 PM" />

              <Field
                label={t('shopBioLabel')}
                value={bio}
                onChangeText={setBio}
                placeholder={t('bioHint')}
                multiline
              />
            </Card>

            <Card>
              <Heading>{t('shopLocationOpt')}</Heading>
              <Button
                small
                kind={coords ? 'primary' : 'soft'}
                label={locating ? t('wait') : coords ? `✓ ${t('locationSaved')}` : t('useCurrentLocation')}
                onPress={grabLocation}
                disabled={locating}
              />
              <Field label={t('address')} value={address} onChangeText={setAddress} placeholder="Main Market, Sector 14" />
            </Card>

            <Card>
              <Heading>{t('fulfillmentTitle')}</Heading>
              <View style={own.rowWrap}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOffersPickup((v) => !v)}
                  style={[own.preset, offersPickup && own.presetOn]}
                >
                  <Text style={[own.presetText, offersPickup && own.presetTextOn]}>
                    {offersPickup ? '✓ ' : ''}{t('pickup')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOffersDelivery((v) => !v)}
                  style={[own.preset, offersDelivery && own.presetOnGreen]}
                >
                  <Text style={[own.presetText, offersDelivery && own.presetTextOn]}>
                    {offersDelivery ? '✓ ' : ''}{t('delivery')}
                  </Text>
                </Pressable>
              </View>
              {offersDelivery && (
                <>
                  <View style={own.rowWrap}>
                    {FEE_PRESETS.map((preset) => {
                      const active = Number(feeText || 0) === preset;
                      return (
                        <Pressable
                          key={preset}
                          accessibilityRole="button"
                          onPress={() => setFeeText(String(preset))}
                          style={[own.preset, active && own.presetOn]}
                        >
                          <Text style={[own.presetText, active && own.presetTextOn]}>
                            {preset === 0 ? t('freeChip') : `₹${preset}`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Field
                    label={t('customFeeHint')}
                    value={feeText}
                    onChangeText={setFeeText}
                    keyboardType="decimal-pad"
                  />
                  <Field label={t('deliveryEta')} value={deliveryEta} onChangeText={setDeliveryEta} placeholder="25 min" />
                </>
              )}
            </Card>

            <Card>
              <Text style={styles.label}>{t('brandColor')}</Text>
              <ColorPicker value={brandColor} onChange={setBrandColor} />
            </Card>

            <Failure>{error}</Failure>
            <Button label={busy ? t('wait') : t('openShop')} onPress={finishShop} disabled={busy} />
            <Button kind="soft" label={t('back')} onPress={() => setPhase('prompt')} />
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}

const own = StyleSheet.create({
  hero: {
    backgroundColor: OBSIDIAN,
    borderRadius: 20,
    padding: 18,
    gap: 4,
  },
  heroEyebrow: { color: '#22c55e', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  heroSub: { color: '#9ca3af', fontSize: 13, fontWeight: '600' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  checkLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  promptCard: {
    backgroundColor: colors.card,
    borderRadius: 22,
    padding: 24,
    gap: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  promptIcon: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptTitle: { fontSize: 22, fontWeight: '900', color: OBSIDIAN, textAlign: 'center' },
  promptSub: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  slugStatusRow: { paddingVertical: 2 },
  slugOk: { fontSize: 12, fontWeight: '700', color: GREEN },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  presetOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  presetOnGreen: { backgroundColor: GREEN, borderColor: GREEN },
  presetText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  presetTextOn: { color: '#fff' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: { borderColor: colors.text, transform: [{ scale: 1.08 }] },
});
