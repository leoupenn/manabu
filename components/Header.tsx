'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentUser, logout, User } from '@/lib/auth';
import Link from 'next/link';

export default function Header() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = async () => {
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      console.error('[Header] Error refreshing user:', error);
      // Don't set user on error, just clear loading
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
    
    // Listen for storage changes (when token is set/removed)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'auth_token') {
        console.log('[Header] Auth token changed, refreshing user');
        refreshUser();
      }
    };
    
    // Listen for custom event when login happens (same window)
    const handleLogin = () => {
      console.log('[Header] Login event detected, refreshing user');
      refreshUser();
    };
    
    const handleLogout = () => {
      console.log('[Header] Logout event detected, clearing user');
      setUser(null);
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('auth-login', handleLogin);
    window.addEventListener('auth-logout', handleLogout);
    
    // Also check periodically (in case storage event doesn't fire in same window)
    const interval = setInterval(() => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      setUser(currentUser => {
        if (token && !currentUser) {
          console.log('[Header] Token found but no user, refreshing');
          refreshUser();
        } else if (!token && currentUser) {
          console.log('[Header] Token removed, clearing user');
          return null;
        }
        return currentUser;
      });
    }, 1000);
    
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('auth-login', handleLogin);
      window.removeEventListener('auth-logout', handleLogout);
      clearInterval(interval);
    };
  }, []); // Empty dependency array - only run on mount

  const handleLogout = () => {
    logout();
    setUser(null);
    router.push('/login');
  };

  if (loading) {
    return (
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="text-xl font-bold text-blue-600">AI Supertutor</div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link href="/" className="text-xl font-bold text-blue-600 hover:text-blue-700">
            AI Supertutor
          </Link>
          
          <nav className="flex items-center gap-4">
            {user ? (
              <>
                <Link
                  href="/history"
                  className="text-gray-700 hover:text-blue-600 px-3 py-2 rounded-md text-sm font-medium"
                >
                  History
                </Link>
                <Link
                  href="/explain"
                  className="text-gray-700 hover:text-blue-600 px-3 py-2 rounded-md text-sm font-medium"
                >
                  Explain
                </Link>
                <Link
                  href="/profile"
                  className="text-gray-700 hover:text-blue-600 px-3 py-2 rounded-md text-sm font-medium"
                >
                  Profile
                </Link>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-600">
                    {user.name || user.email}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="text-gray-700 hover:text-red-600 px-3 py-2 rounded-md text-sm font-medium"
                  >
                    Logout
                  </button>
                </div>
              </>
            ) : (
              <Link
                href="/login"
                className="text-blue-600 hover:text-blue-700 px-3 py-2 rounded-md text-sm font-medium"
              >
                Login
              </Link>
            )}
          </nav>
        </div>
      </div>
    </header>
  );
}

