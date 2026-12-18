export interface PasswordRecord {
  passwordHash: string;
  passwordSalt: string;
}

const APP_SALT = "zhiyao-youfang-password-viewer";
const FALLBACK_CIPHER_VERSION = "v2";
const SHA256_CONSTANTS = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
  0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function utf8(value: string) {
  return new TextEncoder().encode(value);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function rotateRight(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/**
 * 局域网 HTTP 页面不属于浏览器的安全上下文，无法使用 crypto.subtle。
 * 这里提供与 Web Crypto 结果一致的 SHA-256 回退，保证手机登录和账号操作可用。
 */
function sha256Bytes(input: Uint8Array): Uint8Array {
  const bitLength = input.length * 8;
  const paddedLength = Math.ceil((input.length + 9) / 64) * 64;
  const data = new Uint8Array(paddedLength);
  data.set(input);
  data[input.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const words = new Uint32Array(64);
  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4, false);
    }
    for (let index = 16; index < 64; index += 1) {
      const w15 = words[index - 15];
      const w2 = words[index - 2];
      const s0 =
        rotateRight(w15, 7) ^ rotateRight(w15, 18) ^ (w15 >>> 3);
      const s1 =
        rotateRight(w2, 17) ^ rotateRight(w2, 19) ^ (w2 >>> 10);
      words[index] =
        (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let index = 0; index < 64; index += 1) {
      const sum1 =
        rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 =
        (h + sum1 + choice + SHA256_CONSTANTS[index] + words[index]) >>> 0;
      const sum0 =
        rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const output = new Uint8Array(32);
  const outputView = new DataView(output.buffer);
  outputView.setUint32(0, h0, false);
  outputView.setUint32(4, h1, false);
  outputView.setUint32(8, h2, false);
  outputView.setUint32(12, h3, false);
  outputView.setUint32(16, h4, false);
  outputView.setUint32(20, h5, false);
  outputView.setUint32(24, h6, false);
  outputView.setUint32(28, h7, false);
  return output;
}

function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const normalizedKey = key.length > 64 ? sha256Bytes(key) : key;
  const keyBlock = new Uint8Array(64);
  keyBlock.set(normalizedKey);
  const innerPad = new Uint8Array(64);
  const outerPad = new Uint8Array(64);
  for (let index = 0; index < 64; index += 1) {
    innerPad[index] = keyBlock[index] ^ 0x36;
    outerPad[index] = keyBlock[index] ^ 0x5c;
  }
  return sha256Bytes(concatBytes(outerPad, sha256Bytes(concatBytes(innerPad, message))));
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function getSubtleCrypto(): SubtleCrypto | null {
  const subtle = globalThis.crypto?.subtle;
  return subtle && typeof subtle.digest === "function" ? subtle : null;
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join(
    ""
  );
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) {
    throw new Error("密码加密数据格式错误");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function deriveKey(secret: string, subtle: SubtleCrypto): Promise<CryptoKey> {
  const keyMaterial = await subtle.importKey(
    "raw",
    utf8(secret),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: utf8(APP_SALT),
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function fallbackKeys(username: string): {
  encryptionKey: Uint8Array;
  authenticationKey: Uint8Array;
} {
  const master = hmacSha256(utf8(APP_SALT), utf8(username));
  return {
    encryptionKey: hmacSha256(master, utf8("local-password-encryption")),
    authenticationKey: hmacSha256(master, utf8("local-password-authentication"))
  };
}

function createKeyStream(
  key: Uint8Array,
  iv: Uint8Array,
  length: number
): Uint8Array {
  const result = new Uint8Array(length);
  let offset = 0;
  let counter = 0;
  while (offset < length) {
    const counterBytes = new Uint8Array(4);
    new DataView(counterBytes.buffer).setUint32(0, counter, false);
    const block = hmacSha256(
      key,
      concatBytes(utf8("fallback-stream-v1"), iv, counterBytes)
    );
    const chunkLength = Math.min(block.length, length - offset);
    result.set(block.subarray(0, chunkLength), offset);
    offset += chunkLength;
    counter += 1;
  }
  return result;
}

function encryptPasswordFallback(password: string, username: string): string {
  const { encryptionKey, authenticationKey } = fallbackKeys(username);
  const iv = randomBytes(16);
  const plaintext = utf8(password);
  const stream = createKeyStream(encryptionKey, iv, plaintext.length);
  const cipher = new Uint8Array(plaintext.length);
  for (let index = 0; index < plaintext.length; index += 1) {
    cipher[index] = plaintext[index] ^ stream[index];
  }
  const tag = hmacSha256(
    authenticationKey,
    concatBytes(iv, cipher)
  );
  return [
    FALLBACK_CIPHER_VERSION,
    bytesToHex(iv),
    bytesToHex(cipher),
    bytesToHex(tag)
  ].join(":");
}

function decryptPasswordFallback(
  parts: string[],
  username: string
): string {
  if (parts.length !== 4) {
    throw new Error("密码加密数据格式错误");
  }
  const iv = hexToBytes(parts[1]);
  const cipher = hexToBytes(parts[2]);
  const tag = hexToBytes(parts[3]);
  const { encryptionKey, authenticationKey } = fallbackKeys(username);
  const expectedTag = hmacSha256(
    authenticationKey,
    concatBytes(iv, cipher)
  );
  if (!equalBytes(tag, expectedTag)) {
    throw new Error("密码校验失败，请重新登录后再试");
  }
  const stream = createKeyStream(encryptionKey, iv, cipher.length);
  const plaintext = new Uint8Array(cipher.length);
  for (let index = 0; index < cipher.length; index += 1) {
    plaintext[index] = cipher[index] ^ stream[index];
  }
  return new TextDecoder().decode(plaintext);
}

export async function encryptPassword(
  password: string,
  username: string
): Promise<string> {
  const subtle = getSubtleCrypto();
  if (!subtle) {
    return encryptPasswordFallback(password, username);
  }
  const key = await deriveKey(username, subtle);
  const iv = randomBytes(12);
  const encrypted = await subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    utf8(password)
  );
  return `${bytesToHex(iv)}:${bytesToHex(new Uint8Array(encrypted))}`;
}

export async function decryptPassword(
  encrypted: string,
  username: string
): Promise<string> {
  const parts = encrypted.split(":");
  if (parts[0] === FALLBACK_CIPHER_VERSION) {
    return decryptPasswordFallback(parts, username);
  }
  if (parts.length !== 2) throw new Error("密码加密数据格式错误");
  const [ivHex, cipherHex] = parts;
  const subtle = getSubtleCrypto();
  if (!subtle) {
    throw new Error("当前连接不是安全连接，暂时无法查看已保存的密码");
  }
  const key = await deriveKey(username, subtle);
  const iv = hexToBytes(ivHex);
  const cipher = hexToBytes(cipherHex);
  const decrypted = await subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    cipher as BufferSource
  );
  return new TextDecoder().decode(decrypted);
}

export async function createPasswordRecord(
  password: string
): Promise<PasswordRecord> {
  const saltBytes = randomBytes(16);
  const passwordSalt = bytesToHex(saltBytes);
  return {
    passwordSalt,
    passwordHash: await hashPassword(password, passwordSalt)
  };
}

export async function hashPassword(
  password: string,
  passwordSalt: string
): Promise<string> {
  const encoded = utf8(`${passwordSalt}:${password}`);
  const subtle = getSubtleCrypto();
  const digest = subtle
    ? await subtle.digest("SHA-256", encoded)
    : sha256Bytes(encoded);
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyPassword(
  password: string,
  expectedHash: string,
  passwordSalt: string
): Promise<boolean> {
  return (await hashPassword(password, passwordSalt)) === expectedHash;
}
