'use client';

import { useState, useRef, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';

export default function MobileUploadPage() {
  console.log('[Mobile Upload Page] Component rendered');
  const params = useParams();
  const token = params?.token as string;
  console.log('[Mobile Upload Page] Params:', params);
  console.log('[Mobile Upload Page] Token:', token ? `${token.substring(0, 8)}...` : 'MISSING');
  
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    console.log('[Mobile Upload Page] useEffect triggered, token:', token);
    // Validate token is present
    if (!token) {
      console.error('[Mobile Upload Page] No token found in params');
      setStatus('error');
      setErrorMessage('Invalid upload link. Please scan the QR code again.');
    } else {
      console.log('[Mobile Upload Page] Token validated');
    }
  }, [token]);
  
  useEffect(() => {
    console.log('[Mobile Upload Page] Component mounted/updated');
    console.log('[Mobile Upload Page] Current status:', status);
    console.log('[Mobile Upload Page] Current token:', token ? `${token.substring(0, 8)}...` : 'MISSING');
  });

  const handleCameraClick = () => {
    cameraInputRef.current?.click();
  };

  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    console.log('[Mobile Upload] ===== FILE INPUT CHANGED =====');
    console.log('[Mobile Upload] Event:', event);
    console.log('[Mobile Upload] Token from params:', token);
    console.log('[Mobile Upload] Files:', event.target.files);
    
    const file = event.target.files?.[0];
    if (!file) {
      console.log('[Mobile Upload] No file selected');
      return;
    }

    console.log('[Mobile Upload] File selected:', {
      name: file.name,
      type: file.type,
      size: file.size,
      lastModified: file.lastModified
    });

    // Validate file type
    if (!file.type.startsWith('image/')) {
      console.error('[Mobile Upload] Invalid file type:', file.type);
      setStatus('error');
      setErrorMessage('Please select an image file');
      return;
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      console.error('[Mobile Upload] File too large:', file.size);
      setStatus('error');
      setErrorMessage('File size must be less than 10MB');
      return;
    }

    // Show preview
    const reader = new FileReader();
    reader.onloadend = () => {
      console.log('[Mobile Upload] Preview generated');
      setPreview(reader.result as string);
    };
    reader.onerror = (error) => {
      console.error('[Mobile Upload] FileReader error:', error);
    };
    reader.readAsDataURL(file);

    // Reset error state
    setStatus('idle');
    setErrorMessage(null);
    setIsUploading(true);
    setStatus('uploading');

    try {
      console.log('[Mobile Upload] Creating FormData...');
      const formData = new FormData();
      formData.append('image', file);
      console.log('[Mobile Upload] FormData created, has image:', formData.has('image'));

      // Get API URL
      const apiUrl = 
        process.env.NEXT_PUBLIC_API_URL || 
        (typeof window !== 'undefined' && (window as any).__NEXT_DATA__?.env?.NEXT_PUBLIC_API_URL) ||
        (typeof window !== 'undefined' && (window as any).__ENV__?.NEXT_PUBLIC_API_URL);
      
      let backendUrl: string;
      if (apiUrl && apiUrl.trim()) {
        backendUrl = apiUrl.trim().replace(/\/$/, '');
      } else if (typeof window !== 'undefined' && window.location.origin.includes('localhost')) {
        backendUrl = 'http://localhost:3001';
      } else {
        backendUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';
      }

      // Upload to backend with token (no auth required)
      const uploadUrl = `${backendUrl}/api/upload/token/${token}`;
      
      console.log('[Mobile Upload] ===== STARTING UPLOAD =====');
      console.log('[Mobile Upload] Upload URL:', uploadUrl);
      console.log('[Mobile Upload] Backend URL:', backendUrl);
      console.log('[Mobile Upload] Token:', token ? `${token.substring(0, 8)}...` : 'MISSING');
      console.log('[Mobile Upload] Current origin:', typeof window !== 'undefined' ? window.location.origin : 'N/A');
      console.log('[Mobile Upload] Making fetch request...');
      
      const fetchStartTime = Date.now();
      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });
      const fetchEndTime = Date.now();
      
      console.log('[Mobile Upload] ===== FETCH RESPONSE RECEIVED =====');
      console.log('[Mobile Upload] Response status:', response.status);
      console.log('[Mobile Upload] Response statusText:', response.statusText);
      console.log('[Mobile Upload] Response headers:', Object.fromEntries(response.headers.entries()));
      console.log('[Mobile Upload] Fetch took:', fetchEndTime - fetchStartTime, 'ms');

      if (!response.ok) {
        console.error('[Mobile Upload] ===== UPLOAD FAILED =====');
        console.error('[Mobile Upload] Status:', response.status);
        console.error('[Mobile Upload] Status text:', response.statusText);
        
        let errorData: any = { error: 'Upload failed' };
        try {
          const errorText = await response.text();
          console.error('[Mobile Upload] Error response text:', errorText);
          try {
            errorData = JSON.parse(errorText);
            console.error('[Mobile Upload] Error data:', errorData);
          } catch (e) {
            console.error('[Mobile Upload] Failed to parse error JSON:', e);
            errorData = { error: errorText || response.statusText };
          }
        } catch (e) {
          console.error('[Mobile Upload] Failed to read error response:', e);
        }
        
        // Handle specific error codes
        if (errorData.code === 'INVALID_TOKEN') {
          throw new Error('This upload link has expired or been used. Please scan the QR code again on your computer.');
        } else if (errorData.code === 'SESSION_DISCONNECTED') {
          throw new Error('Your computer session is no longer connected. Please refresh your computer and scan the QR code again.');
        }
        
        throw new Error(errorData.error || `Upload failed with status ${response.status}`);
      }

      console.log('[Mobile Upload] Response OK, parsing JSON...');
      const data = await response.json();
      console.log('[Mobile Upload] ===== UPLOAD SUCCESSFUL =====');
      console.log('[Mobile Upload] Response data:', data);
      
      setStatus('success');
      setErrorMessage(null);
      
      // Reset file input after successful upload
      if (cameraInputRef.current) {
        cameraInputRef.current.value = '';
      }
      
    } catch (error) {
      console.error('[Mobile Upload] ===== UPLOAD EXCEPTION =====');
      console.error('[Mobile Upload] Error type:', error instanceof Error ? error.constructor.name : typeof error);
      console.error('[Mobile Upload] Error message:', error instanceof Error ? error.message : String(error));
      console.error('[Mobile Upload] Error stack:', error instanceof Error ? error.stack : 'N/A');
      console.error('[Mobile Upload] Full error object:', error);
      
      setStatus('error');
      
      if (error instanceof TypeError && error.message.includes('fetch')) {
        console.error('[Mobile Upload] Network/fetch error detected');
        setErrorMessage('Failed to connect to server. Please check your internet connection.');
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Failed to upload image. Please try again.');
      }
    } finally {
      console.log('[Mobile Upload] Upload process finished, setting isUploading to false');
      setIsUploading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6">
        <h1 className="text-2xl font-bold text-center mb-6">Upload Problem Image</h1>
        
        {status === 'success' ? (
          <div className="text-center py-8">
            <div className="text-green-500 text-6xl mb-4">✓</div>
            <p className="text-gray-600 text-lg font-semibold mb-2">Image uploaded successfully!</p>
            <p className="text-sm text-gray-500">
              Your problem has been sent to your computer. Check your computer screen for the explanation.
            </p>
          </div>
        ) : status === 'error' ? (
          <div className="text-center py-8">
            <div className="text-red-500 text-6xl mb-4">✕</div>
            <p className="text-gray-700 text-lg font-semibold mb-2">Upload Failed</p>
            <p className="text-sm text-red-600 mb-4">{errorMessage || 'An error occurred'}</p>
            <button
              onClick={() => {
                setStatus('idle');
                setErrorMessage(null);
                setPreview(null);
              }}
              className="bg-blue-500 hover:bg-blue-600 text-white font-semibold py-2 px-6 rounded-lg transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Preview Section */}
            {preview && (
              <div className="relative w-full">
                <Image 
                  src={preview} 
                  alt="Preview" 
                  width={800}
                  height={600}
                  className="w-full h-auto rounded-lg border-2 border-gray-200"
                  unoptimized
                />
                {isUploading && (
                  <div className="absolute inset-0 bg-black bg-opacity-50 rounded-lg flex items-center justify-center">
                    <div className="text-center text-white">
                      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-2"></div>
                      <p>Uploading and analyzing...</p>
                      <p className="text-sm mt-1">This may take a moment</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Camera Button */}
            <button
              onClick={handleCameraClick}
              disabled={isUploading || !token}
              className="w-full bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white font-semibold py-4 px-6 rounded-lg transition-colors flex items-center justify-center gap-3 text-lg"
            >
              <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              {preview ? 'Take Another Photo' : 'Take Photo with Camera'}
            </button>

            {token && (
              <p className="text-xs text-gray-500 text-center">
                This upload is linked to your computer session. The explanation will appear on your computer screen.
              </p>
            )}

            {/* Hidden Camera Input */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileInputChange}
              className="hidden"
            />
          </div>
        )}
      </div>
    </main>
  );
}

