const Stripe = require('stripe');

class MockStripe {
    constructor() {
        this.paymentIntentsStore = new Map();
        this.refundsStore = new Map();
    }

    get paymentIntents() {
        return {
            create: async (params) => {
                const id = `pi_mock_${Date.now()}`;
                const intent = {
                    id,
                    amount: params.amount,
                    currency: params.currency,
                    status: 'requires_payment_method',
                    metadata: params.metadata || {},
                    client_secret: `mock_secret_${id}`,
                };
                this.paymentIntentsStore.set(id, intent);
                return intent;
            },
            confirm: async (paymentIntentId, options = {}) => {
                const intent = this.paymentIntentsStore.get(paymentIntentId);
                if (!intent) {
                    const error = new Error('PaymentIntent introuvable');
                    error.type = 'mock_stripe.error';
                    throw error;
                }
                intent.status = 'succeeded';
                intent.payment_method = options.payment_method || intent.payment_method;
                intent.confirmed_at = new Date().toISOString();
                this.paymentIntentsStore.set(paymentIntentId, intent);
                return intent;
            },
            retrieve: async (paymentIntentId) => {
                const intent = this.paymentIntentsStore.get(paymentIntentId);
                if (!intent) {
                    const error = new Error('PaymentIntent introuvable');
                    error.type = 'mock_stripe.error';
                    throw error;
                }
                return intent;
            },
        };
    }

    get refunds() {
        return {
            create: async ({ payment_intent: paymentIntentId, amount, reason }) => {
                const paymentIntent = this.paymentIntentsStore.get(paymentIntentId);
                if (!paymentIntent) {
                    const error = new Error('PaymentIntent introuvable pour remboursement');
                    error.type = 'mock_stripe.error';
                    throw error;
                }
                const refundId = `re_mock_${Date.now()}`;
                const refund = {
                    id: refundId,
                    amount,
                    status: 'succeeded',
                    reason: reason || 'requested_by_customer',
                    payment_intent: paymentIntentId,
                    created: Math.floor(Date.now() / 1000),
                };
                this.refundsStore.set(refundId, refund);
                return refund;
            },
        };
    }
}

let stripeInstance;
if (process.env.STRIPE_SECRET_KEY) {
    stripeInstance = new Stripe(process.env.STRIPE_SECRET_KEY);
} else {
    console.warn('⚠️  STRIPE_SECRET_KEY non défini. Utilisation du mode paiement simulé.');
    stripeInstance = new MockStripe();
}

module.exports = stripeInstance;
