# Vercel Environment Variables Setup

## Critical: Backend Connection

Your frontend (on Vercel) needs to know where your backend (on Render) is located.

## Required Environment Variables in Vercel

Go to **Vercel Dashboard** → Your Project → **Settings** → **Environment Variables**

Add these variables:

```
NEXT_PUBLIC_API_URL=https://manabu-c1zi.onrender.com
NEXT_PUBLIC_WS_URL=wss://manabu-c1zi.onrender.com
```

**Important Notes:**
- Replace `manabu-c1zi.onrender.com` with your actual Render backend URL
- Use `https://` for API URL (not `http://`)
- Use `wss://` for WebSocket URL (not `ws://`)
- Select **all environments** (Production, Preview, Development)

## After Adding Variables

**You MUST redeploy** because `NEXT_PUBLIC_*` variables are embedded at build time:

1. Go to **Deployments** tab
2. Click **"..."** on latest deployment
3. Click **Redeploy**

OR push a new commit to trigger automatic redeploy.

## Verify Backend is Running

Before setting the env vars, verify your backend is accessible:

1. Visit: `https://manabu-c1zi.onrender.com/api/health`
2. Should return JSON like: `{"status": "ok"}` or `{"message": "AI Supertutor Backend Server"}`
3. If it fails, your backend isn't running on Render

## Check Render Backend Status

1. Go to Render Dashboard
2. Find your backend service
3. Check status - should be "Live" (green)
4. Check logs for any errors
5. Copy the service URL (should be `https://your-service.onrender.com`)

## Testing After Setup

1. Visit your site: `https://dialogueapp.tech`
2. Open browser console (F12)
3. Look for: `[API URL] Using NEXT_PUBLIC_API_URL: https://manabu-c1zi.onrender.com`
4. Try logging in - should work now

## Common Issues

### "Failed to connect to backend"
- ✅ Check `NEXT_PUBLIC_API_URL` is set in Vercel
- ✅ Check you redeployed after adding the variable
- ✅ Check backend is running on Render
- ✅ Check backend URL is correct (no typos)

### CORS Errors
- ✅ Backend must allow `https://dialogueapp.tech` in CORS
- ✅ Check `server/index.ts` has your domain in `allowedOrigins`

### 405 Errors
- ✅ This means requests are hitting Vercel instead of Render
- ✅ `NEXT_PUBLIC_API_URL` is not set or not being used
- ✅ Redeploy after setting the variable

