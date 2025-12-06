# QR Code Image Upload Workflow

## How It Works

### The Flow

1. **Desktop/Laptop View** (Primary Device)
   - User visits `/upload` page on their computer
   - QR code is displayed on the screen
   - QR code contains a URL pointing to the upload page

2. **Phone Scan** (Secondary Device)
   - User opens their phone's camera app
   - Scans the QR code displayed on the computer screen
   - Phone's browser opens the URL from the QR code
   - Phone navigates to the upload page

3. **Upload from Phone**
   - Phone shows the upload interface
   - User can:
     - **Take Photo**: Opens phone camera to capture problem image
     - **Choose from Gallery**: Selects existing photo from phone
   - Image is uploaded to backend
   - Phone redirects to `/explain` page with the uploaded image

### Technical Implementation

#### QR Code Generation (`components/QRCodeGenerator.tsx`)
- Uses `qrcode.react` library to generate SVG QR code
- QR code value is the full URL to the upload page
- URL format: `https://yourdomain.com/upload` (or `http://localhost:3000/upload` in dev)

#### URL Generation (`app/upload/page.tsx`)
The upload page generates the QR code URL in `useEffect`:

```typescript
// In production: uses window.location.origin (e.g., https://dialogueapp.tech)
// In development: uses localhost:3000
uploadPageUrl = `${window.location.origin}/upload`
```

#### Mobile Upload Interface
When phone opens the upload page:
- Shows large "Take Photo with Camera" button
- Shows "Choose from Gallery" button
- Both buttons trigger file input with appropriate attributes:
  - Camera: `capture="environment"` (uses rear camera)
  - Gallery: Standard file picker

#### Upload Process
1. User selects/takes photo
2. Image preview is shown
3. File is uploaded to backend at `/api/upload`
4. Backend saves file to `uploads/` directory
5. Response includes file URL
6. File URL stored in `sessionStorage`
7. Redirect to `/explain` page
8. Explain page loads image from `sessionStorage`

## Current Issue

**Problem**: QR code "just opens the same window" on phone

**Cause**: If you're already viewing the upload page on your phone and scan the QR code, it will reload the same page because the QR code points to the same URL you're already on.

**Solution**: 
- The QR code is meant to be scanned from a **different device** (e.g., scan from phone while viewing on desktop)
- OR: The QR code should be displayed on a desktop/laptop, and you scan it with your phone

## Debugging

To see what URL is in the QR code:
1. Open browser console on the upload page
2. Check the `uploadUrl` state value
3. The QR code should contain that exact URL

## Production Considerations

For production, the QR code URL should be:
- `https://dialogueapp.tech/upload` (your custom domain)
- NOT `localhost:3000/upload` (won't work on phone)

The code automatically uses `window.location.origin` which should work correctly in production.

