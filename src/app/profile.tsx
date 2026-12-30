import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { currentAddressDetails } from '../location';
import { newId } from '../logic';
import { PhotoSource, pickAndUploadPhoto } from '../media';
import { UploadSourceModal } from '../photo-picker';
import { AddressCategory, SavedAddress, useStore } from '../store';
import { Button, Card, colors, DeleteButton, Failure, Field, Heading, LanguageSwitch, Muted, Screen, styles } from '../ui';
import { ViewerNav } from '../viewer-nav';
import { VoiceNoteControl } from '../voice-note';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';
const MAX_DIRECTIONS = 100;

const CATEGORY_META: Record<AddressCategory, { icon: keyof typeof Ionicons.glyphMap; key: 'addrHome' | 'addrWork' | 'addrFamily' | 'addrCustom' }> = {
  home: { icon: 'home-outline', key: 'addrHome' },
  work: { icon: 'briefcase-outline', key: 'addrWork' },
  family: { icon: 'people-outline', key: 'addrFamily' },
  custom: { icon: 'bookmark-outline', key: 'addrCustom' },
};

/** Viewer / Buyer settings: personal info, full delivery addresses (GPS, photo, directions, voice), orders & logout. */
export default function ViewerProfileScreen() {
  const {
    t,
    data,
    isViewer,
    viewerProfile,
    updateViewerProfile,
    saveAddress,
    deleteAddress,
    selectAddress,
    logout,
  } = useStore();
  const isSellerNoShop = !!data && !data.shop;
  const isSignedIn = isViewer || !!data;

  const [name, setName] = useState(viewerProfile.name);
  const [phone, setPhone] = useState(viewerProfile.phone);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  // Full Delivery Address form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [category, setCategory] = useState<AddressCategory>('home');
  const [customLabel, setCustomLabel] = useState('');
  const [country, setCountry] = useState('India');
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [houseNo, setHouseNo] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState('');
  const [landmarkPhotoUrl, setLandmarkPhotoUrl] = useState('');
  const [directions, setDirections] = useState('');
  const [voiceNoteUri, setVoiceNoteUri] = useState<string | undefined>();
  const [voiceNoteSeconds, setVoiceNoteSeconds] = useState<number | undefined>();
  const [coords, setCoords] = useState<{ lat: number; lng: number } | undefined>();
  const [isDefault, setIsDefault] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);
  const [addrErr, setAddrErr] = useState('');

  const saveProfile = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits && !/^\d{10}$/.test(digits)) {
      setProfileMsg('');
      return setProfileErr(t('errPhone'));
    }
    updateViewerProfile({ name: name.trim(), phone: digits });
    setPhone(digits);
    setProfileErr('');
    setProfileMsg(t('saved'));
    setTimeout(() => setProfileMsg(''), 2000);
  };

  const resetForm = () => {
    setEditingId('');
    setCategory('home');
    setCustomLabel('');
    setCountry('India');
    setStateName('');
    setCity('');
    setPincode('');
    setHouseNo('');
    setStreet('');
    setArea('');
    setLandmarkPhotoUrl('');
    setDirections('');
    setVoiceNoteUri(undefined);
    setVoiceNoteSeconds(undefined);
    setCoords(undefined);
    setLocMsg('');
    setAddrErr('');
  };

  const openNewAddress = () => {
    resetForm();
    setIsDefault(viewerProfile.addresses.length === 0);
    setFormOpen(true);
  };

  const openEditAddress = (addr: SavedAddress) => {
    setEditingId(addr.id);
    setCategory(addr.category);
    setCustomLabel(addr.category === 'custom' ? addr.label : '');
    setCountry(addr.country || 'India');
    setStateName(addr.state ?? '');
    setCity(addr.city ?? '');
    setPincode(addr.pincode ?? '');
    setHouseNo(addr.houseNo ?? addr.address ?? '');
    setStreet(addr.street ?? '');
    setArea(addr.area ?? '');
    setLandmarkPhotoUrl(addr.landmarkPhotoUrl ?? '');
    setDirections(addr.directions ?? '');
    setVoiceNoteUri(addr.voiceNoteUri);
    setVoiceNoteSeconds(addr.voiceNoteSeconds);
    setCoords(addr.lat !== undefined && addr.lng !== undefined ? { lat: addr.lat, lng: addr.lng } : undefined);
    setIsDefault(!!addr.isDefault);
    setLocMsg('');
    setAddrErr('');
    setFormOpen(true);
  };

  const detectCurrentLocation = async () => {
    setLocating(true);
    setLocMsg('');
    try {
      const resolved = await currentAddressDetails();
      setCoords({ lat: resolved.lat, lng: resolved.lng });
      if (resolved.country) setCountry(resolved.country);
      if (resolved.state) setStateName(resolved.state);
      if (resolved.city) setCity(resolved.city);
      if (resolved.area) setArea(resolved.area);
      if (resolved.pincode) setPincode(resolved.pincode);
      setLocMsg(
        resolved.city || resolved.state || resolved.area
          ? t('locationAutoFilled')
          : t('locationUnavailable'),
      );
    } catch (problem) {
      console.warn('Could not detect address', problem);
      setLocMsg(t('locationUnavailable'));
    } finally {
      setLocating(false);
    }
  };

  const handlePickLandmark = async (source: PhotoSource) => {
    setUploadingPhoto(true);
    try {
      const url = await pickAndUploadPhoto('buyer-landmarks', 'item', source);
      if (url) setLandmarkPhotoUrl(url);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const submitAddress = () => {
    if (category === 'custom' && !customLabel.trim()) return setAddrErr(t('errCustomLabel'));
    if (!houseNo.trim()) return setAddrErr(t('errHouseRequired'));

    const label = category === 'custom' ? customLabel.trim() : t(CATEGORY_META[category].key);
    const fullFormatted = [
      houseNo.trim(),
      street.trim(),
      area.trim(),
      city.trim(),
      [stateName.trim(), pincode.trim()].filter(Boolean).join(' '),
      country.trim(),
    ]
      .filter(Boolean)
      .join(', ');

    saveAddress({
      id: editingId || newId(),
      category,
      label,
      address: fullFormatted,
      houseNo: houseNo.trim(),
      street: street.trim() || undefined,
      area: area.trim() || undefined,
      city: city.trim() || undefined,
      state: stateName.trim() || undefined,
      country: country.trim() || undefined,
      pincode: pincode.trim() || undefined,
      landmarkPhotoUrl: landmarkPhotoUrl || undefined,
      directions: directions.trim() || undefined,
      voiceNoteUri,
      voiceNoteSeconds,
      lat: coords?.lat,
      lng: coords?.lng,
      isDefault,
    });
    setFormOpen(false);
    resetForm();
  };

  const handleLogout = () => {
    logout();
    // Defer navigation one tick so Stack.Protected releases the /login guard first.
    setTimeout(() => router.replace('/login'), 0);
  };

  return (
    <View style={styles.flex}>
      <Stack.Screen
        options={{
          title: t('mySettings'),
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('back')}
              hitSlop={10}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/browse'))}
              style={{ paddingHorizontal: 8, paddingVertical: 4 }}
            >
              <Ionicons name="arrow-back" size={22} color={colors.primary} />
            </Pressable>
          ),
        }}
      />
      <Screen>
      {/* Profile header */}
      <View style={own.hero}>
        <View style={own.avatar}>
          <Ionicons name="person" size={28} color={OBSIDIAN} />
        </View>
        <View style={styles.flex}>
          <Text style={own.heroName}>{viewerProfile.name || t('buyer')}</Text>
          <Text style={own.heroSub}>
            {viewerProfile.phone
              ? `+91 ${viewerProfile.phone}`
              : viewerProfile.email || t('continueAsGuest')}
          </Text>
        </View>
      </View>

      {/* Personal Details */}
      <Card>
        <Heading>{t('personalInfo')}</Heading>
        <Field label={t('yourName')} value={name} onChangeText={setName} placeholder="Rahul Sharma" />
        <Field
          label={t('phone')}
          value={phone}
          onChangeText={(val) => setPhone(val.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={10}
          placeholder="9876543210"
        />
        <Failure>{profileErr}</Failure>
        {!!profileMsg && <Text style={own.savedText}>{profileMsg}</Text>}
        <Button label={t('save')} onPress={saveProfile} />
      </Card>

      {/* Saved Addresses */}
      <Card>
        <View style={own.sectionHead}>
          <Heading>{t('savedAddresses')}</Heading>
          <Button small kind="soft" label={`+ ${t('addAddress')}`} onPress={openNewAddress} />
        </View>

        {viewerProfile.addresses.length === 0 && !formOpen && (
          <Muted>{t('noSavedAddresses')}</Muted>
        )}

        {viewerProfile.addresses.map((addr) => {
          const active = viewerProfile.selectedAddressId === addr.id || addr.isDefault;
          return (
            <View key={addr.id} style={[own.addrCard, active && own.addrCardOn]}>
              <View style={own.addrTop}>
                {addr.landmarkPhotoUrl ? (
                  <Image source={{ uri: addr.landmarkPhotoUrl }} style={own.addrThumb} resizeMode="cover" />
                ) : (
                  <View style={[own.addrIcon, active && { backgroundColor: '#dcfce7' }]}>
                    <Ionicons
                      name={CATEGORY_META[addr.category].icon}
                      size={18}
                      color={active ? GREEN : OBSIDIAN}
                    />
                  </View>
                )}
                <View style={styles.flex}>
                  <View style={own.addrTitleRow}>
                    <Text style={styles.title}>{addr.label}</Text>
                    {active && <Text style={own.defaultPill}>{t('defaultBadge')}</Text>}
                  </View>
                  <Muted>{addr.address}</Muted>
                  {!!addr.directions && <Muted>{`↳ ${addr.directions}`}</Muted>}
                  {!!addr.voiceNoteUri && (
                    <View style={own.voiceBadge}>
                      <Ionicons name="mic" size={12} color={GREEN} />
                      <Text style={own.voiceBadgeText}>{t('voiceSaved', { s: addr.voiceNoteSeconds ?? 1 })}</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={own.addrActions}>
                {!active && (
                  <Button small kind="soft" label={t('setAsDefault')} onPress={() => selectAddress(addr.id)} />
                )}
                <Button small kind="soft" label={t('updateRecord')} onPress={() => openEditAddress(addr)} />
                <DeleteButton small onConfirm={() => deleteAddress(addr.id)} />
              </View>
            </View>
          );
        })}

        {formOpen && (
          <View style={own.form}>
            <Heading>{t(editingId ? 'editAddress' : 'addAddress')}</Heading>

            {/* 1. Use current location to auto-fill Country, State, City, Area, PIN */}
            <Pressable
              accessibilityRole="button"
              disabled={locating}
              onPress={detectCurrentLocation}
              style={({ pressed }) => [own.gpsBtn, (pressed || locating) && styles.pressed]}
            >
              <Ionicons name="locate" size={18} color="#fff" />
              <Text style={own.gpsBtnText}>{locating ? t('locating') : t('detectLocation')}</Text>
            </Pressable>
            {!!locMsg && <Muted>{locMsg}</Muted>}

            {/* 2. Country / Region */}
            <Field label={t('country')} value={country} onChangeText={setCountry} placeholder="India" />

            {/* 3. House / Flat no. & Building / Street */}
            <Field
              label={t('houseFlatNo')}
              placeholder={t('houseFlatHint')}
              value={houseNo}
              onChangeText={setHouseNo}
            />
            <Field
              label={t('buildingStreet')}
              placeholder={t('buildingStreetHint')}
              value={street}
              onChangeText={setStreet}
            />

            {/* 4. Area (picked up by current location, editable) */}
            <Field
              label={t('areaLocality')}
              placeholder={t('areaHint')}
              value={area}
              onChangeText={setArea}
            />

            {/* 5. City + State row & PIN code (clean Shopify-style layout) */}
            <View style={own.twoCol}>
              <View style={styles.flex}>
                <Field label={t('city')} value={city} onChangeText={setCity} placeholder="Patna" />
              </View>
              <View style={styles.flex}>
                <Field label={t('state')} value={stateName} onChangeText={setStateName} placeholder="Bihar" />
              </View>
            </View>
            <Field
              label={t('pincode')}
              value={pincode}
              onChangeText={(val) => setPincode(val.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="800001"
            />

            {/* 6. Save address category + custom name */}
            <Text style={styles.label}>{t('customLabel')}</Text>
            <View style={own.catRow}>
              {(['home', 'work', 'family', 'custom'] as AddressCategory[]).map((cat) => {
                const on = category === cat;
                return (
                  <Pressable
                    key={cat}
                    accessibilityRole="button"
                    onPress={() => setCategory(cat)}
                    style={[own.catChip, on && own.catChipOn]}
                  >
                    <Ionicons name={CATEGORY_META[cat].icon} size={14} color={on ? '#fff' : OBSIDIAN} />
                    <Text style={[own.catText, on && own.catTextOn]}>{t(CATEGORY_META[cat].key)}</Text>
                  </Pressable>
                );
              })}
            </View>
            {category === 'custom' && (
              <Field
                label={t('customLabel')}
                placeholder={t('customLabelHint')}
                value={customLabel}
                onChangeText={setCustomLabel}
              />
            )}

            {/* 7. Landmark photo for rider (camera button only — no URL pasting!) */}
            <View style={own.riderBlock}>
              <Text style={own.riderLabel}>{t('landmarkPhoto')}</Text>
              <Muted>{t('landmarkPhotoSub')}</Muted>
              <View style={own.photoFrame}>
                {landmarkPhotoUrl ? (
                  <Image source={{ uri: landmarkPhotoUrl }} style={own.photoImg} resizeMode="cover" />
                ) : (
                  <View style={[own.photoImg, own.photoEmpty]}>
                    <Ionicons name="camera-outline" size={28} color={colors.muted} />
                  </View>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={uploadingPhoto}
                  onPress={() => setPhotoPickerOpen(true)}
                  style={({ pressed }) => [own.photoCamBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="camera" size={16} color="#fff" />
                  <Text style={own.photoCamText}>{uploadingPhoto ? t('wait') : t('pickPhoto')}</Text>
                </Pressable>
                {!!landmarkPhotoUrl && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('removePhoto')}
                    onPress={() => setLandmarkPhotoUrl('')}
                    style={own.photoDelBtn}
                  >
                    <Ionicons name="trash-outline" size={15} color="#fff" />
                  </Pressable>
                )}
              </View>
            </View>

            {/* 8. Directions to reach (100 char limit with live counter) */}
            <View style={own.riderBlock}>
              <View style={own.dirHead}>
                <Text style={own.riderLabel}>{t('directionsToReach')}</Text>
                <Text style={[own.counter, directions.length >= MAX_DIRECTIONS && { color: colors.danger }]}>
                  {`${directions.length} / ${MAX_DIRECTIONS}`}
                </Text>
              </View>
              <TextInput
                accessibilityLabel={t('directionsToReach')}
                placeholder={t('directionsHint')}
                placeholderTextColor="#9aa19e"
                value={directions}
                onChangeText={(val) => setDirections(val.slice(0, MAX_DIRECTIONS))}
                maxLength={MAX_DIRECTIONS}
                multiline
                style={own.dirInput}
              />
            </View>

            {/* 9. Voice message for rider */}
            <View style={own.riderBlock}>
              <Text style={own.riderLabel}>{t('voiceNoteTitle')}</Text>
              <VoiceNoteControl
                uri={voiceNoteUri}
                seconds={voiceNoteSeconds}
                onChange={({ uri, seconds }) => {
                  setVoiceNoteUri(uri);
                  setVoiceNoteSeconds(seconds);
                }}
              />
            </View>

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isDefault }}
              onPress={() => setIsDefault((v) => !v)}
              style={own.checkRow}
            >
              <Ionicons
                name={isDefault ? 'checkbox' : 'square-outline'}
                size={22}
                color={isDefault ? GREEN : colors.muted}
              />
              <Text style={own.checkText}>{t('setAsDefault')}</Text>
            </Pressable>

            <Failure>{addrErr}</Failure>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label={t('save')} onPress={submitAddress} />
              </View>
              <View style={styles.flex}>
                <Button kind="soft" label={t('back')} onPress={() => setFormOpen(false)} />
              </View>
            </View>
          </View>
        )}
      </Card>

      {isViewer && (
        <Button kind="soft" label={t('myOrders')} onPress={() => router.push('/my-orders')} />
      )}

      <Card>
        <Heading>{t('language')}</Heading>
        <LanguageSwitch />
      </Card>

      {isSellerNoShop && (
        <Button label={t('setupTitle')} onPress={() => router.replace('/setup')} />
      )}

      {isSignedIn ? (
        <Button kind="danger" label={t('logout')} onPress={handleLogout} />
      ) : (
        <Button label={t('signIn')} onPress={() => router.push('/login')} />
      )}
      <View style={{ height: 78 }} />
    </Screen>
    <ViewerNav />
    <UploadSourceModal
      visible={photoPickerOpen}
      onClose={() => setPhotoPickerOpen(false)}
      onSelect={handlePickLandmark}
    />
  </View>
  );
}

const own = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: OBSIDIAN,
    borderRadius: 20,
    padding: 16,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#22c55e',
  },
  heroName: { color: '#fff', fontSize: 20, fontWeight: '800' },
  heroSub: { color: '#9ca3af', fontSize: 13, fontWeight: '600' },
  savedText: { color: GREEN, fontSize: 13, fontWeight: '800' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  addrCard: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  addrCardOn: { borderColor: GREEN, backgroundColor: '#f0fdf4' },
  addrTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  addrThumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.card },
  addrIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  defaultPill: {
    fontSize: 10,
    fontWeight: '800',
    color: GREEN,
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  voiceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: '#dcfce7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    marginTop: 2,
  },
  voiceBadgeText: { fontSize: 11, fontWeight: '700', color: GREEN },
  addrActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  form: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: OBSIDIAN,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  gpsBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  twoCol: { flexDirection: 'row', gap: 10 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  catChipOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  catText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  catTextOn: { color: '#fff' },

  riderBlock: { gap: 6, marginTop: 2 },
  riderLabel: { fontSize: 14, fontWeight: '800', color: OBSIDIAN },
  photoFrame: { position: 'relative', borderRadius: 12, overflow: 'hidden' },
  photoImg: { width: '100%', height: 140, borderRadius: 12, backgroundColor: colors.card },
  photoEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  photoCamBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(17,24,39,0.88)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  photoCamText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  photoDelBtn: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(180,35,24,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  dirHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { fontSize: 12, fontWeight: '700', color: colors.muted },
  dirInput: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: colors.text,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2 },
  checkText: { fontSize: 14, fontWeight: '600', color: OBSIDIAN },
});
