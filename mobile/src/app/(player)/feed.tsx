import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { GameCard } from '@/features/games/GameCard';
import { Api } from '@/shared/api/endpoints';
import { Banner, Screen } from '@/shared/components';
import { dayLabel, districtLabel } from '@/shared/format';
import { useI18n } from '@/shared/i18n';
import { filtersStore, useDictionaries } from '@/shared/store';
import { useLoad } from '@/shared/useLoad';
import { Button, Chip, Icon, IconButton, Logo } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';

/** Лента игр с фильтрами (UC-02, FR-04): показываются только игры «Сбор открыт». */
export default function FeedScreen() {
  const { t, lang, name } = useI18n();
  const filters = filtersStore.useValue();
  const { sports, cities, districts } = useDictionaries();
  const { data, error, loading, reload } = useLoad(() => Api.games(filters), [JSON.stringify(filters)]);
  const {
    data: venuesData,
    error: venuesError,
    loading: venuesLoading,
    reload: reloadVenues,
  } = useLoad(
    () => Api.publicVenues({
      city: filters.city,
      districtId: filters.districtId,
    }),
    [filters.city, filters.districtId],
  );
  const venues = venuesData ?? [];

  const games = data ?? [];
  const city = cities.find((c) => c.key === filters.city);
  const district = districts.find((d) => d.id === filters.districtId);

  return (
    <Screen>
      <FlatList
        data={games}
        keyExtractor={(g) => String(g.id)}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading || venuesLoading} onRefresh={() => { void Promise.all([reload(), reloadVenues()]); }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.brand}><Logo compact width={32} /><Text style={styles.brandText}><Text style={styles.brandBase}>Squad</Text>Go</Text></View>
              <IconButton icon="bell" accessibilityLabel={t.tabs.notifications} onPress={() => router.push('/(player)/notifications' as Href)} />
            </View>
            <View style={styles.locationRow}>
              <Pressable style={styles.locationBox} onPress={() => router.push('/filters' as Href)}>
                <Icon name="map-pin" size={16} />
                <Text style={styles.locationText} numberOfLines={1}>{city ? name(city) : t.feed.allCities}</Text>
              </Pressable>
              <Pressable style={styles.locationBox} onPress={() => router.push('/filters' as Href)}>
                <Text style={styles.locationText} numberOfLines={1}>{district ? name(district) : t.feed.allDistricts}</Text>
                <Icon name="chevron-down" size={16} />
              </Pressable>
            </View>
            <View style={styles.heading}>
              <Text style={styles.title}>{t.feed.title}</Text>
              <Text style={styles.subtitle}>{t.feed.subtitle}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chipsRow}>
              <Chip label={t.common.all} selected={!filters.sportId} onPress={() => filtersStore.set({ sportId: undefined })} />
              {sports.map((s) => <Chip key={s.id} label={name(s)} selected={filters.sportId === s.id} onPress={() => filtersStore.set({ sportId: s.id })} />)}
            </ScrollView>
            <View style={styles.extraRow}>
              <Text style={styles.active} numberOfLines={1}>
                {[filters.date ? dayLabel(filters.date, lang) : null, filters.priceMax ? `≤ ${filters.priceMax} ₸` : null].filter(Boolean).join(' · ')}
              </Text>
              <Pressable style={styles.filtersLink} onPress={() => router.push('/filters' as Href)}>
                <Icon name="sliders-horizontal" size={16} />
                <Text style={styles.filtersText}>{t.feed.filters}</Text>
              </Pressable>
            </View>
            <Button title={t.feed.createGame} variant="soft" onPress={() => router.push('/create-game' as Href)} />
            <Text style={styles.venuesHeading}>{t.feed.venuesTitle}</Text>
            {venuesError ? <Banner tone="danger" text={venuesError} /> : null}
            {venues.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.venuesScroll}
                contentContainerStyle={styles.venuesRow}
              >
                {venues.map((venue) => (
                  <Pressable
                    key={venue.id}
                    style={styles.venueCard}
                    onPress={() => router.push(`/public-venue/${venue.id}` as Href)}
                  >
                    <Text style={styles.venueName} numberOfLines={2}>
                      {venue.name}
                    </Text>
                    <Text style={styles.venueAddress} numberOfLines={2}>
                      {venue.address}
                    </Text>
                    <Text style={styles.venueAddress} numberOfLines={2}>
                      {districtLabel(venue.district, name)}
                    </Text>
                    <Text style={styles.venueLink}>{t.feed.venueOpen}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : !venuesLoading && !venuesError ? (
              <Text style={styles.venueEmpty}>{t.feed.venuesEmpty}</Text>
            ) : null}

            {error ? <Banner tone="danger" text={error} /> : null}
            <Text style={styles.count}>{t.feed.matches(games.length)}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            <GameCard game={item} onPress={() => router.push(`/game/${item.id}` as Href)} onTake={() => router.push(`/book/${item.id}` as Href)} />
          </View>
        )}
        ListEmptyComponent={!loading && !error ? <Text style={styles.empty}>{t.feed.empty}</Text> : undefined}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 24 },
  header: { gap: 18, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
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
  chipsScroll: { marginHorizontal: -20 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20 },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  active: { flex: 1, ...Typography.label, color: Colors.textSecondary },
  filtersLink: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 28 },
  filtersText: { ...Typography.label, color: Colors.primaryText, fontWeight: '600' },
  count: { ...Typography.bodyMedium, color: Colors.text, fontWeight: '600' },
  item: { paddingHorizontal: 20, marginBottom: Spacing.lg },
  empty: { ...Typography.body, color: Colors.textSecondary, padding: 20, textAlign: 'center' },
  venuesHeading: { ...Typography.bodyMedium, fontWeight: '700', color: Colors.text },
  venuesScroll: { marginHorizontal: -20 },
  venuesRow: { gap: 12, paddingHorizontal: 20, paddingBottom: 6 },
  venueCard: {
    width: 236,
    minHeight: 152,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    gap: 8,
  },
  venueName: { ...Typography.bodyMedium, fontWeight: '700', color: Colors.text },
  venueAddress: { ...Typography.label, color: Colors.textSecondary },
  venueLink: { ...Typography.label, color: Colors.primaryText, fontWeight: '700', marginTop: 4 },
  venueEmpty: { ...Typography.body, color: Colors.textSecondary },
});
