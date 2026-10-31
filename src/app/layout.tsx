/**
 * Root layout for the super admin panel: page metadata ("Super Admin Portal"), global CSS and the AuthProvider.
 */
import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';

export const metadata: Metadata = {
  title: 'Super Admin Portal | Insuraa Lite',
  description: 'Master control console for Insuraa Lite SaaS platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-50 text-slate-900">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
