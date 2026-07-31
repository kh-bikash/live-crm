import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { currency, relativeTime, titleCase } from '../lib/format';
import { Badge, Card, PageHeader, Spinner, statusTone } from '../components/ui';

const Stat = ({ label, value, hint }) => (
  <Card className="px-4 py-3.5">
    <p className="text-[11.5px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
    <p className="mt-1.5 text-[24px] font-semibold leading-none tracking-[-0.02em] text-slate-900">
      {value}
    </p>
    {hint && <p className="mt-1.5 text-[12px] text-slate-500">{hint}</p>}
  </Card>
);

export function Dashboard() {
  const { user, isAdmin } = useAuth();
  const { unreadCount } = useNotifications();

  const companies = useAsync(() => api.companies(), []);
  const contacts = useAsync(() => api.contacts(), []);
  const mine = useAsync(() => api.myAssignments(), []);

  const loading = companies.loading || contacts.loading || mine.loading;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const companyList = companies.data?.items ?? [];
  const contactList = contacts.data?.items ?? [];
  const assignments = mine.data?.items ?? [];
  const pipeline = companyList.reduce((sum, company) => sum + (company.annualValue ?? 0), 0);
  const unassigned = companyList.filter((company) => company.assignments.length === 0);

  return (
    <>
      <PageHeader
        title={`Welcome back, ${user.name.split(' ')[0]}`}
        subtitle={
          isAdmin
            ? 'Workspace overview. As an admin you can see and assign every record.'
            : 'Your view is scoped to the records you are assigned to.'
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Companies" value={companyList.length} hint={`${currency(pipeline)} annual value`} />
        <Stat label="Contacts" value={contactList.length} />
        <Stat
          label="Assigned to you"
          value={assignments.length}
          hint={`${assignments.filter((a) => a.role === 'OWNER').length} as owner`}
        />
        <Stat label="Unread notifications" value={unreadCount} />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-[13.5px] font-semibold text-slate-900">Your assignments</h2>
            <Link to="/my-book" className="text-[12px] font-medium text-accent-600 hover:text-accent-700">
              View all
            </Link>
          </header>
          <ul className="divide-y divide-slate-100">
            {assignments.length === 0 && (
              <li className="px-4 py-8 text-center text-[13px] text-slate-500">
                Nothing assigned to you yet.
              </li>
            )}
            {assignments.slice(0, 5).map((assignment) => {
              const isCompany = assignment.entityType === 'COMPANY';
              const record = isCompany ? assignment.company : assignment.contact;
              if (!record) return null;
              const name = isCompany
                ? record.name
                : `${record.firstName} ${record.lastName}`;
              return (
                <li key={assignment.id}>
                  <Link
                    to={`${isCompany ? '/companies' : '/contacts'}/${record.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-slate-900">{name}</p>
                      <p className="text-[12px] text-slate-500">
                        {isCompany ? 'Company' : 'Contact'} · assigned {relativeTime(assignment.createdAt)}
                      </p>
                    </div>
                    <Badge tone={statusTone(assignment.role)}>{titleCase(assignment.role)}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="overflow-hidden">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-[13.5px] font-semibold text-slate-900">
              {isAdmin ? 'Needs an owner' : 'Recent companies'}
            </h2>
            <Link to="/companies" className="text-[12px] font-medium text-accent-600 hover:text-accent-700">
              View all
            </Link>
          </header>
          <ul className="divide-y divide-slate-100">
            {(isAdmin ? unassigned : companyList).slice(0, 5).map((company) => (
              <li key={company.id}>
                <Link
                  to={`/companies/${company.id}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-slate-900">{company.name}</p>
                    <p className="text-[12px] text-slate-500">
                      {company.industry ?? 'Uncategorised'} · {company.contactCount} contacts
                    </p>
                  </div>
                  <Badge tone={statusTone(company.status)}>{titleCase(company.status)}</Badge>
                </Link>
              </li>
            ))}
            {(isAdmin ? unassigned : companyList).length === 0 && (
              <li className="px-4 py-8 text-center text-[13px] text-slate-500">
                {isAdmin ? 'Every company has an owner.' : 'No companies visible to you yet.'}
              </li>
            )}
          </ul>
        </Card>
      </div>
    </>
  );
}
