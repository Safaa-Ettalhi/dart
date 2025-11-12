const Group = require('../models/Group');
const User = require('../models/User');

/**
 * Recalcule l'ordre de rotation d'un groupe en fonction du score des membres.
 * Les membres ayant le score le plus élevé passent en priorité.
 * @param {string} groupId
 */
async function recalculateRotationOrder(groupId) {
    const group = await Group.findById(groupId).populate('members', 'score');
    if (!group) {
        return;
    }

    const membersByScore = [...group.members].sort((a, b) => {
        if (b.score === a.score) {
            return a._id.toString().localeCompare(b._id.toString());
        }
        return b.score - a.score;
    });

    // Préserver uniquement les identifiants dans l'ordre trié
    group.rotationOrder = membersByScore.map((member) => member._id);

    // S'assurer que le currentTurn reste dans les bornes
    if (group.currentTurn >= group.rotationOrder.length) {
        group.currentTurn = 0;
    }

    await group.save();
}

/**
 * Vérifie qu'un utilisateur respecte le score minimum d'un groupe.
 * @param {import('../models/User')} user
 * @param {import('../models/Group')} group
 */
function assertUserEligibleForGroup(user, group) {
    if (user.score < group.minScore) {
        const error = new Error(`Score insuffisant. Score requis: ${group.minScore}`);
        error.statusCode = 403;
        throw error;
    }
}

/**
 * Récupère les utilisateurs correspondant aux identifiants fournis.
 * @param {Array<string>} userIds
 * @returns {Promise<Array<import('../models/User')>>}
 */
async function fetchUsersByIds(userIds) {
    if (!userIds.length) {
        return [];
    }

    const uniqueIds = [...new Set(userIds.map((id) => id.toString()))];
    const users = await User.find({ _id: { $in: uniqueIds } });

    if (users.length !== uniqueIds.length) {
        const foundIds = users.map((user) => user._id.toString());
        const missing = uniqueIds.filter((id) => !foundIds.includes(id));
        const error = new Error(`Utilisateurs introuvables: ${missing.join(', ')}`);
        error.statusCode = 404;
        throw error;
    }

    return users;
}

module.exports = {
    recalculateRotationOrder,
    assertUserEligibleForGroup,
    fetchUsersByIds,
};


