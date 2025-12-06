// Quick script to check if JWT_SECRET is set correctly
// Run with: node check-jwt-secret.js

require('dotenv/config');

const jwtSecret = process.env.JWT_SECRET;

console.log('\n=== JWT Secret Check ===\n');

if (!jwtSecret || jwtSecret === 'your-secret-key-change-in-production') {
  console.log('❌ JWT_SECRET is NOT set or using default value!');
  console.log('\n⚠️  WARNING: This will cause authentication tokens to become invalid!');
  console.log('⚠️  All users will need to re-login every time the server restarts.');
  console.log('\nPlease add to your .env file:');
  console.log('JWT_SECRET=your-super-secret-random-string-here\n');
  console.log('Generate a secure random string (32+ characters recommended)');
  console.log('Example command to generate one:');
  console.log('  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  process.exit(1);
}

console.log('✅ JWT_SECRET is set');
console.log(`   Length: ${jwtSecret.length} characters`);
console.log(`   First 10 chars: ${jwtSecret.substring(0, 10)}...`);
console.log('\n✅ Your authentication tokens will persist across server restarts.\n');

