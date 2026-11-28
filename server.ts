import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 15;

// Read signing secret from env with ephemeral in-memory random fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface ClaimedCredential {
  salt: Buffer;
  hash: Buffer;
}

let claimedCredential: ClaimedCredential | null = null;

interface RateEntry {
  count: number;
  resetAt: number;
}

const attemptStore = new Map<string, RateEntry>();

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function checkRateLimit(req: Request): boolean {
  const key = getClientKey(req);
  const now = Date.now();
  const entry = attemptStore.get(key);
  if (!entry || now > entry.resetAt) {
    attemptStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function clearRateLimit(req: Request): void {
  attemptStore.delete(getClientKey(req));
}

function getEnvOrganizerCode(): string {
  return (process.env.ORGANIZER_CODE ?? '').trim();
}

function hashPasscode(code: string, salt: Buffer): Buffer {
  return crypto.scryptSync(code, salt, 64);
}

function verifyCodeAgainstEnv(input: string, expected: string): boolean {
  const inputDigest = crypto.createHash('sha256').update(input).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(inputDigest, expectedDigest);
}

function verifyCodeAgainstClaimed(
  input: string,
  cred: ClaimedCredential
): boolean {
  const derived = hashPasscode(input, cred.salt);
  return (
    derived.length === cred.hash.length &&
    crypto.timingSafeEqual(derived, cred.hash)
  );
}

function signTokenPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
}

function issueOrganizerToken(): string {
  const now = Date.now();
  const payload = {
    role: 'organizer',
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = signTokenPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

function verifyOrganizerToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = signTokenPayload(encodedPayload);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { role?: unknown; exp?: unknown };
    return (
      parsed.role === 'organizer' &&
      typeof parsed.exp === 'number' &&
      Date.now() < parsed.exp
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/organizer/status', (_req: Request, res: Response) => {
    const envCode = getEnvOrganizerCode();
    const source = envCode
      ? 'env'
      : claimedCredential
        ? 'claimed'
        : 'unconfigured';
    res.json({
      configured: source !== 'unconfigured',
      source,
    });
  });

  app.post('/api/organizer/setup', (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({
        error: 'Слишком много попыток. Подождите несколько минут.',
      });
      return;
    }

    const envCode = getEnvOrganizerCode();
    if (envCode || claimedCredential) {
      res.status(409).json({
        error: 'Код организатора уже настроен. Введите действующий код для входа.',
      });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (rawCode.length < 4 || rawCode.length > 64) {
      res.status(400).json({
        error: 'Код организатора должен содержать от 4 до 64 символов.',
      });
      return;
    }

    const salt = crypto.randomBytes(16);
    const hash = hashPasscode(rawCode, salt);
    claimedCredential = { salt, hash };
    clearRateLimit(req);

    res.json({
      ok: true,
      token: issueOrganizerToken(),
    });
  });

  app.post('/api/organizer/verify', (req: Request, res: Response) => {
    if (!checkRateLimit(req)) {
      res.status(429).json({
        error: 'Слишком много попыток ввода кода. Подождите 5 минут.',
      });
      return;
    }

    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!rawCode || rawCode.length > 64) {
      res.status(400).json({
        error: 'Введите код организатора.',
      });
      return;
    }

    const envCode = getEnvOrganizerCode();
    if (envCode) {
      if (!verifyCodeAgainstEnv(rawCode, envCode)) {
        res.status(401).json({ error: 'Неверный код организатора.' });
        return;
      }
      clearRateLimit(req);
      res.json({ ok: true, token: issueOrganizerToken() });
      return;
    }

    if (!claimedCredential) {
      res.status(409).json({
        error: 'Код организатора ещё не задан. Установите его на форме первого запуска.',
      });
      return;
    }

    if (!verifyCodeAgainstClaimed(rawCode, claimedCredential)) {
      res.status(401).json({ error: 'Неверный код организатора.' });
      return;
    }

    clearRateLimit(req);
    res.json({ ok: true, token: issueOrganizerToken() });
  });

  app.get('/api/organizer/session', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    if (!token || !verifyOrganizerToken(token)) {
      res.status(401).json({ authorized: false });
      return;
    }
    res.json({ authorized: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
