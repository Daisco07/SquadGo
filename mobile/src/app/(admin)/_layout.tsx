import { RoleTabs } from '@/features/tabs';
import { useI18n } from '@/shared/i18n';

/** Админ-панель (неделя 9: «Админ-панель — веб, жалобы и блокировки»). Работает в браузере (Expo Web) и в приложении. */
export default function AdminTabs() {
  const { t } = useI18n();
  return (
    <RoleTabs
      role="ADMIN"
      tabs={[
        { name: 'complaints', title: t.tabs.complaints, icon: 'bell' },
        { name: 'games', title: t.tabs.games, icon: 'layout-grid' },
        { name: 'users', title: t.tabs.users, icon: 'user-round' },
        { name: 'journal', title: t.tabs.journal, icon: 'calendar-days' },
        { name: 'admin-profile', title: t.tabs.profile, icon: 'sliders-horizontal' },
      ]}
    />
  );
}
