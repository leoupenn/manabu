// Quick script to check if OpenAI API key is set correctly
// Run with: node check-api-key.js

require('dotenv/config');

const apiKey = process.env.OPENAI_API_KEY;

console.log('\n=== OpenAI API Key Check ===\n');

if (!apiKey) {
  console.log('❌ OPENAI_API_KEY is NOT set in .env file');
  console.log('\nPlease add to your .env file:');
  console.log('OPENAI_API_KEY=sk-your-api-key-here\n');
  process.exit(1);
}

console.log('✅ OPENAI_API_KEY is set');
console.log(`   Length: ${apiKey.length} characters`);
console.log(`   Starts with 'sk-': ${apiKey.startsWith('sk-')}`);

if (!apiKey.startsWith('sk-')) {
  console.log('\n⚠️  WARNING: API key should start with "sk-"');
  console.log('   This might be an invalid key format\n');
}

if (apiKey.length < 20) {
  console.log('\n⚠️  WARNING: API key seems too short');
  console.log('   Valid keys are usually 51+ characters\n');
}

// Try to make a simple API call to verify
const OpenAI = require('openai');

try {
  const client = new OpenAI({ apiKey });
  console.log('\n✅ OpenAI client created successfully');
  console.log('\nTo fully test, try uploading an image in the app.\n');
} catch (error) {
  console.log('\n❌ Error creating OpenAI client:');
  console.log(`   ${error.message}\n`);
  process.exit(1);
}

