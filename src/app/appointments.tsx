import { useState } from 'react';
import { View } from 'react-native';

import { dayKey, newId, tomorrowKey } from '../logic';
import { useShop } from '../store';
import { Button, Card, Chips, DeleteButton, Failure, Field, Heading, Muted, Row, Screen, styles } from '../ui';
import { useNow } from '../use-now';

const TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

export default function Appointments() {
  const { t, data, hasShop, update } = useShop();
  const [day, setDay] = useState<'today' | 'tomorrow'>('today');
  const [name, setName] = useState('');
  const [service, setService] = useState('');
  const [time, setTime] = useState('');
  const [error, setError] = useState('');
  const now = useNow();
  if (!hasShop) return null;

  const key = day === 'today' ? dayKey(now) : tomorrowKey(now);
  const booked = data.appointments.filter((a) => a.day === key).sort((a, b) => a.time.localeCompare(b.time));

  const book = () => {
    if (!name.trim() || !time) return setError(t('errAppointment'));
    update((d) => ({
      ...d,
      appointments: [...d.appointments, { id: newId(), name: name.trim(), service, day: key, time, done: false }],
    }));
    setName('');
    setService('');
    setTime('');
    setError('');
  };

  return (
    <Screen>
      <Chips
        options={[
          { value: 'today', label: t('today') },
          { value: 'tomorrow', label: t('tomorrow') },
        ]}
        value={day}
        onChange={setDay}
      />
      {booked.length === 0 && <Muted>{t('noAppointments')}</Muted>}
      {booked.map((a) => (
        <Card key={a.id}>
          <Row title={`${a.time}  ${a.name}`} subtitle={[a.service, a.done ? `✓ ${t('done')}` : ''].filter(Boolean).join(' · ')} />
          <View style={styles.row}>
            {!a.done && (
              <Button
                small
                kind="soft"
                label={t('done')}
                onPress={() =>
                  update((d) => ({ ...d, appointments: d.appointments.map((x) => (x.id === a.id ? { ...x, done: true } : x)) }))
                }
              />
            )}
            <DeleteButton small onConfirm={() => update((d) => ({ ...d, appointments: d.appointments.filter((x) => x.id !== a.id) }))} />
          </View>
        </Card>
      ))}

      <Heading>{t('book')}</Heading>
      <Field label={t('customerName')} value={name} onChangeText={setName} />
      {data.items.length > 0 && (
        <>
          <Muted>{t('service')}</Muted>
          <Chips options={data.items.map((i) => ({ value: i.name, label: i.name }))} value={service} onChange={setService} />
        </>
      )}
      <Muted>{t('time')}</Muted>
      <Chips options={TIMES.map((value) => ({ value, label: value }))} value={time} onChange={setTime} />
      <Failure>{error}</Failure>
      <Button label={t('book')} onPress={book} />
    </Screen>
  );
}
