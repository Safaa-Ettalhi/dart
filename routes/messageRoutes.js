const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { sendMessage, getMessages, streamAudioMessage } = require('../controllers/messageController');
const darnaAuthMiddleware = require('../middlewares/darnaAuthMiddleware');
const kycMiddleware = require('../middlewares/kycMiddleware');

const audioUploadDir = path.join('uploads', 'audio');
if (!fs.existsSync(audioUploadDir)) {
    fs.mkdirSync(audioUploadDir, { recursive: true });
}

const upload = multer({
    dest: audioUploadDir,
    limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
});

router.post('/', darnaAuthMiddleware, kycMiddleware, upload.single('audio'), sendMessage);
router.get('/audio/:messageId', darnaAuthMiddleware, kycMiddleware, streamAudioMessage);
router.get('/:groupId', darnaAuthMiddleware, kycMiddleware, getMessages);

module.exports = router;
