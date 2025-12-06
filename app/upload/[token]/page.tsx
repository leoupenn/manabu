'use client';

import { useState, useRef, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';

export default function MobileUploadPage() {
  const params = useParams();
  const token = params?.token as string;
  
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Validate token is present
    if (!token) {
      setStatus('error');
      setErrorMessage('Invalid upload link. Please scan the QR code again.');
    }
  }, [token]);

  const handleCameraClick = () => {
    cameraInputRef.current?.click();
  };

  const handleFileInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setStatus('error');
      setErrorMessage('Please select an image file');
      return;
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      setStatus('error');
      setErrorMessage('File size must be less than 10MB');
      return;
    }

    // Show preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    // Reset error state
    setStatus('idle');
    setErrorMessage(null);
    setIsUploading(true);
    setStatus('uploading');

    try {
      const formData = new FormData();
      formData.append('image', file);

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
      
      console.log('[Mobile Upload] Uploading to:', uploadUrl);
      
      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Upload failed' }));
        
        // Handle specific error codes
        if (errorData.code === 'INVALID_TOKEN') {
          throw new Error('This upload link has expired or been used. Please scan the QR code again on your computer.');
        } else if (errorData.code === 'SESSION_DISCONNECTED') {
          throw new Error('Your computer session is no longer connected. Please refresh your computer and scan the QR code again.');
        }
        
        throw new Error(errorData.error || `Upload failed with status ${response.status}`);
      }

      const data = await response.json();
      console.log('[Mobile Upload] Upload successful:', data);
      
      setStatus('success');
      setErrorMessage(null);
      
      // Reset file input after successful upload
      if (cameraInputRef.current) {
        cameraInputRef.current.value = '';
      }
      
    } catch (error) {
      console.error('[Mobile Upload] Upload error:', error);
      setStatus('error');
      
      if (error instanceof TypeError && error.message.includes('fetch')) {
        setErrorMessage('Failed to connect to server. Please check your internet connection.');
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Failed to upload image. Please try again.');
      }
    } finally {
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

