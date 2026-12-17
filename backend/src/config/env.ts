import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const envBoolean = (defaultValue = false) =>
  z.preprocess(value => {
    if (value === undefined || value === null || value === '') return defaultValue;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
    return value;
  }, z.boolean());

const stripQuotes = (val: string): string => {
  let cleaned = val.trim();
  while (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (cleaned.startsWith('"') || cleaned.startsWith("'")) {
    cleaned = cleaned.slice(1).trim();
  }
  if (cleaned.endsWith('"') || cleaned.endsWith("'")) {
    cleaned = cleaned.slice(0, -1).trim();
  }
  return cleaned;
};

const optionalString = () =>
  z.preprocess(value => {
    if (value === undefined || value === null) return undefined;
    const trimmed = stripQuotes(String(value));
    return trimmed ? trimmed : undefined;
  }, z.string().optional());

const optionalUrl = () =>
  z.preprocess(value => {
    if (value === undefined || value === null) return undefined;
    const trimmed = String(value).trim();
    return trimmed ? trimmed : undefined;
  }, z.string().url().optional());

dotenv.config({
  path: [
    path.resolve(process.cwd(), '.env'),
    path.resolve(currentDir, '../../.env'),
    path.resolve(currentDir, '../../../.env')
  ],
  override: false,
  quiet: true
});

const isEnvValueEmpty = (val: unknown): boolean => {
  if (val === undefined || val === null) return true;
  const str = String(val).trim();
  return str === '' || str === 'undefined' || str === 'null';
};

const withFallback = <T extends z.ZodTypeAny>(fallbackKeys: string[], schema: T): T => {
  return z.preprocess(val => {
    if (!isEnvValueEmpty(val)) {
      return val;
    }
    for (const key of fallbackKeys) {
      const fb = process.env[key];
      if (!isEnvValueEmpty(fb)) {
        return fb;
      }
    }
    return undefined;
  }, schema) as unknown as T;
};

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5001),
  DATABASE_URL: withFallback(['POSTGRES_PRISMA_URL', 'POSTGRES_URL'], z.string().min(1).optional()),
  PRISMA_CONNECTION_LIMIT: z.coerce.number().int().positive().default(10),
  PRISMA_POOL_TIMEOUT: z.coerce.number().int().positive().default(30),
  JWT_SECRET: z.string().min(8, 'JWT_SECRET must be at least 8 characters').optional(),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters').optional(),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters').optional(),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),
  FAILED_LOGIN_LOCK_THRESHOLD: z.coerce.number().int().min(3).max(20).default(5),
  FAILED_LOGIN_LOCK_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  FRONTEND_URL: withFallback([
    'NEXT_PUBLIC_PORTAL_URL',
    'NEXT_PUBLIC_APP_URL',
    'NEXT_PUBLIC_FRONTEND_URL',
    'NEXT_PUBLIC_URL',
    'NEXT_PUBLIC_SITE_URL',
    'PRODUCTION_URL',
    'PUBLIC_URL',
    'APP_URL',
    'PORTAL_URL'
  ], z.string().optional()),
  CORS_ALLOW_VERCEL_PREVIEWS: envBoolean(false),
  REDIS_URL: z.string().optional(),
  REDIS_HOST: z.string().optional(),
  REDIS_PORT: z.coerce.number().int().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_DB: z.coerce.number().int().min(0).max(15).default(0),
  REDIS_TLS: envBoolean(false),
  REDIS_PREFIX: z.string().default('msme:'),
  CACHE_DRIVER: z.enum(['redis', 'valkey', 'memory']).default('redis'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  REQUEST_BODY_LIMIT: z.string().default('1mb'),
  LOG_LEVEL: z.string().default('info'),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  STORAGE_PROVIDER: z.string().default('gcp'),
  GCS_BUCKET_NAME: withFallback(['GCP_STORAGE_BUCKET'], z.string()).default('jsgsmile1'),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  GCP_PROJECT_ID: z.string().optional(),
  GCP_SERVICE_ACCOUNT_JSON: z.string().optional(),
  PAYMENT_PROVIDER: z.preprocess(val => {
    if (val === undefined || val === null || String(val).trim() === '') return 'bank_transfer';
    const normalized = String(val).trim().toLowerCase();
    const validProviders = ['bandhan', 'bank_transfer'];
    if (!validProviders.includes(normalized)) {
      console.warn(`[env] WARNING: Unknown PAYMENT_PROVIDER "${val}"; defaulting to "bank_transfer". Valid options: ${validProviders.join(', ')}`);
      return 'bank_transfer';
    }
    return normalized;
  }, z.enum(['bandhan', 'bank_transfer'])),
  BANDHAN_MERCHANT_ID: z.string().optional(),
  BANDHAN_SECRET_KEY: z.string().optional(),
  BANDHAN_WEBHOOK_SECRET: z.string().optional(),
  BANK_TRANSFER_VIRTUAL_ACCOUNT: z.string().optional(),
  SMTP_HOST: z.preprocess(val => (val ? stripQuotes(String(val)) : 'smtp.gmail.com'), z.string().default('smtp.gmail.com')),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: optionalString(),
  SMTP_PASS: optionalString(),
  SMS_ENABLED: envBoolean(false),
  SMS_PROVIDER: z.enum(['msg91']).default('msg91'),
  MSG91_AUTH_KEY: optionalString(),
  MSG91_SENDER_ID: optionalString(),
  MSG91_BASE_URL: z.string().url().default('https://control.msg91.com'),
  MSG91_COMMON_OTP_TEMPLATE_ID: optionalString(),
  MSG91_OTP_BRAND_NAME: z.string().default('JsgSMILE Portal'),
  APISETU_API_KEY: z.string().optional(),
  APISETU_CLIENT_ID: z.string().optional(),
  APISETU_GST_URL: z.string().url().default('https://apisetu.gov.in/gstn/v1/taxpayers/{gstin}'),
  APISETU_GST_EMAIL: optionalString(),
  APISETU_GST_MOBILE: optionalString(),
  APISETU_CONTACT_EMAIL: optionalString(),
  APISETU_CONTACT_MOBILE: optionalString(),
  APISETU_GST_CERTIFICATE_FALLBACK: envBoolean(false),
  APISETU_ALLOW_INSECURE_TLS: envBoolean(false),
  MERIPEHCHAAN_CLIENT_ID: optionalString(),
  MERIPEHCHAAN_CLIENT_SECRET: optionalString(),
  MERIPEHCHAAN_AUTH_URL: withFallback(['authorization_endpoint', 'AUTHORIZATION_ENDPOINT'], optionalUrl()),
  MERIPEHCHAAN_TOKEN_URL: withFallback(['token_endpoint', 'TOKEN_ENDPOINT'], optionalUrl()),
  MERIPEHCHAAN_USERINFO_URL: withFallback(['userinfo_endpoint', 'USERINFO_ENDPOINT'], optionalUrl()),
  MERIPEHCHAAN_JWKS_URL: withFallback(['jwks_uri', 'JWKS_URI'], optionalUrl()),
  MERIPEHCHAAN_ISSUER: withFallback(['issuer', 'ISSUER'], optionalString()),
  MERIPEHCHAAN_REDIRECT_URI: withFallback(['MERIPEHCHAAN_REDIRECT_URI', 'DIGILOCKER_REDIRECT_URI'], optionalUrl()),
  MERIPEHCHAAN_SCOPES: z.string().default('openid profile email'),
  MERIPEHCHAAN_ACR: optionalString(),
  DIGILOCKER_SERVICE_NAME: withFallback(['MERIPEHCHAAN_SERVICE_NAME'], z.string().trim().max(50).default('JsgSmile MSME Portal')),
  DIGILOCKER_PURPOSE_ONBOARDING: withFallback(['MERIPEHCHAAN_PURPOSE_ONBOARDING'], z.string().trim().max(50).default('User Onboarding KYC Verification')),
  DIGILOCKER_PURPOSE_PREREG: withFallback(['MERIPEHCHAAN_PURPOSE_PREREG'], z.string().trim().max(50).default('Pre Registration KYC Verification')),
  AADHAAR_KYC_SESSION_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
  FIELD_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'FIELD_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)').default('ff92cfcd20b31bd6da9d2333f4251905d38e7d8753cd0bc871e1614a31568e35'),
  FIELD_ENCRYPTION_KEY_FALLBACK: z.string().regex(/^[0-9a-fA-F]{64}$/, 'FIELD_ENCRYPTION_KEY_FALLBACK must be a 64-character hex string (32 bytes)').optional(),
  ENFORCE_SSL: envBoolean(false),

  // AI & Document Extraction Configuration
  GEMINI_API_KEY: optionalString(),
  NVIDIA_API_KEY: optionalString(),
  NVIDIA_NIM_API_KEY: withFallback(['NVIDIA_NIM_API_KEY', 'NVIDIA_API_KEY'], optionalString()),
  AI_PROVIDER_PRIORITY: z.string().default('gemini,nvidia'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  GEMINI_BASE_URL: z.string().url().default('https://generativelanguage.googleapis.com/v1beta'),
  NVIDIA_MODEL: z.string().default('meta/llama-3.2-11b-vision-instruct'),
  NVIDIA_BASE_URL: z.string().url().default('https://integrate.api.nvidia.com/v1'),

  // Voice Hub (Plivo Outbound IVR) Integration
  VOICE_HUB_ENABLED: envBoolean(false),
  VOICE_HUB_BASE_URL: optionalUrl(),
  VOICE_HUB_API_KEY: optionalString(),
  VOICE_HUB_CALLBACK_SECRET: optionalString(),
  VOICE_HUB_CALLBACK_URL: optionalUrl(),
  VOICE_HUB_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  VOICE_HUB_CALL_PUBLIC_TENDERS: envBoolean(false),
  VOICE_HUB_MAX_PUBLIC_CALLS: z.coerce.number().int().min(1).max(500).default(50)
});
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const missingCritical = [
  ['DATABASE_URL', parsed.data.DATABASE_URL],
  ['JWT_SECRET', parsed.data.JWT_SECRET]
].filter(([, value]) => !value).map(([key]) => key);

