// Single source of truth for the enum-like string columns (SQLite + Prisma has
// no native enums). The web client imports the same vocabulary via /api/meta.

export const USER_ROLES = ['ADMIN', 'MEMBER'];

export const ENTITY_TYPES = ['COMPANY', 'CONTACT'];

export const ASSIGNMENT_ROLES = ['OWNER', 'ACCOUNT_MANAGER', 'COLLABORATOR', 'VIEWER'];

export const ASSIGNMENT_ROLE_LABELS = {
  OWNER: 'Owner',
  ACCOUNT_MANAGER: 'Account manager',
  COLLABORATOR: 'Collaborator',
  VIEWER: 'Viewer',
};

export const COMPANY_STATUSES = ['PROSPECT', 'ACTIVE', 'CHURNED'];

export const CONTACT_STATUSES = ['LEAD', 'QUALIFIED', 'CUSTOMER', 'INACTIVE'];

export const NOTIFICATION_TYPES = [
  'ASSIGNMENT_CREATED',
  'ASSIGNMENT_ROLE_CHANGED',
  'ASSIGNMENT_REMOVED',
  'FOLLOW_UP_REMINDER',
  'DIGEST',
];

export const JOB_TYPES = ['ASSIGNMENT_NOTIFY', 'FOLLOW_UP_REMINDER', 'DAILY_DIGEST'];
