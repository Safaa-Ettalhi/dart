const stripe = require('../config/stripe');
const Contribution = require('../models/Contribution');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Group = require('../models/Group');
const { recalculateRotationOrder } = require('../utils/rotationManager');

// Gérer les événements Stripe webhook
exports.handleStripeWebhook = async (req, res) => {
    const sig = req.headers['stripe-signature'];
    let event;

    try {
        // Vérifier la signature du webhook (en production avec STRIPE_WEBHOOK_SECRET)
        if (process.env.STRIPE_WEBHOOK_SECRET) {
            event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
        } else {
            // En mode développement/mock, parser directement le body
            event = req.body;
        }
    } catch (err) {
        console.error('❌ Erreur vérification signature webhook:', err.message);
        return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Gérer les différents types d'événements
    switch (event.type) {
        case 'checkout.session.completed':
            await handleCheckoutSessionCompleted(event.data.object);
            break;
        case 'payment_intent.succeeded':
            await handlePaymentIntentSucceeded(event.data.object);
            break;
        default:
            console.log(`Unhandled event type: ${event.type}`);
    }

    res.json({ received: true });
};

// Gérer la complétion d'une session de checkout
async function handleCheckoutSessionCompleted(session) {
    try {
        const { contributionId, userId, groupId } = session.metadata;
        
        if (!contributionId) {
            console.error('❌ Contribution ID manquant dans les métadonnées');
            return;
        }

        const contribution = await Contribution.findById(contributionId)
            .populate('user')
            .populate('group');
        
        if (!contribution) {
            console.error('❌ Contribution introuvable:', contributionId);
            return;
        }

        // Marquer la contribution comme payée
        contribution.paid = true;
        contribution.stripePaymentIntentId = session.payment_intent || session.id;
        await contribution.save();

        // Créer un enregistrement de paiement
        await Payment.create({
            user: userId,
            contribution: contributionId,
            amount: contribution.amount,
            status: 'paid',
            stripePaymentId: session.payment_intent || session.id,
            stripePaymentIntentId: session.payment_intent || session.id,
        });

        // Augmenter le score de l'utilisateur
        const user = await User.findById(userId);
        if (user) {
            user.score += 10;
            await user.save();
        }

        // Recalculer l'ordre de rotation
        await recalculateRotationOrder(groupId);

        // Vérifier si tous les membres ont payé pour déclencher la distribution
        await checkAndDistributeFunds(groupId);

        console.log(`✅ Contribution ${contributionId} marquée comme payée via Stripe Checkout`);
    } catch (error) {
        console.error('❌ Erreur lors du traitement du webhook checkout.session.completed:', error);
    }
}

// Gérer un paiement réussi
async function handlePaymentIntentSucceeded(paymentIntent) {
    try {
        const { contributionId } = paymentIntent.metadata;
        
        if (!contributionId) {
            return; // Pas une contribution
        }

        const contribution = await Contribution.findById(contributionId);
        if (!contribution || contribution.paid) {
            return; // Déjà traitée
        }

        contribution.paid = true;
        contribution.stripePaymentIntentId = paymentIntent.id;
        await contribution.save();

        console.log(`✅ Contribution ${contributionId} marquée comme payée via PaymentIntent`);
    } catch (error) {
        console.error('❌ Erreur lors du traitement du webhook payment_intent.succeeded:', error);
    }
}

// Vérifier et distribuer les fonds (réutilisé depuis contributionController)
async function checkAndDistributeFunds(groupId) {
    try {
        const group = await Group.findById(groupId);
        if (!group) return;
        
        const allContributions = await Contribution.find({ 
            group: groupId,
            dueDate: { $lte: new Date() }
        });

        const totalMembers = group.members.length;
        const paidContributions = allContributions.filter(c => c.paid).length;

        console.log(`Groupe ${group.name}: ${paidContributions}/${totalMembers} contributions payées`);
        if (paidContributions === totalMembers) {
            await distributeFundsToBeneficiary(group);
        }
    } catch (error) {
        console.error('❌ Erreur lors de la vérification des fonds:', error.message);
    }
}

// Distribuer les fonds au bénéficiaire (réutilisé depuis contributionController)
async function distributeFundsToBeneficiary(group) {
    try {
        const currentTurn = group.currentTurn;
        const beneficiary = group.rotationOrder[currentTurn];
        
        if (!beneficiary) {
            console.log('Aucun bénéficiaire trouvé pour ce tour');
            return;
        }
        
        const totalAmount = group.amount * group.members.length;
        console.log(`Distribution de ${totalAmount} XOF au bénéficiaire du tour ${currentTurn + 1}`);

        const Distribution = require('../models/Distribution');
        const distribution = await Distribution.create({
            group: group._id,
            beneficiary: beneficiary,
            amount: totalAmount,
            turn: currentTurn + 1,
            status: 'processing'
        });
        
        // Simuler la distribution (en production, utiliser Stripe Transfer)
        setTimeout(async () => {
            try {
                distribution.status = 'completed';
                distribution.completedAt = new Date();
                distribution.stripeTransferId = `tr_${Date.now()}`;
                await distribution.save();

                group.currentTurn = (currentTurn + 1) % group.rotationOrder.length;
                await group.save();

                console.log(`✅ Distribution terminée ! Tour suivant: ${group.currentTurn + 1}`);
            } catch (error) {
                console.error('❌ Erreur lors de la finalisation:', error.message);
                distribution.status = 'failed';
                await distribution.save();
            }
        }, 2000);
    } catch (error) {
        console.error('❌ Erreur lors de la distribution:', error.message);
    }
}

