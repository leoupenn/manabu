'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    // Immediately redirect to login - don't check auth on root page
    // This avoids any API calls that might cause issues
    if (typeof window !== 'undefined') {
      router.replace('/login');
    }
  }, [router]);

  // Return simple HTML that will definitely render
  return (
    <html>
      <body>
        <main style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(to bottom right, #eff6ff, #e0e7ff)' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ 
              border: '4px solid #3b82f6', 
              borderTop: '4px solid transparent', 
              borderRadius: '50%', 
              width: '48px', 
              height: '48px', 
              animation: 'spin 1s linear infinite',
              margin: '0 auto'
            }}></div>
            <style>{`
              @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            `}</style>
            <p style={{ marginTop: '16px', color: '#4b5563' }}>Redirecting to login...</p>
          </div>
        </main>
      </body>
    </html>
  );
}

