function timestamp(value: unknown) {
  return typeof value === 'string' ? Date.parse(value) : NaN;
}

export function backupDue(value: unknown, now = Date.now()) {
  const age = now - timestamp(value);
  return !Number.isFinite(age) || age < 0 || age >= 30 * 60_000;
}

export function newerReport(current: string, candidate: unknown, now = Date.now()) {
  const next = timestamp(candidate);
  return next > timestamp(current) && next <= now;
}
