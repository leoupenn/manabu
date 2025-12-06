'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import QRCodeGenerator from '@/components/QRCodeGenerator';

export default function UploadPage() {
  const [isUploading, setIsUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [uploadUrl, setUploadUrl] = useState<string>('');
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    // Generate upload page URL for QR code
    // The QR code should point to the upload page itself, not the API endpoint
    // This allows phones to access the upload interface
    let uploadPageUrl: string;
    
    if (typeof window !== 'undefined') {
      // Client-side: use current origin (works in production)
      // In development, this will be localhost:3000
      const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      
      // Check for explicit production URL in environment
      const publicUrl = process.env.NEXT_PUBLIC_URL;
      
      if (publicUrl) {
        // Use explicit public URL if provided (for production)
        uploadPageUrl = `${publicUrl.replace(/\/$/, '')}/upload`;
      } else if (isDev) {
        // Development: use current origin (localhost:3000)
        uploadPageUrl = `${window.location.origin}/upload`;
      } else {
        // Production: use current origin (will be the deployed domain)
        uploadPageUrl = `${window.location.origin}/upload`;
      }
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
      
      const uploadUrl = `${backendUrl}/api/upload`;
      
      console.log('Uploading to:', uploadUrl);
      
      const response = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Upload failed' }));
        throw new Error(errorData.error || `Upload failed with status ${response.status}`);
      }

      const data = await response.json();
      console.log('Upload successful:', data);
      setUploaded(true);
      
      // Store uploaded image info in sessionStorage for the explanation page
      sessionStorage.setItem('uploadedImage', JSON.stringify({
        url: data.fileUrl,
        filename: data.filename
      }));
      
      // Redirect to explanation page after a moment
      setTimeout(() => {
        router.push('/explain');
      }, 2000);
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

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full bg-white rounded-lg shadow-lg p-8">
        <h1 className="text-2xl font-bold text-center mb-6">Upload Problem Image</h1>
        
        {uploaded ? (
          <div className="text-center">
            <div className="text-green-500 text-4xl mb-4">✓</div>
            <p className="text-gray-600">Image uploaded successfully!</p>
            <p className="text-sm text-gray-500 mt-2">Redirecting...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* QR Code Section */}
            <div>
              <QRCodeGenerator uploadUrl={uploadUrl} />
            </div>

            {/* Upload Section */}
            <div className="flex flex-col gap-4">
              <h3 className="text-lg font-semibold">Or Upload Directly</h3>
              
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-gray-300 rounded-lg p-12 text-center hover:border-blue-500 transition-colors cursor-pointer"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                
                {isUploading ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                    <p className="text-gray-600">Uploading...</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <svg
                      className="w-12 h-12 text-gray-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                      />
                    </svg>
                    <p className="text-gray-600">Click to upload or drag and drop</p>
                    <p className="text-sm text-gray-400">PNG, JPG, GIF up to 10MB</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

