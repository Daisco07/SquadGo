import { Image } from 'expo-image';

type Props = { compact?: boolean; width?: number };

export function Logo({ compact = false, width }: Props) {
  if (compact) {
    const size = width ?? 32;
    return (
      <Image
        source={require('@/assets/icons/icon-logo-min.svg')}
        contentFit="contain"
        style={{ width: size, height: size }}
      />
    );
  }

  const resolvedWidth = width ?? 189;
  return (
    <Image
      source={require('@/assets/icons/icon-logo-full.svg')}
      contentFit="contain"
      style={{ width: resolvedWidth, height: (resolvedWidth / 189) * 42 }}
    />
  );
}
