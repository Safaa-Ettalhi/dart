const Group = require('../models/Group');
const {
    recalculateRotationOrder,
    assertUserEligibleForGroup,
    fetchUsersByIds,
} = require('../utils/rotationManager');

exports.createGroup = async (req, res) => {
    try {
        const { name, amount, frequency, members = [], minScore = 0 } = req.body;

        const requestedMemberIds = members.filter(Boolean);
        const allMemberIds = [...requestedMemberIds, req.user._id.toString()];

        const users = await fetchUsersByIds(allMemberIds);

        users.forEach((user) => {
            if (minScore) {
                assertUserEligibleForGroup(user, { minScore });
            }
        });

        let group = await Group.create({
            name,
            owner: req.user._id,
            amount,
            frequency,
            minScore,
            members: users.map((user) => user._id),
            rotationOrder: users.map((user) => user._id),
        });

        await recalculateRotationOrder(group._id);

        group = await Group.findById(group._id)
            .populate('owner', 'name score')
            .populate('members', 'name score');

        res.json({ message: 'Groupe créé', group });
    } catch (err) {
        const status = err.statusCode || 500;
        res.status(status).json({ message: err.message });
    }
};

exports.joinGroup = async (req, res) => {
    try {
        const group = await Group.findById(req.params.id);
        if (!group) return res.status(404).json({ message: 'Groupe introuvable' });
        if (group.members.includes(req.user._id)) return res.status(400).json({ message: 'Déjà membre' });

        assertUserEligibleForGroup(req.user, group);

        group.members.push(req.user._id);
        await group.save();

        await recalculateRotationOrder(group._id);

        const updatedGroup = await Group.findById(group._id)
            .populate('owner', 'name score')
            .populate('members', 'name score');

        res.json({ message: 'Rejoint le groupe', group: updatedGroup });
    } catch (err) {
        const status = err.statusCode || 500;
        res.status(status).json({ message: err.message });
    }
};

exports.getGroups = async (req, res) => {
    try {
        const groups = await Group.find({ members: req.user._id });
        res.json({ groups });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// Récupérer tous les groupes disponibles (pour rejoindre)
exports.getAllAvailableGroups = async (req, res) => {
    try {
        const userId = req.user._id;
        
        // Récupérer tous les groupes, en excluant ceux où l'utilisateur est déjà membre
        const groups = await Group.find({ 
            members: { $ne: userId } // Ne pas inclure les groupes où l'utilisateur est déjà membre
        })
        .populate('owner', 'name email')
        .populate('members', 'name email')
        .sort({ createdAt: -1 });
        
        res.json({ groups });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
