import { ScrollView, StyleSheet, Text, View } from 'react-native';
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
          <Text style={styles.locationText} numberOfLines={1}>Алматы</Text>
          <Icon name="chevron-down" size={16} />
        </View>
        <View style={styles.locationBox}>
          <Text style={styles.locationText} numberOfLines={1}>Бостандыкский</Text>
          <Icon name="chevron-down" size={16} />
        </View>
      </View>

      <View style={styles.heading}>
        <Text style={styles.title}>Найди свою игру</Text>
        <Text style={styles.subtitle}>Хороший матч начинается с тебя</Text>
      </View>

      <View style={styles.filters}>
        {/* Чипы прокручиваются по горизонтали: на узких экранах и с крупным шрифтом они не помещаются в одну строку. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chipsRow}>
          <Chip label="Все" selected />
          <Chip label="⚽ Футбол" />
          <Chip label="🏀 Баскетбол" />
          <Chip label="🏐 Волейбол" />
        </ScrollView>
        <View style={styles.extraRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.extraScroll} contentContainerStyle={styles.chipsRow}>
            <Chip label="Дата ⌄" compact />
            <Chip label="Уровень ⌄" compact />
            <Chip label="Цена ⌄" compact />
          </ScrollView>
          <View style={styles.filtersLink}>
            <Icon name="sliders-horizontal" size={16} />
            <Text style={styles.filtersText} numberOfLines={1}>Фильтры</Text>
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
  // Отрицательный отступ даёт чипам доезжать до края экрана при прокрутке, сохраняя выравнивание с контентом.
  chipsScroll: { marginHorizontal: -20 },
  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20 },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  extraScroll: { flex: 1, marginLeft: -20 },
  filtersLink: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28 },
  filtersText: { ...Typography.label, color: Colors.primaryText, fontWeight: '600' },
});
