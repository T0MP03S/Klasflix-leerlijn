import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

const SALT_LEN = 16;
const KEY_LEN = 64;

/**
 * Hash een wachtwoord met scrypt. Geeft een salt+hash string terug die
 * veilig opgeslagen kan worden.
 */
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_LEN).toString("base64");
  const derived = (await scryptAsync(plain, salt, KEY_LEN)) as Buffer;
  return `${salt}:${derived.toString("base64")}`;
}

/**
 * Verifieer een wachtwoord tegen een salt+hash string.
 */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  const [salt, hashB64] = hash.split(":");
  if (!salt || !hashB64) return false;
  const derived = (await scryptAsync(plain, salt, KEY_LEN)) as Buffer;
  const expected = Buffer.from(hashB64, "base64");
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

/**
 * Genereer een willekeurige token-string (URL-safe, base64url).
 */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * Genereer een UUID-v4 string (gebruikt voor primary keys).
 */
export function generateId(): string {
  return crypto.randomUUID();
}

/**
 * Hash een token met SHA-256. We slaan alleen de hash op in de database,
 * zodat een gelekte DB geen bruikbare sessie-/reset-tokens prijsgeeft.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}
