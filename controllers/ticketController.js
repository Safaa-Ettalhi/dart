const Ticket = require('../models/Ticket');

exports.createTicket = async (req, res) => {
    try {
        const ticket = await Ticket.create({
            user: req.user._id,
            group: req.body.group,
            subject: req.body.subject,
            description: req.body.description,
        });
        const populatedTicket = await Ticket.findById(ticket._id)
            .populate('user', 'name email')
            .populate('group', 'name');
        res.json({ message: 'Ticket créé', ticket: populatedTicket });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.updateTicketStatus = async (req, res) => {
    try {
        const ticket = await Ticket.findById(req.params.id);
        if (!ticket) return res.status(404).json({ message: 'Ticket non trouvé' });
        
        ticket.status = req.body.status;
        ticket.assignedTo = req.body.assignedTo || ticket.assignedTo;
        await ticket.save();
        res.json({ message: 'Ticket mis à jour', ticket });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getUserTickets = async (req, res) => {
    try {
        const tickets = await Ticket.find({ user: req.user._id })
            .populate('group', 'name')
            .populate('assignedTo', 'name email')
            .sort({ createdAt: -1 });
        res.json({ tickets });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getTicketById = async (req, res) => {
    try {
        const ticket = await Ticket.findById(req.params.id).populate('user', 'name email').populate('group', 'name');
        if (!ticket) return res.status(404).json({ message: 'Ticket non trouvé' });
        res.json({ ticket });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getGroupTickets = async (req, res) => {
    try {
        const tickets = await Ticket.find({ group: req.params.groupId })
            .populate('user', 'name email')
            .populate('assignedTo', 'name email')
            .sort({ createdAt: -1 });
        res.json({ tickets });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};