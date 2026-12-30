/**
 * Unified payments list for the super admin console (GET /v1/platform/payments).
 *
 * Shows both live Razorpay payments (from mini-insurra-payment-backend) and recorded
 * platform payments (manual/offline activations). Used inside /tenants?tab=payments
 * (all payments) and can also be scoped to a single client via `tenantId`.
 */
'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  IndianRupee,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { PlatformPaymentItem, PlatformPaymentSummary } from '@/types';
import { canDownloadInvoice, downloadAllInvoicesPdf, downloadPaymentInvoice } from '@/lib/invoicePdf';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { StatCard } from '@/components/ui/StatCard';
import { Pagination } from '@/components/ui/Pagination';
import { formatDateTime, formatPaise } from '@/lib/utils';

const PAGE_SIZE = 20;

const STATUS_BADGE: Record<
  string,
  { label: string; variant: 'success' | 'info' | 'warning' | 'danger' | 'neutral' }
> = {
  paid: { label: 'Paid', variant: 'success' },
  captured: { label: 'Paid', variant: 'success' },
  authorized: { label: 'Authorized', variant: 'info' },
  pending: { label: 'Pending', variant: 'warning' },
  refunded: { label: 'Refunded', variant: 'warning' },
  failed: { label: 'Failed', variant: 'danger' },
};

const SOURCE_LABEL: Record<PlatformPaymentItem['source'], string> = {
  razorpay: 'Razorpay',
  manual: 'Manual',
  stripe: 'Stripe',
};

const EMPTY_SUMMARY: PlatformPaymentSummary = {
  totalCount: 0,
  paidCount: 0,
  failedCount: 0,
  pendingCount: 0,
  refundedCount: 0,
  totalRevenuePaise: 0,
};

export interface PaymentsListProps {
  tenantId?: string;
  compact?: boolean;
  onTotalChange?: (total: number) => void;
}

