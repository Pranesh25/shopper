import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ComponentProps, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { online } from '../backend';
import { ProgressButton } from '../motion';
import { Role, useStore } from '../store';
import { glass, palette, radius, space, type } from '../theme';
import { Button, Failure, LanguageSwitch, Muted, Screen, styles } from '../ui';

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
        <Ionicons name={icon} size={28} color={palette.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={type.title}>{title}</Text>
        <Muted>{line}</Muted>
      </View>
      <Ionicons name="chevron-forward" size={20} color={palette.muted} />
    </Pressable>
  );
}

/** Clean, Google-only Auth screen (zero paid SMS OTPs) styled with 8pt grid, 4 fonts, and layered glass. */
export default function Login() {
  const { t, lang, startGoogleLogin } = useStore();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [role, setRole] = useState<Role>('customer');
  const [pickRole, setPickRole] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const completeGoogleAuth = async (targetRole: Role) => {
    setBusy(true);
    setError('');
    try {
      const outcome = await startGoogleLogin(targetRole);
      if (outcome === 'in') {
        router.replace(targetRole === 'customer' ? '/browse' : '/');
      }
    } catch (problem) {
      setError(`${t('errGoogle')} (${(problem as { message?: string })?.message ?? String(problem)})`);
    } finally {
      setBusy(false);
    }
  };

  const handleGooglePress = () => {
    if (!online) {
      setError(
        lang === 'hi'
          ? 'Google लॉग इन चालू करने के लिए Supabase URL और publishable key सेट करें।'
          : 'Google Sign-In needs EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY configured in your build.',
      );
      return;
    }
    setError('');
    if (mode === 'signup') {
      setPickRole(true);
      return;
    }
    void completeGoogleAuth(role);
  };

  return (
    <SafeAreaView style={styles.flex}>
      <Screen>
        <View style={own.topRow}>
          <LanguageSwitch />
        </View>

        <View style={[own.hero, glass.dark]}>
          <View style={own.logo}>
            <Ionicons name="storefront" size={36} color={palette.obsidian} />
          </View>
          <Text style={own.brandTitle}>Shopper</Text>
          <Text style={own.brandSub}>{t('authSubtitle')}</Text>
        </View>

        {pickRole ? (
          <View style={own.roleSection}>
            <Text style={type.display}>{t('areYouBuyerOrSeller')}</Text>
            <Muted>{t('chooseRoleNote')}</Muted>
            <RoleCard
              icon="bag-handle"
              title={t('buyer')}
              line={t('buyerLine')}
              busy={busy}
              onPress={() => void completeGoogleAuth('customer')}
            />
            <RoleCard
              icon="storefront"
              title={t('seller')}
              line={t('sellerLine')}
              busy={busy}
              onPress={() => void completeGoogleAuth('shop')}
            />
            <Failure>{error}</Failure>
            <Button kind="soft" label={t('back')} disabled={busy} onPress={() => setPickRole(false)} />
          </View>
        ) : (
          <View style={[own.formCard, glass.light]}>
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

            {mode === 'signin' && (
              <View style={own.roleMiniRow}>
                {(['customer', 'shop'] as Role[]).map((r) => {
                  const active = role === r;
                  return (
                    <Pressable
                      key={r}
                      accessibilityRole="button"
                      onPress={() => setRole(r)}
                      style={[own.roleMini, active && own.roleMiniActive]}
                    >
                      <Ionicons
                        name={r === 'customer' ? 'bag-handle-outline' : 'storefront-outline'}
                        size={16}
                        color={active ? '#fff' : palette.obsidian}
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

            <ProgressButton
              kind="dark"
              label={t('continueWithGoogle')}
              loadingLabel={t('wait')}
              loading={busy}
              onPress={handleGooglePress}
            />

            {!online && (
              <View style={own.notice}>
                <Ionicons name="information-circle-outline" size={16} color={palette.warn} />
                <Text style={own.noticeText}>
                  {lang === 'hi'
                    ? 'डेमो मोड: Google लॉग इन के लिए Cloudflare में Supabase build variables जोड़ें।'
                    : 'Demo mode: add your Supabase build variables in Cloudflare to enable Google Sign-In.'}
                </Text>
              </View>
            )}
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/browse')}
          style={({ pressed }) => [own.guestLink, pressed && styles.pressed]}
        >
          <Text style={own.guestText}>{t('continueAsGuest')}</Text>
          <Ionicons name="arrow-forward" size={16} color={palette.muted} />
        </Pressable>
      </Screen>
    </SafeAreaView>
  );
}

const own = StyleSheet.create({
  topRow: { alignItems: 'flex-start' },
  hero: {
    borderRadius: radius.lg,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    gap: space.sm,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#22c55e',
  },
  brandTitle: { ...type.display, color: '#fff' },
  brandSub: { ...type.caption, color: '#9ca3af', textAlign: 'center' },
  formCard: {
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.md,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
    borderRadius: radius.md,
    padding: space.xs,
    gap: space.xs,
  },
  tab: { flex: 1, paddingVertical: space.sm + 2, borderRadius: radius.sm + 4, alignItems: 'center' },
  tabActive: { backgroundColor: palette.obsidian },
  tabText: { ...type.caption, color: '#475569' },
  tabTextActive: { color: '#fff' },
  roleMiniRow: { flexDirection: 'row', gap: space.sm },
  roleMini: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.sm + 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  roleMiniActive: { backgroundColor: palette.accent, borderColor: palette.accent },
  roleMiniText: { ...type.body, fontWeight: '700', color: palette.obsidian },
  roleMiniTextActive: { color: '#fff' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radius.sm,
    padding: space.sm + 4,
  },
  noticeText: { ...type.caption, flex: 1, color: '#92400e' },
  roleSection: { gap: space.md },
  roleCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.md },
  roleIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: '#f0fdf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
  },
  guestText: { ...type.body, color: palette.muted, fontWeight: '600' },
});