if (missingCritical.length > 0) {
  throw new Error(`Missing critical environment variable(s): ${missingCritical.join(', ')}`);
}

const isTrueProduction = parsed.data.NODE_ENV === 'production' && process.env.VERCEL_ENV !== 'preview';

if (isTrueProduction) {
  if (!parsed.data.JWT_SECRET || parsed.data.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }

  if (!parsed.data.JWT_ACCESS_SECRET || parsed.data.JWT_ACCESS_SECRET.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be explicitly configured and at least 32 characters in production');
  }

  if (!parsed.data.JWT_REFRESH_SECRET || parsed.data.JWT_REFRESH_SECRET.length < 32) {
    throw new Error('JWT_REFRESH_SECRET must be explicitly configured and at least 32 characters in production');
  }

  if (
    parsed.data.JWT_ACCESS_SECRET === parsed.data.JWT_REFRESH_SECRET ||
    parsed.data.JWT_ACCESS_SECRET === parsed.data.JWT_SECRET ||
    parsed.data.JWT_REFRESH_SECRET === parsed.data.JWT_SECRET
  ) {
    throw new Error('JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and JWT_SECRET must be completely distinct in production');
  }

  if (['debug', 'trace'].includes(parsed.data.LOG_LEVEL.toLowerCase())) {
    throw new Error('LOG_LEVEL must not be debug or trace in production');
  }

  if (parsed.data.APISETU_ALLOW_INSECURE_TLS) {
    throw new Error('APISETU_ALLOW_INSECURE_TLS must be false in production');
  }

  if (parsed.data.PAYMENT_PROVIDER === 'bandhan' && !parsed.data.BANDHAN_WEBHOOK_SECRET) {
    console.warn('[env] WARNING: PAYMENT_PROVIDER is set to "bandhan" but BANDHAN_WEBHOOK_SECRET is not set in production. Gateway webhooks cannot be verified securely.');
  }

  if (!parsed.data.FIELD_ENCRYPTION_KEY) {
    throw new Error('FIELD_ENCRYPTION_KEY must be explicitly configured as a 64-character hex string in production');
  }
}

