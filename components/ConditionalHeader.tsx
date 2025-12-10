'use client';

import { usePathname } from 'next/navigation';
import { Suspense } from 'react';
import Link from 'next/link';
import Header from './Header';

function HeaderContent() {
  const pathname = usePathname();
  
  // Debug logging
  if (typeof window !== 'undefined') {
    console.log('[ConditionalHeader] Current pathname:', pathname);
  }
  
  // Hide header ONLY on landing page (exact match '/')
  // Show header on ALL other pages (including /explain, /history, /profile, /login, etc.)
  if (pathname === '/') {
    if (typeof window !== 'undefined') {
      console.log('[ConditionalHeader] Landing page detected - hiding header');
    }
    return null;
  }
  
  // Show header on all other pages
  if (typeof window !== 'undefined') {
    console.log('[ConditionalHeader] Showing header for pathname:', pathname);
  }
  return <Header />;
}

export default function ConditionalHeader() {
  return (
    <Suspense fallback={
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-xl font-bold text-[#6B8E7F]">MUGEN</span>
            </Link>
            <nav className="flex items-center gap-4">
              <Link href="/history" className="text-gray-700 hover:text-[#6B8E7F] px-3 py-2 rounded-md text-sm font-medium">
                History
              </Link>
              <Link href="/explain" className="text-gray-700 hover:text-[#6B8E7F] px-3 py-2 rounded-md text-sm font-medium">
                Explain
              </Link>
              <Link href="/profile" className="text-gray-700 hover:text-[#6B8E7F] px-3 py-2 rounded-md text-sm font-medium">
                Profile
              </Link>
            </nav>
          </div>
        </div>
      </header>
    }>
      <HeaderContent />
    </Suspense>
  );
}

