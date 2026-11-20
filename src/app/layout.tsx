/**
 * Root layout for the super admin panel: page metadata ("Super Admin Portal"), global CSS, the font,
 * the theme and the AuthProvider. Same font and theme handling as the client app.
 *
 * Theme: a tiny inline script sets data-theme on <html> before first paint from the saved choice
 * (light / dark / system), so a reload never flashes the wrong colours (src/lib/themeBoot.ts).
 */
import type { Metadata, Viewport } from 'next';
import { Urbanist } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/components/ui/Toast';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { THEME_BOOT_SCRIPT } from '@/lib/themeBoot';

// Open-source typeface (SIL Open Font License), self-hosted by Next.js at build time.
const sans = Urbanist({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: 'Super Admin Portal | Insuraa Lite',
  description: 'Master control console for Insuraa Lite SaaS platform',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f6f2' },
    { media: '(prefers-color-scheme: dark)', color: '#111514' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>{children}</AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
