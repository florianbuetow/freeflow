import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
const cost = 16_384
const blockSize = 8
const parallelization = 1
const keyLength = 64

export async function hashPassword(password: string): Promise<string> {
  validatePassword(password)
  const salt = randomBytes(16)
  const key = await derive(password, salt, keyLength)
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`
}

function derive(
  password: string,
  salt: Buffer,
  length: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      length,
      {
        N: cost,
        r: blockSize,
        p: parallelization,
        maxmem: 64 * 1024 * 1024,
      },
      (error, value) => (error ? reject(error) : resolve(value)),
    )
  })
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const parts = encoded.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const salt = Buffer.from(parts[1], 'base64url')
  const expected = Buffer.from(parts[2], 'base64url')
  const actual = await derive(password, salt, expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function validatePassword(password: string): void {
  if (password.length < 12 || password.length > 256) {
    throw new Error('Password must contain between 12 and 256 characters')
  }
}

export function opaqueToken(): string {
  return randomBytes(32).toString('base64url')
}

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('base64url')
}
