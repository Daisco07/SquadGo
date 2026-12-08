import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import type { Lang } from '@/shared/api/types';
import { ErrorText, Page, SectionLabel, Segmented, SelectField } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { homeFor, useSession } from '@/shared/session';
import { registrationStore, useDictionaries } from '@/shared/store';
import { Button, Chip, Icon, Input } from '@/shared/ui';
import { Colors, Radius, Spacing, Typography } from '@/theme';

type Level = 'BEGINNER' | 'AMATEUR' | 'ADVANCED' | 'PRO';
type Picker = 'city' | 'district' | null;

const levels: Array<{ value: Level; label: string }> = [
  { value: 'BEGINNER', label: 'Новичок' },
  { value: 'AMATEUR', label: 'Любитель' },
  { value: 'ADVANCED', label: 'Продвинутый' },
  { value: 'PRO', label: 'Профи' },
];

const fallbackSports = [
  { id: 1, nameRu: 'Футбол', nameKk: 'Футбол' },
  { id: 2, nameRu: 'Баскетбол', nameKk: 'Баскетбол' },
  { id: 3, nameRu: 'Волейбол', nameKk: 'Волейбол' },
];

/** Общее заполнение профиля после подтверждения телефона или email. */
export function ProfileOnboarding() {
  const { t, lang, setLang, errorText } = useI18n();
  const { user, signIn, signOut, setUser } = useSession();
  const draft = registrationStore.useValue();
  const editingExisting = Boolean(user && !user.profileCompletedAt && user.role !== 'ADMIN');
  const dictionaries = useDictionaries();

  const [name, setName] = useState(user?.name ?? draft.name ?? '');
  const [surname, setSurname] = useState(user?.surname ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [district, setDistrict] = useState(user?.district ?? '');
  const [selectedSports, setSelectedSports] = useState<string[]>(user?.sports ?? []);
  const [level, setLevel] = useState<Level>(levels.find((item) => item.value === user?.level)?.value ?? 'AMATEUR');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [picker, setPicker] = useState<Picker>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPlayer = (editingExisting ? user?.role : draft.role) !== 'LANDLORD';

  const cityOptions = dictionaries.cities.map((item) => ({
    value: item.key,
    label: lang === 'kk' ? item.nameKk : item.nameRu,
  }));

  const districtOptions = dictionaries.districts
    .filter((item) => item.cityRu === city)
    .map((item) => ({
      value: item.nameRu,
      label: lang === 'kk' ? item.nameKk : item.nameRu,
    }));

  const sports = dictionaries.sports.length
    ? dictionaries.sports
    : fallbackSports;

  const toggleSport = (value: string) => {
    setSelectedSports((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const finish = async () => {
    setError(null);

    if (!editingExisting && (!draft.role || !draft.consent)) {
      router.replace('/role' as Href);
      return;
    }

    if (name.trim().length < 2 || !city.trim()) {
      setError('Заполни имя и выбери город.');
      return;
    }

    if (isPlayer && (!district.trim() || selectedSports.length === 0)) {
      setError('Выбери район и хотя бы один вид спорта.');
      return;
    }

    if (!editingExisting && draft.method === 'sms' && !draft.registrationToken) {
      router.replace('/login' as Href);
      return;
    }

    if (!editingExisting && draft.method === 'email' && !draft.registrationToken) {
      router.replace('/register' as Href);
      return;
    }

    setBusy(true);

    try {
      const profile = {
        name: name.trim(),
        surname: surname.trim(),
        city: city.trim(),
        district: district.trim(),
        sports: isPlayer ? selectedSports : [],
        level: isPlayer ? level : undefined,
        bio: bio.trim(),
        role: draft.role ?? 'PLAYER',
        language: lang,
        consent: true as const,
      };

      if (editingExisting) {
        const updated = await Api.updateMe({
          name: profile.name,
          surname: profile.surname,
          city: profile.city,
          district: profile.district,
          sports: profile.sports,
          level: profile.level,
          bio: profile.bio,
          language: lang,
        });

        setUser(updated);

        if (!updated.profileCompletedAt) {
          setError('Не удалось завершить профиль. Проверь обязательные поля.');
          return;
        }

        router.replace(homeFor(updated) as Href);
        return;
      }

      const session =
        draft.method === 'sms'
          ? await Api.smsRegister(draft.registrationToken!, profile)
          : await Api.emailCodeComplete(draft.registrationToken!, profile);

      registrationStore.reset();
      await signIn(session);
      router.replace(homeFor(session.user) as Href);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const options = picker === 'city' ? cityOptions : districtOptions;

  if (user && !editingExisting) {
    return <Redirect href={homeFor(user) as Href} />;
  }

  return (
    <Page
      title={editingExisting ? 'Заверши профиль' : t.auth.profileTitle}
      subtitle={editingExisting ? 'Заполни недостающие данные, чтобы продолжить.' : t.auth.profileSubtitle}
      fallback={editingExisting ? '/login' as Href : '/role' as Href}
      hideBack={editingExisting}
      right={editingExisting ? undefined : <Text style={styles.step}>{t.auth.step(3)}</Text>}
      footer={
        <View style={styles.footer}>
          <ErrorText text={error} />
          <Button
            title={busy ? t.common.loading : t.auth.finish}
            disabled={busy}
            icon="arrow-right"
            onPress={() => void finish()}
          />
          <Text style={styles.hint}>Все данные можно изменить в профиле.</Text>
          {editingExisting ? (
            <Button
              title="Выйти из аккаунта"
              variant="soft"
              disabled={busy}
              onPress={() => void signOut().then(() => router.replace('/login' as Href))}
            />
          ) : null}
        </View>
      }
    >
      <View style={styles.avatarSection}>
        <View style={styles.avatar}>
          <Icon name="user-round" size={34} tintColor={Colors.primaryText} />
        </View>
        <Text style={styles.hint}>Фото профиля можно будет добавить позже.</Text>
      </View>

      <Input
        label="Имя"
        value={name}
        onChangeText={setName}
        placeholder="Алексей"
        maxLength={50}
        autoComplete="given-name"
      />
      <Input
        label="Фамилия"
        value={surname}
        onChangeText={setSurname}
        placeholder="Морозов"
        maxLength={80}
        autoComplete="family-name"
      />

      {cityOptions.length ? (
        <SelectField
          label="Город"
          value={cityOptions.find((item) => item.value === city)?.label ?? 'Выбери город'}
          onPress={() => setPicker('city')}
        />
      ) : (
        <Input
          label="Город"
          value={city}
          onChangeText={(v) => { setCity(v); setDistrict(''); }}
          placeholder="Например, Астана"
          maxLength={80}
        />
      )}

      {districtOptions.length ? (
        <SelectField
          label="Район"
          value={districtOptions.find((item) => item.value === district)?.label ?? 'Выбери район'}
          onPress={() => setPicker('district')}
        />
      ) : (
        <Input
          label={isPlayer ? 'Район' : 'Район · необязательно'}
          value={district}
          onChangeText={setDistrict}
          placeholder="Укажи район"
          maxLength={100}
        />
      )}

      {isPlayer ? (
        <>
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <SectionLabel>Во что играешь?</SectionLabel>
              <Text style={styles.hint}>Можно несколько</Text>
            </View>
            <View style={styles.chips}>
              {sports.map((item) => (
                <Chip
                  key={item.id}
                  label={lang === 'kk' ? item.nameKk : item.nameRu}
                  selected={selectedSports.includes(item.nameRu)}
                  onPress={() => toggleSport(item.nameRu)}
                />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <SectionLabel>Твой уровень</SectionLabel>
            <View style={styles.chips}>
              {levels.map((item) => (
                <Chip
                  key={item.value}
                  label={item.label}
                  selected={level === item.value}
                  onPress={() => setLevel(item.value)}
                />
              ))}
            </View>
            <Text style={styles.hint}>
              Поможет подобрать матчи с равными по силе.
            </Text>
          </View>
        </>
      ) : null}

      <View style={styles.section}>
        <Input
          label="Биография · необязательно"
          value={bio}
          onChangeText={setBio}
          multiline
          maxLength={300}
          placeholder="Расскажи немного о себе..."
        />
        <Text style={styles.counter}>{bio.length} / 300</Text>
      </View>

      <View style={styles.section}>
        <SectionLabel>{t.auth.language}</SectionLabel>
        <Segmented<Lang>
          options={[
            { value: 'ru', label: 'Русский' },
            { value: 'kk', label: 'Қазақша' },
          ]}
          value={lang}
          onChange={setLang}
        />
      </View>

      <Modal
        visible={picker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setPicker(null)}>
          <Pressable
            style={styles.modalContent}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.modalTitle}>
              {picker === 'city' ? 'Выбери город' : 'Выбери район'}
            </Text>
            <ScrollView style={styles.modalScroll}>
              {options.map((item) => (
                <Pressable
                  key={item.value}
                  style={styles.option}
                  onPress={() => {
                    if (picker === 'city') {
                      setCity(item.value);
                      setDistrict('');
                    } else {
                      setDistrict(item.value);
                    }
                    setPicker(null);
                  }}
                >
                  <Text style={styles.optionText}>{item.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button
              title="Отмена"
              variant="soft"
              onPress={() => setPicker(null)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { ...Typography.label, color: Colors.textSecondary, marginTop: 8 },
  avatarSection: { alignItems: 'center', gap: Spacing.sm },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    borderWidth: 1, borderColor: Colors.borderStrong,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  section: { gap: Spacing.md },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  counter: { ...Typography.label, textAlign: 'right', color: Colors.textSecondary },
  hint: { ...Typography.caption, color: Colors.textSecondary },
  footer: { gap: Spacing.md },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center', justifyContent: 'center',
    padding: Spacing.xl,
  },
  modalContent: {
    width: '100%', maxWidth: 440,
    maxHeight: '80%', padding: Spacing.lg,
    borderRadius: Radius.lg, backgroundColor: Colors.surface,
    gap: Spacing.md,
  },
  modalTitle: { ...Typography.h2, color: Colors.text },
  modalScroll: { flexGrow: 0 },
  option: {
    paddingVertical: 14, paddingHorizontal: 12,
    borderBottomWidth: 1, borderColor: Colors.border,
  },
  optionText: { ...Typography.body, color: Colors.text },
});