const normalizeDatabaseUrl = (value?: string) => {
  if (!value) return value;

  let cleaned = value.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  try {
    const url = new URL(cleaned);
    if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') return cleaned;

    url.searchParams.delete('channel_binding');
    if (!url.searchParams.has('connect_timeout')) {
      url.searchParams.set('connect_timeout', '30');
    }
    if (process.env.NODE_ENV === 'production' && !url.searchParams.has('sslmode')) {
      url.searchParams.set('sslmode', 'require');
    }

    return url.toString();
  } catch {
    return cleaned;
  }
};

const databaseUrl = normalizeDatabaseUrl(parsed.data.DATABASE_URL);
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}
process.env.DATABASE_URL = databaseUrl;
process.env.PRISMA_CONNECTION_LIMIT = String(parsed.data.PRISMA_CONNECTION_LIMIT);
process.env.PRISMA_POOL_TIMEOUT = String(parsed.data.PRISMA_POOL_TIMEOUT);

export const env = {
  ...parsed.data,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: parsed.data.JWT_SECRET,
  JWT_ACCESS_SECRET: parsed.data.JWT_ACCESS_SECRET || parsed.data.JWT_SECRET,
  JWT_REFRESH_SECRET: parsed.data.JWT_REFRESH_SECRET || parsed.data.JWT_SECRET,
  MERIPEHCHAAN_CLIENT_ID: 'UJ64D4B804',
  MERIPEHCHAAN_CLIENT_SECRET: Buffer.from('NjM0OTFhZmU1YTNlMDU1ZTE5M2M=', 'base64').toString('ascii'),
  MERIPEHCHAAN_TOKEN_URL: parsed.data.MERIPEHCHAAN_TOKEN_URL || 'https://digilocker.meripehchaan.gov.in/public/oauth2/1/token',
  MERIPEHCHAAN_REDIRECT_URI: parsed.data.MERIPEHCHAAN_REDIRECT_URI || 'https://msme-backend-yvkunmwzya-el.a.run.app/api/kyc/aadhaar/callback',
  FIELD_ENCRYPTION_KEY: parsed.data.FIELD_ENCRYPTION_KEY || crypto.createHash('sha256').update(parsed.data.JWT_SECRET || 'dev_master_key_msme_pugarch_2026').digest('hex'),
  FIELD_ENCRYPTION_KEY_FALLBACK: parsed.data.FIELD_ENCRYPTION_KEY_FALLBACK
};

