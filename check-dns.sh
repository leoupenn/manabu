#!/bin/bash

echo "🔍 Checking DNS for dialogueapp.tech"
echo "======================================"
echo ""

# Check A records
echo "📋 A Records (IPv4):"
dig +short dialogueapp.tech A 2>/dev/null || nslookup -type=A dialogueapp.tech 2>/dev/null | grep -A 1 "Name:" || echo "  ⚠️  Could not resolve A records"
echo ""

# Check CNAME records
echo "📋 CNAME Records:"
dig +short dialogueapp.tech CNAME 2>/dev/null || nslookup -type=CNAME dialogueapp.tech 2>/dev/null | grep -A 1 "Name:" || echo "  ⚠️  Could not resolve CNAME records"
echo ""

# Check what IP it resolves to
echo "🌐 Resolved IP Address:"
IP=$(dig +short dialogueapp.tech 2>/dev/null | head -1)
if [ -z "$IP" ]; then
  IP=$(nslookup dialogueapp.tech 2>/dev/null | grep -A 1 "Name:" | grep "Address:" | awk '{print $2}' | head -1)
fi

if [ -z "$IP" ]; then
  echo "  ❌ Could not resolve IP"
else
  echo "  ✅ IP: $IP"
  
  # Check if it's a Vercel IP
  if [[ "$IP" == "76.76.21.21" ]] || [[ "$IP" == "76.76.22.22" ]] || [[ "$IP" == "76.223.126.88" ]]; then
    echo "  ✅ This is a Vercel IP address - DNS is correct!"
  else
    echo "  ⚠️  This doesn't appear to be a Vercel IP"
    echo "  📝 Vercel IPs are typically: 76.76.21.21, 76.76.22.22, or 76.223.126.88"
  fi
fi
echo ""

# Check HTTP response
echo "🌐 HTTP Response Headers:"
echo "  Testing https://dialogueapp.tech..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "https://dialogueapp.tech" 2>/dev/null)
if [ "$HTTP_CODE" == "200" ] || [ "$HTTP_CODE" == "301" ] || [ "$HTTP_CODE" == "302" ]; then
  echo "  ✅ HTTP Status: $HTTP_CODE (Site is accessible)"
  
  # Check if it's returning JSON (backend) or HTML (frontend)
  CONTENT_TYPE=$(curl -s -I --max-time 5 "https://dialogueapp.tech" 2>/dev/null | grep -i "content-type" | head -1)
  if echo "$CONTENT_TYPE" | grep -qi "application/json"; then
    echo "  ⚠️  WARNING: Site is returning JSON (likely pointing to backend)"
    echo "  ❌ DNS is pointing to Render backend, not Vercel frontend"
  elif echo "$CONTENT_TYPE" | grep -qi "text/html"; then
    echo "  ✅ Site is returning HTML (likely pointing to Vercel frontend)"
  else
    echo "  📝 Content-Type: $CONTENT_TYPE"
  fi
else
  echo "  ⚠️  HTTP Status: $HTTP_CODE (or connection failed)"
fi
echo ""

echo "======================================"
echo "📝 Expected Configuration:"
echo "  - A Record pointing to: 76.76.21.21 (or other Vercel IP)"
echo "  - OR CNAME pointing to: cname.vercel-dns.com"
echo ""
echo "🔗 Check DNS propagation:"
echo "  https://dnschecker.org/#A/dialogueapp.tech"
echo "  https://www.whatsmydns.net/#A/dialogueapp.tech"

