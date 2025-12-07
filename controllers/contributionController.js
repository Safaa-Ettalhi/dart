const stripe = require('../config/stripe');
const Contribution = require('../models/Contribution');
const Payment = require('../models/Payment');
const User = require('../models/User');
const Group = require('../models/Group');
const Distribution = require('../models/Distribution');
const { sendDistributionNotificationEmail, sendContributionReminderEmail } = require('../utils/emailService');
const { recalculateRotationOrder } = require('../utils/rotationManager');

exports.createContribution = async (req, res) => {
    try {
        // Accepter soit groupId (nouveau format) soit group (ancien format pour compatibilité)
        const { groupId, group: groupIdLegacy } = req.body;
        const finalGroupId = groupId || groupIdLegacy;
        
        if (!finalGroupId) {
            return res.status(400).json({ message: 'groupId est requis' });
        }
        
        // Récupérer le groupe pour obtenir le montant cible
        const group = await Group.findById(finalGroupId);
        if (!group) {
            return res.status(404).json({ message: 'Groupe introuvable' });
        }

        // Vérifier que l'utilisateur est membre du groupe
        const isMember = group.members.some(
            memberId => memberId.toString() === req.user._id.toString()
        );
        
        if (!isMember) {
            return res.status(403).json({ message: 'Vous n\'êtes pas membre de ce groupe' });
        }

        // Vérifier si une contribution est déjà en attente pour cette période
        const existingPending = await Contribution.findOne({
            group: finalGroupId,
            user: req.user._id,
            $or: [
                { status: 'pending' },
                { $and: [{ status: { $exists: false } }, { paid: { $ne: true } }] },
            ],
        }).sort({ dueDate: 1 });

        if (existingPending) {
            return res.status(400).json({
                message: 'Vous avez déjà une contribution en attente pour cette période.',
                contribution: existingPending,
            });
        }

        // Empêcher plusieurs paiements dans la même période (hebdomadaire ou mensuelle)
        const lastPaidContribution = await Contribution.findOne({
            group: finalGroupId,
            user: req.user._id,
            $or: [
                { status: 'paid' },
                { $and: [{ status: { $exists: false } }, { paid: true }] },
            ],
        }).sort({ dueDate: -1 });

        if (lastPaidContribution) {
            const endOfCurrentPeriod = new Date(lastPaidContribution.dueDate);

            if (new Date() < endOfCurrentPeriod) {
                return res.status(400).json({
                    message: `Vous avez déjà payé pour cette période. Prochaine contribution disponible à partir du ${endOfCurrentPeriod.toLocaleDateString('fr-FR')}.`,
                    nextAllowedAt: endOfCurrentPeriod,
                });
            }
        }

        // Calculer la date d'échéance selon la fréquence du groupe
        const dueDate = new Date();
        if (group.frequency === 'hebdomadaire') {
            dueDate.setDate(dueDate.getDate() + 7); // Dans 1 semaine
        } else {
            dueDate.setMonth(dueDate.getMonth() + 1); // Dans 1 mois
        }

        // Vérifier que tous les champs requis sont présents
        if (!group.amount || group.amount <= 0) {
            return res.status(400).json({ message: 'Le montant du groupe est invalide' });
        }
        const memberCount = group.members.length;
        if (!memberCount) {
            return res.status(400).json({ message: 'Le groupe doit contenir au moins un membre' });
        }

        const perMemberAmount = Number((group.amount / memberCount).toFixed(2));

        // Créer la contribution avec le montant du groupe
        const contributionData = {
            group: finalGroupId,
            user: req.user._id,
            amount: perMemberAmount,
            dueDate: dueDate,
            status: 'pending',
            cycleNumber: group.currentCycle || 1,
            isRecurring: true, // Par défaut, les contributions sont récurrentes
        };

        console.log('📝 Création contribution:', contributionData);

        const contribution = await Contribution.create(contributionData);

        // Créer une session de paiement Stripe Checkout pour rediriger l'utilisateur
        try {
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
            const successUrl = `${frontendUrl}/financing/tirelire/${finalGroupId}?payment=success&session_id={CHECKOUT_SESSION_ID}`;
            const cancelUrl = `${frontendUrl}/financing/tirelire/${finalGroupId}?payment=cancel`;

            const metadata = {
                contributionId: contribution._id.toString(),
                userId: req.user._id.toString(),
                groupId: finalGroupId.toString(),
            };

            console.log('💳 Création session Stripe Checkout:', {
                contributionId: contribution._id.toString(),
                userId: req.user._id.toString(),
                groupId: finalGroupId.toString(),
                amount: group.amount,
            });

            // Créer une session Stripe Checkout
            const session = await stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                line_items: [
                    {
                        price_data: {
                            currency: 'xof',
                            product_data: {
                                name: `Contribution - ${group.name}`,
                                description: `Contribution pour le groupe d'épargne collective "${group.name}" (${group.members.length} membres, durée: ${group.frequency === 'hebdomadaire' ? `${group.members.length} semaines` : `${group.members.length} mois`})`,
                            },
                            unit_amount: Math.round(group.amount * 100), // Convertir en centimes
                        },
                        quantity: 1,
                    },
                ],
                mode: 'payment',
                success_url: successUrl,
                cancel_url: cancelUrl,
                metadata: metadata,
                customer_email: req.user.email,
            });

            console.log('✅ Session Stripe créée:', {
                sessionId: session.id,
                url: session.url,
                metadata: session.metadata,
            });

            // Enregistrer l'ID de la session dans la contribution
            contribution.stripeCheckoutSessionId = session.id;
            contribution.stripePaymentIntentId = session.payment_intent || null;
            await contribution.save();

            res.json({ 
                message: 'Contribution créée avec succès', 
                contribution: await Contribution.findById(contribution._id).populate('group', 'name amount frequency'),
                stripeCheckoutUrl: session.url, // URL pour rediriger vers Stripe
            });
        } catch (stripeError) {
            console.error('❌ Erreur création session Stripe:', stripeError);
            // Si Stripe échoue, on retourne quand même la contribution créée
            res.json({ 
                message: 'Contribution créée mais erreur lors de la création de la session de paiement', 
                contribution: await Contribution.findById(contribution._id).populate('group', 'name amount frequency'),
                error: stripeError.message,
            });
        }
    } catch (err) {
        console.error('❌ Erreur création contribution:', err);
        res.status(500).json({ message: err.message });
    }
};

