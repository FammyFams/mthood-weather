import Svg, { Path } from 'react-native-svg';

const shapes = {
  index: 'M2 20 9.2 6.4l3 5.2L14.6 8 22 20ZM9.3 10.2 7.6 13.4l1.8-.9 1.6 1.3.3-.5Z',
  forecast: 'M7 14.5a4.5 4.5 0 0 1-.4-9A5.8 5.8 0 0 1 17.6 7a3.8 3.8 0 0 1-.4 7.5ZM7.5 17h2v2h-2ZM11.2 20h2v2h-2ZM14.9 17h2v2h-2Z',
  resorts: 'M3 3.2 21 6v2L3 5.2ZM11.2 6.6h1.6v4.2h-1.6ZM5 10.8h14v2H7v4h12v2h-1.6V21h-2v-2.2H8.6V21h-2v-2.2H5Z',
  cams: 'M3 6h12a1.5 1.5 0 0 1 1.5 1.5v2.7L21.5 7v10l-5-3.2v2.7A1.5 1.5 0 0 1 15 18H3a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 3 6Z',
  roads: 'M8.6 3h2.6v4H7.8ZM12.8 3h2.6l.8 4h-3.4ZM7.4 9h3.8v5H6.4ZM12.8 9h3.8l1 5h-4.8ZM6 16h5.2v5H5ZM12.8 16H18l1 5h-6.2Z',
};
export type TabName = keyof typeof shapes;

export function TabIcon({ name, color }: { name: TabName; color: string }) {
  return <Svg width={26} height={26} viewBox="0 0 24 24"><Path d={shapes[name]} fill={color} fillRule="evenodd" /></Svg>;
}
