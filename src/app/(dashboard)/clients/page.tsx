/**
 * My clients (Insuraa staff): the clients assigned to the signed-in sales executive, over
 * GET /v1/platform/crm/clients (the backend returns only their own clients, whatever is asked).
 * Same table, filters and sorts as the Super Admin Clients list, without the staff filter,
 * workspace column or assignment.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { CrmClient } from '@/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ClientFilters, useClientFilters } from '@/components/crm/ClientFilters';
import { ClientsTable, ClientRowView, toRowFromCrm } from '@/components/crm/ClientsTable';

const PAGE_SIZE = 20;

export default function MyClientsPage() {
  return (
    <Suspense fallback={null}>
      <MyClients />
    </Suspense>
  );
}

function MyClients() {
  const { filters, update, query, active } = useClientFilters();
  const [rows, setRows] = useState<ClientRowView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const queryKey = JSON.stringify(query);

  useEffect(() => setPage(1), [queryKey]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/v1/platform/crm/clients', { params: { ...JSON.parse(queryKey), page, limit: PAGE_SIZE } });
      setRows((res.data.data as CrmClient[]).map(toRowFromCrm));
      setTotalPages(res.data.meta?.totalPages || 1);
      setTotal(res.data.meta?.total ?? 0);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your clients.'));
    } finally {
      setLoading(false);
    }
  }, [page, queryKey]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex items-center gap-2">
          <Building2 className="w-6 h-6 text-primary-600" /> My clients
        </h1>
        <p className="text-xs text-slate-500 mt-1">The companies assigned to you, with their plan, last use of Insuraa and your follow-ups.</p>
      </div>

      <Card className="p-4">
        <ClientFilters filters={filters} update={update} active={active} />
      </Card>

      <Card>
        <div className="px-5 py-3 border-b border-slate-900/[0.06] text-xs text-slate-500">{loading ? 'Loading…' : `${total} client${total === 1 ? '' : 's'}`}</div>
        <ClientsTable
          variant="staff"
          rows={rows}
          loading={loading}
          error={error}
          onRetry={load}
          emptyText={active ? 'None of your clients match these filters.' : 'No clients are assigned to you yet. Your super admin assigns them.'}
        />
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-900/[0.06] flex items-center justify-between text-xs text-slate-500">
            <span>Page {page} of {totalPages}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
