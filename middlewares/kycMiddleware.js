/**
 * Middleware KYC qui accepte les utilisateurs Darna (qui n'ont pas besoin de KYC dans Tirelire)
 * car ils sont déjà authentifiés et vérifiés dans Darna
 */
module.exports = (req, res, next) => {
    // Si l'utilisateur vient de Darna (a un darnaUserId), on le laisse passer
    // Sinon, on vérifie le KYC normal
    if (req.user.darnaUserId) {
        console.log('✅ Utilisateur Darna - KYC bypassé');
        return next();
    }
    
    if (!req.user.isKYCValidated) {
        return res.status(403).json({ 
            message: 'KYC non validé. Veuillez compléter votre vérification d\'identité.' 
        });
    }
    next();
};
