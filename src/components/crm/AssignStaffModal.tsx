/**
 * Super admin: assign one or more clients to a staff member, reassign them, or unassign them
 * (POST /v1/platform/staff/assignments). Pending follow-ups of those clients move to the new person.
 * Only active staff can be chosen.
 */
'use client';

import React, { useEffect, useState } from 'react';
import api, { getErrorMessage } from '@/lib/api';
import { StaffRef } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';

export function AssignStaffModal({
  isOpen,
  tenantIds,
  clientLabel,
  currentStaffId,
  staffOptions,
  onClose,
  onDone,
}: {
  isOpen: boolean;
  tenantIds: string[];
  clientLabel: string;
  currentStaffId?: string | null;
  staffOptions: StaffRef[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [staffId, setStaffId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = staffOptions.filter((s) => s.status === 'active');

  useEffect(() => {
    if (isOpen) {
      setStaffId(currentStaffId && active.some((s) => s.id === currentStaffId) ? currentStaffId : active[0]?.id ?? '');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentStaffId]);

  const save = async (target: string | null) => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.post('/v1/platform/staff/assignments', { tenantIds, staffId: target });
      const n = res.data.data?.updated ?? 0;
      const who = target ? active.find((s) => s.id === target)?.name ?? 'the staff member' : null;
      onDone(n === 0 ? 'Nothing changed.' : who ? `${n} client${n === 1 ? '' : 's'} assigned to ${who}.` : `${n} client${n === 1 ? '' : 's'} unassigned.`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not save the assignment.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Assign sales executive" description={`${clientLabel}. Pending follow-ups move to the person you choose.`}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save(staffId);
        }}
      >
        {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs" role="alert">{error}</div>}
        {active.length === 0 ? (
          <p className="text-[13px] text-slate-600">There are no active staff members yet. Add one on the Staff page first.</p>
        ) : (
          <Select label="Sales executive" required value={staffId} onChange={(e) => setStaffId(e.target.value)} options={active.map((s) => ({ value: s.id, label: `${s.name} — ${s.email}` }))} />
        )}
        <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-slate-900/[0.06]">
          {currentStaffId !== undefined ? (
            <Button type="button" variant="ghost" disabled={saving} onClick={() => save(null)}>Unassign</Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={!staffId}>Assign</Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
