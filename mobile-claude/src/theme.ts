import { useColorScheme } from 'react-native';

/** Snow, stone and glacier. Colour belongs to data and status, never to chrome. */
const light = {
  ground: '#f4f5f0', raised: '#ffffff', ink: '#202522', muted: '#56625d', line: '#d3d9d2',
  timberline: '#1f5d7a', meadows: '#5593ac', track: '#e2e7e2', link: '#1f5d7a',
  hold: '#a8420a', good: '#2b6246', notice: '#fbe6d0', noticeInk: '#6f2b06', bar: '#ffffff',
};
const dark: typeof light = {
  ground: '#10181a', raised: '#192426', ink: '#eef2ee', muted: '#9fada8', line: '#2b393a',
  timberline: '#a9d8ea', meadows: '#5b9ab3', track: '#213032', link: '#a9d8ea',
  hold: '#ffa05c', good: '#8fcfa9', notice: '#3b2514', noticeInk: '#ffcfa6', bar: '#141e20',
};
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const font = {
  body: 'Archivo_400Regular', medium: 'Archivo_500Medium', strong: 'Archivo_600SemiBold',
  figure: 'ArchivoNarrow_700Bold', label: 'ArchivoNarrow_600SemiBold',
};

/** Side margin of every screen. */
export const GUTTER = 20;
