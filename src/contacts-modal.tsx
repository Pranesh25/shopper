import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { DeviceContact, normalizePhone, readDeviceContacts, WEB_PREVIEW_CONTACTS } from './contacts';
import { callShop, openSms, openWhatsApp, shortDateTime } from './logic';
import { prefixScore } from './search';
import { Customer, useShop } from './store';
import { colors, Muted, styles } from './ui';

const OBSIDIAN = '#111827';
const GREEN = '#0c831f';

type Tab = 'contacts' | 'recent';

type Props = {
  visible: boolean;
  initialTab?: Tab;
  mode?: 'import' | 'pick';
  existingPhones: string[];
  recentCustomers: Customer[];
  onClose: () => void;
  onPick: (contact: { name: string; phone: string; email?: string; source: 'contacts' | 'manual' }) => void;
  onDialCustomer?: (customerId: string, channel: 'call' | 'whatsapp' | 'sms') => void;
};

export function ContactsModal({
  visible,
  initialTab = 'contacts',
  mode = 'import',
  existingPhones,
  recentCustomers,
  onClose,
  onPick,
  onDialCustomer,
}: Props) {
  const { t, lang } = useShop();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState<DeviceContact[]>([]);
  const [loadState, setLoadState] = useState<'idle' | 'loading' | 'granted' | 'denied' | 'unavailable' | 'error'>('idle');
  const [usingPreview, setUsingPreview] = useState(false);
  const [manualPhone, setManualPhone] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualError, setManualError] = useState('');

  const handleClose = () => {
    setQuery('');
    setManualError('');
    onClose();
  };

  const handleShow = () => {
    setTab(initialTab);
  };

  const loadFromDevice = async () => {
    setLoadState('loading');
    setUsingPreview(false);
    const result = await readDeviceContacts();
    setLoadState(result.status);
    setContacts(result.contacts);
  };

  const loadPreview = () => {
    setUsingPreview(true);
    setLoadState('granted');
    setContacts(WEB_PREVIEW_CONTACTS);
  };

  const existingSet = new Set(existingPhones.map((p) => normalizePhone(p)).filter(Boolean));
  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');

  const filteredContacts = contacts
    .map((c) => {
      const nameScore = prefixScore(c.name, q);
      const phoneMatch = !!qDigits && c.phone.includes(qDigits);
      return { c, score: !q ? 0 : nameScore >= 0 ? nameScore : phoneMatch ? 2 : -1 };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => a.score - b.score || a.c.name.localeCompare(b.c.name))
    .map((x) => x.c);

  const dialedSorted = [...recentCustomers]
    .filter((c) => !!c.lastDialedAt)
    .sort((a, b) => (b.lastDialedAt ?? 0) - (a.lastDialedAt ?? 0));

  const addQuickNumber = (shouldCall: boolean) => {
    const clean = normalizePhone(manualPhone);
    if (clean.length !== 10) {
      setManualError(t('errPhone'));
      return;
    }
    setManualError('');
    if (shouldCall) callShop(clean);
    onPick({
      name: manualName.trim() || clean,
      phone: clean,
      source: 'manual',
    });
    setManualPhone('');
    setManualName('');
    if (mode === 'pick') handleClose();
  };

  const channelIcon = (ch?: 'call' | 'whatsapp' | 'sms') =>
    ch === 'whatsapp' ? 'logo-whatsapp' : ch === 'sms' ? 'chatbubble-outline' : 'call-outline';

  const channelLabel = (ch?: 'call' | 'whatsapp' | 'sms') =>
    ch === 'whatsapp' ? t('whatsappShort') : ch === 'sms' ? t('sms') : t('calledLabel');

  return (
    <Modal visible={visible} transparent animationType="slide" onShow={handleShow} onRequestClose={handleClose}>
      <View style={own.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View style={own.sheet}>
          <View style={own.grabber} />
          <View style={own.header}>
            <Text style={own.title}>{mode === 'pick' ? t('pickFromContacts') : t('importContacts')}</Text>
            <Pressable accessibilityRole="button" onPress={handleClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={OBSIDIAN} />
            </Pressable>
          </View>

          <View style={own.tabs}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTab('contacts')}
              style={[own.tabBtn, tab === 'contacts' && own.tabBtnOn]}
            >
              <Ionicons name="people-outline" size={16} color={tab === 'contacts' ? '#fff' : OBSIDIAN} />
              <Text style={[own.tabText, tab === 'contacts' && own.tabTextOn]}>{t('contactsTab')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTab('recent')}
              style={[own.tabBtn, tab === 'recent' && own.tabBtnOn]}
            >
              <Ionicons name="time-outline" size={16} color={tab === 'recent' ? '#fff' : OBSIDIAN} />
              <Text style={[own.tabText, tab === 'recent' && own.tabTextOn]}>{t('lastDialedTab')}</Text>
            </Pressable>
          </View>

          {tab === 'contacts' ? (
            <View style={own.body}>
              {loadState === 'granted' && (
                <>
                  <View style={own.searchBox}>
                    <Ionicons name="search" size={18} color={colors.muted} />
                    <TextInput
                      placeholder={t('searchContactsHint')}
                      placeholderTextColor="#9aa19e"
                      value={query}
                      onChangeText={setQuery}
                      style={own.searchInput}
                    />
                    {!!query && (
                      <Pressable accessibilityRole="button" onPress={() => setQuery('')} hitSlop={8}>
                        <Ionicons name="close-circle" size={18} color={colors.muted} />
                      </Pressable>
                    )}
                  </View>
                  {usingPreview && <Text style={own.previewTag}>{t('webPreviewNote')}</Text>}
                  <ScrollView style={own.list} contentContainerStyle={own.listContent} keyboardShouldPersistTaps="handled">
                    {filteredContacts.length === 0 ? (
                      <Muted>{t('noContactsFound')}</Muted>
                    ) : (
                      filteredContacts.map((item) => {
                        const already = existingSet.has(normalizePhone(item.phone));
                        return (
                          <View key={item.id} style={own.itemRow}>
                            <View style={own.avatar}>
                              <Text style={own.avatarText}>{item.name.slice(0, 1).toUpperCase()}</Text>
                            </View>
                            <View style={styles.flex}>
                              <Text style={own.itemName} numberOfLines={1}>{item.name}</Text>
                              <Text style={own.itemSub} numberOfLines={1}>
                                {item.phone}{item.label ? ` · ${item.label}` : ''}{item.email ? ` · ${item.email}` : ''}
                              </Text>
                            </View>
                            <Pressable
                              accessibilityRole="button"
                              onPress={() => {
                                onPick({ name: item.name, phone: item.phone, email: item.email, source: 'contacts' });
                                if (mode === 'pick') handleClose();
                              }}
                              style={({ pressed }) => [
                                own.actionPill,
                                already && mode === 'import' && own.actionPillMuted,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text style={[own.actionPillText, already && mode === 'import' && own.actionPillTextMuted]}>
                                {mode === 'pick' ? t('useContact') : already ? t('addedBadge') : `+ ${t('addShort')}`}
                              </Text>
                            </Pressable>
                          </View>
                        );
                      })
                    )}
                  </ScrollView>
                </>
              )}

              {loadState === 'idle' && (
                <View style={own.emptyCard}>
                  <Ionicons name="person-add-outline" size={32} color={colors.primary} />
                  <Text style={own.emptyTitle}>{t('readContactsTitle')}</Text>
                  <Text style={own.emptySub}>
                    {Platform.OS === 'web' ? t('contactsWebNote') : t('readContactsSub')}
                  </Text>
                  {Platform.OS === 'web' ? (
                    <Pressable accessibilityRole="button" onPress={loadPreview} style={own.primaryBtn}>
                      <Text style={own.primaryBtnText}>{t('loadPreviewContacts')}</Text>
                    </Pressable>
                  ) : (
                    <Pressable accessibilityRole="button" onPress={loadFromDevice} style={own.primaryBtn}>
                      <Text style={own.primaryBtnText}>{t('allowContactsBtn')}</Text>
                    </Pressable>
                  )}
                </View>
              )}

              {loadState === 'loading' && (
                <View style={own.emptyCard}>
                  <ActivityIndicator size="large" color={colors.primary} />
                  <Muted>{t('loadingContacts')}</Muted>
                </View>
              )}

              {(loadState === 'denied' || loadState === 'unavailable' || loadState === 'error') && (
                <View style={own.emptyCard}>
                  <Ionicons name="lock-closed-outline" size={30} color={colors.muted} />
                  <Text style={own.emptyTitle}>
                    {loadState === 'denied'
                      ? t('contactsDeniedTitle')
                      : loadState === 'unavailable'
                        ? t('contactsWebNote')
                        : t('contactsErrorTitle')}
                  </Text>
                  <Text style={own.emptySub}>
                    {loadState === 'denied' ? t('contactsDeniedSub') : t('readContactsSub')}
                  </Text>
                  {loadState === 'unavailable' ? (
                    <Pressable accessibilityRole="button" onPress={loadPreview} style={own.primaryBtn}>
                      <Text style={own.primaryBtnText}>{t('loadPreviewContacts')}</Text>
                    </Pressable>
                  ) : (
                    <Pressable accessibilityRole="button" onPress={loadFromDevice} style={own.primaryBtn}>
                      <Text style={own.primaryBtnText}>{t('tryAgain')}</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          ) : (
            <ScrollView style={own.body} contentContainerStyle={own.listContent} keyboardShouldPersistTaps="handled">
              <View style={own.infoBanner}>
                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                <Text style={own.infoText}>{t('callLogLimitNote')}</Text>
              </View>

              <View style={own.quickBox}>
                <Text style={own.quickTitle}>{t('quickAddPhoneTitle')}</Text>
                <TextInput
                  placeholder={t('customerPhone')}
                  placeholderTextColor="#9aa19e"
                  value={manualPhone}
                  onChangeText={(text) => setManualPhone(text.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={10}
                  style={own.quickInput}
                />
                <TextInput
                  placeholder={t('quickNameOptional')}
                  placeholderTextColor="#9aa19e"
                  value={manualName}
                  onChangeText={setManualName}
                  style={own.quickInput}
                />
                {!!manualError && <Text style={own.errorText}>{manualError}</Text>}
                <View style={own.quickRow}>
                  <Pressable accessibilityRole="button" onPress={() => addQuickNumber(false)} style={[own.primaryBtn, styles.flex]}>
                    <Text style={own.primaryBtnText}>{mode === 'pick' ? t('useContact') : t('saveCustomerBtn')}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => addQuickNumber(true)} style={own.callBtn}>
                    <Ionicons name="call-outline" size={16} color="#fff" />
                    <Text style={own.primaryBtnText}>{t('callAndSave')}</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={own.sectionHeading}>{t('recentContactsTitle')}</Text>
              {dialedSorted.length === 0 ? (
                <Muted>{t('noRecentDialed')}</Muted>
              ) : (
                dialedSorted.map((c) => (
                  <View key={c.id} style={own.itemRow}>
                    <View style={own.recentAvatar}>
                      <Ionicons name={channelIcon(c.lastChannel)} size={18} color={GREEN} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={own.itemName} numberOfLines={1}>{c.name}</Text>
                      <Text style={own.itemSub} numberOfLines={1}>
                        {`${channelLabel(c.lastChannel)} · ${c.lastDialedAt ? shortDateTime(c.lastDialedAt, lang) : ''}`}
                      </Text>
                    </View>
                    {mode === 'pick' ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          onPick({ name: c.name, phone: c.phone, email: c.email, source: c.source ?? 'manual' });
                          handleClose();
                        }}
                        style={own.actionPill}
                      >
                        <Text style={own.actionPillText}>{t('useContact')}</Text>
                      </Pressable>
                    ) : (
                      <View style={own.iconActions}>
                        {!!c.phone && (
                          <>
                            <Pressable
                              accessibilityRole="button"
                              hitSlop={6}
                              onPress={() => {
                                onDialCustomer?.(c.id, 'call');
                                callShop(c.phone);
                              }}
                              style={own.smallCircle}
                            >
                              <Ionicons name="call-outline" size={16} color={GREEN} />
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              hitSlop={6}
                              onPress={() => {
                                onDialCustomer?.(c.id, 'whatsapp');
                                openWhatsApp(c.phone, '');
                              }}
                              style={own.smallCircle}
                            >
                              <Ionicons name="logo-whatsapp" size={16} color={GREEN} />
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              hitSlop={6}
                              onPress={() => {
                                onDialCustomer?.(c.id, 'sms');
                                openSms(c.phone, '');
                              }}
                              style={own.smallCircle}
                            >
                              <Ionicons name="chatbubble-outline" size={15} color={OBSIDIAN} />
                            </Pressable>
                          </>
                        )}
                      </View>
                    )}
                  </View>
                ))
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const own = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17,24,39,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '84%',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 12,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 18, fontWeight: '800', color: OBSIDIAN },
  tabs: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  tabBtnOn: { backgroundColor: OBSIDIAN, borderColor: OBSIDIAN },
  tabText: { fontSize: 13, fontWeight: '700', color: OBSIDIAN },
  tabTextOn: { color: '#fff' },
  body: { flexGrow: 0, maxHeight: 460 },
  list: { marginTop: 8 },
  listContent: { gap: 8, paddingBottom: 12 },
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
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
  previewTag: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    backgroundColor: colors.soft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: OBSIDIAN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#dcfce7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  itemName: { fontSize: 15, fontWeight: '700', color: OBSIDIAN },
  itemSub: { fontSize: 12, color: colors.muted },
  actionPill: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  actionPillMuted: { backgroundColor: colors.soft },
  actionPillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  actionPillTextMuted: { color: colors.primary },
  emptyCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24,
    paddingHorizontal: 16,
    backgroundColor: colors.bg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: OBSIDIAN, textAlign: 'center' },
  emptySub: { fontSize: 13, color: colors.muted, textAlign: 'center', lineHeight: 19 },
  primaryBtn: {
    backgroundColor: OBSIDIAN,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: GREEN,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  infoBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: colors.soft,
    padding: 10,
    borderRadius: 12,
  },
  infoText: { flex: 1, fontSize: 12, color: colors.text, lineHeight: 17 },
  quickBox: {
    backgroundColor: colors.bg,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  quickTitle: { fontSize: 13, fontWeight: '800', color: OBSIDIAN },
  quickInput: {
    backgroundColor: colors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.text,
  },
  quickRow: { flexDirection: 'row', gap: 8 },
  errorText: { fontSize: 12, fontWeight: '700', color: colors.danger },
  sectionHeading: { fontSize: 13, fontWeight: '800', color: colors.muted, marginTop: 4 },
  iconActions: { flexDirection: 'row', gap: 6 },
  smallCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
