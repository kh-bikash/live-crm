import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { currency, dateTime, titleCase } from '../lib/format';
import { AssignPanel } from '../components/AssignPanel';
import { Badge, Card, ErrorText, PageHeader, Spinner, statusTone } from '../components/ui';

const Detail = ({ label, children }) => (
  <div>
    <dt className="text-[11.5px] font-medium uppercase tracking-wide text-slate-500">{label}</dt>
    <dd className="mt-1 text-[13.5px] text-slate-800">{children}</dd>
  </div>
);

export function CompanyDetail() {
  const { id } = useParams();
  const { data, loading, error, refresh } = useAsync(() => api.company(id), [id]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (error) return <ErrorText>{error}</ErrorText>;

  const { company } = data;

  return (
    <>
      <Link
        to="/companies"
        className="mb-3 inline-block text-[12.5px] font-medium text-slate-500 hover:text-slate-800"
      >
        ← Companies
      </Link>

      <PageHeader
        title={company.name}
        subtitle={[company.domain, company.industry].filter(Boolean).join(' · ') || 'No details yet'}
        actions={<Badge tone={statusTone(company.status)}>{titleCase(company.status)}</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <Card className="p-4">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Detail label="Annual value">{currency(company.annualValue)}</Detail>
              <Detail label="Contacts">{company.contacts.length}</Detail>
              <Detail label="Created">{dateTime(company.createdAt)}</Detail>
              <Detail label="Created by">{company.createdBy?.name ?? 'System'}</Detail>
            </dl>
            {company.notes && (
              <p className="mt-4 border-t border-slate-100 pt-3 text-[13px] leading-relaxed text-slate-600">
                {company.notes}
              </p>
            )}
          </Card>

          <Card className="overflow-hidden">
            <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-slate-900">Contacts</h2>
              <Link
                to={`/contacts?companyId=${company.id}`}
                className="text-[12px] font-medium text-accent-600 hover:text-accent-700"
              >
                Open in contacts
              </Link>
            </header>
            <ul className="divide-y divide-slate-100">
              {company.contacts.length === 0 && (
                <li className="px-4 py-8 text-center text-[13px] text-slate-500">
                  No contacts linked to this company.
                </li>
              )}
              {company.contacts.map((contact) => (
                <li key={contact.id}>
                  <Link
                    to={`/contacts/${contact.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-slate-900">
                        {contact.firstName} {contact.lastName}
                      </p>
                      <p className="truncate text-[12px] text-slate-500">
                        {contact.title ?? '—'}
                        {contact.email ? ` · ${contact.email}` : ''}
                      </p>
                    </div>
                    <Badge tone={statusTone(contact.status)}>{titleCase(contact.status)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <AssignPanel
          entityType="COMPANY"
          entityId={company.id}
          assignments={company.assignments}
          onChanged={refresh}
        />
      </div>
    </>
  );
}
