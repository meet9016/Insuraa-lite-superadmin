/**
 * Shown instead of the panel while the account must change its password (a staff member's first
 * sign-in with the temporary password the super admin set, or after a reset). The backend refuses
 * every other request until then (403 PASSWORD_CHANGE_REQUIRED). Uses
 * POST /v1/platform/auth/change-password, keeps the new access token, then reloads the profile.
 */
'use client';

import React, { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import api, { getErrorMessage, saveToken } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function ChangePasswordGate() {
  const { user, refreshUser, logout } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setError('The two new passwords do not match.');
    setSaving(true);
    setError(null);
    try {
      const res = await api.post('/v1/platform/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      saveToken(res.data.data.tokens.accessToken);
      await refreshUser();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not change the password.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <span className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary-600" /> Choose your password
          </span>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <p className="text-[13px] text-slate-600">
              Welcome{user?.name ? `, ${user.name.split(' ')[0]}` : ''}. You signed in with a temporary password. Choose your own to continue.
            </p>
            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs" role="alert">{error}</div>}
            <Input label="Temporary password" type="password" required autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
            <Input label="New password" type="password" required minLength={8} autoComplete="new-password" helperText="At least 8 characters." value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
            <Input label="Repeat new password" type="password" required minLength={8} autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="ghost" onClick={logout}>
                <LogOut className="w-4 h-4 mr-1.5" /> Sign out
              </Button>
              <Button type="submit" isLoading={saving}>Save password</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
