// One-time helper: generates the VAPID key pair needed for Web Push.
// Run: node generate-vapid.js
// Copy the output into your .env file (see .env.example).

const webpush = require('web-push');

const keys = webpush.generateVAPIDKeys();

console.log('\nVAPID keys generated. Put these in your .env file:\n');
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('');
