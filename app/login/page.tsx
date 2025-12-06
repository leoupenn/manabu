'use client';

import LoginForm from '@/components/LoginForm';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    // Check if user is already logged in
    getCurrentUser().then((user) => {
      if (user) {
        router.push('/explain');
      }
    });
  }, [router]);

  return (
    <div style={{ marginTop: '-64px' }}>
      <LoginForm />
    </div>
  );
}

