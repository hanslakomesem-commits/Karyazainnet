// V4.2: independent verification of a Neon OTP JWT. Not a Supabase session.
export class RecoveryIdentityError extends Error {
  constructor(public readonly status: number) { super('NEON_RECOVERY_IDENTITY'); }
}
export type RecoveryIdentity = {
  source_uid: string;
  account_role: 'admin' | 'reseller' | 'public';
  access: 'recovery_read_only';
  transactions_enabled: false;
};
export async function verifyRecoveryIdentity(
  token: string, endpoint: string, request: typeof fetch = fetch,
): Promise<RecoveryIdentity> {
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) || token.length > 8192)
    throw new RecoveryIdentityError(401);
  let base: URL;
  try { base = new URL(endpoint); } catch { throw new RecoveryIdentityError(503); }
  if (base.protocol !== 'https:' || !base.hostname.endsWith('.neon.tech') ||
      base.username || base.password || base.search || base.hash || base.port)
    throw new RecoveryIdentityError(503);
  let res: Response;
  try {
    res = await request(base.href.replace(/\/$/, '') + '/rpc/academic_recovery_identity', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token,
        'Content-Profile': 'nota_recovery', 'Content-Type': 'application/json', Accept: 'application/json' },
      body: '{}', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
  } catch { throw new RecoveryIdentityError(503); }
  if (res.status === 401 || res.status === 403) throw new RecoveryIdentityError(401);
  if (!res.ok) throw new RecoveryIdentityError(503);
  let v: any;
  try { v = await res.json(); } catch { throw new RecoveryIdentityError(503); }
  if (!v || typeof v.source_uid !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.source_uid) ||
      !['admin','reseller','public'].includes(v.account_role) ||
      v.access !== 'recovery_read_only' || v.transactions_enabled !== false)
    throw new RecoveryIdentityError(503);
  return { source_uid: v.source_uid, account_role: v.account_role,
    access: 'recovery_read_only', transactions_enabled: false };
}
