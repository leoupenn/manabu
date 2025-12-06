require('dotenv/config');
const axios = require('axios');

const apiKey = process.env.ELEVENLABS_API_KEY;

console.log('\n=== ElevenLabs API Key Check ===\n');

if (!apiKey) {
  console.log('❌ ELEVENLABS_API_KEY is NOT set in .env file');
  console.log('\nPlease add to your .env file:');
  console.log('ELEVENLABS_API_KEY=your-api-key-here\n');
  process.exit(1);
}

console.log('✅ ELEVENLABS_API_KEY is set');
console.log(`   Key length: ${apiKey.length} characters`);
console.log(`   First 10 chars: ${apiKey.substring(0, 10)}...`);

// Validate key format (ElevenLabs keys are typically alphanumeric, no specific prefix)
if (apiKey.length < 20) {
  console.log('\n⚠️  WARNING: API key seems too short');
  console.log('   Valid keys are usually 32+ characters\n');
}

// Test the API key by making a simple request
async function testApiKey() {
  try {
    console.log('\n🔍 Testing API key validity...\n');
    
    // Method 1: Try to get user info (lightweight endpoint)
    try {
      const userResponse = await axios.get('https://api.elevenlabs.io/v1/user', {
        headers: {
          'xi-api-key': apiKey
        }
      });
      
      console.log('✅ API key is VALID!');
      console.log(`   Subscription tier: ${userResponse.data.subscription?.tier || 'Unknown'}`);
      console.log(`   Character count: ${userResponse.data.subscription?.character_count || 'N/A'}`);
      console.log(`   Character limit: ${userResponse.data.subscription?.character_limit || 'N/A'}`);
      console.log('\n✅ ElevenLabs API is ready to use!\n');
      return;
    } catch (userError) {
      // If user endpoint fails, try TTS endpoint instead
      if (userError.response?.status === 401) {
        console.log('❌ API key is INVALID or EXPIRED');
        console.log('   Status: 401 Unauthorized');
        console.log('\nPlease check:');
        console.log('   1. Your API key is correct');
        console.log('   2. Your API key hasn\'t expired');
        console.log('   3. Your account has active credits');
        console.log('\nGet a new key at: https://elevenlabs.io/app/settings/api-keys\n');
        process.exit(1);
      }
      
      // If it's not a 401, try TTS as fallback
      console.log('   User endpoint unavailable, testing with TTS endpoint...\n');
    }
    
    // Method 2: Try a minimal TTS request
    const testText = 'Test';
    const voiceId = '21m00Tcm4TlvDq8ikWAM'; // Default voice (Rachel)
    
    const ttsResponse = await axios.post(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        text: testText,
        model_id: 'eleven_monolingual_v1',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75
        }
      },
      {
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          'Accept': 'audio/mpeg'
        },
        responseType: 'arraybuffer',
        timeout: 10000 // 10 second timeout
      }
    );
    
    if (ttsResponse.data && ttsResponse.data.byteLength > 0) {
      console.log('✅ API key is VALID!');
      console.log(`   Test audio generated: ${ttsResponse.data.byteLength} bytes`);
      console.log('\n✅ ElevenLabs API is ready to use!\n');
    } else {
      console.log('⚠️  API key accepted but no audio data returned');
      console.log('   This might indicate a quota or account issue\n');
    }
    
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      const statusText = error.response.statusText;
      
      if (status === 401) {
        console.log('❌ API key is INVALID or EXPIRED');
        console.log(`   Status: ${status} ${statusText}`);
        console.log('\nPlease check:');
        console.log('   1. Your API key is correct');
        console.log('   2. Your API key hasn\'t expired');
        console.log('   3. Your account has active credits');
        console.log('\nGet a new key at: https://elevenlabs.io/app/settings/api-keys\n');
      } else if (status === 429) {
        console.log('⚠️  Rate limit exceeded');
        console.log('   Your API key is valid but you\'ve hit the rate limit');
        console.log('   Wait a moment and try again\n');
      } else if (status === 402) {
        console.log('⚠️  Payment required');
        console.log('   Your API key is valid but your account needs payment');
        console.log('   Check your billing at: https://elevenlabs.io/app/settings/billing\n');
      } else {
        console.log(`❌ API request failed: ${status} ${statusText}`);
        if (error.response.data) {
          try {
            const errorData = typeof error.response.data === 'string' 
              ? JSON.parse(error.response.data) 
              : error.response.data;
            console.log(`   Error: ${JSON.stringify(errorData, null, 2)}`);
          } catch (e) {
            console.log(`   Error data: ${error.response.data}`);
          }
        }
        console.log();
      }
    } else if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      console.log('❌ Network error: Could not connect to ElevenLabs API');
      console.log('   Check your internet connection\n');
    } else {
      console.log('❌ Error testing API key:');
      console.log(`   ${error.message}\n`);
    }
    
    process.exit(1);
  }
}

testApiKey();

