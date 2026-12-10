'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/account', label: 'My Comparisons' },
  { href: '/about', label: 'About Us' },
];

// Phones hide the header's About / My Comparisons pills (they don't fit next
// to the logo and auth button), so they live behind this menu instead.
export default function MobileNav() {
  const pathname = usePathname();
  // Remembers which page the menu was opened on, so it closes by itself after
  // any navigation without an effect resetting state.
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === pathname;
  const setOpen = (value) => setOpenOn(value ? pathname : null);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpenOn(null);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setOpenOn(null);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative sm:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-nav-menu"
        onClick={() => setOpen(!open)}
        className="grid h-10 w-10 place-items-center rounded-full border-2 border-ink text-ink hover:bg-cream-raised"
      >
        <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          {open ? <path d="M4 4l10 10M14 4L4 14" /> : <path d="M2 4.5h14M2 9h14M2 13.5h14" />}
        </svg>
      </button>
      {open && (
        <nav id="mobile-nav-menu" aria-label="Main" className="absolute right-0 top-12 z-50 w-48 rounded-2xl border-2 border-ink bg-cream-raised p-2 shadow-[var(--shadow-sticker)]">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm font-bold text-ink hover:bg-cream"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
