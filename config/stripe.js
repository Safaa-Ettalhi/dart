const Stripe = require('stripe');

class MockStripe {
    constructor() {
        this.paymentIntentsStore = new Map();
        this.refundsStore = new Map();
        this.sessionsStore = new Map(); 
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

    get checkout() {
        return {
            sessions: {
                create: async (params) => {
                    const sessionId = `cs_mock_${Date.now()}`;
                    const successUrl = params.success_url?.replace('{CHECKOUT_SESSION_ID}', sessionId) || `http://localhost:5173/financing/tirelire/${params.metadata?.groupId}?payment=success&session_id=${sessionId}`;
                    
                    const metadata = params.metadata || {};
                    
                    const session = {
                        id: sessionId,
                        url: successUrl, 
                        payment_status: 'paid', 
                        payment_intent: `pi_mock_${Date.now()}`,
                        metadata: metadata, 
                        success_url: params.success_url,
                        cancel_url: params.cancel_url,
                        customer_email: params.customer_email,
                    };
                    
                    this.paymentIntentsStore.set(sessionId, session);
                    this.sessionsStore.set(sessionId, session);
                    
                    console.log('🎭 MockStripe: Session créée:', {
                        id: sessionId,
                        payment_status: session.payment_status,
                        metadata: session.metadata,
                        hasContributionId: !!session.metadata?.contributionId,
                        hasUserId: !!session.metadata?.userId,
                        hasGroupId: !!session.metadata?.groupId,
                    });
                    
                    return session;
                },
                retrieve: async (sessionId) => {
                    let session = this.sessionsStore.get(sessionId) || this.paymentIntentsStore.get(sessionId);
                    
                    if (!session) {
                        console.error(' MockStripe: Session introuvable:', sessionId);
                        console.log('Sessions disponibles:', Array.from(this.sessionsStore.keys()));
                        const error = new Error('Session introuvable');
                        error.type = 'mock_stripe.error';
                        throw error;
                    }
                    
                    const retrievedSession = {
                        ...session,
                        payment_status: 'paid', 
                        metadata: session.metadata || {},
                    };
                    
                    console.log(' MockStripe: Session récupérée:', {
                        id: retrievedSession.id,
                        payment_status: retrievedSession.payment_status,
                        metadata: retrievedSession.metadata,
                        hasContributionId: !!retrievedSession.metadata?.contributionId,
                        hasUserId: !!retrievedSession.metadata?.userId,
                        hasGroupId: !!retrievedSession.metadata?.groupId,
                    });
                    
                    return retrievedSession;
                },
            },
        };
    }

    get webhooks() {
        return {
            constructEvent: (payload, signature, secret) => {
               
                if (typeof payload === 'string') {
                    return JSON.parse(payload);
                }
                return payload;
            },
        };
    }
}

let stripeInstance;
if (process.env.STRIPE_SECRET_KEY) {
    stripeInstance = new Stripe(process.env.STRIPE_SECRET_KEY);
} else {
    console.warn('  STRIPE_SECRET_KEY non défini. Utilisation du mode paiement simulé.');
    stripeInstance = new MockStripe();
}

module.exports = stripeInstance;
