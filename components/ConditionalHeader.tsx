'use client';

import { usePathname } from 'next/navigation';
import Header from './Header';

export default function ConditionalHeader() {
  const pathname = usePathname();
  
  // Hide header ONLY on landing page
  // Show header on ALL other pages
  if (pathname === '/') {
    return null;
  }
  
  // Always render header on all other pages
  return <Header />;
}
