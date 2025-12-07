const fs = require('fs');
const path = require('path');
const Message = require('../models/Message');
const Group = require('../models/Group');
const { encryptFile, decryptFileToTemp } = require('../utils/encryption');

const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.aac', '.ogg'];
const EXTENSION_TO_CONTENT_TYPE = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
};

async function ensureGroupMembership(userId, groupId) {
  const group = await Group.findById(groupId);
  if (!group) {
    const error = new Error('Groupe introuvable');
    error.statusCode = 404;
    throw error;
  }

  if (!group.members.some((memberId) => memberId.toString() === userId.toString())) {
    const error = new Error('Accès refusé: vous devez être membre du groupe');
    error.statusCode = 403;
    throw error;
  }

  return group;
}

exports.sendMessage = async (req, res) => {
  try {
    const { groupId, group, type, content, text, audioPath, audioUrl } = req.body;

    const targetGroupId = groupId || group;
    if (!targetGroupId) {
      return res.status(400).json({ message: 'groupId is required' });
    }

    await ensureGroupMembership(req.user._id, targetGroupId);

    let resolvedType = type;
    if (!resolvedType) {
      if (typeof (text ?? content) === 'string' && (text ?? content).trim()) {
        resolvedType = 'text';
      } else if (req.file || audioPath || audioUrl) {
        resolvedType = 'audio';
      }
    }

    if (!resolvedType || !['text', 'audio'].includes(resolvedType)) {
      return res.status(400).json({ message: 'type must be "text" or "audio"' });
    }

    let finalContent = null;
    let finalAudioPath = null;

    if (resolvedType === 'text') {
      finalContent = (content ?? text ?? '').trim();
      if (!finalContent) {
        return res.status(400).json({ message: 'content is required for text messages' });
      }
    } else {
      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (!ALLOWED_AUDIO_EXTENSIONS.includes(ext)) {
          fs.unlinkSync(req.file.path);
          return res.status(400).json({ message: `Format audio non supporté (${ext}). Formats supportés: ${ALLOWED_AUDIO_EXTENSIONS.join(', ')}` });
        }
        finalAudioPath = encryptFile(req.file.path);
      } else if (audioPath || audioUrl) {
        finalAudioPath = (audioPath || audioUrl).toString();
      } else {
        return res.status(400).json({ message: 'audio file or audioPath is required for audio messages' });
      }
    }

    const message = await Message.create({
      group: targetGroupId,
      user: req.user._id,
      type: resolvedType,
      content: resolvedType === 'text' ? finalContent : null,
      audioUrl: resolvedType === 'audio' ? finalAudioPath : null,
    });

    const payload = message.toObject();
    if (resolvedType === 'text') {
      payload.text = finalContent;
    } else {
      payload.audioPath = finalAudioPath;
      payload.audioUrl = `/api/messages/audio/${message._id}`;
    }

    res.status(200).json({ message: payload });
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ message: err.message });
  }
};

exports.getMessages = async (req, res) => {
  try {
    await ensureGroupMembership(req.user._id, req.params.groupId);

    const messages = await Message.find({ group: req.params.groupId })
      .sort({ createdAt: -1 })
      .populate('user', 'name email score darnaUserId');

    const mapped = messages.map((message) => {
      const payload = message.toObject();
      if (payload.type === 'audio') {
        payload.audioPath = payload.audioUrl;
        payload.audioUrl = `/api/messages/audio/${message._id}`;
      }
      if (payload.type === 'text') {
        payload.text = payload.content;
      }
      return payload;
    });

    res.json(mapped);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ message: err.message });
  }
};

exports.streamAudioMessage = async (req, res) => {
  let tempPath;
  try {
    const message = await Message.findById(req.params.messageId);
    if (!message || message.type !== 'audio') {
      return res.status(404).json({ message: 'Message audio introuvable' });
    }

    await ensureGroupMembership(req.user._id, message.group);

    const isEncrypted = message.audioUrl?.endsWith('.encrypted');
    if (isEncrypted) {
      tempPath = decryptFileToTemp(message.audioUrl);
      const ext = path.extname(tempPath).toLowerCase();
      const contentType = EXTENSION_TO_CONTENT_TYPE[ext] || 'application/octet-stream';

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(tempPath)}"`);

      const readStream = fs.createReadStream(tempPath);
      readStream.on('close', () => {
        if (tempPath && fs.existsSync(tempPath)) {
          fs.unlinkSync(tempPath);
        }
      });
      readStream.pipe(res);
    } else {
      const absolutePath = path.isAbsolute(message.audioUrl)
        ? message.audioUrl
        : path.join(process.cwd(), message.audioUrl.replace(/^\//, ''));

      if (!fs.existsSync(absolutePath)) {
        return res.status(404).json({ message: 'Fichier audio introuvable' });
      }

      const ext = path.extname(absolutePath).toLowerCase();
      const contentType = EXTENSION_TO_CONTENT_TYPE[ext] || 'application/octet-stream';

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(absolutePath)}"`);
      fs.createReadStream(absolutePath).pipe(res);
    }
  } catch (err) {
    if (tempPath && fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }
    const status = err.statusCode || 500;
    res.status(status).json({ message: err.message });
  }
};
