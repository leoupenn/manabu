'use client';

import Header from './Header';

export default function ConditionalHeader() {
  // Always show header on ALL pages, including landing page
  return <Header />;
}
