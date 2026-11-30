import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { Banner, ErrorText, goBack, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { Button, Input } from '@/shared/ui';
import { Spacing } from '@/theme';

/**
 * Привязка карты (S-02). Номер и CVV вводятся в форме платёжного сервиса и уходят напрямую ему;
 * SquadGo получает только card_token. В учебном запуске это тестовая форма шлюза.
 */
export default function AddCardScreen() {
  const { t, errorText } = useI18n();
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mm, yy] = expiry.split('/');
  const ok = number.replace(/\D/g, '').length >= 13 && Number(mm) >= 1 && Number(mm) <= 12 && (yy ?? '').length === 2 && /^\d{3,4}$/.test(cvc);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { token } = await Api.tokenizeCard(number, Number(mm), Number(yy), cvc);
      await Api.attachCard(token);
      goBack('/cards' as Href);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const formatNumber = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
  const formatExpiry = (v: string) => {
    const d = v.replace(/\D/g, '').slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  };

  return (
    <Page title={t.cards.formTitle} subtitle={t.cards.gatewayNote} footer={<Button title={busy ? t.common.loading : t.cards.attach} disabled={!ok || busy} onPress={() => void submit()} />}>
      <Banner tone="warning" text={t.cards.formNote} />
      <Input label={t.cards.number} value={number} onChangeText={(v) => setNumber(formatNumber(v))} keyboardType="number-pad" placeholder="4242 4242 4242 4242" autoComplete="cc-number" />
      <View style={styles.row}>
        <View style={styles.flex}><Input label={t.cards.expiry} value={expiry} onChangeText={(v) => setExpiry(formatExpiry(v))} keyboardType="number-pad" placeholder="12/29" autoComplete="cc-exp" /></View>
        <View style={styles.flex}><Input label={t.cards.cvc} value={cvc} onChangeText={(v) => setCvc(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry placeholder="123" autoComplete="cc-csc" /></View>
      </View>
      <ErrorText text={error} />
    </Page>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: Spacing.md }, flex: { flex: 1 } });
