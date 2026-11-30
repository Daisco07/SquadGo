import { RoleTabs } from '@/features/tabs';
import { useI18n } from '@/shared/i18n';

export default function LandlordTabs() {
  const { t } = useI18n();
  return (
    <RoleTabs
      role="LANDLORD"
      tabs={[
        { name: 'venues', title: t.tabs.venues, icon: 'map-pin' },
        { name: 'payouts', title: t.tabs.payouts, icon: 'calendar-days' },
        { name: 'landlord-notifications', title: t.tabs.notifications, icon: 'bell' },
        { name: 'landlord-profile', title: t.tabs.profile, icon: 'user-round' },
      ]}
    />
  );
}
