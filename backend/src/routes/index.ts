import { Router } from 'express';
import { authRoutes } from '../modules/auth/auth.routes.js';
import paymentRoutes from '../modules/payments/payment.routes.js';
import deliveryRoutes from '../modules/delivery/delivery.routes.js';
import ratingsRoutes from '../modules/ratings/ratings.routes.js';
import phase4Routes from './phase4.routes.js';
import catalogueImportRoutes from './catalogue-import.routes.js';
import orgRoutes from './org.routes.js';
import cartRoutes from './cart.routes.js';
import approvalsRoutes from './approvals.routes.js';
import grnRoutes from './grn.routes.js';
import tenderEvalRoutes from './tender-evaluation.routes.js';
import masterAdminRoutes from './master-admin.routes.js';
import marketplaceRoutes from './marketplace.routes.js';
import reverseAuctionRoutes from './reverse-auction.routes.js';
import compareRoutes from './compare.routes.js';
import bannerRoutes from './banner.routes.js';
import disputeRoutes from './dispute.routes.js';
import shgRoutes from './shg.routes.js';
import procurementBidRoutes from '../modules/procurementBid/procurement-bid.routes.js';
import { env } from '../config/env.js';
import { isRedisReady, redis } from '../config/redis.js';
import bidWizardRoutes from '../modules/procurementBid/bid-wizard.routes.js';
import aadhaarKycRoutes from '../modules/kyc/aadhaar-kyc.routes.js';
import { buyerShowcaseRouter } from './buyer-showcase.routes.js';
import prisma from '../lib/prisma.js';
import addressRoutes from './address.routes.js';
import directPurchaseRoutes from './direct-purchase.routes.js';
import procurementModeRoutes from '../modules/procurementMode/procurement-mode.routes.js';
import l1ComparisonRoutes from '../modules/l1Comparison/l1-comparison.routes.js';
import procurementCheckoutRoutes from '../modules/procurementCheckout/procurement-checkout.routes.js';
import prcCracRoutes from '../modules/receiptChain/prc-crac.routes.js';
import rbacRoutes from './rbac.routes.js';
import navigationRoutes from './navigation.routes.js';
import transaction2faRoutes from '../modules/auth/transaction-2fa.routes.js';
import consentRoutes from './consent.routes.js';
import appealRoutes from './appeal.routes.js';
import noticeCircularRoutes from './notice-circular.routes.js';
import procurementSubmissionRoutes from './procurement-submission.routes.js';
import pbgRoutes from '../modules/pbg/pbg.routes.js';
import negotiationRoutes from '../modules/negotiation/negotiation.routes.js';
import externalProcurementRoutes from './external-procurement.routes.js';
import complianceRoutes from './compliance.routes.js';
import voiceHubRoutes from './voice-hub.routes.js';

const API_VERSION = 'v1';

const createVersionedRouter = () => {
  const router = Router();

  router.get('/health', async (_req, res) => {
    const startDb = performance.now();
    const checks: Record<string, any> = {
      api: 'ok',
      database: 'unknown',
      dbLatencyMs: 0,
      redis: { status: 'disabled', latencyMs: 0 },
      prismaPool: {
        connectionLimit: env.PRISMA_CONNECTION_LIMIT,
        poolTimeout: env.PRISMA_POOL_TIMEOUT
      },
      uptimeSeconds: Math.floor(process.uptime()),
      coreTables: {} as Record<string, boolean>
    };

    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = 'ok';
      checks.dbLatencyMs = Math.round((performance.now() - startDb) * 100) / 100;

      // Check Redis status and latency if configured
      if (redis && isRedisReady()) {
        try {
          const startRedis = performance.now();
          await redis.ping();
          checks.redis = {
            status: 'ok',
            latencyMs: Math.round((performance.now() - startRedis) * 100) / 100
          };
        } catch {
          checks.redis = { status: 'error', latencyMs: -1 };
        }
      } else if (env.CACHE_DRIVER === 'memory') {
        checks.redis = { status: 'in-memory-cache', latencyMs: 0 };
      }

      const coreModels: Record<string, string> = {
        User: 'user',
        Tender: 'tender',
        PaymentTransaction: 'paymentTransaction',
        EscrowAccount: 'escrowAccount'
      };
      for (const [name, modelKey] of Object.entries(coreModels)) {
        try {
          const delegate = (prisma as any)[modelKey];
          if (delegate && typeof delegate.count === 'function') {
            await delegate.count({ take: 1 });
            checks.coreTables[name] = true;
          } else {
            checks.coreTables[name] = false;
          }
        } catch {
          checks.coreTables[name] = false;
        }
      }

      return res.json({ success: true, checks });
    } catch (error) {
      console.error('[HealthCheck]', error);
      checks.database = 'error';
      return res.status(503).json({
        success: false,
        message: 'Database health check failed',
        checks
      });
    }
  });

router.get('/test', (_req, res) => res.json({ message: 'API working' }));

// Register module routers
router.use('/auth', authRoutes);
router.use('/payments', paymentRoutes);
router.use('/delivery', deliveryRoutes);
router.use('/2fa/transaction', transaction2faRoutes);
router.use('/ratings', ratingsRoutes);
router.use('/', compareRoutes);
router.use('/', bannerRoutes);
router.use('/', disputeRoutes);
router.use('/', appealRoutes);
router.use('/', phase4Routes);
router.use('/', catalogueImportRoutes);
router.use('/', marketplaceRoutes);
router.use('/', orgRoutes);
router.use('/', cartRoutes);
router.use('/', approvalsRoutes);
router.use('/', grnRoutes);
router.use('/', tenderEvalRoutes);
router.use('/', masterAdminRoutes);
router.use('/', shgRoutes);
router.use('/buyer/bid-wizard', bidWizardRoutes);
router.use('/', procurementBidRoutes);
router.use('/', reverseAuctionRoutes);
router.use('/', aadhaarKycRoutes);
router.use('/buyer-showcase', buyerShowcaseRouter);
router.use('/', addressRoutes);
router.use('/', directPurchaseRoutes);
router.use('/', procurementModeRoutes);
router.use('/', l1ComparisonRoutes);
router.use('/', procurementCheckoutRoutes);
router.use('/', prcCracRoutes);
router.use('/', rbacRoutes);
router.use('/', navigationRoutes);
router.use('/consent', consentRoutes);
router.use('/', noticeCircularRoutes);
router.use('/', procurementSubmissionRoutes);
router.use('/pbg', pbgRoutes);
router.use('/negotiations', negotiationRoutes);
router.use('/', externalProcurementRoutes);
router.use('/compliance', complianceRoutes);
router.use('/webhooks/voice-hub', voiceHubRoutes);

  return router;
};

const versionedRouter = Router();
versionedRouter.use(`/${API_VERSION}`, createVersionedRouter());

// Also mount without version for backwards compatibility (deprecated)
versionedRouter.use('/', (_req, res, next) => {
  res.setHeader('Deprecation', 'true');
  res.setHeader('Sunset', 'Wed, 31 Dec 2026 23:59:59 GMT');
  res.setHeader('Link', `</api/${API_VERSION}>; rel="successor-version"`);
  next();
}, createVersionedRouter());

export default versionedRouter;
