import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import 'dotenv/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const AUTHORIZED_OWNER_EMAIL = 'amjidattari565@gmail.com';
const OWNER_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const SESSION_SECRET =
  process.env.OWNER_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const DATA_DIR = path.join(__dirname, '.data');
const UPDATES_FILE = path.join(DATA_DIR, 'app-updates.json');
const ZIP_FILENAME = 'Apna-Hisaab-Android-Project.zip';
const ZIP_CANDIDATE_PATHS = [
  `/.aistudio/artifacts/brain/f29f4ca0-9d2e-4e00-9264-a98abacb2ae9/${ZIP_FILENAME}`,
  `/.aistudio/artifacts/brain/98f64a92-945f-4302-9a36-61f39ec47bc7/${ZIP_FILENAME}`,
  path.join(__dirname, ZIP_FILENAME),
];

type UpdateChannel = 'production' | 'beta' | 'internal';
type UpdateStatus = 'draft' | 'published';

interface AppUpdateRelease {
  id: string;
  versionName: string;
  versionCode: number;
  channel: UpdateChannel;
  rolloutPercent: number;
  mandatory: boolean;
  releaseNotes: string;
  downloadUrl: string;
  status: UpdateStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

interface OwnerTokenPayload {
  sub: string;
  email: string;
  emailVerified: true;
  role: 'owner';
  iat: number;
  exp: number;
  jti: string;
}

interface AuthenticatedRequest extends Request {
  ownerClaims?: OwnerTokenPayload;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signOwnerToken(payload: OwnerTokenPayload): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyOwnerToken(token: string): OwnerTokenPayload | null {
  if (!token || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  if (!header || !body || !sig) return null;

  const data = `${header}.${body}`;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body)) as Partial<OwnerTokenPayload>;
    if (
      parsed.role !== 'owner' ||
      parsed.emailVerified !== true ||
      typeof parsed.email !== 'string' ||
      parsed.email.trim().toLowerCase() !== AUTHORIZED_OWNER_EMAIL ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now() ||
      typeof parsed.sub !== 'string' ||
      !parsed.sub
    ) {
      return null;
    }
    return parsed as OwnerTokenPayload;
  } catch {
    return null;
  }
}

function requireVerifiedOwner(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'Owner authentication required. Sign in with the authorized owner Gmail account.',
    });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const claims = verifyOwnerToken(token);
  if (!claims) {
    res.status(403).json({
      ok: false,
      error: 'Access denied. Only verified owner account credentials are permitted.',
    });
    return;
  }
  req.ownerClaims = claims;
  next();
}

function readUpdatesStore(): AppUpdateRelease[] {
  try {
    if (!fs.existsSync(UPDATES_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(UPDATES_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AppUpdateRelease[]) : [];
  } catch {
    return [];
  }
}

function writeUpdatesStore(releases: AppUpdateRelease[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${UPDATES_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(releases, null, 2), 'utf8');
  fs.renameSync(tmpFile, UPDATES_FILE);
}

function sanitizeHttpsUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Download URL must be a string.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > 500) {
    return { ok: false, error: 'Download URL is too long.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Download URL must use HTTPS.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Download URL must be a valid HTTPS URL.' };
  }
}

function validateNewReleasePayload(body: Record<string, unknown>):
  | {
      ok: true;
      data: {
        versionName: string;
        versionCode: number;
        channel: UpdateChannel;
        rolloutPercent: number;
        mandatory: boolean;
        releaseNotes: string;
        downloadUrl: string;
        status: UpdateStatus;
      };
    }
  | { ok: false; error: string } {
  const versionName = typeof body.versionName === 'string' ? body.versionName.trim() : '';
  if (!/^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]{1,16})?$/.test(versionName) || versionName.length > 32) {
    return { ok: false, error: 'Version name must follow semantic versioning (e.g. 1.2.0).' };
  }

  const versionCode = Number(body.versionCode);
  if (!Number.isInteger(versionCode) || versionCode < 1 || versionCode > 9_999_999) {
    return { ok: false, error: 'Version code must be an integer between 1 and 9999999.' };
  }

  const channel: UpdateChannel =
    body.channel === 'beta' || body.channel === 'internal' ? body.channel : 'production';

  const rolloutPercent =
    body.rolloutPercent === undefined ? 100 : Number(body.rolloutPercent);
  if (!Number.isInteger(rolloutPercent) || rolloutPercent < 1 || rolloutPercent > 100) {
    return { ok: false, error: 'Rollout percentage must be an integer between 1 and 100.' };
  }

  const releaseNotes = typeof body.releaseNotes === 'string' ? body.releaseNotes.trim() : '';
  if (!releaseNotes || releaseNotes.length > 2000) {
    return { ok: false, error: 'Release notes are required (max 2000 characters).' };
  }

  const urlCheck = sanitizeHttpsUrl(body.downloadUrl);
  if (!urlCheck.ok) {
    return urlCheck;
  }

  const status: UpdateStatus = body.status === 'published' ? 'published' : 'draft';
  const mandatory = Boolean(body.mandatory);

  return {
    ok: true,
    data: {
      versionName,
      versionCode,
      channel,
      rolloutPercent,
      mandatory,
      releaseNotes,
      downloadUrl: urlCheck.value,
      status,
    },
  };
}

