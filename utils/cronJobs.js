const Contribution = require('../models/Contribution');
const User = require('../models/User');
const Group = require('../models/Group');
const { sendContributionReminderEmail } = require('./emailService');


const createRecurringContributions = async () => {
    try {
        console.log('🔄 Vérification des contributions récurrentes...');

        const groups = await Group.find().populate('members');
        
        for (const group of groups) {
            if (!group.members || group.members.length === 0) continue;
            
            // Pour chaque membre du groupe
            for (const member of group.members) {
                const lastContribution = await Contribution.findOne({
                    group: group._id,
                    user: member._id,
                    paid: true,
                    isRecurring: true
                }).sort({ dueDate: -1 });
                
                if (lastContribution) {
                    // Vérifier si une nouvelle contribution doit être créée
                    const now = new Date();
                    const daysSinceLastDue = Math.floor((now - lastContribution.dueDate) / (1000 * 60 * 60 * 24));
                    
                    // Vérifier si on doit créer une nouvelle contribution
                    let shouldCreate = false;
                    if (group.frequency === 'hebdomadaire' && daysSinceLastDue >= 7) {
                        shouldCreate = true;
                    } else if (group.frequency === 'mensuel' && daysSinceLastDue >= 30) {
                        shouldCreate = true;
                    }
                    
                    if (shouldCreate) {
                        // Vérifier qu'une contribution future n'existe pas déjà
                        const futureDueDate = new Date(lastContribution.dueDate);
                        if (group.frequency === 'hebdomadaire') {
                            futureDueDate.setDate(futureDueDate.getDate() + 7);
                        } else {
                            futureDueDate.setMonth(futureDueDate.getMonth() + 1);
                        }
                        
                        const existingContribution = await Contribution.findOne({
                            group: group._id,
                            user: member._id,
                            dueDate: futureDueDate,
                            paid: false
                        });
                        
                        if (!existingContribution) {
                            const memberCount = group.members.length || 1;
                            const perMemberAmount = Number((group.amount / memberCount).toFixed(2));

                            // Créer la nouvelle contribution récurrente
                            await Contribution.create({
                                group: group._id,
                                user: member._id,
                                amount: perMemberAmount,
                                dueDate: futureDueDate,
                                isRecurring: true,
                                paid: false,
                                status: 'pending',
                                cycleNumber: group.currentCycle || 1,
                            });
                            console.log(` Contribution récurrente créée pour ${member.email || member.name} - Groupe: ${group.name}`);
                        }
                    }
                }
            }
        }
    } catch (error) {
        console.error(' Erreur lors de la création des contributions récurrentes:', error.message);
    }
};

const startCronJobs = () => {
  
    setInterval(async () => {
        const today = new Date();
        const dues = await Contribution.find({ dueDate: { $lte: today }, paid: false })
            .populate('user')
            .populate('group');
        
        for (const contribution of dues) {
            console.log(`Rappel contribution: ${contribution._id} à payer`);
            
            try {
                await sendContributionReminderEmail(contribution.user, contribution, contribution.group);
                console.log(` Email de rappel envoyé à ${contribution.user.email}`);
            } catch (emailError) {
                console.error(`Erreur envoi email de rappel à ${contribution.user.email}:`, emailError.message);
            }
        }
    }, 1000 * 60 * 60); // toutes les heures
    
   
    setInterval(async () => {
        await createRecurringContributions();
    }, 1000 * 60 * 60 * 24);
    
    // Exécuter immédiatement au démarrage
    createRecurringContributions();
};

module.exports = { startCronJobs };
