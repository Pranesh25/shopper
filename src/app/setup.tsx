import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { checkSlugAvailable } from '../backend';
import { DEFAULT_BRAND_COLOR, isValidSlug, slugify } from '../brand';
import { categoriesForMode, SubCategory } from '../categories';
import { ColorPicker } from '../color-picker';
import {
  CountryCode,
  isValidPhoneNumber,
  splitPhoneNumber,
  toE164,
} from '../country-codes';
import { currentAddressDetails } from '../location';
import { newId, toNumber } from '../logic';
import { LocalPhoto, PhotoSource, pickLocalPhoto } from '../media';
import { PhoneInput } from '../phone-input';
import { UploadSourceModal } from '../photo-picker';
import { ShopMap } from '../shop-map';
import { useStore } from '../store';
import { SetupMode, ShopType, templates } from '../templates';
import { Button, Card, colors, Failure, Field, Heading, LanguageSwitch, Muted, Screen, styles } from '../ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';
const FEE_PRESETS = [0, 19, 29, 49];
const HOUR_PRESETS = ['7 AM – 10 PM', '9 AM – 9 PM', '10 AM – 8 PM', '24 Hours'];
const DAY_OFF_OPTIONS: [id: string, en: string, hi: string][] = [
  ['none', 'Open daily', 'रोज़ खुला'],
  ['Sun', 'Sun', 'रवि'],
  ['Mon', 'Mon', 'सोम'],
  ['Tue', 'Tue', 'मंगल'],
  ['Wed', 'Wed', 'बुध'],
  ['Thu', 'Thu', 'गुरु'],
  ['Fri', 'Fri', 'शुक्र'],
  ['Sat', 'Sat', 'शनि'],
];
const RADIUS_PRESETS = ['2', '5', '10'];

type Step = 1 | 2 | 3 | 4 | 5 | 6;
const TOTAL_STEPS = 6;

/**
 * 6-step Seller Onboarding:
 * 1. Ready prompt ("Yes, set up my shop")
 * 2. Shop name + Unique shop handle (with 1-line helpers & live availability)
 * 3. Sell items vs Offer services (with clear examples)
 * 4. Searchable sub-category (28 item / 20 service) + custom add-up
 * 5. Seller profile (first/last name, country-code phone + WhatsApp, email)
 * 6. Brand color, Pickup/Delivery, Shop location (live GPS or manual address) -> Open my shop
 */
