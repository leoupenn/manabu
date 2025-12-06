'use client';

import { useState, useRef, useEffect } from 'react';
import QRCodeGenerator from './QRCodeGenerator';

interface ImageUploadProps {
  onImageUpload: (file: File) => void;
  uploadEndpoint?: string;
}

export default function ImageUpload({ onImageUpload, uploadEndpoint = '/api/upload' }: ImageUploadProps) {
  const [uploadUrl, setUploadUrl] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Generate upload URL for QR code - point to backend server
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
      console.error('[ImageUpload] NEXT_PUBLIC_API_URL not set');
      backendUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';
    }
    
    const fullUrl = `${backendUrl}${uploadEndpoint}`;
    setUploadUrl(fullUrl);
  }, [uploadEndpoint]);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }

    setIsUploading(true);
    try {
      onImageUpload(file);
    } catch (error) {
      console.error('Upload error:', error);
      alert('Failed to upload image');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      onImageUpload(file);
    }
  };

  return (
    <div className="w-full">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* QR Code Section */}
        <div>
          <QRCodeGenerator uploadUrl={uploadUrl} />
        </div>

        {/* Upload Section */}
        <div className="flex flex-col gap-4">
          <h3 className="text-lg font-semibold">Or Upload Directly</h3>
          
          <div
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-500 transition-colors cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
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
                <p className="text-gray-600">
                  Click to upload or drag and drop
                </p>
                <p className="text-sm text-gray-400">
                  PNG, JPG, GIF up to 10MB
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

