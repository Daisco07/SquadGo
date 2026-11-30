import { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Api } from '@/shared/api/endpoints';
import { ErrorText, Page } from '@/shared/components';
import { useI18n } from '@/shared/i18n';
import { Button, Input } from '@/shared/ui';
import { CityDistrictPicker } from '@/features/location/CityDistrictPicker';

/** S-06: создание площадки арендодателем — предусловие публикации часов (FR-10). */
export default function NewVenueScreen() {
  const { t, errorText } = useI18n();
  const [title, setTitle] = useState('');
  const [address, setAddress] = useState('');
  const [place, setPlace] = useState<{ city?: string; districtId?: number }>({});
  const { districtId } = place;
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    try {
      const v = await Api.createVenue({ name: title.trim(), address: address.trim(), districtId: districtId! });
      router.replace(`/venue/${v.id}` as Href);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Page title={t.landlord.newVenueTitle} footer={<Button title={t.common.save} disabled={title.trim().length < 2 || address.trim().length < 3 || !districtId} onPress={() => void save()} />}>
      <Input label={t.landlord.venueName} value={title} onChangeText={setTitle} />
      <Input label={t.landlord.address} value={address} onChangeText={setAddress} />
      <CityDistrictPicker city={place.city} districtId={place.districtId} onChange={setPlace} />
      <ErrorText text={error} />
    </Page>
  );
}