// Vérifier le statut d'une session Stripe et mettre à jour la contribution
exports.checkStripeSessionStatus = async (req, res) => {
    try {
        const { sessionId } = req.params;
        
        if (!sessionId) {
            return res.status(400).json({ message: 'sessionId est requis' });
        }

        console.log('🔍 Vérification statut session Stripe:', sessionId);

        // Récupérer la session Stripe
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        
        if (!session) {
            return res.status(404).json({ message: 'Session introuvable' });
        }

        console.log('📋 Session Stripe:', {
            id: session.id,
            payment_status: session.payment_status,
            metadata: session.metadata,
        });

        // Si le paiement est réussi, mettre à jour la contribution
        if (session.payment_status === 'paid') {
            if (!session.metadata?.contributionId) {
                console.error('❌ Contribution ID manquant dans les métadonnées de la session');
                console.log('📋 Métadonnées disponibles:', session.metadata);
                return res.status(400).json({ 
                    message: 'Contribution ID manquant dans les métadonnées',
                    session_metadata: session.metadata,
                });
            }

            const contribution = await Contribution.findById(session.metadata.contributionId)
                .populate('user')
                .populate('group');
            
            if (!contribution) {
                console.error('❌ Contribution introuvable:', session.metadata.contributionId);
                return res.status(404).json({ message: 'Contribution introuvable' });
            }

            console.log('📝 Contribution trouvée:', {
                id: contribution._id,
                paid: contribution.paid,
                amount: contribution.amount,
            });

            const updatedContribution = await markContributionAsPaid(contribution, session);

            const populatedContribution = await Contribution.findById(updatedContribution._id)
                .populate('group', 'name amount frequency')
                .populate('user', 'name email');

            return res.json({ 
                success: true,
                message: updatedContribution.paid ? 'Paiement confirmé' : 'Paiement en attente',
                contribution: populatedContribution,
            });
        }

        // Si le paiement n'est pas encore payé
        const contribution = session.metadata?.contributionId 
            ? await Contribution.findById(session.metadata.contributionId)
            : null;

        res.json({ 
            success: false,
            payment_status: session.payment_status,
            contribution: contribution,
            message: session.payment_status === 'paid' 
                ? 'Paiement réussi mais contribution non trouvée dans les métadonnées'
                : 'Paiement en attente',
        });
    } catch (err) {
        console.error('❌ Erreur vérification session Stripe:', err);
        res.status(500).json({ message: err.message });
    }
};

