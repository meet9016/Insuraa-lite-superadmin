/**
 * Shared TypeScript types for the super admin panel, matching the backend's /api/v1/platform/* responses:
 * platform users, tenants (clients) with trial and plan data, plans, subscriptions, payments,
 * the dashboard and system info, and the { success, message, data, meta } response envelope.
 */

export interface User {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  isSuperAdmin: boolean;
  status: 'active' | 'blocked';
  mustChangePassword?: boolean;
  lastLoginAt?: string;
  /** Only on the users list: active memberships across tenants. */
  workspaceCount?: number;
  createdAt: string;
  updatedAt: string;
}

/** The client's lifecycle: one state, decided by the backend (tenantLifecycle.ts). */
export type LifecycleState =
  | 'PROVISIONING'
  | 'PROVISIONING_FAILED'
  | 'ACTIVE_TRIAL'
  | 'TRIAL_EXPIRING'
  | 'TRIAL_EXPIRED'
  | 'CLEANUP_ELIGIBLE'
  | 'DELETION_IN_PROGRESS'
  | 'DELETED'
  | 'ACTIVE_PAID'
  | 'SUSPENDED';

export const LIFECYCLE_STATES: LifecycleState[] = [
  'PROVISIONING',
  'PROVISIONING_FAILED',
  'ACTIVE_TRIAL',
  'TRIAL_EXPIRING',
  'TRIAL_EXPIRED',
  'CLEANUP_ELIGIBLE',
  'DELETION_IN_PROGRESS',
  'DELETED',
  'ACTIVE_PAID',
  'SUSPENDED',
];

/** A countable allowance; assigned null = unlimited. */
export interface Allowance {
  assigned: number | null;
  used: number;
  remaining: number | null;
}
export interface Entitlements {
  source: 'none' | 'trial' | 'subscription';
  policies: Allowance;
  aiCredits: Allowance;
}

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
}

export interface DeletionProgress {
  requestedAt?: string | null;
  requestedBy?: string | null;
  step?: string | null;
  attempts: number;
  errorCode?: string | null;
  nextAttemptAt?: string | null;
  completedAt?: string | null;
}
export type TenantRole = 'owner' | 'admin' | 'manager' | 'staff' | 'agent' | 'viewer';

export interface Limits {
  maxUsers: number | null;
  maxCustomers: number | null;
}

export interface Tenant {
  _id: string;
  name: string;
  slug: string;
  /** Lifecycle state right now (a trial past its end counts as expired). */
  lifecycleState: LifecycleState;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  trialDaysLeft?: number | null;
  retentionEndsAt?: string | null;
  entitlements: Entitlements;
  /** How the client was created. */
  origin?: 'superadmin' | 'registration' | 'seed' | null;
  ownerUserId: Pick<User, '_id' | 'name' | 'email' | 'phone'> | string | null;
  /** Where the client's data lives / how far its provisioning is. */
  workspaceStatus?: WorkspaceStatus;
  currentPlanId?: Pick<Plan, '_id' | 'name' | 'code'> | string | null;
  currentSubscriptionId?: string | null;
  limits: Limits;
  usage: { users: number; customers: number };
  contact?: { phone?: string; gstNumber?: string; gstVerifiedAt?: string | null; address?: Address | null };
  createdAt: string;
  updatedAt: string;
}

