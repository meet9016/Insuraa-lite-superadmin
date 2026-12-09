/**
 * One assigned client for Insuraa staff (GET /v1/platform/crm/clients/:id; 404 for any client not
 * assigned to them). Same layout as the Super Admin client page, with only what a sales
 * executive needs:
 *   header    name, state, plan, next follow-up, quick Call / Email / Add note
 *   Overview  sales & engagement, primary contact, subscription, company
 *   Notes     the interaction timeline and follow-ups (ActivityNotes)
 *   Users     each user's last activity and sign-in in this client
 * The tab is kept in the URL (?tab=). Staff cannot change subscriptions, payments or the client.
 */
'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Building2, Mail, MessageSquarePlus, Phone, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '@/lib/api';
import { CrmClientDetail } from '@/types';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Tabs, TabItem } from '@/components/ui/Tabs';
import { ClientUsersCard, EngagementCard } from '@/components/crm/EngagementCard';
import { ActivityNotes } from '@/components/crm/ActivityNotes';
import { formatDate, formatDateTime, stateLabel, tenantStatusVariant, timeAgo } from '@/lib/utils';

type Tab = 'overview' | 'notes' | 'users';
const TABS: Tab[] = ['overview', 'notes', 'users'];
const TRIAL_STATES = ['ACTIVE_TRIAL', 'TRIAL_EXPIRING', 'TRIAL_EXPIRED', 'CLEANUP_ELIGIBLE'];

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4">
    <span className="text-slate-500">{label}</span>
    <span className="font-medium text-slate-900 text-right break-words min-w-0">{children ?? '—'}</span>
  </div>
);

export default function StaffClientPage() {
  return (
    <Suspense fallback={null}>
      <StaffClient />
    </Suspense>
  );
}

function StaffClient() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = (TABS.find((t) => t === params.get('tab')) ?? 'overview') as Tab;
  const setTab = (t: Tab) => router.replace(t === 'overview' ? pathname : `${pathname}?tab=${t}`, { scroll: false });

  const [client, setClient] = useState<CrmClientDetail | null>(null);
  const [notesCount, setNotesCount] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, notes] = await Promise.all([api.get(`/v1/platform/crm/clients/${id}`), api.get(`/v1/platform/crm/clients/${id}/notes`, { params: { limit: 1 } }).catch(() => null)]);
      setClient(res.data.data);
      if (notes) setNotesCount(notes.data.meta?.total ?? 0);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load this client.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const back = (
    <Link href="/clients" className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-primary-600">
      <ArrowLeft className="w-3.5 h-3.5 mr-1" /> My clients
    </Link>
  );

  if (loading && !client) {
    return (
      <div className="py-20 text-center text-xs text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-primary-600" /> Loading client…
      </div>
    );
  }
  if (error || !client) {
    return (
      <div className="space-y-4">
        {back}
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error ?? 'Client not found.'}</div>
      </div>
    );
  }

  const a = client.contact.address;
  const sub = client.subscription;
  const planName = client.plan?.name ?? sub?.planName ?? null;
  const phone = client.owner?.phone || client.contact.phone;
  const email = client.owner?.email;
  const next = client.crm.nextFollowUpAt;
  const overdue = !!next && new Date(next).getTime() < Date.now();
  const tabs: TabItem<Tab>[] = [
    { value: 'overview', label: 'Overview' },
    { value: 'notes', label: 'Notes', count: notesCount, alert: overdue },
    { value: 'users', label: 'Users', count: client.users.length },
  ];

  return (
    <div className="space-y-5">
      {back}

      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 flex flex-wrap items-center gap-2">
            <Building2 className="w-6 h-6 text-primary-600" />
            <span className="min-w-0 break-words">{client.name}</span>
            <Badge variant={tenantStatusVariant(client.lifecycleState)}>{stateLabel(client.lifecycleState)}</Badge>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {planName ? `${planName} plan` : 'No paid plan'}
            {' · '}
            {next ? (
              <span className={overdue ? 'font-semibold text-rose-700' : undefined} title={formatDateTime(next)}>
                follow-up {overdue ? `overdue (${timeAgo(next).toLowerCase()})` : timeAgo(next).toLowerCase()}
              </span>
            ) : (
              'no follow-up scheduled'
            )}
            {' · '}client since {formatDate(client.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, '')}`} className="inline-flex items-center h-8 px-3 text-xs font-semibold rounded-xl bg-white text-slate-800 shadow-ring hover:bg-slate-100">
              <Phone className="w-4 h-4 mr-1.5" /> Call
            </a>
          )}
          {email && (
            <a href={`mailto:${email}`} className="inline-flex items-center h-8 px-3 text-xs font-semibold rounded-xl bg-white text-slate-800 shadow-ring hover:bg-slate-100">
              <Mail className="w-4 h-4 mr-1.5" /> Email
            </a>
          )}
          <Button size="sm" onClick={() => setTab('notes')}>
            <MessageSquarePlus className="w-4 h-4 mr-1.5" /> Notes &amp; follow-ups
          </Button>
        </div>
      </div>

      <Tabs label="Client sections" items={tabs} value={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <EngagementCard activity={client.activity} crm={client.crm} assignedStaff={client.assignedStaff} deleted={client.lifecycleState === 'DELETED'} />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <Card>
              <CardHeader><h3>Primary contact</h3></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Row label="Name">{client.owner?.name ?? (client.lifecycleState === 'DELETED' ? 'Removed (client deleted)' : 'Invitation pending')}</Row>
                <Row label="Email">{email ? <a className="hover:text-primary-600" href={`mailto:${email}`}>{email}</a> : '—'}</Row>
                <Row label="Phone">{phone ? <a className="hover:text-primary-600" href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a> : '—'}</Row>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><h3>Subscription</h3></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Row label="Plan">{planName ?? 'No paid plan'}</Row>
                <Row label="Status">{stateLabel(client.lifecycleState)}</Row>
                {client.trialEndsAt && TRIAL_STATES.includes(client.lifecycleState) && (
                  <Row label="Trial ends">{formatDate(client.trialEndsAt)}{client.trialDaysLeft !== null ? ` (${client.trialDaysLeft} day(s) left)` : ''}</Row>
                )}
                {sub?.currentPeriodEnd && client.lifecycleState === 'ACTIVE_PAID' && <Row label="Paid until">{formatDate(sub.currentPeriodEnd)}</Row>}
                <Row label="Usage">{`${client.usage.users} users · ${client.usage.customers} customers`}</Row>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><h3>Company</h3></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <Row label="Phone">{client.contact.phone || '—'}</Row>
                <Row label="GST">{client.contact.gstNumber || '—'}</Row>
                <Row label="Address">{a ? `${a.line1}${a.line2 ? `, ${a.line2}` : ''}, ${a.city}, ${a.state} ${a.pincode}` : '—'}</Row>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'notes' && <ActivityNotes clientId={id} clientName={client.name} onChanged={load} />}

      {tab === 'users' && <ClientUsersCard users={client.users} />}
    </div>
  );
}
