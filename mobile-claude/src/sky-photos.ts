import type { Sky } from './sky';

/** Photos for each kind of day; where there are two, they take turns. All are CC0 except the rain, which must be credited on screen. */
export const SKY_PHOTO: Record<Sky, number[]> = {
  // https://www.rawpixel.com/image/5920011 and .../5910926
  snow: [require('../assets/sky/snow.jpg'), require('../assets/sky/snow-2.jpg')],
  // https://www.rawpixel.com/image/5913081
  mix: [require('../assets/sky/mix.jpg')],
  // https://commons.wikimedia.org/wiki/File:Blue_glass_(37334435294).jpg
  rain: [require('../assets/sky/rain.jpg')],
  // https://www.rawpixel.com/image/3300260
  wind: [require('../assets/sky/wind.jpg')],
  // Cole Mader, https://stocksnap.io/photo/nature-landscape-TCETZNJQDH
  cloud: [require('../assets/sky/cloud.jpg')],
  // Denis Linine, https://stocksnap.io/photo/summit-peak-MED3FDFI2C
  partly: [require('../assets/sky/partly.jpg')],
  // Denis Linine, https://stocksnap.io/photo/switzerland-alps-AVT6QJONT1 and .../switzerland-alps-HXHKOKEQOE
  sun: [require('../assets/sky/sun.jpg'), require('../assets/sky/sun-2.jpg')],
};

export const RAIN_CREDIT = {
  label: 'Rain photo: VV Nincic, CC BY 2.0, cropped and darkened',
  url: 'https://commons.wikimedia.org/wiki/File:Blue_glass_(37334435294).jpg',
};
