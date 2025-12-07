const express = require('express');
const router = express.Router();
const { createTicket, updateTicketStatus, getUserTickets, getTicketById, getGroupTickets } = require('../controllers/ticketController');
const darnaAuthMiddleware = require('../middlewares/darnaAuthMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');

router.post('/', darnaAuthMiddleware, createTicket);
router.get('/', darnaAuthMiddleware, getUserTickets);
router.get('/group/:groupId', darnaAuthMiddleware, getGroupTickets);
router.get('/:id', darnaAuthMiddleware, getTicketById);
router.patch('/:id', darnaAuthMiddleware, roleMiddleware('Admin'), updateTicketStatus);

module.exports = router;
