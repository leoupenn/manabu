# Phone Upload Workflow Review & Fixes

## Complete Workflow

### Step 1: Computer - Explain Page Initialization
**File**: `app/explain/page.tsx`

1. WebSocket client connects
2. Receives `session-id` event from server
3. Requests `generate-upload-token`
4. Receives `upload-token-generated` with token
5. Displays QR code with URL: `/upload/[token]`

**Key Logs**:
- `[Explain Page] WebSocket connected`
- `[Explain Page] Received session ID:`
- `[Explain Page] Received upload token:`
- `[Explain Page] QR Code URL:`
- `[Explain Page] Explanation handler registered successfully`

### Step 2: Phone - QR Code Scan & Upload
**File**: `app/upload/[token]/page.tsx`

1. Phone navigates to `/upload/[token]`
2. User takes/selects photo
3. Image uploaded to `/api/upload/token/:token`

**Key Logs**:
- `[Mobile Upload] Uploading to:`

### Step 3: Server - Token Validation & Image Upload
**File**: `server/index.ts` - `/api/upload/token/:token`

1. Validates token (checks expiration, usage) - **NOT consumed yet**
2. Gets sessionId from token
3. Finds WebSocket socket by sessionId
4. Emits `image-upload` event to socket
5. **Only consumes token after successful upload**

**Key Logs**:
- `[Upload Token API] Token validated, sessionId:`
- `[Upload Token API] Found socket`
- `[Upload Token API] ===== EMITTING IMAGE-UPLOAD EVENT =====`
- `[Upload Token API] Image-upload event emitted successfully`
- `[Upload Token API] Token consumed after successful upload`

### Step 4: WebSocket - Image Processing
**File**: `server/websocket.ts` - `socket.on('image-upload')`

1. Receives `image-upload` event
2. Analyzes image with AI
3. Generates explanation text
4. Generates audio (if enabled)
5. Emits `explanation` event back to socket

**Key Logs**:
- `[image-upload] Event received on socket:`
- `[image-upload] Image analysis complete`
- `[image-upload] ===== EMITTING EXPLANATION =====`
- `[image-upload] Explanation event emitted to socket:`
- `[image-upload] ===== EXPLANATION EMITTED SUCCESSFULLY =====`

### Step 5: Computer - Explanation Reception
**File**: `app/explain/page.tsx` - `client.on('explanation')`

1. Receives `explanation` event
2. Processes explanation data
3. Stores image URL in `initialProblemRef` (for history)
4. Creates new page with explanation
5. Displays explanation
6. Saves to history (if logged in)

**Key Logs**:
- `[Explain Page] ===== EXPLANATION EVENT RECEIVED =====`
- `[Explain Page] Processing explanation...`
- `[History] Storing image URL from server:`
- `[Explain Page] Created new page:`
- `[History] Session created:` or `[History] Saving page`

## Issues Found & Fixed

### Issue 1: Token Expiration Too Short
**Problem**: Tokens expired after 5 minutes
**Fix**: Increased to 15 minutes in `server/token-manager.ts`

### Issue 2: Token Consumed Too Early
**Problem**: Token was consumed before upload completed, preventing retries
**Fix**: Token is now only consumed after successful upload and socket emission

### Issue 3: Duplicate Explanation Handler
**Problem**: Explanation handler was registered before `processExplanation` was defined
**Fix**: Removed duplicate handler, kept only one after function definition

### Issue 4: Missing Socket Connection Check
**Problem**: Explanation could be emitted to disconnected socket
**Fix**: Added check to verify socket is connected before emitting

### Issue 5: Missing Image URL in Explanation Payload
**Problem**: Image URL wasn't included in explanation payload for history
**Fix**: Added `imageUrl` field to explanation payload

## Debugging Checklist

When testing phone upload, check these logs in order:

### Computer Browser Console:
1. ✅ `[Explain Page] WebSocket connected`
2. ✅ `[Explain Page] Received session ID:`
3. ✅ `[Explain Page] Received upload token:`
4. ✅ `[Explain Page] QR Code URL:` (should contain `/upload/[token]`)
5. ✅ `[Explain Page] Explanation handler registered successfully`
6. ✅ `[Explain Page] ===== EXPLANATION EVENT RECEIVED =====` (after upload)
7. ✅ `[History] Storing image URL from server:`
8. ✅ `[History] Session created:` or `[History] Saving page`

### Server Console:
1. ✅ `[Upload Token API] Token-based upload request received`
2. ✅ `[Upload Token API] Token validated, sessionId:`
3. ✅ `[Upload Token API] Found socket`
4. ✅ `[Upload Token API] ===== EMITTING IMAGE-UPLOAD EVENT =====`
5. ✅ `[image-upload] Event received on socket:`
6. ✅ `[image-upload] Image analysis complete`
7. ✅ `[image-upload] ===== EMITTING EXPLANATION =====`
8. ✅ `[image-upload] ===== EXPLANATION EMITTED SUCCESSFULLY =====`

## Common Problems & Solutions

### Problem: "Upload link has expired or been used"
**Causes**:
- Token expired (15 minutes)
- Token already used (single-use)
- Server restarted (in-memory token store cleared)

**Solution**: Scan QR code again to get a new token

### Problem: "Computer session is no longer connected"
**Causes**:
- WebSocket disconnected
- Explain page closed/refreshed
- Network issue

**Solution**: Refresh explain page on computer, then scan QR code again

### Problem: Upload succeeds but no explanation appears
**Check**:
1. Server logs show `[image-upload] ===== EXPLANATION EMITTED SUCCESSFULLY =====`
2. Browser console shows `[Explain Page] ===== EXPLANATION EVENT RECEIVED =====`
3. WebSocket connection is still active
4. Explanation handler is registered

**If server emits but browser doesn't receive**:
- Check WebSocket connection status
- Check if socket ID matches
- Check browser console for errors

### Problem: Explanation appears but not saved to history
**Check**:
1. User is logged in (`[History] Checking user state`)
2. `initialProblemRef.current` has image URL (`[History] Storing image URL from server`)
3. `[History] Session created:` or `[History] Saving page` appears
4. API call to `/api/history` succeeds (check Network tab)

**If not saving**:
- Check authentication token is valid
- Check `initialProblemRef.current` has value
- Check API response in Network tab

## Testing Steps

1. **Open explain page on computer**
   - Check browser console for WebSocket connection
   - Verify QR code is displayed
   - Note the token in QR code URL

2. **Scan QR code with phone**
   - Verify phone navigates to `/upload/[token]`
   - Take/select photo
   - Upload image

3. **Check server logs**
   - Verify token validation
   - Verify socket found
   - Verify image-upload event emitted
   - Verify explanation generated and emitted

4. **Check computer browser**
   - Verify explanation event received
   - Verify explanation displayed
   - Verify history saved (check history page)

## Next Steps for Production

1. **Persistent Token Storage**: Consider using Redis for token storage instead of in-memory Map (for multi-server deployments)

2. **Better Error Handling**: Add retry mechanism for failed uploads

3. **Connection Monitoring**: Add heartbeat/ping to detect disconnected sockets earlier

4. **Token Refresh**: Automatically regenerate tokens before expiration

