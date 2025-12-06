'use client';

import { QRCodeSVG } from 'qrcode.react';
import { useState, useEffect } from 'react';

interface QRCodeGeneratorProps {
  uploadUrl: string;
}

export default function QRCodeGenerator({ uploadUrl }: QRCodeGeneratorProps) {
  const [currentUrl, setCurrentUrl] = useState(uploadUrl);

  useEffect(() => {
    // Use current window location if uploadUrl is relative
    if (typeof window !== 'undefined') {
      if (uploadUrl.startsWith('/')) {
        setCurrentUrl(`${window.location.origin}${uploadUrl}`);
      } else {
        setCurrentUrl(uploadUrl);
      }
      
      console.log('[QR Code] Generated URL:', currentUrl || `${window.location.origin}${uploadUrl}`);
    } else {
      setCurrentUrl(uploadUrl);
    }
  }, [uploadUrl]);

  return (
    <div className="flex flex-col items-center gap-4 p-6 bg-white rounded-lg shadow-md">
      <h3 className="text-lg font-semibold">Scan to Upload Problem</h3>
      <div className="p-4 bg-white rounded-lg border-2 border-gray-200">
        <QRCodeSVG value={currentUrl || uploadUrl} size={256} />
      </div>
      <p className="text-sm text-gray-600 text-center max-w-xs">
        Open your phone camera and scan this QR code to upload a picture of your problem
      </p>
      {/* Debug: Show URL on screen (can be removed in production) */}
      <p className="text-xs text-gray-400 text-center max-w-xs break-all">
        URL: {currentUrl || uploadUrl}
      </p>
    </div>
  );
}

