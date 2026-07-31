import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync, useMeta } from '../lib/hooks';
import { dateTime, titleCase } from '../lib/format';
import {
  Badge,
  Card,
  EmptyState,
  ErrorText,
  PageHeader,
  Spinner,
  statusTone,
} from '../components/ui';

/** Everything the signed-in user has been assigned, whatever the record type. */
export function MyBook() {
  const meta = useMeta();
  const { data, loading, error } = useAsync(() => api.myAssignments(), []);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const items = data?.items ?? [];
  const companies = items.filter((item) => item.entityType === 'COMPANY');
  const contacts = items.filter((item) => item.entityType === 'CONTACT');

  return (
    <>
      <PageHeader
        title="My book"
        subtitle="Records you own or collaborate on. Assignments are made by an admin."
      />

      <ErrorText>{error}</ErrorText>

      {items.length === 0 ? (
        <Card>
          <EmptyState
            title="Nothing assigned yet"
            description="When an admin assigns you a company or a contact you will get a live notification and it will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Section
            title="Companies"
            items={companies}
            meta={meta}
            render={(assignment) => ({
              name: assignment.company?.name,
              to: `/companies/${assignment.company?.id}`,
              secondary: assignment.company?.industry ?? '—',
              status: assignment.company?.status,
            })}
          />
          <Section
            title="Contacts"
            items={contacts}
            meta={meta}
            render={(assignment) => ({
              name: assignment.contact
                ? `${assignment.contact.firstName} ${assignment.contact.lastName}`
                : null,
              to: `/contacts/${assignment.contact?.id}`,
              secondary: assignment.contact?.title ?? '—',
              status: assignment.contact?.status,
            })}
          />
        </div>
      )}
    </>
  );
}

function Section({ title, items, render, meta }) {
  if (items.length === 0) return null;

  return (
    <Card className="overflow-hidden">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-[13.5px] font-semibold text-slate-900">{title}</h2>
        <span className="text-[12px] text-slate-500">{items.length}</span>
      </header>
      <ul className="divide-y divide-slate-100">
        {items.map((assignment) => {
          const view = render(assignment);
          if (!view.name) return null;
          return (
            <li key={assignment.id}>
              <Link
                to={view.to}
                className="flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-slate-50"
              >
                <div className="min-w-[160px] flex-1">
                  <p className="truncate text-[13px] font-medium text-slate-900">{view.name}</p>
                  <p className="truncate text-[12px] text-slate-500">{view.secondary}</p>
                </div>
                {view.status && (
                  <Badge tone={statusTone(view.status)}>{titleCase(view.status)}</Badge>
                )}
                <Badge tone={statusTone(assignment.role)}>
                  {meta?.assignmentRoleLabels?.[assignment.role] ?? titleCase(assignment.role)}
                </Badge>
                <span className="hidden w-[150px] text-right text-[12px] text-slate-400 sm:block">
                  {dateTime(assignment.createdAt)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