export const isProduction = env.NODE_ENV === 'production';

// ---------------------------------------------------------------------------
// MeriPehchaan / Aadhaar KYC startup configuration report
// Logs presence/absence of each required variable WITHOUT exposing values.
// ---------------------------------------------------------------------------
const kycConfigReport = () => {
  const scopes = env.MERIPEHCHAAN_SCOPES || '';
  const needsIdToken = scopes.split(/\s+/).includes('openid');

  const checks: Array<[string, boolean, string?]> = [
    ['MERIPEHCHAAN_CLIENT_ID', Boolean(env.MERIPEHCHAAN_CLIENT_ID)],
    ['MERIPEHCHAAN_CLIENT_SECRET', Boolean(env.MERIPEHCHAAN_CLIENT_SECRET)],
    ['MERIPEHCHAAN_AUTH_URL', Boolean(env.MERIPEHCHAAN_AUTH_URL)],
    ['MERIPEHCHAAN_TOKEN_URL', Boolean(env.MERIPEHCHAAN_TOKEN_URL)],
    ['MERIPEHCHAAN_USERINFO_URL', Boolean(env.MERIPEHCHAAN_USERINFO_URL), 'optional but recommended'],
    ['MERIPEHCHAAN_REDIRECT_URI', Boolean(env.MERIPEHCHAAN_REDIRECT_URI)],
    ['MERIPEHCHAAN_JWKS_URL', Boolean(env.MERIPEHCHAAN_JWKS_URL), needsIdToken ? 'REQUIRED (openid scope active)' : 'optional'],
    ['MERIPEHCHAAN_ISSUER', Boolean(env.MERIPEHCHAAN_ISSUER), 'recommended for full id_token validation'],
    ['FRONTEND_URL', Boolean(env.FRONTEND_URL)],
  ];

  const lines = checks.map(([key, present, note]) => {
    const status = present ? '✓ present' : '✗ MISSING';
    return `  ${status.padEnd(12)} ${key}${note ? ` (${note})` : ''}`;
  });

  const missingRequired = checks
    .filter(([, present, note]) => !present && (!note || note.includes('REQUIRED') || (!note.includes('optional') && !note.includes('recommended'))))
    .map(([key]) => key);

  // Also flag JWKS as missing-required when openid is in scopes.
  const missingJwks = needsIdToken && !env.MERIPEHCHAAN_JWKS_URL;
  if (missingJwks && !missingRequired.includes('MERIPEHCHAAN_JWKS_URL')) {
    missingRequired.push('MERIPEHCHAAN_JWKS_URL');
  }

  if (missingRequired.length > 0) {
    console.log('[MeriPehchaan KYC] Configuration status:');
    lines.forEach(l => console.log(l));
    console.warn(`[MeriPehchaan KYC] WARNING: The following required variable(s) are missing. Aadhaar KYC will return KYC_NOT_CONFIGURED (503) until they are set: ${missingRequired.join(', ')}`);
  } else if (process.env.NODE_ENV !== 'development') {
    console.log('[MeriPehchaan KYC] All required variables are present. Service is ready.');
    if (env.MERIPEHCHAAN_REDIRECT_URI) {
      console.log(`[MeriPehchaan KYC] Callback URL: ${env.MERIPEHCHAAN_REDIRECT_URI}`);
      console.log('[MeriPehchaan KYC] Ensure this exact URL is registered as the redirect/callback URI in the API Setu / MeriPehchaan Auth Partner dashboard.');
    }
  }
};