function findAvailableZipPath(): string | null {
  for (const candidate of ZIP_CANDIDATE_PATHS) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const origin = req.headers.origin;
    if (origin) {
      const configuredAppUrl = (process.env.APP_URL || '').trim();
      const allowedOrigins = new Set(
        [
          'http://localhost:3000',
          'https://localhost',
          'capacitor://localhost',
          configuredAppUrl,
        ].filter(Boolean)
      );
      let isSameHostOrigin = false;
      try {
        const originUrl = new URL(origin);
        const host = req.headers.host || '';
        isSameHostOrigin = Boolean(host && originUrl.host === host);
      } catch {
        isSameHostOrigin = false;
      }

      if (allowedOrigins.has(origin) || isSameHostOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, app: 'Apna Hisab Plus' });
  });

  /**
   * Server-side Google OAuth access_token verification.
   * Verifies email + email_verified + aud/azp directly with Google APIs before
   * issuing a short-lived signed owner session token ONLY for amjidattari565@gmail.com.
   */
  app.post('/api/auth/verify-google', async (req: Request, res: Response) => {
    const rawToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    if (!rawToken || rawToken.length > 4096 || /\s/.test(rawToken)) {
      res.status(400).json({
        authorized: false,
        error: 'A valid Google OAuth access token is required.',
      });
      return;
    }

    try {
      const [userInfoRes, tokenInfoRes] = await Promise.all([
        fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${rawToken}` },
        }),
        fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(rawToken)}`
        ),
      ]);

      if (!userInfoRes.ok || !tokenInfoRes.ok) {
        res.status(401).json({
          authorized: false,
          error: 'Google authentication token could not be verified.',
        });
        return;
      }

      const userInfo = (await userInfoRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
      };
      const tokenInfo = (await tokenInfoRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean | string;
        aud?: string;
        azp?: string;
      };

      const configuredClientId = (
        process.env.GOOGLE_CLIENT_ID ||
        process.env.VITE_GOOGLE_CLIENT_ID ||
        ''
      ).trim();
      if (
        configuredClientId &&
        tokenInfo.aud !== configuredClientId &&
        tokenInfo.azp !== configuredClientId
      ) {
        res.status(403).json({
          authorized: false,
          error: 'Google token audience mismatch.',
        });
        return;
      }

      const userEmail = (userInfo.email || '').trim().toLowerCase();
      const tokenEmail = (tokenInfo.email || '').trim().toLowerCase();
      const emailVerified =
        userInfo.email_verified === true &&
        (tokenInfo.email_verified === true || tokenInfo.email_verified === 'true');

      if (!userEmail || !tokenEmail || userEmail !== tokenEmail || !userInfo.sub) {
        res.status(401).json({
          authorized: false,
          error: 'Verified Google email claim is missing or inconsistent.',
        });
        return;
      }

      if (!emailVerified || userEmail !== AUTHORIZED_OWNER_EMAIL) {
        res.json({
          authorized: false,
          verifiedEmail: userEmail,
          emailVerified,
        });
        return;
      }

      const now = Date.now();
      const claims: OwnerTokenPayload = {
        sub: userInfo.sub,
        email: AUTHORIZED_OWNER_EMAIL,
        emailVerified: true,
        role: 'owner',
        iat: now,
        exp: now + OWNER_TOKEN_TTL_MS,
        jti: crypto.randomUUID(),
      };
      const ownerToken = signOwnerToken(claims);

      res.json({
        authorized: true,
        verifiedEmail: AUTHORIZED_OWNER_EMAIL,
        emailVerified: true,
        ownerToken,
        expiresAt: claims.exp,
      });
    } catch {
      res.status(502).json({
        authorized: false,
        error: 'Unable to reach Google identity verification service.',
      });
    }
  });

  // Public read-only published release check (never exposes drafts or owner controls)
  app.get('/api/app-updates/latest', (_req: Request, res: Response) => {
    const releases = readUpdatesStore();
    const published = releases
      .filter((r) => r.status === 'published')
      .sort((a, b) => b.versionCode - a.versionCode);
    const latest = published[0] ?? null;
    res.json({
      release: latest
        ? {
            id: latest.id,
            versionName: latest.versionName,
            versionCode: latest.versionCode,
            channel: latest.channel,
            rolloutPercent: latest.rolloutPercent,
            mandatory: latest.mandatory,
            releaseNotes: latest.releaseNotes,
            downloadUrl: latest.downloadUrl,
            publishedAt: latest.publishedAt ?? latest.updatedAt,
          }
        : null,
    });
  });

  // Owner session verification check
  app.get('/api/owner/session', requireVerifiedOwner, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      authorized: true,
      email: req.ownerClaims?.email ?? AUTHORIZED_OWNER_EMAIL,
      expiresAt: req.ownerClaims?.exp ?? 0,
    });
  });

  // Protected Owner-Only App Update Management endpoints
  app.get('/api/owner/updates', requireVerifiedOwner, (_req: AuthenticatedRequest, res: Response) => {
    const updates = readUpdatesStore().sort((a, b) => b.versionCode - a.versionCode);
    res.json({
      ok: true,
      ownerEmail: AUTHORIZED_OWNER_EMAIL,
      updates,
    });
  });

  app.post('/api/owner/updates', requireVerifiedOwner, (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const validation = validateNewReleasePayload(body);
    if (!validation.ok) {
      res.status(400).json({ ok: false, error: validation.error });
      return;
    }

    const existing = readUpdatesStore();
    const nowIso = new Date().toISOString();
    const release: AppUpdateRelease = {
      id: `rel_${crypto.randomUUID().slice(0, 12)}`,
      ...validation.data,
      createdBy: req.ownerClaims?.email ?? AUTHORIZED_OWNER_EMAIL,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(validation.data.status === 'published' ? { publishedAt: nowIso } : {}),
    };

    const next = [release, ...existing];
    writeUpdatesStore(next);
    res.status(201).json({ ok: true, release });
  });

  app.patch('/api/owner/updates/:id', requireVerifiedOwner, (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id?.trim();
    if (!id || !/^rel_[a-zA-Z0-9-]{4,32}$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid release ID.' });
      return;
    }

    const existing = readUpdatesStore();
    const target = existing.find((item) => item.id === id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'Update release not found.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const nextStatus: UpdateStatus =
      body.status === 'published' ? 'published' : body.status === 'draft' ? 'draft' : target.status;

    const nextRollout =
      body.rolloutPercent !== undefined ? Number(body.rolloutPercent) : target.rolloutPercent;
    if (!Number.isInteger(nextRollout) || nextRollout < 1 || nextRollout > 100) {
      res.status(400).json({ ok: false, error: 'Rollout percentage must be between 1 and 100.' });
      return;
    }

    const nextNotes =
      typeof body.releaseNotes === 'string' ? body.releaseNotes.trim() : target.releaseNotes;
    if (!nextNotes || nextNotes.length > 2000) {
      res.status(400).json({ ok: false, error: 'Release notes are required (max 2000 characters).' });
      return;
    }

    const urlCheck =
      body.downloadUrl !== undefined
        ? sanitizeHttpsUrl(body.downloadUrl)
        : { ok: true as const, value: target.downloadUrl };
    if (!urlCheck.ok) {
      res.status(400).json({ ok: false, error: urlCheck.error });
      return;
    }

    const nowIso = new Date().toISOString();
    const updated: AppUpdateRelease = {
      ...target,
      status: nextStatus,
      rolloutPercent: nextRollout,
      mandatory: body.mandatory !== undefined ? Boolean(body.mandatory) : target.mandatory,
      releaseNotes: nextNotes,
      downloadUrl: urlCheck.value,
      updatedAt: nowIso,
      ...(nextStatus === 'published' && !target.publishedAt ? { publishedAt: nowIso } : {}),
    };

    writeUpdatesStore(existing.map((item) => (item.id === id ? updated : item)));
    res.json({ ok: true, release: updated });
  });

  app.delete('/api/owner/updates/:id', requireVerifiedOwner, (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id?.trim();
    if (!id || !/^rel_[a-zA-Z0-9-]{4,32}$/.test(id)) {
      res.status(400).json({ ok: false, error: 'Invalid release ID.' });
      return;
    }
    const existing = readUpdatesStore();
    const filtered = existing.filter((item) => item.id !== id);
    if (filtered.length === existing.length) {
      res.status(404).json({ ok: false, error: 'Update release not found.' });
      return;
    }
    writeUpdatesStore(filtered);
    res.json({ ok: true });
  });

  // Download route for complete Android Project ZIP
  app.get(`/${ZIP_FILENAME}`, (_req: Request, res: Response, next: NextFunction) => {
    const zipPath = findAvailableZipPath();
    if (!zipPath) {
      next();
      return;
    }
    const stat = fs.statSync(zipPath);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${ZIP_FILENAME}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    fs.createReadStream(zipPath).pipe(res);
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/') || req.path.endsWith('.zip')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Apna Hisab Plus server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
