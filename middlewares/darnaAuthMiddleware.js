const jwt = require('jsonwebtoken');
const User = require('../models/User');


const darnaAuthMiddleware = async (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ message: 'Token manquant' });

    console.log('🔐 darnaAuthMiddleware - Token reçu, longueur:', token.length);

    try {
        
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            console.log('Token Tirelire valide');
            req.user = await User.findById(decoded.id);
            if (req.user) {
                return next();
            }
        } catch (tirelireError) {
            console.log('token Tirelire invalide, essai avec Darna...', tirelireError.message);
            
            // Si ça échoue, essayer avec le secret Darna
            const darnaSecret = process.env.DARNA_JWT_SECRET;
            if (!darnaSecret) {
                console.error(' DARNA_JWT_SECRET non configuré dans .env');
                return res.status(401).json({ 
                    message: 'Token invalide - DARNA_JWT_SECRET non configuré. Ajoutez DARNA_JWT_SECRET dans le .env de Tirelire avec la même valeur que JWT_SECRET de Darna.' 
                });
            }

            console.log('Tentative validation avec DARNA_JWT_SECRET...');
            try {
                const darnaDecoded = jwt.verify(token, darnaSecret);
                console.log('✅ Token Darna valide!', { userId: darnaDecoded.userId, email: darnaDecoded.email });
                
                // Récupérer les infos de l'utilisateur depuis le token Darna
                const darnaUserId = darnaDecoded.userId || darnaDecoded.id;
                const darnaEmail = darnaDecoded.email;
                const darnaName = darnaDecoded.firstName && darnaDecoded.lastName 
                    ? `${darnaDecoded.firstName} ${darnaDecoded.lastName}`
                    : darnaDecoded.email;

                if (!darnaEmail) {
                    return res.status(401).json({ message: 'Token Darna invalide - email manquant' });
                }

                // Chercher l'utilisateur par email, ou le créer s'il n'existe pas
                let user = await User.findOne({ email: darnaEmail });
                
                if (!user) {
                    // Créer un nouvel utilisateur Tirelire à partir des infos Darna
                    user = await User.create({
                        name: darnaName,
                        email: darnaEmail,
                        // Pas de mot de passe - l'utilisateur devra se connecter via Darna
                        role: 'Particulier',
                        // Marquer comme utilisateur Darna
                        darnaUserId: darnaUserId,
                        isKYCValidated: false, // L'utilisateur devra faire le KYC dans Tirelire
                    });
                    console.log(` Utilisateur Tirelire créé automatiquement pour ${darnaEmail} (Darna)`);
                } else if (!user.darnaUserId) {
                    // Mettre à jour l'utilisateur existant avec l'ID Darna
                    user.darnaUserId = darnaUserId;
                    await user.save();
                }

                req.user = user;
                console.log(' Utilisateur trouvé/créé:', user.email);
                return next();
            } catch (darnaError) {
                console.error(' Erreur validation token Darna:', {
                    message: darnaError.message,
                    name: darnaError.name,
                    expiredAt: darnaError.expiredAt,
                });
                return res.status(401).json({ 
                    message: `Token Darna invalide: ${darnaError.message}. Vérifiez que DARNA_JWT_SECRET correspond bien à JWT_SECRET de Darna.` 
                });
            }
        }
    } catch (err) {
        console.error(' Erreur générale authMiddleware:', err.message);
        return res.status(401).json({ message: `Erreur d'authentification: ${err.message}` });
    }
};

module.exports = darnaAuthMiddleware;

