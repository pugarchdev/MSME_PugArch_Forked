import crypto from 'crypto';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import prisma from '../lib/prisma.js';
import { normalizeIndianMobile } from './sms.service.js';

const db = prisma as any;

export interface VoiceHubTargetUser {
  id: number;
  name?: string | null;
  email?: string | null;
  mobile?: string | null;
  mobileVerified?: boolean | null;
}

export interface VoiceHubProcurementContext {
  targetRedirect: string;
  orgStr: string;
  methodStr: string;
  numStr: string;
  cleanTitle: string;
  isInvitation: boolean;
  isCategoryMatched: boolean;
  isUpdate: boolean;
}

export interface VoiceHubCallbackPayload {
  event?: 'call.dtmf' | 'call.missed' | string;
  callId?: string;
  referenceId?: string;
  portalId?: string;
  portalName?: string | null;
  phone?: string;
  digitPressed?: string | null;
  actionType?: string | null;
  actionLabel?: string | null;
  actionKey?: string | null;
  actionPayload?: Record<string, unknown> | null;
  variables?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  status?: string;
  hangupCause?: string | null;
  plivoCallUuid?: string | null;
  timestamp?: string;
}

export function toE164IndianPhone(mobile: unknown): string | null {
  const normalized = normalizeIndianMobile(mobile);
  if (!normalized) return null;
  const e164 = `+${normalized}`;
  return /^\+91[6-9]\d{9}$/.test(e164) ? e164 : null;
}

export function verifyVoiceHubSignature(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined
): boolean {
  const secret = env.VOICE_HUB_CALLBACK_SECRET?.trim();
  if (!secret) {
    return env.NODE_ENV !== 'production';
  }
  if (!rawBody || !signatureHeader) {
    return false;
  }
  const expected = `sha256=${crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex')}`;

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const voiceHubService = {
  async dispatchProcurementVoiceCalls(
    procurement: { id: number | string; version?: number | null },
    targetUsers: VoiceHubTargetUser[],
    ctx: VoiceHubProcurementContext
  ): Promise<{ queued: number; skipped: number }> {
    if (!env.VOICE_HUB_ENABLED) {
      return { queued: 0, skipped: targetUsers.length };
    }

    const baseUrl = env.VOICE_HUB_BASE_URL?.trim().replace(/\/+$/, '');
    const apiKey = env.VOICE_HUB_API_KEY?.trim();
    if (!baseUrl || !apiKey) {
      logger.warn('[VoiceHub] Missing VOICE_HUB_BASE_URL or VOICE_HUB_API_KEY; skipping voice calls.');
      return { queued: 0, skipped: targetUsers.length };
    }

    // By default, run voice calls ONLY for LIMITED / INVITED / CATEGORY procurements
    const isTargetedProcurement = ctx.isInvitation || ctx.isCategoryMatched;
    if (!isTargetedProcurement && !env.VOICE_HUB_CALL_PUBLIC_TENDERS) {
      logger.info(
        { procurementId: procurement.id },
        '[VoiceHub] Skipping voice calls for PUBLIC procurement (VOICE_HUB_CALL_PUBLIC_TENDERS=false)'
      );
      return { queued: 0, skipped: targetUsers.length };
    }

    if (!targetUsers.length) {
      return { queued: 0, skipped: 0 };
    }

    // Check NotificationPreference so opted-out users are respected
    const userIds = targetUsers.map(u => u.id);
    const prefs: Array<{ userId: number; procurementAlerts: boolean }> = await db.notificationPreference
      .findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, procurementAlerts: true }
      })
      .catch(() => []);
    const prefMap = new Map(prefs.map(p => [p.userId, p.procurementAlerts]));

    const eligible = targetUsers.filter(user => {
      if (!user.mobileVerified) return false;
      if (prefMap.get(user.id) === false) return false;
      return Boolean(toE164IndianPhone(user.mobile));
    });

    const capped = isTargetedProcurement
      ? eligible
      : eligible.slice(0, env.VOICE_HUB_MAX_PUBLIC_CALLS);

    let queued = 0;
    let skipped = targetUsers.length - capped.length;
    const versionTag = procurement.version ?? 1;
    const batchSize = 5;

    for (let i = 0; i < capped.length; i += batchSize) {
      const batch = capped.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map(async user => {
          const e164Phone = toE164IndianPhone(user.mobile);
          if (!e164Phone) return false;

          const sellerName = (user.name || 'Partner').trim();
          const updatePrefix = ctx.isUpdate ? 'Updated ' : '';
          const message = `Hello ${sellerName}. ${updatePrefix}${ctx.methodStr} opportunity published by ${ctx.orgStr} for ${ctx.cleanTitle}. Press 1 to receive the direct procurement link via email and portal alert. Press 2 to skip this tender. Press 3 for SMS link. Press 9 to repeat.`;

          const response = await fetch(`${baseUrl}/api/v1/calls`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': apiKey
            },
            body: JSON.stringify({
              phone: e164Phone,
              message,
              language: 'en-IN',
              voice: 'Polly.Raveena',
              reference_id: `${procurement.id}:${user.id}`,
              ...(env.VOICE_HUB_CALLBACK_URL ? { callback_url: env.VOICE_HUB_CALLBACK_URL } : {}),
              idempotency_key: `jsgsmile:proc:${procurement.id}:u${user.id}:v${versionTag}`,
              variables: {
                sellerName,
                methodStr: ctx.methodStr,
                buyerOrg: ctx.orgStr,
                titleStr: ctx.cleanTitle,
                numStr: ctx.numStr
              },
              metadata: {
                procurementId: Number(procurement.id),
                userId: user.id,
                redirectUrl: ctx.targetRedirect,
                numStr: ctx.numStr,
                titleStr: ctx.cleanTitle,
                buyerOrg: ctx.orgStr,
                methodStr: ctx.methodStr
              }
            }),
            signal: AbortSignal.timeout(env.VOICE_HUB_TIMEOUT_MS)
          });

          if (!response.ok) {
            const errText = await response.text().catch(() => '');
            throw new Error(`HTTP ${response.status}: ${errText.slice(0, 200)}`);
          }
          return true;
        })
      );

      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) {
          queued += 1;
        } else {
          skipped += 1;
          if (r.status === 'rejected') {
            logger.warn(
              { err: r.reason, procurementId: procurement.id },
              '[VoiceHub] Failed queueing procurement voice call'
            );
          }
        }
      }

      if (i + batchSize < capped.length) {
        await sleep(250);
      }
    }

    logger.info(
      { procurementId: procurement.id, queued, skipped },
      '[VoiceHub] Completed procurement voice call dispatch'
    );
    return { queued, skipped };
  }
};
