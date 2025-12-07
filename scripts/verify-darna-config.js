/**
 * Script pour vérifier la configuration Darna-Tirelire
 * Usage: node scripts/verify-darna-config.js
 */

require('dotenv').config();

const darnaSecret = process.env.DARNA_JWT_SECRET;
const tirelireSecret = process.env.JWT_SECRET;

console.log('\n🔍 Vérification de la configuration Darna-Tirelire\n');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

if (!darnaSecret) {
    console.error('❌ DARNA_JWT_SECRET n\'est pas défini dans le .env');
    console.log('\n📝 Action requise:');
    console.log('   1. Ouvre le fichier .env de Tirelire');
    console.log('   2. Ajoute: DARNA_JWT_SECRET=la-meme-valeur-que-JWT_SECRET-de-Darna');
    console.log('   3. Redémarre le serveur Tirelire\n');
    process.exit(1);
}

if (!tirelireSecret) {
    console.error('❌ JWT_SECRET n\'est pas défini dans le .env');
    process.exit(1);
}

console.log('✅ DARNA_JWT_SECRET est défini');
console.log('✅ JWT_SECRET est défini\n');

console.log('📊 Comparaison des secrets:\n');
console.log(`   DARNA_JWT_SECRET: "${darnaSecret}"`);
console.log(`   Longueur: ${darnaSecret.length} caractères\n`);
console.log(`   JWT_SECRET: "${tirelireSecret}"`);
console.log(`   Longueur: ${tirelireSecret.length} caractères\n`);

if (darnaSecret === tirelireSecret) {
    console.log('✅ Les deux secrets sont identiques !');
    console.log('✅ La configuration est correcte.\n');
    console.log('💡 Si tu as toujours des erreurs:');
    console.log('   1. Vérifie que le serveur Tirelire a été redémarré');
    console.log('   2. Vérifie que le JWT_SECRET de Darna est bien celui utilisé pour signer les tokens\n');
} else {
    console.error('❌ Les secrets ne correspondent PAS !');
    console.error('❌ C\'est pour ça que tu as l\'erreur "invalid signature"\n');
    console.log('📝 Action requise:');
    console.log('   1. Ouvre le fichier .env du backend Darna');
    console.log('   2. Copie la valeur EXACTE de JWT_SECRET');
    console.log('   3. Colle-la dans DARNA_JWT_SECRET du .env de Tirelire');
    console.log('   4. Assure-toi qu\'il n\'y a pas d\'espaces avant/après');
    console.log('   5. Redémarre le serveur Tirelire\n');
    
    // Afficher les différences
    const minLength = Math.min(darnaSecret.length, tirelireSecret.length);
    let firstDiff = -1;
    for (let i = 0; i < minLength; i++) {
        if (darnaSecret[i] !== tirelireSecret[i]) {
            firstDiff = i;
            break;
        }
    }
    
    if (firstDiff >= 0) {
        console.log(`\n🔍 Première différence à la position ${firstDiff}:`);
        console.log(`   DARNA_JWT_SECRET[${firstDiff}]: "${darnaSecret[firstDiff]}" (code: ${darnaSecret.charCodeAt(firstDiff)})`);
        console.log(`   JWT_SECRET[${firstDiff}]: "${tirelireSecret[firstDiff]}" (code: ${tirelireSecret.charCodeAt(firstDiff)})`);
    } else if (darnaSecret.length !== tirelireSecret.length) {
        console.log(`\n🔍 Les secrets ont des longueurs différentes`);
        console.log(`   DARNA_JWT_SECRET: ${darnaSecret.length} caractères`);
        console.log(`   JWT_SECRET: ${tirelireSecret.length} caractères`);
    }
    
    process.exit(1);
}

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

