/**
 * Who is signed in to the panel: a super admin (everything) or Insuraa staff (a sales executive:
 * dashboard, their clients, follow-ups, settings). The backend enforces this on every request;
 * here it only decides what to show and where to send a staff member who opens another page.
 */
import { User } from '@/types';

export const isSuperAdmin = (user?: User | null): boolean => !!user?.isSuperAdmin;
export const isStaff = (user?: User | null): boolean => !!user && !user.isSuperAdmin && !!user.platformRole;

/** Pages a staff member may open (prefixes). */
const STAFF_PAGES = [/^\/$/, /^\/clients(\/|$)/, /^\/follow-ups(\/|$)/, /^\/settings(\/|$)/];
export const staffMayOpen = (path: string): boolean => STAFF_PAGES.some((rx) => rx.test(path));

/** Where a client's page is for this user (staff use the CRM view of the client). */
export const clientHref = (user: User | null | undefined, id: string): string => (isStaff(user) ? `/clients/${id}` : `/tenants/${id}`);
