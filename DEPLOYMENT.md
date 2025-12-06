# Deployment Guide: Connecting to Custom Domain

This guide covers deploying your AI Supertutor application and connecting it to a custom domain.

## Architecture Overview

Your application consists of:
1. **Next.js Frontend** (port 3000) - Main UI
2. **Node.js/Express Backend** (port 3001) - API server + WebSocket server
3. **Python Backend** (port 5001) - Optional Manim service

## Deployment Options

### Option 1: Vercel (Frontend) + Railway/Render (Backend) - Recommended

#### Frontend on Vercel

1. **Push code to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin <your-github-repo-url>
   git push -u origin main
   ```

2. **Deploy to Vercel**
   - Go to [vercel.com](https://vercel.com)
   - Import your GitHub repository
   - Vercel will auto-detect Next.js
   - Add environment variables:
     ```
     NEXT_PUBLIC_API_URL=https://your-backend-domain.com
     NEXT_PUBLIC_WS_URL=wss://your-backend-domain.com
     ```

3. **Add Custom Domain**
   - In Vercel dashboard → Your Project → Settings → Domains
   - Add your custom domain (e.g., `tutor.yourdomain.com`)
   - Follow DNS instructions (add CNAME record)

#### Backend on Railway or Render

**Railway:**
1. Go to [railway.app](https://railway.app)
2. Create new project → Deploy from GitHub
3. Select your repository
4. Set root directory to project root
5. Add start command: `npm run server`
6. Add environment variables:
   ```
   PORT=3001
   JWT_SECRET=your-secret-key
   OPENAI_API_KEY=your-key
   ANTHROPIC_API_KEY=your-key
   ELEVENLABS_API_KEY=your-key
   NEXT_PUBLIC_ORIGIN=https://your-frontend-domain.com
   ```
7. Railway provides a domain automatically (e.g., `your-app.railway.app`)
8. Add custom domain in Railway settings

**Render:**
1. Go to [render.com](https://render.com)
2. New → Web Service
3. Connect GitHub repository
4. Settings:
   - Build Command: `npm install`
   - Start Command: `npm run server`
   - Environment: Node
5. Add environment variables (same as Railway)
6. Add custom domain in Render settings

### Option 2: Full Stack on a VPS (DigitalOcean, AWS EC2, etc.)

#### Prerequisites
- VPS with Ubuntu 20.04+
- Domain name pointing to VPS IP
- SSH access

#### Steps

1. **Install Node.js and PM2**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   sudo npm install -g pm2
   ```

2. **Install Nginx**
   ```bash
   sudo apt update
   sudo apt install nginx
   ```

3. **Clone and Setup Project**
   ```bash
   git clone <your-repo-url>
   cd manabu
   npm install
   npm run build
   ```

4. **Setup Environment Variables**
   ```bash
   sudo nano /etc/environment
   # Add your environment variables
   ```

5. **Start Services with PM2**
   ```bash
   # Start backend
   pm2 start npm --name "backend" -- run server
   
   # Start frontend
   pm2 start npm --name "frontend" -- start
   
   # Save PM2 configuration
   pm2 save
   pm2 startup
   ```

6. **Configure Nginx**

   Create `/etc/nginx/sites-available/manabu`:
   ```nginx
   # Frontend (Next.js)
   server {
       listen 80;
       server_name yourdomain.com www.yourdomain.com;
       
       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   
   # Backend (API + WebSocket)
   server {
       listen 80;
       server_name api.yourdomain.com;
       
       location / {
           proxy_pass http://localhost:3001;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

   Enable site:
   ```bash
   sudo ln -s /etc/nginx/sites-available/manabu /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```

7. **Setup SSL with Let's Encrypt**
   ```bash
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com -d api.yourdomain.com
   ```

## DNS Configuration

### For Subdomain Setup (Recommended)
- `yourdomain.com` → Frontend (CNAME to Vercel or A record to VPS IP)
- `api.yourdomain.com` → Backend (CNAME to Railway/Render or A record to VPS IP)

### DNS Records Example

**If using Vercel + Railway:**
```
Type    Name    Value
CNAME   @       cname.vercel-dns.com
CNAME   api     your-app.railway.app
```

**If using VPS:**
```
Type    Name    Value
A       @       YOUR_VPS_IP
A       api     YOUR_VPS_IP
```

## Environment Variables Update

After deployment, update your `.env` file or hosting environment:

```env
# Frontend (Vercel)
NEXT_PUBLIC_API_URL=https://api.yourdomain.com
NEXT_PUBLIC_WS_URL=wss://api.yourdomain.com

# Backend (Railway/Render/VPS)
PORT=3001
JWT_SECRET=your-secret-key-change-in-production
OPENAI_API_KEY=your-openai-key
ANTHROPIC_API_KEY=your-anthropic-key
ELEVENLABS_API_KEY=your-elevenlabs-key
NEXT_PUBLIC_ORIGIN=https://yourdomain.com
CORS_ORIGIN=https://yourdomain.com
```

## WebSocket Considerations

Since you use Socket.IO, ensure:

1. **Nginx WebSocket Support** (if using VPS):
   ```nginx
   location /socket.io/ {
       proxy_pass http://localhost:3001;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
   }
   ```

2. **CORS Configuration** in `server/index.ts`:
   ```typescript
   app.use(cors({
     origin: process.env.CORS_ORIGIN || 'https://yourdomain.com',
     credentials: true
   }));
   ```

3. **Socket.IO Transport** - Ensure client uses WebSocket:
   ```typescript
   // In your WebSocket client
   const socket = io('https://api.yourdomain.com', {
     transports: ['websocket', 'polling']
   });
   ```

## Testing Your Deployment

1. **Test Frontend**: Visit `https://yourdomain.com`
2. **Test API**: `curl https://api.yourdomain.com/api/health`
3. **Test WebSocket**: Check browser console for WebSocket connection
4. **Test Authentication**: Try logging in

## Troubleshooting

### WebSocket Connection Issues
- Check firewall allows WebSocket connections
- Verify CORS settings allow your domain
- Check browser console for connection errors

### CORS Errors
- Ensure `NEXT_PUBLIC_ORIGIN` matches your frontend domain
- Update CORS origin in backend to match frontend domain

### Database Issues
- SQLite file needs write permissions on server
- Consider migrating to PostgreSQL for production (Railway/Render support this)

## Production Checklist

- [ ] Update all environment variables
- [ ] Use strong JWT_SECRET
- [ ] Enable HTTPS/SSL for all domains
- [ ] Configure CORS properly
- [ ] Test WebSocket connections
- [ ] Set up database backups (if using SQLite, consider PostgreSQL)
- [ ] Configure error logging/monitoring
- [ ] Set up domain email (optional)
- [ ] Test on mobile devices
- [ ] Performance testing

## Recommended: Database Migration

For production, consider migrating from SQLite to PostgreSQL:

1. **Railway/Render**: Add PostgreSQL service
2. **Update database connection** in `server/database.ts`
3. **Run migrations** to create tables

This provides better scalability and reliability than SQLite.

