import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync, useMeta } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { currency, titleCase } from '../lib/format';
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
  Textarea,
  statusTone,
} from '../components/ui';

const BLANK = { name: '', domain: '', industry: '', status: 'PROSPECT', annualValue: 0, notes: '' };

export function Companies() {
  const { isAdmin } = useAuth();
  const meta = useMeta();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [open, setOpen] = useState(false);

  const { data, loading, error, refresh } = useAsync(
    () => api.companies({ q: query, status, mine: mineOnly ? 'true' : '' }),
    [query, status, mineOnly],
  );

  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Companies"
        subtitle={isAdmin ? 'All accounts in the workspace.' : 'Accounts you are assigned to.'}
        actions={
          isAdmin && (
            <Button variant="primary" onClick={() => setOpen(true)}>
              <IconPlus size={16} /> New company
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
            placeholder="Search companies…"
            className="pl-8"
          />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-[150px]">
          <option value="">All statuses</option>
          {(meta?.companyStatuses ?? []).map((value) => (
            <option key={value} value={value}>
              {titleCase(value)}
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
            title="No companies match"
            description={
              isAdmin
                ? 'Adjust the filters, or create a company to start assigning owners.'
                : 'You have not been assigned to any company yet.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="th">Company</th>
                  <th className="th">Status</th>
                  <th className="th">Annual value</th>
                  <th className="th">Contacts</th>
                  <th className="th">Assigned team</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((company) => (
                  <tr key={company.id} className="transition hover:bg-slate-50">
                    <td className="td">
                      <Link
                        to={`/companies/${company.id}`}
                        className="font-medium text-slate-900 hover:text-accent-600"
                      >
                        {company.name}
                      </Link>
                      <p className="text-[12px] text-slate-500">
                        {company.domain ?? '—'}
                        {company.industry ? ` · ${company.industry}` : ''}
                      </p>
                    </td>
                    <td className="td">
                      <Badge tone={statusTone(company.status)}>{titleCase(company.status)}</Badge>
                    </td>
                    <td className="td tabular-nums">{currency(company.annualValue)}</td>
                    <td className="td tabular-nums">{company.contactCount}</td>
                    <td className="td">
                      {company.assignments.length === 0 ? (
                        <span className="text-[12.5px] text-slate-400">Unassigned</span>
                      ) : (
                        <div className="flex -space-x-1.5">
                          {company.assignments.slice(0, 4).map((assignment) => (
                            <span key={assignment.id} className="ring-2 ring-white rounded-full">
                              <Avatar name={assignment.user.name} size="sm" />
                            </span>
                          ))}
                          {company.assignments.length > 4 && (
                            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[11px] font-medium text-slate-600 ring-2 ring-white">
                              +{company.assignments.length - 4}
                            </span>
                          )}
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

      <CompanyModal
        open={open}
        meta={meta}
        onClose={() => setOpen(false)}
        onSaved={async () => {
          setOpen(false);
          await refresh();
        }}
      />
    </>
  );
}

function CompanyModal({ open, onClose, onSaved, meta }) {
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.createCompany({ ...form, annualValue: Number(form.annualValue) || 0 });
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
      title="New company"
      description="Create the account, then assign an owner from its detail page."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={busy || !form.name.trim()}>
            {busy ? 'Creating…' : 'Create company'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Name">
            <Input value={form.name} onChange={set('name')} placeholder="Acme Corp" autoFocus />
          </Field>
        </div>
        <Field label="Domain">
          <Input value={form.domain} onChange={set('domain')} placeholder="acme.com" />
        </Field>
        <Field label="Industry">
          <Input value={form.industry} onChange={set('industry')} placeholder="Manufacturing" />
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={set('status')}>
            {(meta?.companyStatuses ?? []).map((value) => (
              <option key={value} value={value}>
                {titleCase(value)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Annual value (USD)">
          <Input type="number" min="0" value={form.annualValue} onChange={set('annualValue')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Notes">
            <Textarea rows={3} value={form.notes} onChange={set('notes')} />
          </Field>
        </div>
      </div>
      {error && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}
    </Modal>
  );
}
