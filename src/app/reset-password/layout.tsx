/** Sign-in frame (components/layout/AuthShell.tsx). */
import { AuthShell } from '@/components/layout/AuthShell';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}
