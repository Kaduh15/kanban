const windowMs = 15 * 60_000;
const emailLimit = 10;
const ipLimit = 30;

export function createAttemptLimiter(now = Date.now) {
  let windowEndsAt = now() + windowMs;
  const byIp = new Map<string, number>();
  const byEmail = new Map<string, number>();

  return (ip: string, email: string) => {
    const time = now();
    if (time >= windowEndsAt) {
      windowEndsAt = time + windowMs;
      byIp.clear();
      byEmail.clear();
    }

    const ipAttempts = byIp.get(ip) ?? 0;
    const emailAttempts = byEmail.get(email) ?? 0;
    if (ipAttempts >= ipLimit || emailAttempts >= emailLimit) {
      return Math.ceil((windowEndsAt - time) / 1000);
    }
    byIp.set(ip, ipAttempts + 1);
    byEmail.set(email, emailAttempts + 1);
    return 0;
  };
}
