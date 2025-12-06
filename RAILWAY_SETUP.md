# Railway Deployment Guide

This guide will help you deploy your Manabu application to Railway. Since your app has multiple services (Next.js frontend, Express backend, and optional Python backend), you'll need to set up multiple Railway services.

## Architecture Overview

- **Next.js Frontend**: Port 3000 (default)
- **Express Backend**: Port 3001 (API server, WebSocket, database)
- **Python Backend** (optional): Port 5000 (Manim service)

## Prerequisites

1. A Railway account (sign up at [railway.app](https://railway.app))
2. GitHub account (for connecting your repository)
3. All your API keys ready (OpenAI, Anthropic, ElevenLabs, etc.)

## Step 1: Create a Railway Project

1. Go to [railway.app](https://railway.app) and sign in
2. Click **"New Project"**
3. Select **"Deploy from GitHub repo"**
4. Connect your GitHub account if not already connected
5. Select the `manabu` repository
6. Railway will create a new project

## Step 2: Deploy the Express Backend (Main Service)

This is your primary backend service that handles API, WebSocket, and database.

### 2.1 Create Backend Service

1. In your Railway project, click **"New Service"**
2. Select **"GitHub Repo"** and choose your `manabu` repository
3. Name it something like `manabu-backend` or `api-server`

### 2.2 Configure Build Settings

1. Click on the service to open settings
2. Go to **"Settings"** tab
3. Configure the following:

**Root Directory:** Leave empty (or set to `/`)

**Build Command:**
```bash
npm install
```

**Start Command:**
```bash
npm run server
```

**Or use a custom start script:**
```bash
node --loader tsx server/index.ts
```

### 2.3 Set Environment Variables

Go to **"Variables"** tab and add all required environment variables:

```env
# Server Configuration
PORT=3001
NEXT_PUBLIC_API_URL=https://your-backend-service.railway.app
NEXT_PUBLIC_WS_URL=wss://your-backend-service.railway.app

# Authentication
JWT_SECRET=your-secret-key-change-in-production

# AI Services (Required)
OPENAI_API_KEY=your_openai_api_key_here
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# Voice Service
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here

# Python Backend (Optional)
PYTHON_SERVICE_URL=https://your-python-service.railway.app
```

**Important Notes:**
- Railway will automatically assign a public URL to your service
- After deployment, update `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` with the actual Railway URL
- The URL format will be: `https://your-service-name.up.railway.app`

### 2.4 Configure Port

Railway automatically provides a `PORT` environment variable. Make sure your server uses it:

Your `server/index.ts` should use:
```typescript
const PORT = process.env.PORT || 3001;
```

### 2.5 Database Setup

Since you're using SQLite with `better-sqlite3`:

1. Railway provides persistent storage, but SQLite files should be in a writable directory
2. Make sure your database path in `server/database.ts` uses a relative path that Railway can write to
3. The `data/` directory should work, but you may want to use Railway's volume storage for persistence

**For production, consider:**
- Using Railway's PostgreSQL addon (free tier available)
- Or ensuring the `data/` directory persists between deployments

## Step 3: Deploy the Next.js Frontend

### 3.1 Create Frontend Service

1. In the same Railway project, click **"New Service"** again
2. Select **"GitHub Repo"** and choose your `manabu` repository
3. Name it `manabu-frontend` or `nextjs-app`

### 3.2 Configure Build Settings

**Root Directory:** Leave empty (or set to `/`)

**Build Command:**
```bash
npm install && npm run build
```

**Start Command:**
```bash
npm start
```

### 3.3 Set Environment Variables

Add these environment variables:

```env
# API Configuration (use your backend service URL)
NEXT_PUBLIC_API_URL=https://your-backend-service.railway.app
NEXT_PUBLIC_WS_URL=wss://your-backend-service.railway.app

# Port (Railway will provide this automatically)
PORT=3000
```

**Note:** The frontend doesn't need the API keys - those stay on the backend.

### 3.4 Update Next.js Config

Make sure your `next.config.js` is configured correctly. Railway will handle the build automatically.

## Step 4: Deploy Python Backend (Optional)

If you want to deploy the Python/Manim service:

### 4.1 Create Python Service

1. Click **"New Service"**
2. Select **"GitHub Repo"**
3. Name it `manabu-python` or `manim-service`

### 4.2 Configure Build Settings

**Root Directory:** `python-backend`

**Build Command:**
```bash
pip install -r requirements.txt
```

**Start Command:**
```bash
python app.py
```

Or if using uvicorn:
```bash
uvicorn app:app --host 0.0.0.0 --port $PORT
```

### 4.3 Set Environment Variables

Add any Python-specific environment variables if needed.

## Step 5: Configure Service URLs

After all services are deployed:

1. Get the public URLs for each service from Railway dashboard
2. Update environment variables:
   - In **Backend service**: Update `PYTHON_SERVICE_URL` if using Python service
   - In **Frontend service**: Update `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to point to backend

## Step 6: Custom Domain (Optional)

1. Go to your service settings
2. Click **"Settings"** → **"Networking"**
3. Click **"Generate Domain"** or **"Custom Domain"**
4. Follow the instructions to configure your domain

## Step 7: Database Persistence

For SQLite database persistence:

1. Go to your backend service
2. Click **"Settings"** → **"Volumes"**
3. Create a new volume and mount it to `/data` or your database directory
4. Update your database path to use the volume

**Or use Railway PostgreSQL:**

1. Click **"New"** → **"Database"** → **"Add PostgreSQL"**
2. Railway will automatically provide connection string
3. Update your code to use PostgreSQL instead of SQLite

## Step 8: Monitoring and Logs

1. Click on any service to view **logs** in real-time
2. Use **"Metrics"** tab to monitor resource usage
3. Set up **alerts** if needed

## Troubleshooting

### Build Fails

- Check build logs in Railway dashboard
- Ensure all dependencies are in `package.json`
- Verify Node.js version (Railway auto-detects, but you can specify in `package.json`)

### Service Won't Start

- Check start command is correct
- Verify PORT environment variable is being used
- Check logs for specific errors

### Database Issues

- Ensure database file path is writable
- Consider using Railway's PostgreSQL addon for production
- Check file permissions

### WebSocket Connection Fails

- Ensure `NEXT_PUBLIC_WS_URL` uses `wss://` (secure WebSocket) for HTTPS
- Check CORS settings in your Express server
- Verify WebSocket server is running on the backend service

### Environment Variables Not Working

- Restart the service after adding variables
- Check variable names match exactly (case-sensitive)
- Verify variables are set in the correct service

## Railway Configuration File (Optional)

You can create a `railway.json` in your project root for advanced configuration:

```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS",
    "buildCommand": "npm install && npm run build"
  },
  "deploy": {
    "startCommand": "npm start",
    "restartPolicyType": "ON_FAILURE",
    "restartPolicyMaxRetries": 10
  }
}
```

## Recommended Setup for Your App

Given your architecture, I recommend:

1. **Backend Service** (Express + Database): Main service with all API keys
2. **Frontend Service** (Next.js): Public-facing service
3. **Python Service** (Optional): Only if you need Manim functionality

**Alternative Single Service Approach:**

You could also deploy everything in one service:
- Build both Next.js and start Express server
- Use a process manager like `pm2` or `concurrently`
- Update start command to run both services

## Next Steps

1. Deploy backend service first and get its URL
2. Deploy frontend service with backend URL configured
3. Test the deployment
4. Set up custom domains if needed
5. Configure monitoring and alerts

## Support

- Railway Docs: https://docs.railway.app
- Railway Discord: https://discord.gg/railway
- Check your service logs for detailed error messages

