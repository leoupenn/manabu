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
  
  // Hide header on landing page - wait for mount to avoid flash
  if (!mounted || pathname === '/') {
    return null;
  }
  
  return <Header />;
}

