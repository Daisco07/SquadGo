import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

export type IconName =
  | 'arrow-left'
  | 'arrow-right'
  | 'bell'
  | 'calendar-days'
  | 'camera'
  | 'check'
  | 'chevron-down'
  | 'chevron-right'
  | 'heart'
  | 'layout-grid'
  | 'map-pin'
  | 'sliders-horizontal'
  | 'user-round';

const icons = {
  'arrow-left': require('@/assets/figma/arrow-left.svg'),
  'arrow-right': require('@/assets/figma/arrow-right.svg'),
  bell: require('@/assets/figma/bell.svg'),
  'calendar-days': require('@/assets/figma/calendar-days.svg'),
  camera: require('@/assets/figma/camera.svg'),
  check: require('@/assets/figma/check.svg'),
  'chevron-down': require('@/assets/figma/chevron-down.svg'),
  'chevron-right': require('@/assets/figma/chevron-right.svg'),
  heart: require('@/assets/figma/heart.svg'),
  'layout-grid': require('@/assets/figma/layout-grid.svg'),
  'map-pin': require('@/assets/figma/map-pin.svg'),
  'sliders-horizontal': require('@/assets/figma/sliders-horizontal.svg'),
  'user-round': require('@/assets/figma/user-round.svg'),
} as const;

type Props = {
  name: IconName;
  size?: number;
  tintColor?: string;
  style?: StyleProp<ImageStyle>;
};

export function Icon({ name, size = 18, tintColor, style }: Props) {
  return (
    <Image
      source={icons[name]}
      contentFit="contain"
      tintColor={tintColor}
      style={[{ width: size, height: size }, style]}
    />
  );
}
