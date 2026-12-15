function timestamp(value: unknown) {
  return typeof value === 'string' ? Date.parse(value) : NaN;
}

export function newerReport(current: string, candidate: unknown, now = Date.now()) {
  const next = timestamp(candidate);
  return next > timestamp(current) && next <= now;
}
