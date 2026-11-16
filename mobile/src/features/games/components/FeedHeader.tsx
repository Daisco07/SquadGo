import { StyleSheet, Text, View } from 'react-native';
import { Chip, Icon, IconButton, Logo } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';

export function FeedHeader() {
  return (
    <View style={styles.wrapper}>
      <View style={styles.brandRow}>
        <View style={styles.brand}><Logo compact width={32} /><Text style={styles.brandText}><Text style={styles.brandBase}>Squad</Text>Go</Text></View>
        <IconButton icon="bell" badge />
      </View>

      <View style={styles.locationRow}>
        <View style={styles.locationBox}>
          <Icon name="map-pin" size={16} />
          <Text style={styles.locationText}>Алматы</Text>
          <Icon name="chevron-down" size={16} />
        </View>
        <View style={styles.locationBox}>
          <Text style={styles.locationText}>Бостандыкский</Text>
          <Icon name="chevron-down" size={16} />
        </View>
      </View>

      <View style={styles.heading}>
        <Text style={styles.title}>Найди свою игру</Text>
        <Text style={styles.subtitle}>Хороший матч начинается с тебя</Text>
      </View>

      <View style={styles.filters}>
        <View style={styles.sportsRow}>
          <Chip label="Все" selected />
          <Chip label="⚽ Футбол" />
          <Chip label="🏀 Баскетбол" />
          <IconButton icon="chevron-right" size={34} iconSize={16} />
        </View>
        <View style={styles.extraRow}>
          <Chip label="Дата ⌄" compact />
          <Chip label="Уровень ⌄" compact />
          <Chip label="Цена ⌄" compact />
          <View style={styles.filtersLink}>
            <Icon name="sliders-horizontal" size={16} />
            <Text style={styles.filtersText}>Фильтры</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 22, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandText: { color: Colors.primary, fontSize: 23, fontWeight: '800' },
  brandBase: { color: Colors.text },
  locationRow: { flexDirection: 'row', gap: 12 },
  locationBox: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.md },
  locationText: { flex: 1, ...Typography.bodyMedium, color: Colors.text },
  heading: { gap: 6 },
  title: { ...Typography.h1, color: Colors.text },
  subtitle: { ...Typography.body, color: Colors.textSecondary },
  filters: { gap: 10 },
  sportsRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filtersLink: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28 },
  filtersText: { ...Typography.label, color: Colors.primaryText, fontWeight: '600' },
});
