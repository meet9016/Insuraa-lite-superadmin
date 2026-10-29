export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'AGENT' | 'STAFF';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CustomerStatus = 'Lead' | 'Active' | 'Inactive';

export interface Customer {
  _id: string;
  name: string;
  email: string;
  phone: string;
  dateOfBirth?: string;
  gender?: 'Male' | 'Female' | 'Other';
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  };
  status: CustomerStatus;
  notes?: string;
  createdBy?: {
    _id: string;
    name: string;
    email: string;
    role?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  users: {
    total: number;
    superAdmins: number;
    admins: number;
    agents: number;
    staff: number;
    active: number;
    inactive: number;
  };
  customers: {
    total: number;
    byStatus: {
      Lead: number;
      Active: number;
      Inactive: number;
    };
  };
  recentUsers: User[];
  recentCustomers: Customer[];
  system: {
    nodeVersion: string;
    uptimeSeconds: number;
    memoryUsageMb: {
      heapUsed: number;
      heapTotal: number;
      rss: number;
    };
    databaseStatus: string;
  };
}

export interface SystemInfo {
  server: {
    nodeVersion: string;
    platform: string;
    arch: string;
    uptimeSeconds: number;
    pid: number;
  };
  memory: {
    heapUsedMb: number;
    heapTotalMb: number;
    rssMb: number;
    externalMb: number;
  };
  database: {
    readyState: number;
    status: string;
    name: string;
    host: string;
    port: number;
    collections: Array<{ name: string; count: number }>;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
  errors?: Array<{ field: string; message: string }>;
}

