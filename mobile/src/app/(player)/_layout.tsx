import { RoleTabs } from '@/features/tabs';
import { useI18n } from '@/shared/i18n';

export default function PlayerTabs() {
  const { t } = useI18n();
  return (
    <RoleTabs
      role="PLAYER"
      tabs={[
        { name: 'feed', title: t.tabs.feed, icon: 'layout-grid' },
        { name: 'my-games', title: t.tabs.myGames, icon: 'calendar-days' },
        { name: 'notifications', title: t.tabs.notifications, icon: 'bell' },
        { name: 'profile', title: t.tabs.profile, icon: 'user-round' },
      ]}
    />
  );
}
