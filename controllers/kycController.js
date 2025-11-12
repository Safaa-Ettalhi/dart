const KYC = require('../models/KYC');
const User = require('../models/User');
const { compareFaces } = require('../utils/faceVerify');
const { encryptKYCImages, decryptKYCImagesForVerification, cleanupTempFiles } = require('../utils/encryption');
const { sendKYCApprovedEmail, sendKYCRejectedEmail } = require('../utils/emailService');

exports.uploadKYC = async (req, res) => {
    try {
        const { userId } = req.body;
        const cardImage = req.files.cardImage[0].path;
        const selfieImage = req.files.selfieImage[0].path;

        // Chiffrer les images
        const encryptedImages = encryptKYCImages(cardImage, selfieImage);

        const kyc = await KYC.create({ 
            user: userId, 
            cardImage: encryptedImages.cardImage, 
            selfieImage: encryptedImages.selfieImage 
        });

        res.json({ message: 'KYC uploadé et chiffré avec succès', kyc });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.verifyFace = async (req, res) => {
    try {
        const kyc = await KYC.findById(req.params.id).populate('user');
        if (!kyc) return res.status(404).json({ message: 'KYC non trouvé' });

        const decryptedImages = decryptKYCImagesForVerification(kyc.cardImage, kyc.selfieImage);

        const isSamePerson = await compareFaces(decryptedImages.cardImage, decryptedImages.selfieImage);

        cleanupTempFiles(decryptedImages.cardImage, decryptedImages.selfieImage);

        kyc.status = isSamePerson ? 'validated' : 'rejected';
        kyc.reviewMethod = 'auto';
        kyc.reviewedBy = req.user._id;
        kyc.reviewedAt = new Date();
        kyc.notes = isSamePerson ? undefined : 'La vérification faciale a échoué';
        await kyc.save();

        if (isSamePerson) {
            kyc.user.isKYCValidated = true;
            await kyc.user.save();

            try {
                await sendKYCApprovedEmail(kyc.user);
            } catch (emailError) {
                console.error('Erreur envoi email KYC approuvé:', emailError.message);
            }
        } else {
            try {
                await sendKYCRejectedEmail(kyc.user, 'La vérification faciale a échoué');
            } catch (emailError) {
                console.error('Erreur envoi email KYC rejeté:', emailError.message);
            }
        }

        res.json({ message: 'Vérification faciale terminée', status: kyc.status });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.manualReview = async (req, res) => {
    try {
        const { status, notes } = req.body;

        if (!['validated', 'rejected'].includes(status)) {
            return res.status(400).json({ message: 'Statut invalide. Utiliser "validated" ou "rejected".' });
        }

        const kyc = await KYC.findById(req.params.id).populate('user');
        if (!kyc) {
            return res.status(404).json({ message: 'KYC non trouvé' });
        }

        kyc.status = status;
        kyc.reviewMethod = 'manual';
        kyc.reviewedBy = req.user._id;
        kyc.reviewedAt = new Date();
        kyc.notes = notes;

        await kyc.save();

        if (status === 'validated') {
            kyc.user.isKYCValidated = true;
            await kyc.user.save();

            try {
                await sendKYCApprovedEmail(kyc.user);
            } catch (emailError) {
                console.error('Erreur envoi email KYC approuvé (manuel):', emailError.message);
            }
        } else {
            kyc.user.isKYCValidated = false;
            await kyc.user.save();

            try {
                await sendKYCRejectedEmail(kyc.user, notes || 'KYC rejeté après révision manuelle');
            } catch (emailError) {
                console.error('Erreur envoi email KYC rejeté (manuel):', emailError.message);
            }
        }

        res.json({ message: 'Décision KYC appliquée', status: kyc.status });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

exports.getKYCStatus = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        res.json({ isKYCValidated: user.isKYCValidated });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};
