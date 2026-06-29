/**
 * utils/crypto.js
 * AES-256-GCM encryption using HKDF-SHA512 key derivation.
 *
 * Matches the original app's approach:
 *  - Master key loaded from ENCRYPTION_MASTER_KEY (hex string, ≥64 chars)
 *  - Per-message key derived via hkdfSync(sha512, masterKey, salt, info, 32)
 *  - Key versioning via ENCRYPTION_SALT_VERSION for rotation support
 *  - AAD bound to 'chat-message' for domain separation
 *
 * Key rotation:
 *  1. Generate new ENCRYPTION_MASTER_KEY
 *  2. Bump ENCRYPTION_SALT_VERSION
 *  3. Old messages decrypt fine (version stored per message)
 *  4. New messages use new key + version
 */

import { hkdfSync, randomBytes, createCipheriv, createDecipheriv } from 'crypto';

// ── Boot-time check ────────────────────────────────────────────────────────────
if (!process.env.ENCRYPTION_MASTER_KEY || process.env.ENCRYPTION_MASTER_KEY.length < 64) {
  console.error('❌ [ENCRYPTION] ENCRYPTION_MASTER_KEY is missing or too weak!');
  console.error('   Generate: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  process.exit(1);
}

const MASTER_KEY    = Buffer.from(process.env.ENCRYPTION_MASTER_KEY, 'hex');
const SALT_VERSION  = process.env.ENCRYPTION_SALT_VERSION || '1';
const ALGORITHM     = 'aes-256-gcm';
const AAD           = Buffer.from('chat-message');

// ── Key derivation ─────────────────────────────────────────────────────────────

function deriveKey(salt, version = SALT_VERSION) {
  return hkdfSync(
    'sha512',
    MASTER_KEY,
    salt,
    Buffer.from(`chat-encryption-v${version}`),
    32
  );
}

// ── Encrypt ───────────────────────────────────────────────────────────────────

export function encryptMessage(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') {
    throw new Error('Invalid plaintext');
  }

  const salt = randomBytes(64);
  const key  = deriveKey(salt);
  const iv   = randomBytes(64); // GCM standard nonce

  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(AAD);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  return {
    ciphertext: encrypted.toString('hex'),
    iv:         iv.toString('hex'),
    tag:        cipher.getAuthTag().toString('hex'),
    salt:       salt.toString('hex'),
    version:    SALT_VERSION,
  };
}

// ── Decrypt ───────────────────────────────────────────────────────────────────

export function decryptMessage({ ciphertext, iv, tag, salt, version }) {
  if (!ciphertext || !iv || !tag || !salt) {
    throw new Error('Missing required decryption fields');
  }

  try {
    const key = deriveKey(Buffer.from(salt, 'hex'), version);

    const decipher = createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(iv, 'hex')
    );
    decipher.setAAD(AAD);
    decipher.setAuthTag(Buffer.from(tag, 'hex'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'hex')),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  } catch (err) {
    if (err.message.includes('auth tag') || err.message.includes('Unsupported state')) {
      throw new Error('Invalid key or corrupted message');
    }
    throw new Error('Decryption failed');
  }
}

// ── Key rotation notice ────────────────────────────────────────────────────────

export function rotateKeyNotice(newVersion) {
  console.log('🔄 Key rotation: update ENCRYPTION_MASTER_KEY and set:');
  console.log(`   ENCRYPTION_SALT_VERSION=${newVersion}`);
}

// ── Message ID ────────────────────────────────────────────────────────────────

export function generateMessageId() {
  return `msg_${Date.now()}_${randomBytes(64).toString('hex')}`;
}