// Fonction pour vérifier et distribuer les fonds (réutilisée)
async function checkAndDistributeFunds(groupId) {
    try {
        const group = await Group.findById(groupId);
        if (!group || !group.members || group.members.length === 0) return;

        const currentCycle = group.currentCycle || 1;

        let contributions = await Contribution.find({
            group: groupId,
            cycleNumber: currentCycle,
            status: { $ne: 'cancelled' },
        });

        if (!contributions || contributions.length === 0) {
            return;
        }

        contributions = await Promise.all(contributions.map((c) => ensureContributionStatus(c)));

        const paidContributions = contributions.filter((c) => deriveStatus(c) === 'paid');
        const uniquePaidMembers = new Set(paidContributions.map((c) => c.user.toString()));

        console.log(
            `Groupe ${group.name} (cycle ${currentCycle}): ${uniquePaidMembers.size}/${group.members.length} membres ont payé`
        );

        if (
            uniquePaidMembers.size === group.members.length &&
            paidContributions.length === group.members.length
        ) {
            await distributeFundsToBeneficiary(group, currentCycle);
        }
    } catch (error) {
        console.error('❌ Erreur lors de la vérification des fonds:', error.message);
    }
}

// Fonction pour distribuer les fonds au bénéficiaire (réutilisée)
async function distributeFundsToBeneficiary(group, cycleNumber) {
    try {
        const currentTurn = group.currentTurn || 0;
        const rotation = group.rotationOrder && group.rotationOrder.length > 0 ? group.rotationOrder : group.members;
        if (!rotation || rotation.length === 0) {
            console.log('➡️ Aucun ordre de rotation défini pour ce groupe');
            return;
        }

        const beneficiary = rotation[currentTurn];
        if (!beneficiary) {
            console.log('Aucun bénéficiaire trouvé pour ce tour');
            return;
        }
        
        const totalAmount = group.amount;
        const cycle = cycleNumber || group.currentCycle || 1;
        console.log(
            `Distribution de ${totalAmount} XOF au bénéficiaire du tour ${currentTurn + 1} (cycle ${cycle})`
        );

        const distribution = await Distribution.create({
            group: group._id,
            beneficiary: beneficiary,
            amount: totalAmount,
            turn: currentTurn + 1,
            cycleNumber: cycle,
            status: 'processing'
        });
        
        setTimeout(async () => {
            try {
                distribution.status = 'completed';
                distribution.completedAt = new Date();
                distribution.stripeTransferId = `tr_${Date.now()}`;
                await distribution.save();

                group.currentTurn = (currentTurn + 1) % rotation.length;
                group.currentCycle = (cycle + 1);
                await group.save();

                console.log(`✅ Distribution terminée ! Tour suivant: ${group.currentTurn + 1}`);

                try {
                    const beneficiaryUser = await User.findById(beneficiary);
                    await sendDistributionNotificationEmail(beneficiaryUser, distribution, group);
                    console.log(`📧 Email de notification envoyé au bénéficiaire`);
                } catch (emailError) {
                    console.error('❌ Erreur envoi email de distribution:', emailError.message);
                }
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

exports.payContribution = async (req, res) => {
    try {
        const { contributionId, paymentMethodId } = req.body;
        const contribution = await Contribution.findById(contributionId)
            .populate('user')
            .populate('group');
        
        if (!contribution) {
            return res.status(404).json({ message: 'Contribution introuvable' });
        }

        // Vérifier que l'utilisateur est le propriétaire de la contribution
        if (contribution.user._id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Vous n\'êtes pas autorisé à payer cette contribution' });
        }

        // Créer un PaymentIntent Stripe
        const paymentIntent = await stripe.paymentIntents.create({
            amount: Math.round(contribution.amount * 100), // Convertir en centimes
            currency: 'xof', 
            payment_method: paymentMethodId,
            automatic_payment_methods: {
                enabled: true,
                allow_redirects: 'never' 
            },
            metadata: {
                contributionId: contributionId.toString(),
                userId: req.user._id.toString(),
                groupId: contribution.group._id.toString()
            }
        });

        // Confirmer le paiement
        const confirmedPaymentIntent = await stripe.paymentIntents.confirm(paymentIntent.id, {
            payment_method: paymentMethodId
        });

        if (confirmedPaymentIntent.status !== 'succeeded') {
            return res.status(400).json({ 
                message: 'Le paiement n\'a pas été confirmé',
                status: confirmedPaymentIntent.status 
            });
        }

        // Enregistrer le paiement
        const payment = await Payment.create({
            user: req.user._id,
            contribution: contributionId,
            amount: contribution.amount,
            status: 'paid',
            stripePaymentId: confirmedPaymentIntent.id,
            stripePaymentIntentId: confirmedPaymentIntent.id,
        });

        // Marquer la contribution comme payée
        contribution.paid = true;
        contribution.stripePaymentIntentId = confirmedPaymentIntent.id;
        await contribution.save();

        // Augmenter le score de l'utilisateur
        contribution.user.score += 10;
        await contribution.user.save();

        // Recalculer l'ordre de rotation
        await recalculateRotationOrder(contribution.group._id);

        // Vérifier si tous les membres ont payé pour déclencher la distribution
        await checkAndDistributeFunds(contribution.group._id);

        res.json({ 
            message: 'Paiement effectué avec succès', 
            payment,
            contribution: {
                id: contribution._id,
                amount: contribution.amount,
                paid: contribution.paid
            }
        });
    } catch (err) {
        console.error('Erreur lors du paiement:', err);
        res.status(400).json({ message: err.message || 'Erreur lors du paiement' });
    }
};

exports.getGroupDistributions = async (req, res) => {
    try {
        const rawDistributions = await Distribution.find({ group: req.params.groupId })
            .populate('beneficiary', 'name email')
            .sort({ createdAt: -1 });
        
        const uniqueMap = new Map();
        for (const distribution of rawDistributions) {
            const key = `${distribution.cycleNumber || 1}-${distribution.turn}-${distribution.beneficiary?._id || distribution.beneficiary}`;
            if (!uniqueMap.has(key)) {
                uniqueMap.set(key, distribution);
            }
        }

        res.json({ distributions: Array.from(uniqueMap.values()) });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getGroupPayments = async (req, res) => {
    try {
        const contributions = await Contribution.find({ group: req.params.groupId })
            .populate('user', 'name email')
            .sort({ createdAt: -1 });
        
        res.json({ contributions });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getGroupContributions = async (req, res) => {
    try {
        let contributions = await Contribution.find({ group: req.params.groupId })
            .populate('user', 'name email')
            .sort({ createdAt: -1 });

        await Promise.all(
            contributions.map(async (contribution) => {
                await ensureContributionStatus(contribution);
                await syncContributionWithStripe(contribution);
            })
        );

        contributions = await Contribution.find({ group: req.params.groupId })
            .populate('user', 'name email')
            .sort({ createdAt: -1 });
        
        res.json({ contributions });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

async function markContributionAsPaid(contribution, session = {}) {
    if (!contribution || contribution.paid) {
        return ensureContributionStatus(contribution);
    }

    const metadata = session.metadata || {};
    const paymentIntentId = session.payment_intent || session.id || contribution.stripePaymentIntentId;
    const userId = metadata.userId || contribution.user?._id || contribution.user;
    const groupId = metadata.groupId || contribution.group?._id || contribution.group;

    contribution.paid = true;
    contribution.status = 'paid';
    contribution.paidAt = new Date();
    if (paymentIntentId) {
        contribution.stripePaymentIntentId = paymentIntentId;
    }
    if (session.id) {
        contribution.stripeCheckoutSessionId = session.id;
    }
    await contribution.save();

    console.log('✅ Contribution marquée comme payée (helper)', {
        id: contribution._id,
        paymentIntentId,
        userId,
        groupId,
    });

    if (userId) {
        const existingPayment = await Payment.findOne({
            contribution: contribution._id,
            status: 'paid',
        });

        if (!existingPayment) {
            await Payment.create({
                user: userId,
                contribution: contribution._id,
                amount: contribution.amount,
                status: 'paid',
                stripePaymentId: paymentIntentId,
                stripePaymentIntentId: paymentIntentId,
            });
            console.log('✅ Paiement enregistré (helper)');
        }

        const user = await User.findById(userId);
        if (user) {
            user.score += 10;
            await user.save();
        }
    }

    if (groupId) {
        await recalculateRotationOrder(groupId);
        await checkAndDistributeFunds(groupId);
    }

    return ensureContributionStatus(contribution);
}

async function syncContributionWithStripe(contribution) {
    try {
        if (!contribution) {
            return false;
        }

        contribution = await ensureContributionStatus(contribution);

        if (contribution.status !== 'pending') {
            return false;
        }

        const sessionId = contribution.stripeCheckoutSessionId;
        if (!sessionId) {
            return false;
        }

        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session?.payment_status === 'paid') {
            const freshContribution = await Contribution.findById(contribution._id)
                .populate('user')
                .populate('group');
            await markContributionAsPaid(freshContribution, session);
            return true;
        } else if (
            session?.status === 'expired' ||
            session?.status === 'canceled' ||
            session?.payment_status === 'unpaid'
        ) {
            const freshContribution = await Contribution.findById(contribution._id)
                .populate('user')
                .populate('group');
            await cancelContributionRecord(freshContribution);
            return true;
        }
    } catch (error) {
        console.error('❌ Erreur synchronisation contribution Stripe:', {
            id: contribution?._id,
            message: error.message,
        });
    }
    return false;
}

function deriveStatus(contribution) {
    if (contribution.status) {
        return contribution.status;
    }
    return contribution.paid ? 'paid' : 'pending';
}

async function ensureContributionStatus(contribution) {
    if (!contribution) return contribution;

    let updated = false;
    const derivedStatus = deriveStatus(contribution);
    if (contribution.status !== derivedStatus) {
        contribution.status = derivedStatus;
        updated = true;
    }

    if (!contribution.cycleNumber || contribution.cycleNumber <= 0) {
        let group = contribution.group;
        if (!group || !group._id) {
            group = await Group.findById(contribution.group);
        }
        contribution.cycleNumber = (group && group.currentCycle) || 1;
        updated = true;
    }

    if (updated) {
        await contribution.save();
    }

    return contribution;
}

async function cancelContributionRecord(contribution) {
    if (!contribution) return null;

    const status = deriveStatus(contribution);
    if (status === 'cancelled') {
        return contribution;
    }

    contribution.status = 'cancelled';
    contribution.paid = false;
    contribution.cancelledAt = new Date();
    contribution.stripeCheckoutSessionId = null;
    await contribution.save();

    console.log('🚫 Contribution annulée:', {
        id: contribution._id,
        user: contribution.user?._id || contribution.user,
        group: contribution.group?._id || contribution.group,
    });

    return contribution;
}

exports.cancelContribution = async (req, res) => {
    try {
        const { contributionId } = req.params;
        const contribution = await Contribution.findById(contributionId)
            .populate('user')
            .populate('group');

        if (!contribution) {
            return res.status(404).json({ message: 'Contribution introuvable' });
        }

        if (contribution.user._id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Vous n\'êtes pas autorisé à annuler cette contribution' });
        }

        const isPending = deriveStatus(contribution) === 'pending';

        if (!isPending) {
            return res.status(400).json({ message: 'Cette contribution ne peut pas être annulée' });
        }

        await cancelContributionRecord(contribution);

        res.json({
            message: 'Contribution annulée avec succès',
            contribution: await Contribution.findById(contribution._id)
                .populate('group', 'name amount frequency')
                .populate('user', 'name email'),
        });
    } catch (err) {
        console.error('❌ Erreur annulation contribution:', err);
        res.status(500).json({ message: err.message });
    }
};

exports.cancelContributionBySession = async (req, res) => {
    try {
        const { sessionId } = req.params;

        if (!sessionId) {
            return res.status(400).json({ message: 'sessionId est requis' });
        }

        const contribution = await Contribution.findOne({ stripeCheckoutSessionId: sessionId })
            .populate('user')
            .populate('group');

        if (!contribution) {
            return res.status(404).json({ message: 'Contribution introuvable pour cette session' });
        }

        if (contribution.user._id.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Vous n\'êtes pas autorisé à annuler cette contribution' });
        }

        if (deriveStatus(contribution) !== 'pending') {
            return res.status(400).json({ message: 'Cette contribution ne peut pas être annulée' });
        }

        await cancelContributionRecord(contribution);

        res.json({
            message: 'Contribution annulée avec succès',
            contribution: await Contribution.findById(contribution._id)
                .populate('group', 'name amount frequency')
                .populate('user', 'name email'),
        });
    } catch (err) {
        console.error('❌ Erreur annulation contribution par session:', err);
        res.status(500).json({ message: err.message });
    }
};

// Envoyer un rappel de contribution manuellement
exports.sendContributionReminder = async (req, res) => {
    try {
        const { groupId } = req.params;
        
        if (!groupId) {
            return res.status(400).json({ message: 'groupId est requis' });
        }

        const group = await Group.findById(groupId);
        if (!group) {
            return res.status(404).json({ message: 'Groupe introuvable' });
        }

        // Vérifier que l'utilisateur est membre du groupe
        const isMember = group.members.some(
            memberId => memberId.toString() === req.user._id.toString()
        );
        
        if (!isMember) {
            return res.status(403).json({ message: 'Vous devez être membre du groupe pour envoyer un rappel' });
        }

        // Récupérer les contributions en attente pour ce groupe
        const pendingContributions = await Contribution.find({
            group: groupId,
            status: { $in: ['pending', 'open'] },
        })
            .populate('user', 'name email')
            .populate('group', 'name');

        if (pendingContributions.length === 0) {
            return res.json({ 
                message: 'Aucune contribution en attente pour ce groupe',
                sent: 0 
            });
        }

        // Envoyer un rappel pour chaque contribution en attente
        let sentCount = 0;
        const results = [];

        for (const contribution of pendingContributions) {
            try {
                await sendContributionReminderEmail(contribution.user, contribution, contribution.group);
                sentCount++;
                results.push({
                    contributionId: contribution._id,
                    user: contribution.user.email,
                    success: true,
                });
            } catch (emailError) {
                console.error(`Erreur envoi rappel à ${contribution.user.email}:`, emailError.message);
                results.push({
                    contributionId: contribution._id,
                    user: contribution.user.email,
                    success: false,
                    error: emailError.message,
                });
            }
        }

        res.json({
            message: `${sentCount} rappel(s) envoyé(s) avec succès`,
            sent: sentCount,
            total: pendingContributions.length,
            results,
        });
    } catch (err) {
        console.error('❌ Erreur envoi rappel:', err);
        res.status(500).json({ message: err.message });
    }
};
