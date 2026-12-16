import crypto from 'node:crypto';

function getEncryptionKey() {
  const secret =
    process.env.TOKEN_ENCRYPTION_KEY ||
    process.env.SESSION_SECRET ||
    process.env.JWT_SECRET ||
    'bugbuster-dev-encryption-key-change-in-prod';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSecret(plaintext) {
  if (!plaintext) return '';
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(encoded) {
  if (!encoded || typeof encoded !== 'string') return '';
  const parts = encoded.split(':');
  if (parts.length !== 3) return '';
  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const ciphertext = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Hashes passwords using Node 24's built-in crypto.argon2id.
 */
export function hashPasswordArgon2(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.argon2(
      'argon2id',
      {
        message: password,
        nonce: salt,
        parallelism: 1,
        tagLength: 32,
        memory: 16384,
        passes: 2,
      },
      (err, derived) => {
        if (err) return reject(err);
        resolve(`$argon2id$v=19$m=16384,t=2,p=1$${salt.toString('hex')}$${derived.toString('hex')}`);
      }
    );
  });
}

export function verifyPasswordArgon2(password, storedHash) {
  return new Promise((resolve) => {
    if (!storedHash || !storedHash.startsWith('$argon2id$')) {
      resolve(false);
      return;
    }
    const parts = storedHash.split('$');
    if (parts.length !== 6) {
      resolve(false);
      return;
    }
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    crypto.argon2(
      'argon2id',
      {
        message: password,
        nonce: salt,
        parallelism: 1,
        tagLength: expected.length,
        memory: 16384,
        passes: 2,
      },
      (err, derived) => {
        if (err || !derived || derived.length !== expected.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(derived, expected));
      }
    );
  });
}
