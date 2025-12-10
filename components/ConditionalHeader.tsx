'use client';

import { usePathname } from 'next/navigation';
import Header from './Header';

export default function ConditionalHeader() {
  const pathname = usePathname();
  
  // Hide header on landing page and login page
  if (pathname === '/' || pathname === '/login') {
    return null;
  }
  
  // Show header on all other pages
  return <Header />;
}
