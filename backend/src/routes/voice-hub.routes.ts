import { Router, type Request, type Response } from 'express';
import { getPublicPortalUrl } from '../config/env.js';
import { logger } from '../config/logger.js';
import prisma from '../lib/prisma.js';
import { ensurePublicUrl, formatIstDateTime } from '../services/email-template.builder.js';
import { escapeHtml, notificationService } from '../services/notification.service.js';
import { smsService } from '../services/sms.service.js';
import {
  verifyVoiceHubSignature,
  type VoiceHubCallbackPayload,
} from '../services/voice-hub.service.js';

const router = Router();
const db = prisma as any;

function buildProcurementRedirectUrl(procurement: {
  id: number | string;
  bidNumber?: string | null;
  canonicalMethod?: string | null;
  procurementType?: string | null;
}): string {
  const numStr = procurement.bidNumber || `PRC-${procurement.id}`;
  const canonicalMethod = String(
    procurement.canonicalMethod || procurement.procurementType || ''
  )
    .toUpperCase()
    .replace(/[- ]+/g, '_');

  if (canonicalMethod.includes('REVERSE') || canonicalMethod.includes('AUCTION')) {
    return `/seller/procurement/reverse-auction/${encodeURIComponent(String(procurement.id || numStr))}`;
  }
  if (canonicalMethod.includes('RATE') || numStr.startsWith('RC-')) {
    return `/seller/procurement/rate-contract/${encodeURIComponent(numStr)}`;
  }
  if (canonicalMethod === 'RFQ' || numStr.startsWith('RFQ-')) {
    return `/seller/procurement/rfq/${encodeURIComponent(numStr)}`;
  }
  if (canonicalMethod === 'RFP' || numStr.startsWith('RFP-')) {
    return `/seller/procurement/rfp/${encodeURIComponent(numStr)}`;
  }
  if (canonicalMethod === 'OPEN_TENDER' || numStr.startsWith('TND-')) {
    return `/seller/procurement/open-tender/${encodeURIComponent(numStr)}`;
  }
  if (canonicalMethod === 'LIMITED_TENDER' || numStr.startsWith('LTND-')) {
    return `/seller/procurement/limited-tender/${encodeURIComponent(numStr)}`;
  }
  return `/bids/${encodeURIComponent(numStr)}`;
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const signature = req.header('x-voicehub-signature');
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody ?? JSON.stringify(req.body ?? {});

    if (!verifyVoiceHubSignature(rawBody, signature)) {
      logger.warn('[VoiceHubCallback] Invalid X-VoiceHub-Signature');
      return res.status(401).json({ success: false, message: 'Invalid Voice Hub signature' });
    }

    const body = (req.body ?? {}) as VoiceHubCallbackPayload;
    const event = body.event || 'call.dtmf';
    const callId = String(body.callId || '').trim();
    const digitPressed = body.digitPressed ? String(body.digitPressed).trim() : null;
    const actionType = body.actionType ? String(body.actionType).toUpperCase() : null;
    const actionPayload =
      body.actionPayload && typeof body.actionPayload === 'object' ? body.actionPayload : {};
    const metadata = body.metadata && typeof body.metadata === 'object' ? body.metadata : {};

    const [refProc, refUser] = String(body.referenceId || '').split(':');
    const procurementId = Number(metadata.procurementId ?? refProc);
    const userId = Number(metadata.userId ?? refUser);

    if (!Number.isFinite(procurementId) || procurementId <= 0 || !Number.isFinite(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid procurementId and userId are required in metadata or referenceId'
      });
    }

    const dedupKey = `VOICE_CB:${callId}:${event}:${digitPressed ?? 'none'}`;
    const existingLog = await db.notificationLog
      .findFirst({
        where: { userId, action: dedupKey },
        select: { id: true }
      })
      .catch(() => null);

    if (existingLog) {
      return res.status(200).json({ ok: true, deduplicated: true, callId });
    }

    const [user, procurement] = await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, mobile: true }
      }),
      db.procurementBid.findUnique({
        where: { id: procurementId },
        select: {
          id: true,
          title: true,
          bidNumber: true,
          procurementType: true,
          canonicalMethod: true,
          buyerOrganizationName: true,
          estimatedValue: true,
          endDate: true,
          category: true
        }
      })
    ]);

    if (!user || !procurement) {
      return res.status(404).json({
        success: false,
        message: 'Target user or procurement record not found'
      });
    }

    const numStr = procurement.bidNumber || String(metadata.numStr || `PRC-${procurement.id}`);
    const titleStr = procurement.title || String(metadata.titleStr || 'Procurement Opportunity');
    const orgStr = procurement.buyerOrganizationName || String(metadata.buyerOrg || 'Verified Buyer');
    const methodStr = (
      procurement.canonicalMethod ||
      procurement.procurementType ||
      String(metadata.methodStr || 'Procurement')
    ).replace(/_/g, ' ');
    const targetRedirect =
      typeof metadata.redirectUrl === 'string' && metadata.redirectUrl.trim()
        ? metadata.redirectUrl.trim()
        : buildProcurementRedirectUrl(procurement);
    const fullPortalLink = ensurePublicUrl(targetRedirect);

    if (event === 'call.missed') {
      await db.notificationLog
        .create({
          data: {
            userId,
            channel: 'IN_APP',
            recipient: body.phone || user.mobile || user.email || String(userId),
            status: 'FAILED',
            action: dedupKey,
            providerResponse: {
              event,
              callId,
              status: body.status,
              hangupCause: body.hangupCause,
              procurementId
            }
          }
        })
        .catch(() => null);
      return res.status(200).json({ ok: true, action: 'VOICE_CALL_MISSED', callId });
    }

    const resolvedAction =
      actionType ||
      (digitPressed === '1'
        ? 'EMAIL_DISPATCH'
        : digitPressed === '2'
          ? 'OPT_OUT'
          : digitPressed === '3'
            ? 'SMS_DISPATCH'
            : 'CALLBACK_WEBHOOK');

    if (resolvedAction === 'EMAIL_DISPATCH' || resolvedAction === 'CALLBACK_WEBHOOK') {
      const channels = Array.isArray(actionPayload.channels)
        ? (actionPayload.channels as string[])
        : ['email', 'in_app'];

      const tasks: Promise<unknown>[] = [];

      if (channels.includes('in_app')) {
        tasks.push(
          notificationService.notifyNow(userId, {
            title: `Direct Link: ${titleStr}`,
            message: `Requested via voice call: Open ${methodStr} (${numStr}) from ${orgStr} to view full tender details and submit your bid.`,
            type: 'procurement.voice_link',
            priority: 'high',
            redirectUrl: targetRedirect
          })
        );
      }

      if (channels.includes('email')) {
        tasks.push(
          notificationService.sendEmail(userId, {
            subject: `[JsgSmile] Direct Tender Link: ${titleStr} (${numStr})`,
            html: `
              <div style="margin: 0 0 18px; padding: 18px 20px; background: #0c2340; border-radius: 8px; color: #ffffff;">
                <p style="margin: 0 0 6px; color: #c5a556; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;">VOICE REQUESTED TENDER LINK</p>
                <h2 style="margin: 0; color: #ffffff; font-size: 20px; line-height: 1.3;">${escapeHtml(titleStr)}</h2>
                <p style="margin: 6px 0 0; color: #cbd5e1; font-size: 13px;">Ref No: <strong>${escapeHtml(numStr)}</strong> | Buyer: <strong>${escapeHtml(orgStr)}</strong></p>
              </div>
              <p style="margin: 0 0 16px; color: #334155; font-size: 15px; line-height: 1.6;">
                As requested during our automated voice call, here is your direct link to view the ${escapeHtml(methodStr)} requirements and submit your proposal on the JSG SMILE portal.
              </p>
              <table role="presentation" style="width: 100%; margin: 0 0 20px; border-collapse: collapse; font-size: 14px;">
                <tr>
                  <td style="padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; font-weight: 700; color: #475569; width: 35%;">Direct Link</td>
                  <td style="padding: 10px 12px; border: 1px solid #e2e8f0;"><a href="${escapeHtml(fullPortalLink)}" style="color: #1e40af; font-weight: 700;">${escapeHtml(fullPortalLink)}</a></td>
                </tr>
                ${procurement.endDate ? `
                <tr>
                  <td style="padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; font-weight: 700; color: #475569;">Submission Deadline</td>
                  <td style="padding: 10px 12px; border: 1px solid #e2e8f0; color: #0f172a;">${formatIstDateTime(procurement.endDate)}</td>
                </tr>` : ''}
              </table>
            `,
            variables: { actionUrl: targetRedirect }
          })
        );
      }

      if (channels.includes('sms') && user.mobile) {
        tasks.push(
          smsService.sendNotificationSms(
            user.mobile,
            `JSG SMILE: View ${numStr} (${titleStr}) at ${fullPortalLink}`,
            undefined,
            'tender_alert'
          )
        );
      }

      await Promise.allSettled(tasks);

      await db.notificationLog
        .create({
          data: {
            userId,
            channel: 'EMAIL',
            recipient: user.email || String(userId),
            status: 'SENT',
            sentAt: new Date(),
            action: dedupKey,
            providerResponse: {
              channel: 'VOICE_CALLBACK',
              callId,
              digitPressed,
              actionKey: body.actionKey,
              channels,
              procurementId
            }
          }
        })
        .catch(() => null);

      return res.status(200).json({ ok: true, action: resolvedAction, channels, callId });
    }

    if (resolvedAction === 'SMS_DISPATCH') {
      const smsRes = user.mobile
        ? await smsService.sendNotificationSms(
            user.mobile,
            `JSG SMILE Tender ${numStr}: ${titleStr}. Open ${fullPortalLink || getPublicPortalUrl()}`,
            undefined,
            'tender_alert'
          )
        : { success: false, reason: 'No mobile on user' };

      await db.notificationLog
        .create({
          data: {
            userId,
            channel: 'SMS',
            recipient: user.mobile || String(userId),
            status: smsRes.success ? 'SENT' : 'FAILED',
            sentAt: smsRes.success ? new Date() : null,
            action: dedupKey,
            providerResponse: {
              channel: 'VOICE_CALLBACK',
              callId,
              digitPressed,
              procurementId,
              smsRes
            }
          }
        })
        .catch(() => null);

      return res.status(200).json({ ok: true, action: 'SMS_DISPATCH', callId });
    }

    // OPT_OUT or other custom actions
    await db.notificationLog
      .create({
        data: {
          userId,
          channel: 'IN_APP',
          recipient: body.phone || user.mobile || String(userId),
          status: 'SENT',
          sentAt: new Date(),
          action: dedupKey,
          providerResponse: {
            channel: 'VOICE_CALLBACK',
            actionType: resolvedAction,
            actionKey: body.actionKey,
            actionPayload,
            callId,
            digitPressed,
            procurementId
          }
        }
      })
      .catch(() => null);

    return res.status(200).json({ ok: true, action: resolvedAction, callId });
  } catch (error: any) {
    logger.error({ error }, '[VoiceHubCallback] Failed handling callback');
    return res.status(500).json({
      success: false,
      message: error?.message || 'Failed processing voice callback'
    });
  }
});

export default router;
