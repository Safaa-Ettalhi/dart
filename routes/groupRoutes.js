const express = require('express');
const router = express.Router();
const { createGroup, joinGroup, getGroups, getAllAvailableGroups } = require('../controllers/groupController');
const { getGroupDetails } = require('../controllers/adminController');
const darnaAuthMiddleware = require('../middlewares/darnaAuthMiddleware');
const kycMiddleware = require('../middlewares/kycMiddleware');


router.get('/', darnaAuthMiddleware, getGroups); 
router.get('/available', darnaAuthMiddleware, getAllAvailableGroups);
router.get('/:id', darnaAuthMiddleware, getGroupDetails); 
router.post('/', darnaAuthMiddleware, kycMiddleware, createGroup);
router.post('/:id/join', darnaAuthMiddleware, kycMiddleware, joinGroup);

module.exports = router;
