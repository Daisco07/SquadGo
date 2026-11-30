import { StyleSheet, View } from 'react-native';
import { SectionLabel } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { useDictionaries } from '@/shared/store';
import { Chip } from '@/shared/ui';
import { Spacing } from '@/theme';

type Props = {
  city?: string;
  districtId?: number;
  onChange: (value: { city?: string; districtId?: number }) => void;
  /** Фильтр: есть варианты «Все города» и «Все районы». Форма площадки: город и район обязательны. */
  allowAll?: boolean;
};

/** Выбор города и района. Районы показываются только для выбранного города. */
export function CityDistrictPicker({ city, districtId, onChange, allowAll = false }: Props) {
  const { t, name } = useI18n();
  const { cities, districts } = useDictionaries();
  const visible = city ? districts.filter((d) => d.cityRu === city) : [];

  return (
    <>
      <SectionLabel>{t.filters.city}</SectionLabel>
      <View style={styles.chips}>
        {allowAll ? <Chip label={t.feed.allCities} selected={!city} onPress={() => onChange({ city: undefined, districtId: undefined })} /> : null}
        {cities.map((c) => (
          <Chip key={c.key} label={name(c)} selected={city === c.key} onPress={() => onChange({ city: c.key, districtId: undefined })} />
        ))}
      </View>
      {city ? (
        <>
          <SectionLabel>{t.filters.district}</SectionLabel>
          <View style={styles.chips}>
            {allowAll ? <Chip label={t.feed.allDistricts} selected={!districtId} onPress={() => onChange({ city, districtId: undefined })} /> : null}
            {visible.map((d) => (
              <Chip key={d.id} label={name(d)} selected={districtId === d.id} onPress={() => onChange({ city, districtId: d.id })} />
            ))}
          </View>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm } });
