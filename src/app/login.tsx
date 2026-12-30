import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ComponentProps, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { online, testLogin } from '../backend';
import { CountryCode, DEFAULT_COUNTRY, isValidPhoneNumber, toE164 } from '../country-codes';
import { PhoneInput } from '../phone-input';
import { Role, useStore } from '../store';
import { Button, colors, Failure, Field, LanguageSwitch, Muted, Screen, styles } from '../ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

type AuthMode = 'signin' | 'signup';

function RoleCard({
  icon,
  title,
  line,
  onPress,
  busy,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  line: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.card, own.roleCard, (pressed || busy) && styles.pressed]}
    >
      <View style={own.roleIcon}>
        <Ionicons name={icon} size={32} color={GREEN} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.big}>{title}</Text>
        <Muted>{line}</Muted>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.muted} />
    </Pressable>
  );
}

/** Unified Sign in / Sign up Auth screen. On Sign up, asks Buyer vs Seller after phone entry. */
export default function Login() {
  const { t, startLogin, confirmCode, startGoogleLogin, hasLocalShop } = useStore();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [signInRole, setSignInRole] = useState<Role>('customer');
  const [pendingProvider, setPendingProvider] = useState<'phone' | 'google'>('phone');
  const [country, setCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState(false);
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [pickRole, setPickRole] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (task: () => Promise<void>, failure: 'errSend' | 'errCode' | 'errLogin' | 'errGoogle') => {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (problem) {
      setError(`${t(failure)} (${(problem as { message?: string })?.message ?? String(problem)})`);
    } finally {
      setBusy(false);
    }
  };

  const completeGoogleAuth = async (targetRole: Role) => {
    const outcome = await startGoogleLogin(targetRole);
    if (outcome === 'in') {
      router.replace(targetRole === 'customer' ? '/browse' : '/');
    }
  };

  const fullPhone = toE164(country.dial, phone);
  const displayPhone = `${country.dial} ${phone}`;

  const completeAuth = async (targetRole: Role) => {
    const outcome = await startLogin(fullPhone, targetRole);
    if (outcome === 'code') {
      setCodeSent(true);
      return;
    }
    router.replace(targetRole === 'customer' ? '/browse' : '/');
  };

  const submitGoogle = () => {
    setError('');
    setPhoneError(false);
    if (mode === 'signup') {
      setPendingProvider('google');
      setPickRole(true);
      return;
    }
    void run(() => completeGoogleAuth(signInRole), 'errGoogle');
  };

  const submitPhone = () => {
    if (!isValidPhoneNumber(country.dial, phone)) {
      setPhoneError(true);
      return setError(t(country.dial === '+91' ? 'errPhone' : 'errPhoneIntl'));
    }
    setPhoneError(false);
    setError('');
    if (mode === 'signup') {
      // Prevent duplicate sign-ups: if this phone already has a shop, sign straight in.
      if (!online && hasLocalShop(fullPhone)) {
        void run(() => completeAuth('shop'), 'errLogin');
        return;
      }
      // After phone entry on Sign up, ask whether they are joining as a Buyer or Seller.
      setPendingProvider('phone');
      setPickRole(true);
      return;
    }
    void run(() => completeAuth(signInRole), testLogin || !online ? 'errLogin' : 'errSend');
  };

  const chooseSignUpRole = (role: Role) => {
    setSignInRole(role);
    if (pendingProvider === 'google') {
      void run(() => completeGoogleAuth(role), 'errGoogle');
      return;
    }
    void run(() => completeAuth(role), testLogin || !online ? 'errLogin' : 'errSend');
  };

  const verify = () => {
    if (!/^\d{6}$/.test(code)) return setError(t('errCodeShort'));
    const role: Role = online ? signInRole : 'shop';
    void run(async () => {
      await confirmCode(fullPhone, code, role);
      router.replace(role === 'customer' ? '/browse' : '/');
    }, 'errCode');
  };

  const restart = () => {
    setCodeSent(false);
    setPickRole(false);
    setCode('');
    setError('');
  };

  return (
    <SafeAreaView style={styles.flex}>
      <Screen>
        <View style={own.topRow}>
          <LanguageSwitch />
        </View>

        <View style={own.hero}>
          <View style={own.logo}>
            <Ionicons name="storefront" size={38} color={OBSIDIAN} />
          </View>
          <Text style={own.brandTitle}>Shopper</Text>
          <Text style={own.brandSub}>{t('authSubtitle')}</Text>
        </View>

        {codeSent ? (
          <View style={own.formCard}>
            <Muted>{t('codeSentTo', { phone: displayPhone })}</Muted>
            <Field
              key="code"
              label={t('code')}
              value={code}
              onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
            />
            <Failure>{error}</Failure>
            <Button label={busy ? t('wait') : t('verify')} onPress={verify} disabled={busy} />
            <Button kind="soft" label={t('changeNumber')} disabled={busy} onPress={restart} />
          </View>
        ) : pickRole ? (
          <View style={own.roleSection}>
            <Text style={own.stepHeading}>{t('areYouBuyerOrSeller')}</Text>
            <Muted>{t('chooseRoleNote')}</Muted>
            <RoleCard
              icon="bag-handle"
              title={t('buyer')}
              line={t('buyerLine')}
              busy={busy}
              onPress={() => chooseSignUpRole('customer')}
            />
            <RoleCard
              icon="storefront"
              title={t('seller')}
              line={t('sellerLine')}
              busy={busy}
              onPress={() => chooseSignUpRole('shop')}
            />
            <Failure>{error}</Failure>
            <Button kind="soft" label={t('back')} disabled={busy} onPress={() => setPickRole(false)} />
          </View>
        ) : (
          <View style={own.formCard}>
            <View style={own.tabs}>
              {(['signin', 'signup'] as AuthMode[]).map((item) => {
                const active = mode === item;
                return (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setMode(item);
                      setError('');
                      setPhoneError(false);
                    }}
                    style={[own.tab, active && own.tabActive]}
                  >
                    <Text style={[own.tabText, active && own.tabTextActive]}>
                      {t(item === 'signin' ? 'authSignIn' : 'authSignUp')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {online && (
              <>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={submitGoogle}
                  style={({ pressed }) => [own.googleBtn, (pressed || busy) && styles.pressed]}
                >
                  <Ionicons name="logo-google" size={18} color={OBSIDIAN} />
                  <Text style={own.googleBtnText}>{busy ? t('wait') : t('continueWithGoogle')}</Text>
                </Pressable>
                <View style={own.orRow}>
                  <View style={own.orLine} />
                  <Text style={own.orText}>{t('orUsePhone')}</Text>
                  <View style={own.orLine} />
                </View>
              </>
            )}

            <PhoneInput
              label={t(country.dial === '+91' ? 'phone' : 'phoneIntl')}
              country={country}
              value={phone}
              hasError={phoneError}
              onChangeCountry={(next) => {
                setCountry(next);
                setPhoneError(false);
                setError('');
              }}
              onChangeValue={(next) => {
                setPhone(next);
                if (phoneError) {
                  setPhoneError(false);
                  setError('');
                }
              }}
              searchPlaceholder={t('searchCountry')}
              customTitle={t('customCountryCode')}
              customHint={t('customCountryHint')}
              applyLabel={t('applyCode')}
              noResultsLabel={t('noCountryMatch')}
            />

            {mode === 'signin' && (
              <View style={own.roleMiniRow}>
                {(['customer', 'shop'] as Role[]).map((r) => {
                  const active = signInRole === r;
                  return (
                    <Pressable
                      key={r}
                      accessibilityRole="button"
                      onPress={() => setSignInRole(r)}
                      style={[own.roleMini, active && own.roleMiniActive]}
                    >
                      <Ionicons
                        name={r === 'customer' ? 'bag-handle-outline' : 'storefront-outline'}
                        size={15}
                        color={active ? '#fff' : OBSIDIAN}
                      />
                      <Text style={[own.roleMiniText, active && own.roleMiniTextActive]}>
                        {t(r === 'customer' ? 'buyer' : 'seller')}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <Failure>{error}</Failure>

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={submitPhone}
              style={({ pressed }) => [own.primaryBtn, (pressed || busy) && styles.pressed]}
            >
              <Text style={own.primaryBtnText}>
                {busy
                  ? t('wait')
                  : mode === 'signup'
                    ? t('continue')
                    : t(online && !testLogin ? 'sendCode' : 'authSignIn')}
              </Text>
            </Pressable>

            {(testLogin || !online) && <Muted>{t(testLogin ? 'testNote' : 'demoNote')}</Muted>}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/browse')}
          style={({ pressed }) => [own.guestLink, pressed && styles.pressed]}
        >
          <Text style={own.guestText}>{t('continueAsGuest')}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.muted} />
        </Pressable>
      </Screen>
    </SafeAreaView>
  );
}

const own = StyleSheet.create({
  topRow: { alignItems: 'flex-start' },
  hero: {
    backgroundColor: OBSIDIAN,
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#22c55e',
  },
  brandTitle: { color: '#fff', fontSize: 28, fontWeight: '900' },
  brandSub: { color: '#9ca3af', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  formCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: OBSIDIAN },
  tabText: { fontSize: 14, fontWeight: '800', color: '#4b5563' },
  tabTextActive: { color: '#fff' },
  roleMiniRow: { flexDirection: 'row', gap: 8 },
  roleMini: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  roleMiniActive: { backgroundColor: GREEN, borderColor: GREEN },
  roleMiniText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  roleMiniTextActive: { color: '#fff' },
  primaryBtn: {
    backgroundColor: OBSIDIAN,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 14,
    paddingVertical: 14,
  },
  googleBtnText: { color: OBSIDIAN, fontSize: 15, fontWeight: '800' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.line },
  orText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  roleSection: { gap: 10 },
  stepHeading: { fontSize: 22, fontWeight: '800', color: OBSIDIAN },
  roleCard: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 20, paddingHorizontal: 16 },
  roleIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  guestText: { fontSize: 14, fontWeight: '700', color: colors.muted },
});
