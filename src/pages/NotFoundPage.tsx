import React from 'react';
import { Link } from 'react-router-dom';
export function NotFoundPage() { return <div className="max-w-[700px] mx-auto px-4 py-24 text-center"><p className="text-6xl font-bold text-[#2684FF]">404</p><h1 className="mt-4 text-2xl font-bold">Page not found</h1><p className="mt-2 text-sm text-[var(--bc-text-secondary)]">The page you are looking for does not exist.</p><Link to="/" className="bc-btn-primary inline-flex mt-6 rounded-xl px-5 py-3 text-sm font-semibold">Back home</Link></div>; }
