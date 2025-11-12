const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { sendMessage, getMessages, streamAudioMessage } = require('../controllers/messageController');
const authMiddleware = require('../middlewares/authMiddleware');
const kycMiddleware = require('../middlewares/kycMiddleware');

const audioUploadDir = path.join('uploads', 'audio');
if (!fs.existsSync(audioUploadDir)) {
    fs.mkdirSync(audioUploadDir, { recursive: true });
}

const upload = multer({
    dest: audioUploadDir,
    limits: { fileSize: 15 * 1024 * 1024 }, // 15MB
});

router.post('/', authMiddleware, kycMiddleware, upload.single('audio'), sendMessage);
router.get('/audio/:messageId', authMiddleware, kycMiddleware, streamAudioMessage);
router.get('/:groupId', authMiddleware, kycMiddleware, getMessages);

module.exports = router;
