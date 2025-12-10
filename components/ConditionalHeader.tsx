'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Header from './Header';

export default function ConditionalHeader() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  
  useEffect(() => {
    setMounted(true);
  }, []);
  
  // During SSR or before mount, show header by default (safer)
  if (!mounted) {
    return <Header />;
  }
  
  // Hide header ONLY on landing page (exact match '/')
  // Show header on ALL other pages
  if (pathname === '/') {
    return null;
  }
  
  // Always show header on all other pages
  return <Header />;
}

