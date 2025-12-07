const express = require('express');
const router = express.Router();
const { createContribution, payContribution, getGroupDistributions, getGroupPayments, getGroupContributions, checkStripeSessionStatus, cancelContribution, cancelContributionBySession, sendContributionReminder } = require('../controllers/contributionController');
const darnaAuthMiddleware = require('../middlewares/darnaAuthMiddleware');
const kycMiddleware = require('../middlewares/kycMiddleware');

// Utiliser darnaAuthMiddleware qui accepte les tokens Darna ET Tirelire
router.post('/', darnaAuthMiddleware, kycMiddleware, createContribution);
router.post('/pay', darnaAuthMiddleware, kycMiddleware, payContribution);
router.post('/:contributionId/cancel', darnaAuthMiddleware, cancelContribution);
router.post('/session/:sessionId/cancel', darnaAuthMiddleware, cancelContributionBySession);
router.post('/group/:groupId/reminder', darnaAuthMiddleware, sendContributionReminder);
router.get('/stripe-session/:sessionId', darnaAuthMiddleware, checkStripeSessionStatus); // Vérifier le statut d'une session Stripe
router.get('/group/:groupId', darnaAuthMiddleware, kycMiddleware, getGroupContributions);
router.get('/group/:groupId/distributions', darnaAuthMiddleware, kycMiddleware, getGroupDistributions);
router.get('/group/:groupId/payments', darnaAuthMiddleware, kycMiddleware, getGroupPayments);

module.exports = router;
