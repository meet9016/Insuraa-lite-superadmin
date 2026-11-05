/**
 * Super admin login page: email/password form that calls AuthContext.login()
 * (POST /v1/platform/auth/login). Client users are refused by the backend.
 */
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { AlertCircle, Mail, Lock } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AuthBrand } from '@/components/layout/AuthShell';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      await login(email, password);
      router.push('/');
    } catch (err: unknown) {
      const errorResponse = (err as { response?: { data?: { message?: string } } })?.response?.data;
      setError(errorResponse?.message || 'Invalid email or password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full flex justify-center lg:justify-end">
      <div className="w-full max-w-md space-y-6 ins-auth-card">
        {/* Header */}
        <div className="text-center space-y-2">
          <AuthBrand />
          <h2 className="text-[26px] font-semibold tracking-tight text-slate-900">Super Admin Portal</h2>
          <p className="text-xs text-slate-500">
            Sign in to manage Insuraa Lite platform and accounts
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="flex items-center space-x-2 p-3 text-xs rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email Address" icon={Mail}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="superadmin@insuraa.com"
          />

          <Input
            label="Password" icon={Lock}
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />

          <Button type="submit" variant="primary" size="md" isLoading={isLoading} className="w-full">
            Sign In to Dashboard
          </Button>
        </form>

      </div>
    </div>
  );
}
