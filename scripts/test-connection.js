/**
 * Script de test pour vérifier que le serveur Tirelire répond correctement
 * Usage: node scripts/test-connection.js
 */

const http = require('http');

const PORT = process.env.PORT || 3000;
const HOST = 'localhost';

console.log(`🔍 Test de connexion à Tirelire sur ${HOST}:${PORT}...\n`);

// Test 1: Vérifier que le serveur répond
const testConnection = () => {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: HOST,
      port: PORT,
      path: '/api/groups',
      method: 'GET',
      headers: {
        'Authorization': 'Bearer test-token',
      },
      timeout: 5000,
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        console.log(`✅ Serveur accessible !`);
        console.log(`   Status: ${res.statusCode}`);
        console.log(`   Headers:`, res.headers);
        console.log(`   Réponse: ${data.substring(0, 200)}`);
        
        if (res.statusCode === 401) {
          console.log(`\n✅ Le serveur fonctionne ! (401 = token invalide, c'est normal)`);
          resolve(true);
        } else {
          console.log(`\n⚠️ Status inattendu: ${res.statusCode}`);
          resolve(false);
        }
      });
    });

    req.on('error', (error) => {
      if (error.code === 'ECONNREFUSED') {
        console.error(`❌ Connexion refusée sur ${HOST}:${PORT}`);
        console.error(`   → Le serveur Tirelire n'est probablement pas démarré`);
        console.error(`   → Démarre-le avec: cd tirelire && npm start`);
      } else if (error.code === 'ETIMEDOUT') {
        console.error(`❌ Timeout - Le serveur ne répond pas`);
      } else {
        console.error(`❌ Erreur de connexion:`, error.message);
      }
      reject(error);
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });

    req.end();
  });
};

// Test 2: Vérifier les variables d'environnement
const checkEnv = () => {
  console.log(`📋 Configuration:`);
  console.log(`   PORT: ${process.env.PORT || 3000}`);
  console.log(`   MONGO_URI: ${process.env.MONGO_URI ? '✅ Configuré' : '❌ Non configuré'}`);
  console.log(`   JWT_SECRET: ${process.env.JWT_SECRET ? '✅ Configuré' : '❌ Non configuré'}`);
  console.log(`   DARNA_JWT_SECRET: ${process.env.DARNA_JWT_SECRET ? '✅ Configuré' : '⚠️ Non configuré (optionnel)'}`);
  console.log(`   CORS_ORIGIN: ${process.env.CORS_ORIGIN || 'http://localhost:5173 (par défaut)'}`);
  console.log(``);
};

// Exécuter les tests
checkEnv();
testConnection()
  .then((success) => {
    if (success) {
      console.log(`\n✅ Tous les tests sont passés ! Le serveur Tirelire est opérationnel.`);
      process.exit(0);
    } else {
      console.log(`\n⚠️ Le serveur répond mais avec un status inattendu.`);
      process.exit(1);
    }
  })
  .catch((error) => {
    console.log(`\n❌ Le serveur Tirelire n'est pas accessible.`);
    console.log(`\n💡 Solutions:`);
    console.log(`   1. Vérifie que le serveur est démarré: cd tirelire && npm start`);
    console.log(`   2. Vérifie que le port ${PORT} n'est pas utilisé par un autre processus`);
    console.log(`   3. Vérifie le fichier .env de Tirelire`);
    process.exit(1);
  });

