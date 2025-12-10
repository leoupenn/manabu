'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import QRCodeGenerator from '@/components/QRCodeGenerator';

export default function UploadPage() {
  const [isUploading, setIsUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [uploadUrl, setUploadUrl] = useState<string>('');
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generateDiagram, setGenerateDiagram] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    // Generate upload page URL for QR code
    // Check if there's a sessionId from the explain page
    let uploadPageUrl: string;
    const sessionId = typeof window !== 'undefined' ? 
      new URLSearchParams(window.location.search).get('sessionId') || 
      sessionStorage.getItem('websocketSessionId') : null;
    
    if (typeof window !== 'undefined') {
      // Client-side: use current origin (works in production)
      // In development, this will be localhost:3000
      const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      
      // Check for explicit production URL in environment
      const publicUrl = process.env.NEXT_PUBLIC_URL;
      
      let baseUrl: string;
      if (publicUrl) {
        // Use explicit public URL if provided (for production)
        baseUrl = publicUrl.replace(/\/$/, '');
      } else if (isDev) {
        // Development: use current origin (localhost:3000)
        // NOTE: localhost won't work when scanning from phone - phone needs to be on same network
        // For phone testing in dev, use your computer's local IP (e.g., http://192.168.1.100:3000/upload)
        baseUrl = window.location.origin;
      } else {
        // Production: use current origin (will be the deployed domain)
        baseUrl = window.location.origin;
      }
      
      // Include sessionId in URL if available
      if (sessionId) {
        uploadPageUrl = `${baseUrl}/upload?sessionId=${sessionId}`;
        console.log('[Upload Page] QR Code URL with sessionId:', uploadPageUrl);
      } else {
        uploadPageUrl = `${baseUrl}/upload`;
        console.log('[Upload Page] QR Code URL (no sessionId):', uploadPageUrl);
      }
      
      console.log('[Upload Page] Current origin:', window.location.origin);
      console.log('[Upload Page] Is development:', isDev);
      console.log('[Upload Page] Session ID:', sessionId);
    } else {
      // Server-side: use environment variable or construct from NEXT_PUBLIC_URL
      const publicUrl = process.env.NEXT_PUBLIC_URL;
      if (publicUrl) {
        uploadPageUrl = `${publicUrl.replace(/\/$/, '')}/upload`;
      } else {
        // Fallback (shouldn't happen in production)
        uploadPageUrl = '/upload';
      }
    }
    
    setUploadUrl(uploadPageUrl);
  }, []);

  const handleFileSelect = async (file: File) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select an image file');
      return;
    }

    // Check file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10MB');
      return;
    }

    // Show preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    setError(null);
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('generateDiagram', generateDiagram ? 'true' : 'false');

      // Upload to Express backend server
      // Use API URL, not WebSocket URL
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
        // Fallback - should not happen in production
        console.error('[Upload] NEXT_PUBLIC_API_URL not set');
        backendUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';
      }
      
      // Get sessionId from URL or sessionStorage
      const sessionId = typeof window !== 'undefined' ? 
        new URLSearchParams(window.location.search).get('sessionId') || 
        sessionStorage.getItem('websocketSessionId') : null;
      
      let uploadUrl = `${backendUrl}/api/upload`;
      if (sessionId) {
        uploadUrl += `?sessionId=${sessionId}`;
        console.log('[Upload] Including sessionId in upload:', sessionId);
      }
      
      console.log('Uploading to:', uploadUrl);
      
      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Upload failed' }));
        const errorCode = errorData.code || 'UNKNOWN_ERROR';
        const errorMessage = errorData.error || `Upload failed with status ${response.status}`;
        
        // Handle specific error codes
        if (errorCode === 'WS_NOT_AVAILABLE' || response.status === 503) {
          setError('WebSocket server not available. Please ensure the server is running.');
        } else {
          // For other errors (including SESSION_NOT_FOUND), we'll still try to proceed
          // The server now returns success even if session not found, so this shouldn't happen
          // But if it does, we'll show the error
          setError(errorMessage);
        }
        setIsUploading(false);
        return;
      }

      const data = await response.json();
      console.log('Upload successful:', data);
      setUploaded(true);
      
      // Check if image was sent via WebSocket (has sessionId in response)
      // If sessionId is null, it means the WebSocket session wasn't found
      // In that case, we should store in sessionStorage for the explain page to pick up
      const wasSentViaWebSocket = data.sessionId !== null && data.sessionId !== undefined;
      const uploadSessionId = typeof window !== 'undefined' ? 
        new URLSearchParams(window.location.search).get('sessionId') || 
        sessionStorage.getItem('websocketSessionId') : null;
      
      if (wasSentViaWebSocket && uploadSessionId) {
        // This is a phone upload - image was successfully sent to the computer's session
        // Just show success message, don't redirect or store in sessionStorage
        console.log('[Upload] Phone upload detected, image sent to session:', uploadSessionId);
        console.log('[Upload] Message from server:', data.message);
        // The image has already been sent to the WebSocket session via the API
        // No need to redirect - the computer will receive the explanation
      } else {
        // This is either:
        // 1. A direct upload from the computer (no sessionId in URL)
        // 2. A phone upload but WebSocket session wasn't found (fallback)
        // In both cases, store in sessionStorage for explain page to pick up
        console.log('[Upload] Storing image in sessionStorage for explain page to pick up');
        sessionStorage.setItem('uploadedImage', JSON.stringify({
          url: data.fileUrl,
          filename: data.filename
        }));
        
        // Check if user is logged in before redirecting
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        if (!token) {
          // User not logged in - show message and redirect to login
          setTimeout(() => {
            alert('Please log in to view the explanation. You will be redirected to the login page.');
            router.push('/login?redirect=/explain');
          }, 2000);
        } else {
          // User is logged in - redirect to explanation page
          setTimeout(() => {
            router.push('/explain');
          }, 2000);
        }
      }
    } catch (error) {
      console.error('Upload error:', error);
      setError(error instanceof Error ? error.message : 'Failed to upload image');
      if (error instanceof TypeError && error.message.includes('fetch')) {
        setError('Failed to connect to backend server. Make sure the backend is running.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
    // Reset input so same file can be selected again
    event.target.value = '';
  };

  const handleCameraClick = () => {
    cameraInputRef.current?.click();
  };

  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  // Detect if on mobile device with responsive handling
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    // Check on mount
    checkMobile();
    
    // Listen for resize events
    window.addEventListener('resize', checkMobile);
    
    return () => {
      window.removeEventListener('resize', checkMobile);
    };
  }, []);

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full bg-white rounded-lg shadow-md p-8">
        <h1 className="text-3xl font-bold text-center mb-8 text-gray-900">Upload Problem Image</h1>
        
        {uploaded ? (
          <div className="text-center py-12">
            <div className="text-green-500 text-7xl mb-6">✓</div>
            <p className="text-gray-700 text-xl font-semibold mb-4">Image uploaded successfully!</p>
            {typeof window !== 'undefined' && (new URLSearchParams(window.location.search).get('sessionId') || sessionStorage.getItem('websocketSessionId')) ? (
              <div className="text-sm text-gray-600 mt-4 space-y-2 bg-blue-50 rounded-lg p-4 max-w-md mx-auto">
                <p className="font-semibold text-blue-900">Image sent to your computer!</p>
                <p className="text-xs text-gray-500">Make sure the explain page is open on your computer to see the explanation.</p>
                <p className="text-xs text-gray-400 mt-2 font-medium">If you don&apos;t see the explanation, check that:</p>
                <ul className="text-xs text-gray-400 list-disc list-inside mt-1 space-y-1 text-left">
                  <li>The explain page is open on your computer</li>
                  <li>You&apos;re logged in on your computer</li>
                  <li>The WebSocket connection is active</li>
                </ul>
              </div>
            ) : (
              <p className="text-sm text-gray-500 mt-2">Redirecting to explanation...</p>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Preview Section */}
            {preview && (
              <div className="relative w-full max-w-md mx-auto">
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
                      <div className="animate-spin rounded-full h-12 w-12 border-4 border-white border-t-transparent mx-auto mb-3"></div>
                      <p className="font-medium">Uploading...</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-center">
                {error}
              </div>
            )}

            {/* Desktop: Show QR Code and Upload Options Side by Side */}
            {!isMobile && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* QR Code Section */}
                <div>
                  <QRCodeGenerator uploadUrl={uploadUrl} />
                </div>

                {/* Upload Section */}
                <div className="flex flex-col gap-6">
                  <h3 className="text-xl font-semibold text-gray-800">Or Upload Directly</h3>
                  
                  <div className="space-y-4">
                    {/* Camera Button */}
                    <button
                      onClick={handleCameraClick}
                      disabled={isUploading}
                      className="w-full px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      Take Photo
                    </button>

                    {/* File Upload Button */}
                    <button
                      onClick={handleFileClick}
                      disabled={isUploading}
                      className="w-full px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                      Choose from Gallery
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 text-center">PNG, JPG, GIF up to 10MB</p>
                  
                  {/* Diagram Generation Checkbox */}
                  <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={generateDiagram}
                        onChange={(e) => setGenerateDiagram(e.target.checked)}
                        disabled={isUploading}
                        className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      />
                      <div>
                        <span className="text-sm font-semibold text-gray-900">Generate Diagram</span>
                        <p className="text-xs text-gray-600 mt-1">
                          Create a visual diagram for geometric or spatial problems
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Mobile: Show Upload Options First, QR Code Below */}
            {isMobile && (
              <div className="space-y-8">
                {/* Upload Section */}
                <div className="flex flex-col gap-6">
                  <h3 className="text-xl font-semibold text-center text-gray-800">Upload Your Problem</h3>
                  
                  <div className="space-y-4">
                    {/* Camera Button */}
                    <button
                      onClick={handleCameraClick}
                      disabled={isUploading}
                      className="w-full px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 text-lg"
                    >
                      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      Take Photo with Camera
                    </button>

                    {/* File Upload Button */}
                    <button
                      onClick={handleFileClick}
                      disabled={isUploading}
                      className="w-full px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 text-lg"
                    >
                      <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                      Choose from Gallery
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 text-center">PNG, JPG, GIF up to 10MB</p>
                  
                  {/* Diagram Generation Checkbox */}
                  <div className="mt-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={generateDiagram}
                        onChange={(e) => setGenerateDiagram(e.target.checked)}
                        disabled={isUploading}
                        className="w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      />
                      <div>
                        <span className="text-sm font-semibold text-gray-900">Generate Diagram</span>
                        <p className="text-xs text-gray-600 mt-1">
                          Create a visual diagram for geometric or spatial problems
                        </p>
                      </div>
                    </label>
                  </div>
                </div>

                {/* QR Code Section (for sharing with other devices) */}
                <div className="border-t border-gray-200 pt-8">
                  <QRCodeGenerator uploadUrl={uploadUrl} />
                </div>
              </div>
            )}

            {/* Hidden Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />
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

