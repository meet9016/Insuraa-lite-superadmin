/**
 * Super admin password reset from an emailed link (/reset-password?token=...).
 * Posts the one-time token and the new password to POST /v1/platform/auth/password/reset.
 * On success every session of that account is ended and the user signs in again.
 */
'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Lock } from 'lucide-react';
import { AuthBrand } from '@/components/layout/AuthShell';
import api, { getErrorMessage } from '@/lib/api';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

function ResetForm() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirmPassword) return setError('The passwords do not match.');
    setSaving(true);
    try {
      await api.post('/v1/platform/auth/password/reset', { token, newPassword: password });
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, 'This reset link is invalid or has expired.'));
    } finally {
      setSaving(false);
    }
  };

  if (!token) return <p className="text-sm text-rose-600">This reset link is incomplete. Ask another super admin to send a new one.</p>;
  if (done)
    return (
      <div className="space-y-4 text-sm text-slate-700">
        <p>Your password has been changed and you have been signed out everywhere.</p>
        <Link href="/login" className="text-primary-600 font-semibold hover:underline">Sign in</Link>
      </div>
    );

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}
      <Input label="New password" icon={Lock} type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <Input label="Confirm new password" icon={Lock} type="password" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
      <Button type="submit" className="w-full" isLoading={saving}>Set new password</Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="w-full flex justify-center lg:justify-end">
      <div className="w-full max-w-md ins-auth-card space-y-6">
        <AuthBrand />
        <div className="text-center space-y-1.5">
          <h1 className="text-[26px] font-semibold tracking-tight text-slate-900">Choose a new password</h1>
          <p className="text-[13px] text-slate-500">You will be signed out everywhere after the change.</p>
        </div>
        <Suspense fallback={<p className="text-xs text-slate-400">Loading...</p>}>
          <ResetForm />
        </Suspense>
      </div>
    </div>
  );
}
