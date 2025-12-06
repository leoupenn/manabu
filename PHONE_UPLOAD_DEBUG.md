# Phone Upload Workflow Debug Guide

## Complete Workflow Steps

### Step 1: Computer - Explain Page Loads
- **Location**: `app/explain/page.tsx`
- **What happens**:
  1. WebSocket client connects
  2. Receives `session-id` event
  3. Requests `generate-upload-token`
  4. Receives `upload-token-generated` with token
  5. Displays QR code with URL: `/upload/[token]`
- **Key logs to check**:
  - `[Explain Page] WebSocket connected`
  - `[Explain Page] Received upload token`
  - `[Explain Page] QR Code URL:`

### Step 2: Phone - QR Code Scan
- **Location**: `app/upload/[token]/page.tsx`
- **What happens**:
  1. Phone navigates to `/upload/[token]`
  2. User takes/selects photo
  3. Image uploaded to `/api/upload/token/:token`
- **Key logs to check**:
  - `[Mobile Upload] Uploading to:`

### Step 3: Server - Token Validation
- **Location**: `server/index.ts` - `/api/upload/token/:token`
- **What happens**:
  1. Validates token (checks expiration, usage)
  2. Gets sessionId from token
  3. Finds WebSocket socket by sessionId
  4. Emits `image-upload` event to socket
- **Key logs to check**:
  - `[Upload Token API] Token validated, sessionId:`
  - `[Upload Token API] Found socket`
  - `[Upload Token API] ===== EMITTING IMAGE-UPLOAD EVENT =====`

### Step 4: WebSocket - Image Processing
- **Location**: `server/websocket.ts` - `socket.on('image-upload')`
- **What happens**:
  1. Receives `image-upload` event
  2. Analyzes image with AI
  3. Generates explanation text
  4. Generates audio (if enabled)
  5. Emits `explanation` event back to socket
- **Key logs to check**:
  - `[image-upload] Event received on socket:`
  - `[image-upload] Image analysis complete`
  - `[image-upload] ===== EXPLANATION EMITTED =====`

### Step 5: Computer - Explanation Reception
- **Location**: `app/explain/page.tsx` - `client.on('explanation')`
- **What happens**:
  1. Receives `explanation` event
  2. Processes explanation data
  3. Creates new page with explanation
  4. Displays explanation
  5. Saves to history (if logged in)
- **Key logs to check**:
  - `[Explain Page] ===== EXPLANATION RECEIVED =====`
  - `[Explain Page] Created new page:`
  - `[History] Session created:` or `[History] Saving page`

## Common Issues and Solutions

### Issue 1: Token Expired or Invalid
**Symptoms**: "Upload link has expired or been used"
**Check**:
- Token expiration time (should be 15 minutes)
- Token store in memory (lost on server restart)
- Token already consumed (single-use)

### Issue 2: Socket Not Found
**Symptoms**: "Computer session is no longer connected"
**Check**:
- WebSocket connection is active on computer
- Session ID matches between token and socket
- Socket is in connected state

### Issue 3: Explanation Not Received
**Symptoms**: Upload succeeds but no explanation appears
**Check**:
- `[image-upload] ===== EXPLANATION EMITTED =====` appears in server logs
- `[Explain Page] ===== EXPLANATION RECEIVED =====` appears in browser console
- WebSocket connection is still active
- Explanation handler is registered: `client.on('explanation')`

### Issue 4: Not Saved to History
**Symptoms**: Explanation appears but not in history
**Check**:
- User is logged in (check `[History] Checking user state`)
- `initialProblemRef.current` has image URL
- `[History] Session created:` or `[History] Saving page` appears
- API call to `/api/history` succeeds

## Debugging Checklist

When testing phone upload:

1. **Computer side**:
   - [ ] WebSocket connected
   - [ ] Token generated and displayed in QR code
   - [ ] QR code URL is correct (contains token)
   - [ ] Browser console shows no errors

2. **Phone side**:
   - [ ] QR code scans successfully
   - [ ] Navigates to `/upload/[token]` page
   - [ ] Image upload succeeds
   - [ ] Success message appears

3. **Server side**:
   - [ ] Token validation succeeds
   - [ ] Socket found and connected
   - [ ] `image-upload` event emitted
   - [ ] Image analysis completes
   - [ ] Explanation generated
   - [ ] `explanation` event emitted

4. **Computer side (after upload)**:
   - [ ] `explanation` event received
   - [ ] Explanation displayed on screen
   - [ ] History session created/saved
   - [ ] Image URL stored in `initialProblemRef`

## Key Files to Check

- `app/explain/page.tsx` - Explanation reception and display
- `app/upload/[token]/page.tsx` - Phone upload interface
- `server/index.ts` - Token upload endpoint
- `server/websocket.ts` - Image processing and explanation emission
- `server/token-manager.ts` - Token validation
- `lib/history.ts` - History saving logic