export function PaymentsList({ tenantId, compact = false, onTotalChange }: PaymentsListProps) {
  const [items, setItems] = useState<PlatformPaymentItem[]>([]);
  const [summary, setSummary] = useState<PlatformPaymentSummary>(EMPTY_SUMMARY);
  const [warning, setWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [source, setSource] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | number> = {
        page,
        limit: PAGE_SIZE,
      };
      if (tenantId) params.tenantId = tenantId;
      if (status !== 'all') params.status = status;
      if (source !== 'all') params.source = source;
      if (debouncedSearch) params.search = debouncedSearch;

      const res = await api.get('/v1/platform/payments', { params });
      const data = res.data.data as {
        items: PlatformPaymentItem[];
        summary: PlatformPaymentSummary;
        warning: string | null;
      };
      setItems(Array.isArray(data?.items) ? data.items : []);
      const nextSummary = data?.summary ?? EMPTY_SUMMARY;
      setSummary(nextSummary);
      setWarning(data?.warning || null);
      setTotal(res.data.meta?.total ?? 0);
      setTotalPages(res.data.meta?.totalPages ?? 1);
      onTotalChange?.(nextSummary.totalCount);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load payments.'));
    } finally {
      setLoading(false);
    }
  }, [tenantId, status, source, debouncedSearch, page, onTotalChange]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <StatCard
            title="Total payments"
            value={summary.totalCount.toLocaleString('en-IN')}
            subtitle={
              summary.pendingCount > 0 || summary.refundedCount > 0
                ? `${summary.pendingCount} pending · ${summary.refundedCount} refunded`
                : 'Razorpay & manual'
            }
            icon={<CreditCard />}
            tone={4}
          />
          <StatCard
            title="Paid"
            value={summary.paidCount.toLocaleString('en-IN')}
            subtitle="Captured / authorized"
            icon={<CheckCircle2 />}
            tone={2}
          />
          <StatCard
            title="Failed"
            value={summary.failedCount.toLocaleString('en-IN')}
            subtitle="Unsuccessful attempts"
            icon={<XCircle />}
            tone={1}
          />
          <StatCard
            title="Total revenue"
            value={formatPaise(summary.totalRevenuePaise)}
            subtitle="From paid transactions"
            icon={<IndianRupee />}
            tone={3}
          />
        </div>
      )}

      {warning && (
        <div
          role="status"
          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{warning}</span>
        </div>
      )}

      {!compact && (
        <Card className="p-4">
          <div className="flex flex-col md:flex-row gap-3 md:items-end">
            <div className="flex-1 min-w-[220px]">
              <SearchInput
                aria-label="Search payments"
                value={search}
                onChange={setSearch}
                placeholder="Search company, name, email, phone, plan or payment ID..."
              />
            </div>
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-3">
              <div className="sm:w-36">
                <Select
                  aria-label="Filter by payment status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'paid', label: 'Paid' },
                    { value: 'failed', label: 'Failed' },
                    { value: 'pending', label: 'Pending' },
                    { value: 'refunded', label: 'Refunded' },
                  ]}
                />
              </div>
              <div className="sm:w-36">
                <Select
                  aria-label="Filter by payment source"
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value);
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All sources' },
                    { value: 'razorpay', label: 'Razorpay' },
                    { value: 'manual', label: 'Manual' },
                  ]}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={load}
                disabled={loading}
                className="col-span-2 sm:col-span-1 h-10 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-900/[0.06] text-xs text-slate-500">
          <span>
            {loading && items.length === 0
              ? 'Loading…'
              : `${total} payment${total === 1 ? '' : 's'}`}
          </span>
          <div className="flex items-center gap-2">
            {items.some(canDownloadInvoice) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadAllInvoicesPdf(items)}
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download all invoices
              </Button>
            )}
            {compact && (
              <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="ins-table w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-100/70 text-slate-500 font-semibold text-[13px] border-b border-slate-900/[0.06]">
              <tr>
                {!compact && <th className="px-5 py-3.5">Client / Customer</th>}
                <th className="px-5 py-3.5">Plan &amp; Source</th>
                <th className="px-5 py-3.5">Amount</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Payment / Method</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5 text-right">Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/[0.06]">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={compact ? 6 : 7} className="px-5 py-12 text-center text-xs text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" />
                    Loading payments…
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={compact ? 6 : 7} className="px-5 py-10 text-center text-xs text-rose-700">
                    {error}
                    <button type="button" onClick={load} className="ml-2 font-semibold underline">
                      Retry
                    </button>
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={compact ? 6 : 7} className="px-5 py-12 text-center text-xs text-slate-500">
                    No payments found.
                  </td>
                </tr>
              ) : (
                items.map((p) => {
                  const statusMeta = STATUS_BADGE[p.status.toLowerCase()] ?? {
                    label: p.status.replace(/_/g, ' '),
                    variant: 'neutral' as const,
                  };
                  const displayName = p.tenantName || p.customerName || p.customerEmail || 'Guest checkout';
                  const contactParts = [
                    p.tenantName && p.customerName ? p.customerName : null,
                    p.customerEmail && p.customerEmail !== displayName ? p.customerEmail : null,
                    p.customerPhone || null,
                  ].filter(Boolean);

                  return (
                    <tr
                      key={`${p.source}-${p.id}`}
                      className={`hover:bg-slate-100/60 transition-colors align-top ${loading ? 'opacity-60' : ''}`}
                    >
                      {!compact && (
                        <td className="px-5 py-3.5 min-w-[200px]">
                          {p.tenantId ? (
                            <Link
                              href={`/tenants/${p.tenantId}`}
                              className="font-semibold text-slate-900 hover:text-primary-600"
                            >
                              {displayName}
                            </Link>
                          ) : (
                            <p className="font-semibold text-slate-900">{displayName}</p>
                          )}
                          {contactParts.length > 0 && (
                            <p className="text-[12px] text-slate-500 mt-0.5 break-all">
                              {contactParts.join(' · ')}
                            </p>
                          )}
                        </td>
                      )}

                      <td className="px-5 py-3.5 min-w-[160px]">
                        <p className="font-medium text-slate-900">
                          {p.planName || p.description || 'Insuraa Plan'}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge variant={p.source === 'razorpay' ? 'info' : 'neutral'}>
                            {SOURCE_LABEL[p.source]}
                          </Badge>
                          {p.interval && (
                            <span className="text-[11.5px] text-slate-500">
                              {p.interval === 'year' ? 'Yearly' : p.interval === 'month' ? 'Monthly' : p.interval === 'addon' ? 'One-time add-on' : p.interval}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {formatPaise(p.amountInPaise)}
                      </td>

                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        {p.status === 'failed' && p.errorDescription && (
                          <p
                            className="text-[11.5px] text-rose-600 mt-1 max-w-[180px] truncate"
                            title={p.errorDescription}
                          >
                            {p.errorDescription}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-3.5 min-w-[170px]">
                        <p className="text-xs font-medium text-slate-700 capitalize">
                          {p.method || SOURCE_LABEL[p.source]}
                        </p>
                        <p className="font-mono text-[11.5px] text-slate-500 mt-0.5 break-all">
                          {p.id}
                        </p>
                        {p.orderId && (
                          <p className="font-mono text-[11px] text-slate-400 break-all">
                            Order: {p.orderId}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTime(p.dateIso)}
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {canDownloadInvoice(p) ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => downloadPaymentInvoice(p)}
                            title={`Download invoice for ${p.id}`}
                          >
                            <Download className="w-3.5 h-3.5 mr-1.5" />
                            Invoice
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          className="p-4 border-t border-slate-900/[0.06]"
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          itemLabel="payments"
        />
      </Card>
    </div>
  );
}
