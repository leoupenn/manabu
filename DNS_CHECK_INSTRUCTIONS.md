# How to Check Your DNS Configuration

## Quick Check (Run This Script)

I've created a script to check your DNS. Run this in your terminal:

```bash
./check-dns.sh
```

## Manual DNS Check

### Option 1: Using dig (macOS/Linux)
```bash
dig dialogueapp.tech A
dig dialogueapp.tech CNAME
```

### Option 2: Using nslookup (All platforms)
```bash
nslookup dialogueapp.tech
```

### Option 3: Online DNS Checkers
Visit these websites and enter `dialogueapp.tech`:
- https://dnschecker.org/#A/dialogueapp.tech
- https://www.whatsmydns.net/#A/dialogueapp.tech
- https://mxtoolbox.com/SuperTool.aspx?action=a%3adialogueapp.tech

## What to Look For

### ✅ Correct DNS (Pointing to Vercel)
- **A Record**: Should show `76.76.21.21` or similar Vercel IP
- **CNAME**: Should show `cname.vercel-dns.com` or similar
- **HTTP Response**: Should return HTML (Next.js app), not JSON

### ❌ Wrong DNS (Pointing to Render Backend)
- **A Record**: Shows Render IP addresses (different from Vercel IPs)
- **HTTP Response**: Returns JSON like `{"message": "AI Supertutor Backend Server"}`

## Vercel IP Addresses
Common Vercel IPs:
- `76.76.21.21`
- `76.76.22.22`
- `76.223.126.88`

## Render IP Addresses
Render IPs are different and will be various addresses (not the Vercel ones above).

## If DNS is Wrong

1. Go to your domain registrar (where you bought `dialogueapp.tech`)
2. Find DNS management settings
3. Remove any A/CNAME records pointing to Render
4. Add new records pointing to Vercel:
   - **A Record**: `@` → `76.76.21.21`
   - **OR CNAME**: `@` → `cname.vercel-dns.com`
5. Wait 5-60 minutes for DNS propagation
6. Re-run the check script

## Verify in Vercel Dashboard

1. Go to Vercel → Your Project → Settings → Domains
2. Check if `dialogueapp.tech` is listed
3. Status should be "Valid Configuration" (green checkmark)
4. If it shows errors, Vercel will tell you what DNS records are missing

