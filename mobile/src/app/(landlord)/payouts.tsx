import { useState } from 'react';
import { Api } from '@/shared/api/endpoints';
import { Banner, Card, CardText, CardTitle, ErrorText, KeyValue, Page, SelectField, StatusLabel } from '@/shared/components';
import { formatDay, formatPrice } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { useSession } from '@/shared/session';
import { useLoad } from '@/shared/useLoad';
import { Button, Input } from '@/shared/ui';

/** «Выплаты» (Figma, кадр 32; Д-06, FR-23): сумма списаний минус комиссия; реквизиты — у шлюза. */
export default function PayoutsScreen() {
  const { t, lang, name, errorText } = useI18n();
  const { user, reload: reloadUser } = useSession();
  const { data, error, loading, reload } = useLoad(() => Api.payouts());
  const [iban, setIban] = useState('');
  const [accountError, setAccountError] = useState<string | null>(null);
  const paid = data?.payouts.filter((p) => p.status === 'PAID').reduce((s, p) => s + p.payoutAmount, 0) ?? 0;

  const saveAccount = async () => {
    setAccountError(null);
    try {
      await Api.payoutAccount(iban);
      setIban('');
      await reloadUser();
      await reload();
    } catch (e) {
      setAccountError(errorText(e));
    }
  };

  return (
    <Page title={t.landlord.payoutsTitle} subtitle={t.landlord.payoutsSubtitle} hideBack loading={loading && !data} onRefresh={() => void reload()}>
      {error ? <Banner tone="danger" text={error} /> : null}
      <Card>
        <StatusLabel text={t.landlord.paidTotal} />
        <CardTitle>{formatPrice(paid)}</CardTitle>
      </Card>
      <SelectField label={t.landlord.account} value={user?.hasPayoutAccount ? t.landlord.accountOk : t.landlord.accountMissing} />
      <Input label={t.landlord.iban} value={iban} onChangeText={setIban} autoCapitalize="characters" placeholder="KZ00 0000 0000 0000 0000" />
      <Button title={t.landlord.saveAccount} variant="soft" disabled={iban.replace(/\s/g, '').length < 20} onPress={() => void saveAccount()} />
      <ErrorText text={accountError} />
      {data?.upcoming.map((u) => (
        <Card key={`u${u.game.id}`}>
          <StatusLabel text={t.landlord.upcoming} tone="warning" />
          <CardTitle>{name(u.game.sport)} · {formatDay(u.game.startTime, lang, false)}</CardTitle>
          <CardText>{u.game.venue}</CardText>
          <KeyValue label={t.landlord.charged} value={formatPrice(u.grossAmount)} />
          <KeyValue label={t.landlord.commission(data.commissionPercent)} value={`−${formatPrice(u.commissionAmount)}`} />
          <KeyValue label={t.landlord.payout} value={formatPrice(u.payoutAmount)} strong />
        </Card>
      ))}
      {data?.payouts.map((p) => (
        <Card key={p.id}>
          <StatusLabel text={p.status === 'PAID' ? t.landlord.statusPaid : p.status === 'ERROR' ? t.landlord.statusError : t.landlord.statusPending} tone={p.status === 'PAID' ? 'success' : p.status === 'ERROR' ? 'danger' : 'warning'} />
          <CardTitle>{name(p.game.sport)} · {formatDay(p.game.startTime, lang, false)}</CardTitle>
          <CardText>{p.game.venue}</CardText>
          <KeyValue label={t.landlord.charged} value={formatPrice(p.grossAmount)} />
          <KeyValue label={t.landlord.commission(data.commissionPercent)} value={`−${formatPrice(p.commissionAmount)}`} />
          <KeyValue label={t.landlord.payout} value={formatPrice(p.payoutAmount)} strong />
        </Card>
      ))}
    </Page>
  );
}
