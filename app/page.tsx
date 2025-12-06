'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getCurrentUser } from '@/lib/auth';

export default function Home() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Add a small delay to ensure router is ready
    const timer = setTimeout(() => {
      getCurrentUser()
        .then((user) => {
          if (user) {
            router.push('/explain');
          } else {
            router.push('/login');
          }
        })
        .catch((error) => {
          console.error('[Home] Error checking auth:', error);
          // On error, redirect to login
          router.push('/login');
        })
        .finally(() => {
          setLoading(false);
        });
    }, 100);

    return () => clearTimeout(timer);
  }, [router]);

  return (
    <main className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto"></div>
        <p className="mt-4 text-gray-600">Loading...</p>
      </div>
    </main>
  );
}

