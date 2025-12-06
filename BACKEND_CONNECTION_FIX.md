# Backend Connection Fix

## Problem
"Failed to connect to backend server" - The frontend can't reach the backend.

## Architecture Overview

```
┌─────────────────────────────────────┐
│  Frontend (Next.js)                 │
│  Deployed on: Vercel                │
│  Custom Domain: dialogueapp.tech     │
│                                     │
│  Needs to connect to:               │
│  ↓                                  │
│  Backend (Express)                  │
│  Deployed on: Render                │
│  URL: https://manabu-c1zi.onrender.com │
└─────────────────────────────────────┘
```

## The Issue

The frontend needs to know where the backend is. This is configured via the `NEXT_PUBLIC_API_URL` environment variable in Vercel.

## Solution: Set Environment Variable in Vercel

### Step 1: Get Your Backend URL

Your backend should be deployed on Render. The URL should be something like:
- `https://manabu-c1zi.onrender.com` (or your actual Render URL)

**Verify your backend is running:**
1. Visit your Render dashboard
2. Check if the backend service is "Live" (green status)
3. Copy the service URL (should be `https://your-service.onrender.com`)

**Test the backend directly:**
Visit `https://your-backend-url.onrender.com/api/health` in your browser.
- ✅ Should return: `{"status": "ok"}` or similar JSON
- ❌ If it fails, your backend isn't running on Render

### Step 2: Set Environment Variable in Vercel

1. Go to **Vercel Dashboard** → Your Project
2. Click **Settings** → **Environment Variables**
3. Add a new variable:
   - **Key**: `NEXT_PUBLIC_API_URL`
   - **Value**: `https://manabu-c1zi.onrender.com` (your actual Render backend URL)
   - **Environment**: Select all (Production, Preview, Development)
4. Click **Save**

### Step 3: Redeploy Frontend

**Important:** `NEXT_PUBLIC_*` variables are embedded at **build time**, so you must redeploy:

1. Go to **Vercel Dashboard** → Your Project → **Deployments**
2. Click the **"..."** menu on the latest deployment
3. Click **Redeploy**
4. OR push a new commit to trigger a redeploy

### Step 4: Verify Connection

1. Visit your site: `https://dialogueapp.tech`
2. Open browser console (F12)
3. Look for logs like:
   ```
   [API URL Debug] { ... }
   [API URL] Using NEXT_PUBLIC_API_URL: https://manabu-c1zi.onrender.com
   ```
4. Try logging in - should connect to backend successfully

## Required Environment Variables in Vercel

Make sure these are set in Vercel:

```
NEXT_PUBLIC_API_URL=https://manabu-c1zi.onrender.com
NEXT_PUBLIC_WS_URL=wss://manabu-c1zi.onrender.com
```

(Replace with your actual Render backend URL)

## Required Environment Variables in Render

Make sure these are set in your Render backend service:

```
PORT=3001
JWT_SECRET=your-secret-key
OPENAI_API_KEY=your-key
ANTHROPIC_API_KEY=your-key
ELEVENLABS_API_KEY=your-key
NEXT_PUBLIC_ORIGIN=https://dialogueapp.tech
```

## Troubleshooting

### Backend Not Running on Render

1. Check Render dashboard - is service "Live"?
2. Check Render logs for errors
3. Verify all environment variables are set in Render
4. Check if database file exists (Render may need persistent storage)

### Frontend Still Can't Connect

1. **Check browser console** - look for API URL debug logs
2. **Verify environment variable** - In Vercel, check that `NEXT_PUBLIC_API_URL` is set correctly
3. **Redeploy** - Remember, `NEXT_PUBLIC_*` vars require a redeploy
4. **Check CORS** - Backend must allow requests from `https://dialogueapp.tech`

### CORS Errors

If you see CORS errors, the backend needs to allow your frontend domain:

In `server/index.ts`, make sure `dialogueapp.tech` is in the `allowedOrigins` array.

## Quick Test

Run this in your browser console on `https://dialogueapp.tech`:

```javascript
fetch('https://manabu-c1zi.onrender.com/api/health')
  .then(r => r.json())
  .then(console.log)
  .catch(console.error);
```

- ✅ Success: Backend is reachable
- ❌ Error: Backend is down or URL is wrong