export default function Setup() {
  const { t, lang, data, createShop, logout } = useStore();
  const li = lang === 'hi' ? 1 : 0;

  const initialNameParts = (data?.ownerName ?? '').trim().split(/\s+/).filter(Boolean);
  const initialPhone = splitPhoneNumber(data?.phone);
  const initialWa = splitPhoneNumber(data?.whatsapp || data?.phone);

  const [step, setStep] = useState<Step>(1);

  // Step 2: Shop identity
  const [shopName, setShopName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugCheck, setSlugCheck] = useState<{ slug: string; status: 'checking' | 'ok' | 'taken' }>();

  // Step 3: Items vs Services
  const [mode, setMode] = useState<SetupMode | null>(null);

  // Step 4: Sub-category (searchable + custom)
  const [catQuery, setCatQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<SubCategory | null>(null);
  const [customCatText, setCustomCatText] = useState('');
  const [customMode, setCustomMode] = useState(false);

  // Step 5: Seller profile
  const [firstName, setFirstName] = useState(initialNameParts[0] ?? '');
  const [lastName, setLastName] = useState(initialNameParts.slice(1).join(' '));
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>(initialPhone.country);
  const [phoneVal, setPhoneVal] = useState(initialPhone.national);
  const [sameWhatsapp, setSameWhatsapp] = useState(true);
  const [waCountry, setWaCountry] = useState<CountryCode>(initialWa.country);
  const [waVal, setWaVal] = useState(initialWa.national);
  const [email, setEmail] = useState(data?.email ?? '');

  // Step 6: Look, timings, delivery/range, UPI & location
  const [brandColor, setBrandColor] = useState<string>(DEFAULT_BRAND_COLOR);
  const [logoPhoto, setLogoPhoto] = useState<LocalPhoto | null>(null);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);
  const [openHours, setOpenHours] = useState('9 AM – 9 PM');
  const [weeklyOff, setWeeklyOff] = useState('none');
  const [offersPickup, setOffersPickup] = useState(true);
  const [offersDelivery, setOffersDelivery] = useState(true);
  const [feeText, setFeeText] = useState('0');
  const [deliveryEta, setDeliveryEta] = useState('25 min');
  const [radiusKm, setRadiusKm] = useState('5');
  const [customRadius, setCustomRadius] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>();
  const [locating, setLocating] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const liveSlug = slugify(slugEdited ? slug : shopName);
  const slugValid = !!liveSlug && isValidSlug(liveSlug);
  const slugState: 'idle' | 'checking' | 'ok' | 'taken' | 'invalid' =
    !liveSlug ? 'idle' : !slugValid ? 'invalid' : slugCheck?.slug === liveSlug ? slugCheck.status : 'idle';

  // Live availability check for the unique shop handle on Step 2.
  useEffect(() => {
    if (step !== 2 || !slugValid) return;
    let stale = false;
    const timer = setTimeout(() => {
      setSlugCheck({ slug: liveSlug, status: 'checking' });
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
  }, [step, liveSlug, slugValid]);

  const categoryPool = useMemo(() => categoriesForMode(mode ?? 'product'), [mode]);
  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return categoryPool;
    return categoryPool.filter(
      (cat) =>
        cat.label[0].toLowerCase().includes(q) ||
        cat.label[1].toLowerCase().includes(q) ||
        cat.id.toLowerCase().includes(q),
    );
  }, [categoryPool, catQuery]);

  const goTo = (next: Step) => {
    setError('');
    setStep(next);
  };

  const nextFromStep2 = () => {
    if (!shopName.trim()) return setError(t('errShop'));
    if (!isValidSlug(liveSlug)) return setError(t('errSlug'));
    if (slugState === 'taken') return setError(t('idTaken'));
    goTo(3);
  };

  const pickMode = (nextMode: SetupMode) => {
    if (mode !== nextMode) {
      setMode(nextMode);
      setSelectedCat(null);
      setCustomCatText('');
      setCustomMode(false);
      setCatQuery('');
    }
    goTo(4);
  };

  const nextFromStep4 = () => {
    if (customMode) {
      if (!customCatText.trim()) return setError(t('errCategory'));
      goTo(5);
      return;
    }
    if (!selectedCat) return setError(t('errCategory'));
    goTo(5);
  };

  const nextFromStep5 = () => {
    if (!firstName.trim()) return setError(t('errFirstName'));
    if (phoneVal.trim() && !isValidPhoneNumber(phoneCountry.dial, phoneVal)) {
      return setError(t(phoneCountry.dial === '+91' ? 'errPhone' : 'errPhoneIntl'));
    }
    const targetWaCountry = sameWhatsapp ? phoneCountry : waCountry;
    const targetWaVal = sameWhatsapp ? phoneVal : waVal;
    if (targetWaVal.trim() && !isValidPhoneNumber(targetWaCountry.dial, targetWaVal)) {
      return setError(t('errWhatsapp'));
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError(t('errEmail'));
    }
    goTo(6);
  };

  const grabLocation = async () => {
    setLocating(true);
    setError('');
    try {
      const resolved = await currentAddressDetails();
      setCoords({ lat: resolved.lat, lng: resolved.lng });
      const formatted = [resolved.area, resolved.city, resolved.state, resolved.pincode]
        .filter(Boolean)
        .join(', ');
      if (!address.trim() && formatted) {
        setAddress(formatted);
      }
    } catch (problem) {
      console.warn('No location', problem);
      setError(t('errLocation'));
    } finally {
      setLocating(false);
    }
  };

  const handlePickLogo = async (source: PhotoSource) => {
    const picked = await pickLocalPhoto('logo', source);
    if (picked) setLogoPhoto(picked);
  };

  const finishShop = async () => {
    const fee = feeText.trim() === '' ? 0 : toNumber(feeText);
    if (Number.isNaN(fee) || fee < 0) return setError(t('errAmount'));

    const chosenMode: SetupMode = mode ?? 'product';
    const shopType: ShopType = customMode
      ? chosenMode === 'product'
        ? 'general'
        : 'other-service'
      : (selectedCat?.type ?? (chosenMode === 'product' ? 'general' : 'other-service'));
    const sellsLabel = customMode
      ? customCatText.trim()
      : (selectedCat?.label[li] ?? templates[shopType].label[li]);

    const template = templates[shopType];
    const starterItems = template.starter.map((item) => ({
      id: newId(),
      name: item.name[li],
      price: item.price,
    }));

    const fullOwnerName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
    const targetWaCountry = sameWhatsapp ? phoneCountry : waCountry;
    const targetWaVal = (sameWhatsapp ? phoneVal : waVal).trim();
    const savedWhatsapp = targetWaVal ? toE164(targetWaCountry.dial, targetWaVal) : '';

    const dayOffObj = DAY_OFF_OPTIONS.find(([id]) => id === weeklyOff);
    const closedSuffix =
      weeklyOff !== 'none' && dayOffObj
        ? ` (${t('closedPrefix')} ${dayOffObj[li + 1]})`
        : '';
    const finalHours = `${openHours.trim() || '9 AM – 9 PM'}${closedSuffix}`;

    const cleanKm = radiusKm.replace(/[^\d.]/g, '');
    const rangeLabel = offersDelivery && cleanKm ? `${cleanKm} km` : '';
    const etaParts =
      chosenMode === 'service'
        ? [rangeLabel]
        : [deliveryEta.trim(), rangeLabel].filter(Boolean);
    const finalEta = offersDelivery ? etaParts.join(' · ') : '';

    const shop = {
      name: shopName.trim(),
      slug: liveSlug,
      sells: sellsLabel,
      type: shopType,
      bio: '',
      brandColor,
      logoUrl: logoPhoto?.previewUri ?? '',
      openHours: finalHours,
      isOpen: true,
      visible: true,
      address: address.trim(),
      upiId: upiId.trim(),
      whatsapp: savedWhatsapp,
      email: email.trim(),
      offersPickup,
      offersDelivery,
      deliveryFee: offersDelivery && chosenMode === 'product' ? fee : 0,
      deliveryEta: finalEta,
      lat: coords?.lat,
      lng: coords?.lng,
    };

    setBusy(true);
    setError('');
    try {
      await createShop(fullOwnerName, shop, starterItems);
    } catch (problem) {
      console.warn('Could not create the shop', problem);
      setError(t('errSetup'));
      setBusy(false);
    }
  };

  const progressPct = `${Math.round((step / TOTAL_STEPS) * 100)}%` as `${number}%`;

  return (
    <SafeAreaView style={styles.flex}>
      <Screen>
        <View style={own.topRow}>
          <LanguageSwitch />
          {step > 1 && <Text style={own.stepPill}>{t('stepOf', { n: step, total: TOTAL_STEPS })}</Text>}
        </View>

        {step > 1 && (
          <View style={own.progressTrack}>
            <View style={[own.progressFill, { width: progressPct }]} />
          </View>
        )}

        {/* Step 1: Ready prompt */}
        {step === 1 && (
          <>
            <View style={own.promptCard}>
              <View style={own.promptIcon}>
                <Ionicons name="storefront" size={40} color={GREEN} />
              </View>
              <Text style={own.promptTitle}>{t('goSetupPromptTitle')}</Text>
              <Text style={own.promptSub}>{t('goSetupPromptSub')}</Text>
              <View style={own.promptBtns}>
                <Button label={t('yesSetupNow')} onPress={() => goTo(2)} />
                <Button kind="soft" label={t('maybeLater')} onPress={() => router.push('/browse')} />
              </View>
            </View>
            <Button kind="soft" label={t('logout')} onPress={logout} />
          </>
        )}

        {/* Step 2: Shop Name & Unique Handle ONLY */}
        {step === 2 && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>{t('stepOf', { n: 2, total: TOTAL_STEPS })}</Text>
              <Text style={own.heroTitle}>{t('setupTitle')}</Text>
              <Text style={own.heroSub}>@{liveSlug || 'your-shop'}</Text>
            </View>

            <Card>
              <View style={own.fieldGroup}>
                <Field
                  label={t('shopName')}
                  value={shopName}
                  onChangeText={setShopName}
                  placeholder="Sharma Fresh Mart"
                />
                <Muted>{t('shopNameHelper')}</Muted>
              </View>

              <View style={own.fieldGroup}>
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
                <Muted>{t('shopHandleHelper')}</Muted>
                {!!liveSlug && (
                  <View style={own.slugStatusRow}>
                    {slugState === 'checking' && <Muted>{t('idChecking')}</Muted>}
                    {slugState === 'ok' && (
                      <Text style={own.slugOk}>✓ {t('idAvailable')} · @{liveSlug}</Text>
                    )}
                    {slugState === 'taken' && <Failure>✕ {t('idTaken')}</Failure>}
                    {slugState === 'invalid' && <Failure>{t('errSlug')}</Failure>}
                  </View>
                )}
              </View>

              <Failure>{error}</Failure>
              <Button label={t('continue')} onPress={nextFromStep2} />
            </Card>
            <Button kind="soft" label={t('back')} onPress={() => goTo(1)} />
          </>
        )}

        {/* Step 3: Sell items vs Offer services */}
        {step === 3 && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>{t('stepOf', { n: 3, total: TOTAL_STEPS })}</Text>
              <Text style={own.heroTitle}>{t('whatDoYouOffer')}</Text>
              <Text style={own.heroSub}>{t('whatDoYouOfferSub')}</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => pickMode('product')}
              style={({ pressed }) => [
                own.modeCard,
                mode === 'product' && own.modeCardOn,
                pressed && styles.pressed,
              ]}
            >
              <View style={[own.modeIcon, mode === 'product' && own.modeIconOn]}>
                <Ionicons name="basket" size={30} color={mode === 'product' ? '#fff' : GREEN} />
              </View>
              <View style={styles.flex}>
                <Text style={own.modeTitle}>1. {t('sellItems')}</Text>
                <Text style={own.modeExamples}>{t('sellItemsExamples')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color={colors.muted} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => pickMode('service')}
              style={({ pressed }) => [
                own.modeCard,
                mode === 'service' && own.modeCardOn,
                pressed && styles.pressed,
              ]}
            >
              <View style={[own.modeIcon, mode === 'service' && own.modeIconOn]}>
                <Ionicons name="construct" size={28} color={mode === 'service' ? '#fff' : GREEN} />
              </View>
              <View style={styles.flex}>
                <Text style={own.modeTitle}>2. {t('offerServices')}</Text>
                <Text style={own.modeExamples}>{t('offerServicesExamples')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={22} color={colors.muted} />
            </Pressable>

            <Button kind="soft" label={t('back')} onPress={() => goTo(2)} />
          </>
        )}

        {/* Step 4: Searchable sub-categories (28 item / 20 service) + custom add-up */}
        {step === 4 && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>{t('stepOf', { n: 4, total: TOTAL_STEPS })}</Text>
              <Text style={own.heroTitle}>{t('pickSubCategory')}</Text>
              <Text style={own.heroSub}>
                {mode === 'product' ? t('sellItems') : t('offerServices')} · {t('pickSubCategorySub')}
              </Text>
            </View>

            <Card>
              <View style={own.searchBox}>
                <Ionicons name="search" size={18} color={colors.muted} />
                <TextInput
                  value={catQuery}
                  onChangeText={(val) => {
                    setCatQuery(val);
                    setError('');
                  }}
                  placeholder={t('searchCategoryHint')}
                  placeholderTextColor="#9aa19e"
                  style={own.searchInput}
                />
                {!!catQuery && (
                  <Pressable accessibilityRole="button" onPress={() => setCatQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={colors.muted} />
                  </Pressable>
                )}
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCustomMode(true);
                  setSelectedCat(null);
                  if (!customCatText && catQuery.trim()) setCustomCatText(catQuery.trim());
                  setError('');
                }}
                style={[own.customCatRow, customMode && own.customCatRowOn]}
              >
                <Ionicons name="add-circle" size={20} color={GREEN} />
                <View style={styles.flex}>
                  <Text style={own.customCatTitle}>{t('addCustomCategory')}</Text>
                  {!customMode && <Muted>{t('customCategoryHint')}</Muted>}
                </View>
                {customMode && <Ionicons name="checkmark-circle" size={20} color={GREEN} />}
              </Pressable>

              {customMode && (
                <Field
                  label={t('customCategoryHint')}
                  value={customCatText}
                  onChangeText={(val) => {
                    setCustomCatText(val);
                    setError('');
                  }}
                  placeholder={mode === 'product' ? 'e.g. Organic Honey Shop' : 'e.g. Gardening'}
                  autoFocus
                />
              )}

              <View style={own.catGrid}>
                {filteredCategories.map((cat) => {
                  const active = !customMode && selectedCat?.id === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      accessibilityRole="button"
                      onPress={() => {
                        setCustomMode(false);
                        setSelectedCat(cat);
                        setError('');
                      }}
                      style={({ pressed }) => [
                        own.catTile,
                        active && own.catTileOn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={cat.icon}
                        size={18}
                        color={active ? '#fff' : OBSIDIAN}
                      />
                      <Text
                        style={[own.catTileText, active && own.catTileTextOn]}
                        numberOfLines={2}
                      >
                        {cat.label[li]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {filteredCategories.length === 0 && !customMode && (
                <Muted>{t('addCustomCategory')}</Muted>
              )}

              <Failure>{error}</Failure>
              <Button label={t('continue')} onPress={nextFromStep4} />
            </Card>
            <Button kind="soft" label={t('back')} onPress={() => goTo(3)} />
          </>
        )}

        {/* Step 5: Seller Profile (First name, Last name, Phone + Country Code, WhatsApp, Email) */}
        {step === 5 && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>{t('stepOf', { n: 5, total: TOTAL_STEPS })}</Text>
              <Text style={own.heroTitle}>{t('profileStepTitle')}</Text>
              <Text style={own.heroSub}>{t('profileStepSub')}</Text>
            </View>

            <Card>
              <View style={own.twoCol}>
                <View style={styles.flex}>
                  <Field
                    label={t('firstName')}
                    value={firstName}
                    onChangeText={(val) => {
                      setFirstName(val);
                      setError('');
                    }}
                    placeholder="Rahul"
                  />
                </View>
                <View style={styles.flex}>
                  <Field
                    label={t('lastName')}
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Sharma"
                  />
                </View>
              </View>

              <PhoneInput
                label={t(phoneCountry.dial === '+91' ? 'phone' : 'phoneIntl')}
                country={phoneCountry}
                value={phoneVal}
                onChangeCountry={(c) => {
                  setPhoneCountry(c);
                  if (sameWhatsapp) setWaCountry(c);
                  setError('');
                }}
                onChangeValue={(val) => {
                  setPhoneVal(val);
                  if (sameWhatsapp) setWaVal(val);
                  setError('');
                }}
                searchPlaceholder={t('searchCountry')}
                customTitle={t('customCountryCode')}
                customHint={t('customCountryHint')}
                applyLabel={t('applyCode')}
                noResultsLabel={t('noCountryMatch')}
              />

              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: sameWhatsapp }}
                onPress={() => {
                  const next = !sameWhatsapp;
                  setSameWhatsapp(next);
                  if (next) {
                    setWaCountry(phoneCountry);
                    setWaVal(phoneVal);
                  }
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
                <PhoneInput
                  label={t('whatsappOptional')}
                  country={waCountry}
                  value={waVal}
                  onChangeCountry={(c) => {
                    setWaCountry(c);
                    setError('');
                  }}
                  onChangeValue={(val) => {
                    setWaVal(val);
                    setError('');
                  }}
                  searchPlaceholder={t('searchCountry')}
                  customTitle={t('customCountryCode')}
                  customHint={t('customCountryHint')}
                  applyLabel={t('applyCode')}
                  noResultsLabel={t('noCountryMatch')}
                />
              )}

              <Field
                label={t('emailOptional')}
                value={email}
                onChangeText={(val) => {
                  setEmail(val);
                  setError('');
                }}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="you@example.com"
              />

              <Failure>{error}</Failure>
              <Button label={t('continue')} onPress={nextFromStep5} />
            </Card>
            <Button kind="soft" label={t('back')} onPress={() => goTo(4)} />
          </>
        )}

        {/* Step 6: Brand Color, Logo, Timings, Delivery/Range, UPI & Location -> Open my shop */}
        {step === 6 && (
          <>
            <View style={own.hero}>
              <Text style={own.heroEyebrow}>{t('stepOf', { n: 6, total: TOTAL_STEPS })}</Text>
              <Text style={own.heroTitle}>{t('finishStepTitle')}</Text>
              <Text style={own.heroSub}>{t('finishStepSub')}</Text>
            </View>

            {/* Branding + Optional Logo/Front Photo */}
            <Card>
              <View style={own.previewStrip}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPhotoPickerOpen(true)}
                  style={[own.previewDot, { backgroundColor: brandColor }]}
                >
                  {logoPhoto ? (
                    <Image source={{ uri: logoPhoto.previewUri }} style={own.previewImg} />
                  ) : (
                    <Ionicons name="camera" size={20} color="#fff" />
                  )}
                </Pressable>
                <View style={styles.flex}>
                  <Text style={styles.title}>{shopName.trim() || 'Your Shop'}</Text>
                  <Muted>
                    @{liveSlug} · {customMode ? customCatText.trim() : selectedCat?.label[li]}
                  </Muted>
                </View>
                <Button
                  small
                  kind="soft"
                  label={t(logoPhoto ? 'changeLogoPhoto' : 'addLogoPhoto')}
                  onPress={() => setPhotoPickerOpen(true)}
                />
              </View>
              <Muted>{t('shopFrontPhoto')}</Muted>
              <Text style={styles.label}>{t('brandColor')}</Text>
              <ColorPicker value={brandColor} onChange={setBrandColor} />
            </Card>

            {/* Store Timings & Weekly Off */}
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
              <Field
                label={t('openHours')}
                value={openHours}
                onChangeText={setOpenHours}
                placeholder="9 AM – 9 PM"
              />
              <Text style={styles.label}>{t('weeklyOff')}</Text>
              <View style={own.rowWrap}>
                {DAY_OFF_OPTIONS.map(([id, en, hi]) => {
                  const active = weeklyOff === id;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      onPress={() => setWeeklyOff(id)}
                      style={[own.preset, active && own.presetOn]}
                    >
                      <Text style={[own.presetText, active && own.presetTextOn]}>
                        {lang === 'hi' ? hi : en}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            {/* Pickup / Delivery or At-Shop / Home Visits + up to 10 km+ range */}
            <Card>
              <Heading>{t('fulfillmentTitle')}</Heading>
              <View style={own.rowWrap}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOffersPickup((v) => !v)}
                  style={[own.preset, offersPickup && own.presetOn]}
                >
                  <Text style={[own.presetText, offersPickup && own.presetTextOn]}>
                    {offersPickup ? '✓ ' : ''}{t(mode === 'service' ? 'atShopService' : 'pickup')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOffersDelivery((v) => !v)}
                  style={[own.preset, offersDelivery && own.presetOnGreen]}
                >
                  <Text style={[own.presetText, offersDelivery && own.presetTextOn]}>
                    {offersDelivery ? '✓ ' : ''}{t(mode === 'service' ? 'visitsHome' : 'delivery')}
                  </Text>
                </Pressable>
              </View>

              {offersDelivery && (
                <>
                  <Text style={styles.label}>
                    {t(mode === 'service' ? 'serviceRadius' : 'deliveryRadius')}
                  </Text>
                  <View style={own.rowWrap}>
                    {RADIUS_PRESETS.map((km) => {
                      const active = !customRadius && radiusKm === km;
                      return (
                        <Pressable
                          key={km}
                          accessibilityRole="button"
                          onPress={() => {
                            setCustomRadius(false);
                            setRadiusKm(km);
                          }}
                          style={[own.preset, active && own.presetOnGreen]}
                        >
                          <Text style={[own.presetText, active && own.presetTextOn]}>
                            {km} km
                          </Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setCustomRadius(true)}
                      style={[own.preset, customRadius && own.presetOn]}
                    >
                      <Text style={[own.presetText, customRadius && own.presetTextOn]}>
                        {t('customTaxBtn')}
                      </Text>
                    </Pressable>
                  </View>
                  {customRadius && (
                    <Field
                      label={t('customKmHint')}
                      value={radiusKm}
                      onChangeText={(val) => setRadiusKm(val.replace(/[^\d.]/g, '').slice(0, 5))}
                      keyboardType="decimal-pad"
                      placeholder="10"
                    />
                  )}

                  {mode !== 'service' && (
                    <>
                      <Text style={styles.label}>{t('deliveryFee')}</Text>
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
                      <Field
                        label={t('deliveryEta')}
                        value={deliveryEta}
                        onChangeText={setDeliveryEta}
                        placeholder="25 min"
                      />
                    </>
                  )}
                </>
              )}
            </Card>

            {/* Optional UPI ID */}
            <Card>
              <Field
                label={t('upiOptionalLater')}
                value={upiId}
                onChangeText={setUpiId}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="name@upi"
              />
            </Card>

            {/* Shop Location: BOTH Live GPS & Manual Address + Map Preview */}
            <Card>
              <Heading>{t('shopLocationOpt')}</Heading>
              <Muted>{t('locationExplain')}</Muted>
              <Button
                small
                kind={coords ? 'primary' : 'soft'}
                label={locating ? t('wait') : coords ? `✓ ${t('locationSaved')}` : t('useLiveGpsShop')}
                onPress={grabLocation}
                disabled={locating}
              />
              {coords && (
                <>
                  <View style={own.mapPreviewBox}>
                    <ShopMap
                      center={coords}
                      pins={[
                        {
                          id: 'new-shop',
                          lat: coords.lat,
                          lng: coords.lng,
                          title: shopName.trim() || 'Shop',
                          badge: shopName.trim() || 'Shop',
                          color: brandColor,
                          highlight: true,
                        },
                      ]}
                      onOpen={() => {}}
                    />
                  </View>
                  <View style={own.pinBadge}>
                    <Ionicons name="location" size={16} color={GREEN} />
                    <Text style={own.pinText}>
                      {t('liveLocationPinned', {
                        lat: coords.lat.toFixed(4),
                        lng: coords.lng.toFixed(4),
                      })}
                    </Text>
                    <Pressable accessibilityRole="button" onPress={() => setCoords(undefined)} hitSlop={8}>
                      <Text style={own.pinClear}>{t('clearLocation')}</Text>
                    </Pressable>
                  </View>
                </>
              )}
              <Field
                label={t('address')}
                value={address}
                onChangeText={setAddress}
                placeholder="Main Market, Sector 14, City"
                multiline
              />
              <Muted>{t('manualAddressLater')}</Muted>
            </Card>

            <Failure>{error}</Failure>
            <Button label={busy ? t('wait') : t('openShop')} onPress={finishShop} disabled={busy} />
            <Button kind="soft" label={t('back')} onPress={() => goTo(5)} disabled={busy} />
          </>
        )}
      </Screen>
      <UploadSourceModal
        visible={photoPickerOpen}
        onClose={() => setPhotoPickerOpen(false)}
        onSelect={handlePickLogo}
      />
    </SafeAreaView>
  );
}

const own = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepPill: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
    backgroundColor: colors.soft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.line,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: GREEN,
  },
  hero: {
    backgroundColor: OBSIDIAN,
    borderRadius: 20,
    padding: 18,
    gap: 4,
  },
  heroEyebrow: { color: '#22c55e', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  heroSub: { color: '#9ca3af', fontSize: 13, fontWeight: '600' },
  fieldGroup: { gap: 4 },
  slugStatusRow: { paddingVertical: 2 },
  slugOk: { fontSize: 12, fontWeight: '700', color: GREEN },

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
  promptBtns: { width: '100%', gap: 10, marginTop: 4 },

  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  modeCardOn: { borderColor: GREEN, backgroundColor: '#f0fdf4' },
  modeIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeIconOn: { backgroundColor: GREEN },
  modeTitle: { fontSize: 17, fontWeight: '900', color: OBSIDIAN },
  modeExamples: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 2 },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 15, color: colors.text },
  customCatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  customCatRowOn: { borderColor: GREEN, borderWidth: 1.5 },
  customCatTitle: { fontSize: 14, fontWeight: '800', color: OBSIDIAN },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catTile: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  catTileOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  catTileText: { flex: 1, fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  catTileTextOn: { color: '#fff' },

  twoCol: { flexDirection: 'row', gap: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  checkLabel: { fontSize: 14, fontWeight: '600', color: colors.text },

  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  previewDot: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  previewImg: { width: 48, height: 48, borderRadius: 14 },
  mapPreviewBox: {
    height: 150,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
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
  pinBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pinText: { flex: 1, fontSize: 12, fontWeight: '700', color: GREEN },
  pinClear: { fontSize: 12, fontWeight: '800', color: colors.danger },
});
