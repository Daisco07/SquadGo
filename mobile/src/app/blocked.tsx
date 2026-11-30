import { router, type Href } from 'expo-router';
import { Banner, Card, CardText, CardTitle, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useSession } from '@/shared/session';
import { Button } from '@/shared/ui';

/** «Аккаунт заблокирован» (Figma, кадр 36; FR-28). */
export default function BlockedScreen() {
  const { t } = useI18n();
  const { signOut } = useSession();
  return (
    <Page title={t.blocked.title} subtitle={t.blocked.subtitle} hideBack footer={<Button title={t.blocked.toLogin} variant="soft" onPress={() => void signOut().then(() => router.replace('/login' as Href))} />}>
      <Banner tone="danger" text={t.blocked.banner} />
      <Card><CardTitle>{t.blocked.money}</CardTitle><CardText>{t.blocked.moneyText}</CardText></Card>
      <CardText>{t.blocked.support}</CardText>
    </Page>
  );
}
