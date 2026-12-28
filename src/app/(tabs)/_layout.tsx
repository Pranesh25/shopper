import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useIncoming } from '../../incoming';
import { useShop } from '../../store';
import { templates } from '../../templates';
import { colors, styles } from '../../ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<string, { off: IconName; on: IconName }> = {
  index: { off: 'home-outline', on: 'home' },
  customers: { off: 'people-outline', on: 'people' },
  items: { off: 'pricetags-outline', on: 'pricetags' },
  records: { off: 'receipt-outline', on: 'receipt' },
  shop: { off: 'storefront-outline', on: 'storefront' },
};

type CustomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Floating frosted-glass bottom tab bar matching the buyer/viewer navbar aesthetic. */
function GlassTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  sellsServices,
  waiting,
}: CustomTabBarProps & { sellsServices: boolean; waiting: number }) {
  const { bottom } = useSafeAreaInsets();
  const glassWebStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(20px) saturate(180%)',
          WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        } as Record<string, string>)
      : {};

  return (
    <View style={[own.outer, { paddingBottom: Math.max(12, bottom) }]} pointerEvents="box-none">
      <View style={[own.pill, glassWebStyle]}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const { options } = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
                ? options.title
                : route.name;
          const iconPair =
            route.name === 'items' && sellsServices
              ? { off: 'briefcase-outline' as IconName, on: 'briefcase' as IconName }
              : (TAB_ICONS[route.name] ?? { off: 'ellipse-outline' as IconName, on: 'ellipse' as IconName });
          const badge = route.name === 'index' && waiting > 0 ? waiting : undefined;

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isFocused }}
              accessibilityLabel={label}
              onPress={onPress}
              style={({ pressed }) => [own.tab, isFocused && own.tabOn, pressed && styles.pressed]}
            >
              <View style={own.iconWrap}>
                <Ionicons
                  name={isFocused ? iconPair.on : iconPair.off}
                  size={19}
                  color={isFocused ? '#fff' : OBSIDIAN}
                />
                {!!badge && (
                  <View style={own.badge}>
                    <Text style={own.badgeText}>{badge > 9 ? '9+' : badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[own.label, isFocused && own.labelOn]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { t, data, hasShop } = useShop();
  const { requests, orders } = useIncoming();
  const waiting = requests.length + orders.filter((order) => order.status === 'new').length;
  if (!hasShop) return null;
  const template = templates[data.shop.type];

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        sceneStyle: { backgroundColor: colors.bg },
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: OBSIDIAN,
      }}
      tabBar={(props) => (
        <GlassTabBar {...props} sellsServices={template.sellsServices} waiting={waiting} />
      )}
    >
      <Tabs.Screen name="index" options={{ title: data.shop.name, tabBarLabel: t('home') }} />
      <Tabs.Screen name="customers" options={{ title: t('customers'), tabBarLabel: t('customers') }} />
      <Tabs.Screen
        name="items"
        options={{
          title: t(template.sellsServices ? 'services' : 'items'),
          tabBarLabel: t(template.sellsServices ? 'services' : 'items'),
        }}
      />
      <Tabs.Screen name="records" options={{ title: t('records'), tabBarLabel: t('records') }} />
      <Tabs.Screen name="shop" options={{ title: t('shop'), tabBarLabel: t('shop') }} />
    </Tabs>
  );
}

const own = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingTop: 6,
    alignItems: 'center',
    zIndex: 40,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 500,
    padding: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    elevation: 14,
    shadowColor: '#0f172a',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 999,
    gap: 2,
  },
  tabOn: { backgroundColor: OBSIDIAN },
  iconWrap: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  label: { fontSize: 10, fontWeight: '700', color: '#475569' },
  labelOn: { color: '#fff' },
});
