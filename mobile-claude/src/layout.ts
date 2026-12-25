/**
 * Windows at least this wide get two columns: an iPad, or the inside of an iPhone Duo (about 669 points).
 * Every other iPhone, and a narrow iPad window, is narrower.
 */
const WIDE = 600;

export const isWide = (width: number) => width >= WIDE;

const PHONE_PEAK = 264;

/** The mountain's height: fixed on a phone, then growing with the window, but never most of a short one. */
export const peakHeight = (width: number, height: number) =>
  isWide(width) ? Math.round(Math.max(PHONE_PEAK, Math.min(460, width * 0.42, height * 0.42))) : PHONE_PEAK;

/** How many webcams sit side by side. */
export const camColumns = (width: number) => (width >= 1100 ? 3 : isWide(width) ? 2 : 1);
