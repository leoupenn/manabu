'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Header from './Header';

export default function ConditionalHeader() {
  const pathname = usePathname();
  const [shouldShow, setShouldShow] = useState(false);
  
  useEffect(() => {
    // Only show header if we're NOT on the landing page
    setShouldShow(pathname !== '/');
  }, [pathname]);
  
  // Never show header on landing page
  if (pathname === '/' || !shouldShow) {
    return null;
  }
  
  return <Header />;
}

