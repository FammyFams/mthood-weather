import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { isWide } from './layout';

export const useWide = () => isWide(useWindowDimensions().width);

/**
 * Two halves of a screen: side by side in a wide window, one after the other on a phone.
 * The same views are used both ways, so turning an iPad keeps what was open.
 */
export function Columns({ left, right }: { left: ReactNode; right: ReactNode }) {
  const wide = useWide();
  const half = wide ? { flex: 1, minWidth: 0 } : undefined;
  return (
    <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start' } : undefined}>
      <View style={half}>{left}</View>
      <View style={half}>{right}</View>
    </View>
  );
}
