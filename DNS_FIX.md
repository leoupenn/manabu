# DNS Configuration Fix for dialogueapp.tech

## Problem
Your custom domain `dialogueapp.tech` is pointing to the backend (Render) instead of the frontend (Vercel), causing "Cannot GET /login" errors.

## Solution: Point DNS to Vercel

### Step 1: Get Vercel DNS Instructions

1. Go to **Vercel Dashboard** → Your Project → **Settings** → **Domains**
2. Click **Add** or find `dialogueapp.tech` in the list
3. Add the domain: `dialogueapp.tech`
4. Vercel will show you the DNS records you need to add

### Step 2: Configure DNS at Your Domain Provider

Go to wherever you manage DNS for `dialogueapp.tech` (e.g., Namecheap, GoDaddy, Cloudflare, etc.)

#### Option A: CNAME Record (Recommended)
- **Type**: CNAME
- **Name**: `@` (or leave blank, or `dialogueapp.tech`)
- **Value**: `cname.vercel-dns.com` (or the value Vercel provides)
- **TTL**: 3600 (or default)

#### Option B: A Records (If CNAME doesn't work)
Vercel will provide IP addresses. Add A records:
- **Type**: A
- **Name**: `@`
- **Value**: (IP address from Vercel, usually `76.76.21.21` or similar)
- **TTL**: 3600

### Step 3: Verify in Vercel

1. Go back to Vercel → Settings → Domains
2. Wait a few minutes for DNS to propagate
3. Status should change from "Pending" to "Valid Configuration" (green checkmark)

### Step 4: Test

1. Wait 5-60 minutes for DNS propagation
2. Visit `https://dialogueapp.tech/test` - should show "Next.js is Working!"
3. Visit `https://dialogueapp.tech/login` - should show login page

## Current Setup

- ✅ **Frontend (Next.js)**: Deployed on Vercel - WORKING
- ✅ **Backend (Express)**: Deployed on Render at `manabu-c1zi.onrender.com` - WORKING
- ❌ **Custom Domain**: `dialogueapp.tech` - Currently pointing to BACKEND (WRONG)

## Quick Check

Run this command to see where your domain points:
```bash
nslookup dialogueapp.tech
```

If it shows Render IPs, DNS is wrong.
If it shows Vercel IPs (like 76.76.21.21), DNS is correct but may need time to propagate.

## Common Issues

1. **DNS Cache**: Clear browser cache or use incognito mode
2. **Propagation Delay**: Can take up to 48 hours (usually 5-60 minutes)
3. **Wrong Record Type**: Make sure you're using CNAME or A records, not other types
4. **Multiple Records**: Remove any old A/CNAME records pointing to Render

## After Fixing DNS

Once DNS is correct:
- `dialogueapp.tech` → Will show Next.js app (frontend)
- `manabu-c1zi.onrender.com` → Will show backend JSON (this is correct)

