# Tirelire / Daret - Plateforme d'Épargne Collective

## 📋 Description

Tirelire (également appelé Daret ou 9or3a) est une plateforme backend pour la gestion d'épargne collective. Elle permet à des groupes d'utilisateurs de créer des cercles d'épargne rotatifs où chaque membre contribue régulièrement et reçoit à tour de rôle le montant total collecté.

## 🎯 Fonctionnalités principales

### Gestion des groupes
- Création et gestion de groupes d'épargne collective
- Système de rotation automatique des bénéficiaires
- Fréquences de contribution : mensuelle ou hebdomadaire
- Score de fiabilité minimum requis pour rejoindre un groupe
- Gestion des membres et de l'ordre de rotation

### Contributions et paiements
- Suivi des contributions individuelles
- Paiements récurrents via Stripe
- Gestion des échéances et rappels automatiques
- Statuts de paiement : pending, paid, cancelled
- Support des paiements uniques et récurrents

### Distribution rotative
- Distribution automatique selon l'ordre de rotation
- Suivi des cycles et tours
- Intégration Stripe pour les transferts
- Statuts de distribution : pending, processing, completed, failed

### Vérification KYC (Know Your Customer)
- Upload de pièce d'identité et selfie
- Vérification automatique par reconnaissance faciale (face-api.js)
- Validation manuelle par les administrateurs
- Statuts : pending, validated, rejected

### Messagerie de groupe
- Messages texte entre membres du groupe
- Messages audio avec chiffrement
- Historique des conversations
- Notifications en temps réel

### Système de tickets
- Création de tickets de support
- Attribution aux administrateurs
- Statuts : open, closed, resolved, pending
- Suivi des problèmes et demandes

### Administration
- Dashboard administrateur
- Gestion des utilisateurs et groupes
- Validation KYC manuelle
- Statistiques et rapports

### Intégration Darna
- Authentification via l'API Darna
- Synchronisation des utilisateurs
- Middleware d'authentification partagé

## 🛠️ Technologies utilisées

- **Backend** : Node.js, Express.js
- **Base de données** : MongoDB avec Mongoose
- **Paiements** : Stripe, PayPal SDK
- **Authentification** : JWT (JSON Web Tokens)
- **Reconnaissance faciale** : face-api.js, TensorFlow.js
- **Chiffrement** : crypto-js
- **Email** : Nodemailer
- **Tests** : Jest, Supertest
- **Docker** : Containerisation avec Docker Compose

## 📦 Installation

### Prérequis
- Node.js (v18 ou supérieur)
- MongoDB (ou Docker pour utiliser docker-compose)
- Compte Stripe (pour les paiements)
- Compte email (pour l'envoi d'emails)

### Installation locale

```bash
# Cloner le dépôt
git clone <repo-url>
cd tirelire

# Installer les dépendances
npm install

# Configurer les variables d'environnement
cp docker.env .env
# Éditer .env avec vos valeurs

# Démarrer MongoDB (si pas de Docker)
# Ou utiliser Docker Compose
docker-compose up -d mongo

# Lancer l'application
npm start
# ou en mode développement
npm run dev
```

### Installation avec Docker

```bash
# Construire et lancer les conteneurs
docker-compose up -d

# Voir les logs
docker-compose logs -f app
```

## ⚙️ Configuration

### Variables d'environnement

Créez un fichier `.env` à la racine du projet :

```env
# Serveur
PORT=3000
HOST=0.0.0.0
CORS_ORIGIN=http://localhost:5173

# Base de données
MONGO_URI=mongodb://localhost:27017/tirelire

# Authentification
JWT_SECRET=votre-secret-jwt-tres-securise

# Chiffrement
ENCRYPTION_KEY=votre-cle-de-chiffrement-32-caracteres-minimum

# Email
EMAIL_SERVICE=gmail
EMAIL_USER=votre-email@gmail.com
EMAIL_PASS=votre-mot-de-passe-app
EMAIL_FROM=votre-email@gmail.com

# Stripe
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLIC_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Darna API (optionnel)
DARNA_API_URL=http://localhost:5000
DARNA_API_KEY=votre-cle-api
```

## 🚀 Utilisation

### Scripts disponibles

```bash
# Démarrer l'application
npm start

# Mode développement
npm run dev

# Tests unitaires
npm test

# Tests en mode watch
npm run test:watch

# Tests avec couverture
npm run test:coverage

# Tests fonctionnels
npm run test:functional

# Tous les tests
npm run test:all
```

