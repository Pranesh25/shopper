import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ContactsModal } from '../contacts-modal';
import { newId } from '../logic';
import { Customer, useShop } from '../store';
import { Button, Failure, Field, Screen, styles } from '../ui';

export default function CustomerForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t, data, hasShop, update } = useShop();
  const existing = data?.customers.find((customer) => customer.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [source, setSource] = useState<'manual' | 'contacts'>(existing?.source ?? 'manual');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState('');
  if (!hasShop) return null;

  const save = () => {
    if (!name.trim()) return setError(t('errName'));
    if (phone && phone.length !== 10) return setError(t('errPhone'));
    const customer: Customer = {
      id: existing?.id ?? newId(),
      name: name.trim(),
      phone,
      email: email.trim() || undefined,
      note: note.trim() || undefined,
      source,
      lastDialedAt: existing?.lastDialedAt,
      lastChannel: existing?.lastChannel,
      createdAt: existing?.createdAt ?? Date.now(),
    };
    update((d) => ({
      ...d,
      customers: existing ? d.customers.map((c) => (c.id === customer.id ? customer : c)) : [customer, ...d.customers],
    }));
    if (router.canGoBack()) router.back();
    else router.replace('/customers');
  };

  return (
    <View style={styles.flex}>
      <Screen>
        {existing && <Stack.Screen options={{ title: t('editCustomer') }} />}
        <Button kind="soft" label={t('pickFromContacts')} onPress={() => setPickerOpen(true)} />
        {/* A customer saved from an order is named by their number: typing replaces it. */}
        <Field label={t('customerName')} value={name} onChangeText={setName} autoFocus={!existing} selectTextOnFocus />
        <Field
          label={t('customerPhone')}
          value={phone}
          onChangeText={(text) => setPhone(text.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={10}
        />
        <Field
          label={t('emailField')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Field label={t('noteField')} value={note} onChangeText={setNote} multiline />
        <Failure>{error}</Failure>
        <Button label={t('save')} onPress={save} />
      </Screen>

      <ContactsModal
        visible={pickerOpen}
        mode="pick"
        existingPhones={data.customers.map((c) => c.phone)}
        recentCustomers={data.customers}
        onClose={() => setPickerOpen(false)}
        onPick={(picked) => {
          setName(picked.name);
          setPhone(picked.phone);
          if (picked.email) setEmail(picked.email);
          setSource(picked.source);
          setError('');
        }}
      />
    </View>
  );
}
