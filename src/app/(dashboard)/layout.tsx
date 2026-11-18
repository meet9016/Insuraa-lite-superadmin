/**
 * Layout for logged-in panel pages: redirects to /login when not authenticated and renders the
 * Sidebar and Header around the page, like the client app (the window scrolls; sidebar and top bar
 * are sticky; content uses the full width).
 *
 * Insuraa staff (sales executives) use the same panel with fewer pages: opening any other page
 * sends them to their dashboard (the backend refuses those requests anyway). An account that must
 * change its password sees only the ChangePasswordGate until it does.
 */
'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { ChangePasswordGate } from '@/components/layout/ChangePasswordGate';
import { isStaff, staffMayOpen } from '@/lib/roles';
import { Loader2 } from 'lucide-react';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const blockedForStaff = isStaff(user) && !staffMayOpen(pathname);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      router.push('/login');
    }
  }, [loading, isAuthenticated, router]);

  useEffect(() => {
    if (blockedForStaff) router.replace('/');
  }, [blockedForStaff, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center space-y-3">
          <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
          <p className="text-[13px] font-semibold text-slate-500">Loading Insuraa Admin...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || blockedForStaff) {
    return null;
  }

  if (user?.mustChangePassword) {
    return <ChangePasswordGate />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar: sticky full height on desktop, a drawer on small screens. */}
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* Main column: the window scrolls; the top bar sticks. */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
        <main className="flex-1 w-full px-3 sm:px-5 lg:px-8 pt-4 lg:pt-5 pb-10">{children}</main>
      </div>
    </div>
  );
}
