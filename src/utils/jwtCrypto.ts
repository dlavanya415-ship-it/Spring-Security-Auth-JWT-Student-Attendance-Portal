export type PortalRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureB64: string;
}

export function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlEncodeJson(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncodeBytes(bytes);
}

export function base64UrlDecodeString(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function generateRandomBase64Secret(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function validateBase64Secret(secretB64: string): {
  valid: boolean;
  byteLength: number;
  error: string | null;
  bytes: Uint8Array | null;
} {
  if (!secretB64 || !secretB64.trim()) {
    return { valid: false, byteLength: 0, error: 'JWT_SECRET_BASE64 must be set', bytes: null };
  }
  try {
    const binary = atob(secretB64.trim());
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (bytes.length < 32) {
      return {
        valid: false,
        byteLength: bytes.length,
        error: `JWT_SECRET_BASE64 must decode to at least 32 bytes (256 bits) for HS256; received ${bytes.length} bytes`,
        bytes: null,
      };
    }
    return { valid: true, byteLength: bytes.length, error: null, bytes };
  } catch {
    return { valid: false, byteLength: 0, error: 'JWT_SECRET_BASE64 is not valid Base64', bytes: null };
  }
}

async function importHmacKey(secretBytes: Uint8Array): Promise<CryptoKey> {
  const bufferCopy = new Uint8Array(secretBytes.length);
  bufferCopy.set(secretBytes);
  return crypto.subtle.importKey(
    'raw',
    bufferCopy.buffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signHs256Jwt(params: {
  secretBytes: Uint8Array;
  username: string;
  roles: PortalRole[];
  issuer: string;
  studentId?: string;
  ttlSeconds: number;
  issuedAtSeconds?: number;
}): Promise<string> {
  const nowSec = params.issuedAtSeconds ?? Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload: Record<string, unknown> = {
    jti: crypto.randomUUID(),
    iss: params.issuer,
    sub: params.username,
    iat: nowSec,
    exp: nowSec + params.ttlSeconds,
    roles: params.roles,
  };
  if (params.studentId && params.studentId.trim()) {
    payload.studentId = params.studentId.trim();
  }

  const signingInput = `${base64UrlEncodeJson(header)}.${base64UrlEncodeJson(payload)}`;
  const key = await importHmacKey(params.secretBytes);
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;
}

export async function verifyHs256Jwt(
  token: string,
  secretBytes: Uint8Array,
  expectedIssuer: string,
  clockSkewSeconds = 30
): Promise<{
  ok: boolean;
  reason?: string;
  claims?: { sub: string; iss: string; roles: PortalRole[]; studentId?: string; exp: number };
}> {
  if (!token || !token.trim() || token.length > 4096) {
    return { ok: false, reason: 'Malformed authentication token' };
  }
  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return { ok: false, reason: 'Invalid or expired authentication token' };
  }

  try {
    const header = JSON.parse(base64UrlDecodeString(parts[0])) as Record<string, unknown>;
    if (header.alg !== 'HS256') {
      return { ok: false, reason: 'Invalid or expired authentication token' };
    }

    const signingInput = `${parts[0]}.${parts[1]}`;
    const sigPadded = parts[2].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (sigPadded.length % 4)) % 4;
    const sigBin = atob(sigPadded + '='.repeat(padLen));
    const sigBytes = new Uint8Array(sigBin.length);
    for (let i = 0; i < sigBin.length; i += 1) {
      sigBytes[i] = sigBin.charCodeAt(i);
    }

    const key = await importHmacKey(secretBytes);
    const sigOk = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer,
      new TextEncoder().encode(signingInput)
    );
    if (!sigOk) {
      return { ok: false, reason: 'Invalid or expired authentication token' };
    }

    const payload = JSON.parse(base64UrlDecodeString(parts[1])) as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || nowSec - clockSkewSeconds >= payload.exp) {
      return { ok: false, reason: 'Invalid or expired authentication token' };
    }
    if (payload.iss !== expectedIssuer) {
      return { ok: false, reason: 'Invalid or expired authentication token' };
    }
    if (typeof payload.sub !== 'string' || !payload.sub.trim()) {
      return { ok: false, reason: 'Missing token subject' };
    }
    const validRoles = Array.isArray(payload.roles)
      ? payload.roles.filter((r): r is PortalRole => r === 'ADMIN' || r === 'TEACHER' || r === 'STUDENT')
      : [];
    if (validRoles.length === 0) {
      return { ok: false, reason: 'Missing valid role claim' };
    }

    return {
      ok: true,
      claims: {
        sub: payload.sub,
        iss: payload.iss as string,
        roles: validRoles,
        studentId: typeof payload.studentId === 'string' ? payload.studentId : undefined,
        exp: payload.exp,
      },
    };
  } catch {
    return { ok: false, reason: 'Invalid or expired authentication token' };
  }
}

export function decodeJwtParts(token: string): DecodedJwt | null {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    return {
      header: JSON.parse(base64UrlDecodeString(parts[0])),
      payload: JSON.parse(base64UrlDecodeString(parts[1])),
      signatureB64: parts[2],
    };
  } catch {
    return null;
  }
}

/**
 * Exact browser port of com.portal.attendance.service.InputHygiene
 */
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const MULTI_WS_REGEX = /\s+/g;
const LIKE_META_REGEX = /[%_'"\\;]/g;

export function hygieneCleanText(raw: string, maxLength: number): string | null {
  if (!raw || maxLength <= 0) return null;
  const noCtrl = raw.replace(CONTROL_CHAR_REGEX, '');
  const collapsed = noCtrl.replace(MULTI_WS_REGEX, ' ').trim();
  if (!collapsed) return null;
  return collapsed.length > maxLength ? collapsed.slice(0, maxLength).trim() : collapsed;
}

export function hygieneCleanSearchPrefix(raw: string, maxLength: number): string | null {
  const cleaned = hygieneCleanText(raw, maxLength);
  if (!cleaned) return null;
  const stripped = cleaned.replace(LIKE_META_REGEX, '').trim();
  if (!stripped) return null;
  return stripped.toLowerCase();
}

export function hygieneCleanCode(raw: string, maxLength: number): string | null {
  const cleaned = hygieneCleanText(raw, maxLength);
  if (!cleaned) return null;
  return cleaned.toUpperCase();
}