### Endpoints API

#### Authentification
- `POST /api/auth/register` - Inscription
- `POST /api/auth/login` - Connexion
- `POST /api/auth/darna` - Authentification via Darna

#### Groupes
- `GET /api/groups` - Liste des groupes
- `POST /api/groups` - Créer un groupe
- `GET /api/groups/:id` - Détails d'un groupe
- `PUT /api/groups/:id` - Modifier un groupe
- `DELETE /api/groups/:id` - Supprimer un groupe
- `POST /api/groups/:id/join` - Rejoindre un groupe
- `POST /api/groups/:id/leave` - Quitter un groupe

#### Contributions
- `GET /api/contributions` - Liste des contributions
- `POST /api/contributions` - Créer une contribution
- `GET /api/contributions/:id` - Détails d'une contribution
- `PUT /api/contributions/:id/pay` - Payer une contribution

#### Paiements
- `POST /api/payments/create-checkout` - Créer une session Stripe
- `POST /api/payments/create-subscription` - Créer un abonnement
- `GET /api/payments/success` - Callback succès
- `POST /api/webhooks/stripe` - Webhook Stripe

#### KYC
- `POST /api/kyc/submit` - Soumettre une demande KYC
- `GET /api/kyc/status` - Statut KYC de l'utilisateur
- `PUT /api/kyc/:id/validate` - Valider KYC (admin)
- `PUT /api/kyc/:id/reject` - Rejeter KYC (admin)

#### Messages
- `GET /api/messages/group/:groupId` - Messages d'un groupe
- `POST /api/messages` - Envoyer un message texte
- `POST /api/messages/audio` - Envoyer un message audio

#### Tickets
- `GET /api/tickets` - Liste des tickets
- `POST /api/tickets` - Créer un ticket
- `PUT /api/tickets/:id` - Modifier un ticket
- `PUT /api/tickets/:id/assign` - Assigner un ticket (admin)

#### Administration
- `GET /api/admin/stats` - Statistiques
- `GET /api/admin/users` - Liste des utilisateurs
- `GET /api/admin/groups` - Liste de tous les groupes
- `GET /api/admin/kyc/pending` - Demandes KYC en attente

## 📁 Structure du projet

```
tirelire/
├── config/           # Configuration (DB, Stripe)
├── controllers/      # Contrôleurs (logique métier)
├── middlewares/      # Middlewares (auth, KYC, rôles)
├── models/           # Modèles Mongoose
├── routes/           # Routes Express
├── utils/            # Utilitaires (cron, email, encryption, faceVerify)
├── tests/            # Tests
├── uploads/           # Fichiers uploadés
├── app.js            # Configuration Express
├── server.js         # Point d'entrée
├── package.json      # Dépendances
├── Dockerfile        # Image Docker
└── docker-compose.yml # Configuration Docker
```

## 🔒 Sécurité

- Authentification JWT
- Chiffrement des messages audio
- Validation KYC avec reconnaissance faciale
- Middleware de vérification des rôles
- Protection CORS configurée
- Validation des entrées utilisateur

## 📝 Modèles de données

### User
- Informations utilisateur
- Score de fiabilité
- Statut KYC
- Lien avec Darna (optionnel)

### Group
- Nom et propriétaire
- Membres et ordre de rotation
- Montant et fréquence
- Score minimum requis

### Contribution
- Groupe et utilisateur
- Montant et date d'échéance
- Statut de paiement
- Intégration Stripe

### Distribution
- Groupe et bénéficiaire
- Montant et tour
- Statut de distribution
- Intégration Stripe

### KYC
- Images (carte d'identité, selfie)
- Statut de validation
- Méthode de révision (auto/manuel)

## 🧪 Tests

Les tests sont organisés en deux catégories :

1. **Tests unitaires** : Tests des fonctions individuelles
2. **Tests fonctionnels** : Tests d'intégration des endpoints API

```bash
# Lancer tous les tests
npm run test:all

# Tests fonctionnels uniquement
npm run test:functional
```

## 🐳 Docker

Le projet inclut une configuration Docker Compose pour faciliter le déploiement :

```bash
# Démarrer tous les services
docker-compose up -d

# Arrêter les services
docker-compose down

# Voir les logs
docker-compose logs -f
```

## 📧 Support

Pour toute question ou problème, créez un ticket via l'API ou contactez l'équipe de développement.

## 📄 Licence

ISC

## 👥 Auteurs

Équipe de développement Darna/Tirelire

