import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { dateTime, titleCase } from '../lib/format';
import { AssignPanel } from '../components/AssignPanel';
import { Badge, Card, ErrorText, PageHeader, Spinner, statusTone } from '../components/ui';

const Detail = ({ label, children }) => (
  <div>
    <dt className="text-[11.5px] font-medium uppercase tracking-wide text-slate-500">{label}</dt>
    <dd className="mt-1 break-words text-[13.5px] text-slate-800">{children}</dd>
  </div>
);

export function ContactDetail() {
  const { id } = useParams();
  const { data, loading, error, refresh } = useAsync(() => api.contact(id), [id]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (error) return <ErrorText>{error}</ErrorText>;

  const { contact } = data;
  const fullName = `${contact.firstName} ${contact.lastName}`;

  return (
    <>
      <Link
        to="/contacts"
        className="mb-3 inline-block text-[12.5px] font-medium text-slate-500 hover:text-slate-800"
      >
        ← Contacts
      </Link>

      <PageHeader
        title={fullName}
        subtitle={contact.title ?? 'No job title on record'}
        actions={<Badge tone={statusTone(contact.status)}>{titleCase(contact.status)}</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Card className="p-4">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Detail label="Email">{contact.email ?? '—'}</Detail>
            <Detail label="Phone">{contact.phone ?? '—'}</Detail>
            <Detail label="Company">
              {contact.company ? (
                <Link
                  to={`/companies/${contact.company.id}`}
                  className="text-accent-600 hover:text-accent-700"
                >
                  {contact.company.name}
                </Link>
              ) : (
                '—'
              )}
            </Detail>
            <Detail label="Created">{dateTime(contact.createdAt)}</Detail>
            <Detail label="Created by">{contact.createdBy?.name ?? 'System'}</Detail>
            <Detail label="Last updated">{dateTime(contact.updatedAt)}</Detail>
          </dl>
        </Card>

        <AssignPanel
          entityType="CONTACT"
          entityId={contact.id}
          assignments={contact.assignments}
          onChanged={refresh}
        />
      </div>
    </>
  );
}
