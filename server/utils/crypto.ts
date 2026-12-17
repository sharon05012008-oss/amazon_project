import crypto from 'node:crypto';
import { config } from '../config.ts';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(token)
    .digest('hex');
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(otp: string, salt: string): string {
  return crypto
    .createHmac('sha256', config.otpPepper)
    .update(`${salt}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(otp: string, salt: string, storedHash: string): boolean {
  const candidate = Buffer.from(hashOtp(otp, salt), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

/**
 * Deterministic location fuzzing for public privacy (approx ~35-45m offset)
 * so citizens' exact driveway/home location isn't exposed publicly while
 * keeping issue markers accurate on the neighborhood map.
 */
export function fuzzLocationForPublic(
  lat: number,
  lng: number,
  seed: string,
  radiusMeters = 40
): { publicLat: number; publicLng: number } {
  const hash = crypto.createHash('sha256').update(seed).digest();
  const angle = (hash.readUInt16BE(0) / 65535) * Math.PI * 2;
  const distance = (0.45 + (hash.readUInt16BE(2) / 65535) * 0.55) * radiusMeters;

  const dLat = (distance * Math.cos(angle)) / 111320;
  const dLng = (distance * Math.sin(angle)) / (111320 * Math.cos((lat * Math.PI) / 180));

  return {
    publicLat: Number((lat + dLat).toFixed(5)),
    publicLng: Number((lng + dLng).toFixed(5)),
  };
}
