# Troubleshooting Guide

## Image Upload Error: 401 Unauthorized

If you're getting a "Request failed with status code 401" error when uploading images, this means your OpenAI API key is either:

1. **Not set** in your `.env` file
2. **Invalid or expired**
3. **Incorrectly formatted**

### Solution

1. **Check your `.env` file** in the root directory:
   ```env
   OPENAI_API_KEY=sk-your-actual-api-key-here
   ```

2. **Get a valid API key**:
   - Go to https://platform.openai.com/api-keys
   - Sign in or create an account
   - Click "Create new secret key"
   - Copy the key (it starts with `sk-`)

3. **Verify the key format**:
   - Should start with `sk-`
   - Should be about 51 characters long
   - No spaces or quotes around it

4. **Restart your backend server** after updating the `.env` file:
   ```bash
   # Stop the server (Ctrl+C)
   # Then restart it
   npm run server
   ```

5. **Check the backend console** for initialization messages:
   - You should see: "OpenAI client initialized" (or similar)
   - If you see: "OPENAI_API_KEY not set", the key isn't being loaded

### Common Issues

**Issue**: Key is set but still getting 401
- Make sure there are no extra spaces or quotes
- Check that the `.env` file is in the root directory (same level as `package.json`)
- Restart the backend server after changes

**Issue**: Key works but image analysis fails
- Check your OpenAI account has credits/billing set up
- Verify the key has access to GPT-4o Vision API
- Check rate limits in your OpenAI dashboard

### Testing Your API Key

You can test if your API key works by running:
```bash
curl https://api.openai.com/v1/models \
  -H "Authorization: Bearer YOUR_API_KEY"
```

If you get a list of models, your key is valid. If you get 401, the key is invalid.

