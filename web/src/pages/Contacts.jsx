import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync, useMeta } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { titleCase } from '../lib/format';
import { IconPlus, IconSearch } from '../components/icons';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorText,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Spinner,
  statusTone,
} from '../components/ui';

const BLANK = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  title: '',
  status: 'LEAD',
  companyId: '',
};

export function Contacts() {
  const { isAdmin } = useAuth();
  const meta = useMeta();
  const [params, setParams] = useSearchParams();
  const companyId = params.get('companyId') ?? '';
  const [query, setQuery] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [open, setOpen] = useState(false);

  const companies = useAsync(() => api.companies(), []);
  const { data, loading, error, refresh } = useAsync(
    () => api.contacts({ q: query, companyId, mine: mineOnly ? 'true' : '' }),
    [query, companyId, mineOnly],
  );

  const items = data?.items ?? [];
  const companyOptions = companies.data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Contacts"
        subtitle={
          isAdmin
            ? 'Every person tracked in the workspace.'
            : 'Contacts you are assigned to, plus those at your accounts.'
        }
        actions={
          isAdmin && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              <IconPlus size={16} /> New contact
            </Button>
          )
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <IconSearch
            size={16}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or email…"
            className="pl-8"
          />
        </div>
        <Select
          value={companyId}
          onChange={(e) => {
            const value = e.target.value;
            setParams(value ? { companyId: value } : {});
          }}
          className="w-[200px]"
        >
          <option value="">All companies</option>
          {companyOptions.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </Select>
        <Button
          variant={mineOnly ? 'primary' : 'secondary'}
          onClick={() => setMineOnly((value) => !value)}
        >
          Assigned to me
        </Button>
      </div>

      <ErrorText>{error}</ErrorText>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner className="h-6 w-6" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No contacts match"
            description="Try clearing the filters, or create a contact and assign an owner."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="th">Name</th>
                  <th className="th">Company</th>
                  <th className="th">Status</th>
                  <th className="th">Contact</th>
                  <th className="th">Assigned team</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((contact) => (
                  <tr key={contact.id} className="transition hover:bg-slate-50">
                    <td className="td">
                      <Link
                        to={`/contacts/${contact.id}`}
                        className="font-medium text-slate-900 hover:text-accent-600"
                      >
                        {contact.firstName} {contact.lastName}
                      </Link>
                      <p className="text-[12px] text-slate-500">{contact.title ?? '—'}</p>
                    </td>
                    <td className="td">
                      {contact.company ? (
                        <Link
                          to={`/companies/${contact.company.id}`}
                          className="text-[13px] text-slate-700 hover:text-accent-600"
                        >
                          {contact.company.name}
                        </Link>
                      ) : (
                        <span className="text-[12.5px] text-slate-400">—</span>
                      )}
                    </td>
                    <td className="td">
                      <Badge tone={statusTone(contact.status)}>{titleCase(contact.status)}</Badge>
                    </td>
                    <td className="td">
                      <p className="text-[12.5px]">{contact.email ?? '—'}</p>
                      <p className="text-[12px] text-slate-500">{contact.phone ?? ''}</p>
                    </td>
                    <td className="td">
                      {contact.assignments.length === 0 ? (
                        <span className="text-[12.5px] text-slate-400">Unassigned</span>
                      ) : (
                        <div className="flex -space-x-1.5">
                          {contact.assignments.slice(0, 4).map((assignment) => (
                            <span key={assignment.id} className="rounded-full ring-2 ring-white">
                              <Avatar name={assignment.user.name} size="sm" />
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ContactModal
        open={open}
        meta={meta}
        companies={companyOptions}
        onClose={() => setOpen(false)}
        onSaved={async () => {
          setOpen(false);
          await refresh();
        }}
      />
    </>
  );
}

function ContactModal({ open, onClose, onSaved, meta, companies }) {
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.createContact(form);
      setForm(BLANK);
      await onSaved();
    } catch (err) {
      setError(err.details?.[0] ? `${err.details[0].field}: ${err.details[0].message}` : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New contact"
      description="Link the contact to a company, then assign an owner from its detail page."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={save}
            disabled={busy || !form.firstName.trim() || !form.lastName.trim()}
          >
            {busy ? 'Creating…' : 'Create contact'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="First name">
          <Input value={form.firstName} onChange={set('firstName')} autoFocus />
        </Field>
        <Field label="Last name">
          <Input value={form.lastName} onChange={set('lastName')} />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Phone">
          <Input value={form.phone} onChange={set('phone')} />
        </Field>
        <Field label="Job title">
          <Input value={form.title} onChange={set('title')} placeholder="VP Operations" />
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={set('status')}>
            {(meta?.contactStatuses ?? []).map((value) => (
              <option key={value} value={value}>
                {titleCase(value)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Company">
            <Select value={form.companyId} onChange={set('companyId')}>
              <option value="">No company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
      {error && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}
    </Modal>
  );
}
