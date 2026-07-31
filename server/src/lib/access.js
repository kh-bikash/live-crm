/**
 * Record-level visibility.
 *
 * ADMINs see the whole workspace. MEMBERs see only what they are assigned to —
 * plus the contacts that belong to a company they are assigned to, which is how
 * account ownership works in practice.
 */

export const isAdmin = (user) => user.role === 'ADMIN';

export const companyScope = (user) =>
  isAdmin(user) ? {} : { assignments: { some: { userId: user.id } } };

export const contactScope = (user) =>
  isAdmin(user)
    ? {}
    : {
        OR: [
          { assignments: { some: { userId: user.id } } },
          { company: { assignments: { some: { userId: user.id } } } },
        ],
      };
