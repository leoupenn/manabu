'use client';

import LoginForm from '@/components/LoginForm';
import { useEffect, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';

function LoginPageContent() {
  const router = useRouter();

  useEffect(() => {
    // Check if user is already logged in
    // Add delay to ensure page renders first
    const timer = setTimeout(() => {
      getCurrentUser().then((user) => {
        if (user) {
          console.log('[LoginPage] User already logged in, redirecting to /explain');
          router.push('/explain');
        } else {
          console.log('[LoginPage] No user found, showing login form');
        }
      }).catch((error) => {
        console.error('[LoginPage] Error checking auth status:', error);
        // Don't redirect on error, let user try to login
      });
    }, 100);

    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div style={{ marginTop: '-64px' }}>
      <LoginForm />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ marginTop: '-64px' }}>Loading...</div>}>
      <LoginPageContent />
    </Suspense>
  );
}