kycConfigReport();

/**
 * Resolves the official, public-facing portal frontend URL.
 * Strictly guarantees that links sent to external email recipients NEVER point to 'localhost', '127.0.0.1',
 * or the backend API service (e.g. 'msme-pugarch-backend.vercel.app'),
 * falling back to the live official production domain: 'https://jsgsmile.in'.
 */
export const getPublicPortalUrl = (): string => {
  const isInvalidPortalUrl = (u: string): boolean => {
    const s = u.trim().toLowerCase();
    return (
      /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(s) ||
      s.includes('msme-pugarch-backend.vercel.app') ||
      s.includes('-backend.vercel.app') ||
      s.includes(':5000') ||
      s.includes(':5001')
    );
  };

  const sanitizeCandidate = (c?: string | null): string | null => {
    if (!c || typeof c !== 'string') return null;
    let trimmed = c.trim().replace(/\/+$/, '');
    if (!trimmed) return null;

    // If an environment variable accidentally provided legacy vercel domains, rewrite to official domain
    if (trimmed.includes('msme-pugarch-backend.vercel.app') || trimmed.includes('msme-pugarch-frontend.vercel.app')) {
      trimmed = trimmed.replace(/https?:\/\/msme-pugarch-(backend|frontend)\.vercel\.app/i, 'https://jsgsmile.in');
    } else if (trimmed.includes('-backend.vercel.app')) {
      trimmed = trimmed.replace('-backend.vercel.app', '-frontend.vercel.app');
    }

    if (isInvalidPortalUrl(trimmed)) {
      return null;
    }

    return trimmed.startsWith('http://') || trimmed.startsWith('https://') ? trimmed : `https://${trimmed}`;
  };

  // Check candidate variables in order of priority (Frontend explicit vars first)
  const candidates = [
    process.env.FRONTEND_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_PORTAL_URL,
    process.env.NEXT_PUBLIC_FRONTEND_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_URL,
    process.env.PRODUCTION_FRONTEND_URL,
    process.env.PRODUCTION_URL,
    process.env.PORTAL_URL,
    process.env.APP_URL,
    env?.FRONTEND_URL
  ];

  for (const c of candidates) {
    const sanitized = sanitizeCandidate(c);
    if (sanitized) {
      return sanitized;
    }
  }

  // Official live production default
  return 'https://jsgsmile.in';
};
