'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getCurrentUser, logout, User } from '@/lib/auth';
import Link from 'next/link';

export default function Header() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const refreshUser = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }
      
      const currentUser = await getCurrentUser();
      setUser(currentUser);
    } catch (error) {
      console.error('[Header] Error refreshing user:', error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
    
    const handleLogin = () => {
      console.log('[Header] Login event detected, refreshing user');
      refreshUser();
    };
    
    const handleLogout = () => {
      console.log('[Header] Logout event detected, clearing user');
      setUser(null);
    };
    
    window.addEventListener('auth-login', handleLogin);
    window.addEventListener('auth-logout', handleLogout);
    
    return () => {
      window.removeEventListener('auth-login', handleLogin);
      window.removeEventListener('auth-logout', handleLogout);
    };
  }, []);

  const handleLogout = () => {
    logout();
    setUser(null);
    router.push('/login');
  };

  // Always show navigation links, even when loading
  return (
    <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <img
              src="/images/mugen-logo.png"
              alt="MUGEN"
              className="h-8 w-auto"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                target.style.display = 'none';
                const placeholder = target.nextElementSibling as HTMLElement;
                if (placeholder) placeholder.style.display = 'block';
              }}
            />
            <span className="hidden text-xl font-bold text-[#6B8E7F]" style={{ display: 'none' }}>MUGEN</span>
          </Link>
          
          {/* Navigation */}
          <nav className="flex items-center gap-4">
            {/* Always show navigation links */}
            <Link
              href="/explain"
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                pathname === '/explain' 
                  ? 'text-[#6B8E7F] bg-[#6B8E7F]/10 font-semibold' 
                  : 'text-gray-700 hover:text-[#6B8E7F]'
              }`}
            >
              Explain
            </Link>
            <Link
              href="/upload"
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                pathname === '/upload' 
                  ? 'text-[#6B8E7F] bg-[#6B8E7F]/10 font-semibold' 
                  : 'text-gray-700 hover:text-[#6B8E7F]'
              }`}
            >
              Upload
            </Link>
            <Link
              href="/history"
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                pathname === '/history' 
                  ? 'text-[#6B8E7F] bg-[#6B8E7F]/10 font-semibold' 
                  : 'text-gray-700 hover:text-[#6B8E7F]'
              }`}
            >
              History
            </Link>
            
            {/* User section */}
            {loading ? (
              <div className="flex items-center gap-3">
                <div className="w-20 h-6 bg-gray-200 animate-pulse rounded"></div>
              </div>
            ) : user ? (
              <>
                <Link
                  href="/profile"
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    pathname === '/profile' 
                      ? 'text-[#6B8E7F] bg-[#6B8E7F]/10 font-semibold' 
                      : 'text-gray-700 hover:text-[#6B8E7F]'
                  }`}
                >
                  Profile
                </Link>
                <div className="flex items-center gap-3 pl-3 border-l border-gray-300">
                  <span className="text-sm text-gray-600 max-w-[150px] truncate">
                    {user.name || user.email}
                  </span>
                  <button
                    onClick={handleLogout}
                    className="text-gray-700 hover:text-red-600 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                  >
                    Logout
                  </button>
                </div>
              </>
            ) : (
              <Link
                href="/login"
                className="text-[#6B8E7F] hover:text-[#5A7A6B] px-3 py-2 rounded-md text-sm font-medium transition-colors"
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
