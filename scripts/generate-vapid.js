// VAPID keys generate kare che - push notification service (Chrome/FCM) mate ni "ID" jem.
// Aa command ek j vaar chalavvani - pachi .env file ma keys save kari devani.
const webpush = require('web-push');
const keys = webpush.generateVAPIDKeys();

console.log('\n=== Tamari VAPID Keys (aa .env file ma nakho) ===\n');
console.log('VAPID_PUBLIC_KEY=' + keys.publicKey);
console.log('VAPID_PRIVATE_KEY=' + keys.privateKey);
console.log('\nAa keys ne surakshit rakho, koine share na karo (private key khaas).\n');
