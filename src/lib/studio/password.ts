import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// scrypt at N=2^16, r=8, p=2: about 64 MB and a noticeable pause per guess.
const N = 65536;
const R = 8;
const P = 2;

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 200;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, 32, { N: n, r, p, maxmem: 256 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

const NOBODY = ["scrypt", N, R, P, Buffer.alloc(16).toString("base64"), Buffer.alloc(32).toString("base64")].join("$");

/** With no stored hash it does the same work and fails, so timing does not reveal which emails exist. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [, n, r, p, salt, key] = (stored ?? NOBODY).split("$");
  const expected = Buffer.from(key, "base64");
  const given = await derive(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p));
  return expected.length === given.length && timingSafeEqual(expected, given) && Boolean(stored);
}