export interface Plan {
  _id: string;
  code: string;
  name: string;
  description?: string;
  priceInPaise: number;
  currency: string;
  interval: 'month' | 'year';
  limits: Limits;
  features: string[];
  isActive: boolean;
  isPublic: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface Subscription {
  _id: string;
  planSnapshot: { code: string; name: string; priceInPaise: number; interval: 'month' | 'year' };
  status: 'active' | 'past_due' | 'cancelled' | 'expired';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  gateway: string;
  createdAt: string;
}

export interface Payment {
  _id: string;
  amountInPaise: number;
  currency: string;
  status: string;
  gateway: string;
  note?: string;
  paidAt?: string;
  createdAt: string;
}

export interface Membership {
  _id: string;
  role: TenantRole;
  status: 'invited' | 'active' | 'suspended' | 'disabled';
  userId: Pick<User, '_id' | 'name' | 'email' | 'lastLoginAt'>;
  joinedAt?: string;
}

export interface TenantDetail {
  tenant: Tenant;
  owner: Pick<User, '_id' | 'name' | 'email' | 'phone' | 'lastLoginAt'>;
  members: Membership[];
  lifecycle: {
    state: LifecycleState;
    storedState: LifecycleState;
    trialStartedAt: string | null;
    trialEndsAt: string | null;
    trialDaysLeft: number | null;
    retentionEndsAt: string | null;
    convertedAt: string | null;
    suspendedReason: string | null;
    deletion: DeletionProgress | null;
    /** Whether a background worker is running now (only it carries out deletions). */
    deletionWorker: { available: boolean; lastSeenAt: string | null };
    history: Array<{ from: LifecycleState | null; to: LifecycleState; at: string; actor: { kind: string; id?: string | null }; reason?: string | null }>;
  };
  trialSummary: { customersCreatedDuringTrial: number | null };
  subscriptions: Subscription[];
  payments: Payment[];
}

export interface DashboardData {
  tenantsByStatus: Partial<Record<LifecycleState, number>>;
  trialsEndingSoon: Array<{ _id: string; name: string; slug: string; trialEndsAt: string | null }>;
  convertedLast30Days: number;
  totalUsers: number;
  totalCustomers: number;
  mrrInPaise: number;
}

export interface SystemInfo {
  server: { nodeVersion: string; platform: string; uptimeSeconds: number };
  memoryMb: { heapUsed: number; heapTotal: number; rss: number };
  database: { status: string; name: string; collections: Array<{ name: string; count: number }> };
}

export type WorkspaceStatus = 'NOT_STARTED' | 'PENDING' | 'PROVISIONING' | 'READY' | 'WAITING_CAPACITY' | 'FAILED_NEEDS_REVIEW' | 'LEGACY_SHARED';
export type JobStatus = 'PENDING' | 'PROVISIONING' | 'COMPLETED' | 'WAITING_CAPACITY' | 'FAILED_NEEDS_REVIEW';

/** Safe view of a provisioning job (no secrets, no connection strings). */
export interface ProvisioningJobView {
  id: string;
  tenantId: string;
  tenantName: string | null;
  type: string;
  status: JobStatus;
  currentStep: string | null;
  stepNumber: number;
  totalSteps: number;
  attempts: number;
  maxAttempts: number;
  errorCode: string | null;
  /** Atlas's own reason for the last failure (HTTP status, Atlas errorCode, which call). */
  atlasError: { status: number | null; code: string | null; operation: string | null } | null;
  nextRetryAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  leased: boolean;
  /** Background removal of a failed job's Atlas resources. */
  cleanup: {
    status: 'NONE' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
    step: string | null;
    stepNumber: number;
    totalSteps: number;
    attempts: number;
    errorCode: string | null;
    requestedAt: string | null;
    nextAttemptAt: string | null;
    completedAt: string | null;
  };
}

/** One entry of a client's audit trail (GET /v1/platform/tenants/:id/audit). */
export interface AuditEntry {
  id: string;
  action: string;
  at: string;
  actor: { kind: string; id: string | null; name: string | null };
  metadata: Record<string, unknown>;
}

export interface TenantInfrastructure {
  workspaceStatus: WorkspaceStatus;
  /** Whether the client's lifecycle allows provisioning now (the backend re-checks every request). */
  provisioning: { allowed: boolean; reason: string | null };
  readyAt: string | null;
  databaseName: string | null;
  databaseUser: string | null;
  hasDatabaseCredential: boolean;
  migration: { status: string; verifiedAt?: string | null; switchedAt?: string | null; collections?: { name: string; sourceCount: number; copiedCount: number; verified: boolean }[] } | null;
  organization: { id: string; atlasOrgId: string; name: string } | null;
  project: { id: string; atlasProjectId: string | null; name: string; status: string } | null;
  cluster: { id: string; name: string; tier: string; provider: string; region: string; stateName: string; connectionStatus: string; mongoVersion: string | null } | null;
  jobs: ProvisioningJobView[];
}

export interface AtlasOrganizationView {
  id: string;
  atlasOrgId: string;
  name: string;
  environment: string;
  status: 'ACTIVE' | 'FULL' | 'DISABLED';
  projectCount: number;
  projectSoftLimit: number;
  remainingSlots: number;
  serviceAccountClientId: string | null;
  hasServiceAccountSecret: boolean;
  /** True only for the organization in the backend's ATLAS_ORG_ID; the only one provisioning uses. */
  usedForProvisioning: boolean;
  createdAt: string;
}

export interface MemberView {
  id: string;
  user: { id: string; name: string; email: string; status: string; lastLoginAt: string | null } | null;
  role: string;
  status: 'invited' | 'active' | 'suspended' | 'disabled';
  joinedAt: string | null;
  permissions: string[];
}

export interface InvitationView {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  emailStatus: string;
  sendCount: number;
  createdAt: string;
  acceptedAt: string | null;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  code?: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
  errors?: Array<{ field: string; message: string }>;
}
