import { useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useMeta, useUsers } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { relativeTime, titleCase } from '../lib/format';
import { Avatar, Badge, Button, ErrorText, Field, Select, statusTone } from './ui';

/**
 * Ownership panel for a company or contact.
 *
 * Admins assign/remove here; members see the roster read-only. Assigning
 * triggers the server-side notification pipeline — the assignee's browser gets
 * a toast within a second, this browser only gets the updated roster.
 */
export function AssignPanel({ entityType, entityId, assignments = [], onChanged }) {
  const { isAdmin, user } = useAuth();
  const meta = useMeta();
  const users = useUsers();

  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('OWNER');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const assignedIds = useMemo(() => new Set(assignments.map((a) => a.userId)), [assignments]);
  const available = users.filter((candidate) => !assignedIds.has(candidate.id));

  const submit = async () => {
    if (!userId) {
      setError('Pick a team member first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.assign({ userId, entityType, entityId, role });
      setUserId('');
      await onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (assignmentId) => {
    setBusy(true);
    setError(null);
    try {
      await api.unassign(assignmentId);
      await onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-[13.5px] font-semibold text-slate-900">Assigned team</h2>
        <span className="text-[12px] text-slate-500">
          {assignments.length} {assignments.length === 1 ? 'person' : 'people'}
        </span>
      </header>

      <ul className="divide-y divide-slate-100">
        {assignments.length === 0 && (
          <li className="px-4 py-6 text-center text-[13px] text-slate-500">
            Nobody is assigned to this record yet.
          </li>
        )}
        {assignments.map((assignment) => (
          <li key={assignment.id} className="flex items-center gap-3 px-4 py-3">
            <Avatar name={assignment.user.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-slate-900">
                {assignment.user.name}
                {assignment.user.id === user.id && (
                  <span className="ml-1.5 text-[11.5px] font-normal text-slate-400">(you)</span>
                )}
              </p>
              <p className="truncate text-[12px] text-slate-500">{assignment.user.email}</p>
            </div>
            <Badge tone={statusTone(assignment.role)}>
              {meta?.assignmentRoleLabels?.[assignment.role] ?? titleCase(assignment.role)}
            </Badge>
            {assignment.createdAt && (
              <span className="hidden text-[11.5px] text-slate-400 sm:inline">
                {relativeTime(assignment.createdAt)}
              </span>
            )}
            {isAdmin && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => remove(assignment.id)}
                className="text-slate-400 hover:text-red-600"
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>

      {isAdmin && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-3.5">
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="min-w-[190px] flex-1">
              <Field label="Assign to">
                <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                  <option value="">Select a team member…</option>
                  {available.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name} — {candidate.title ?? candidate.role}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="w-[190px]">
              <Field label="Role">
                <Select value={role} onChange={(e) => setRole(e.target.value)}>
                  {(meta?.assignmentRoles ?? []).map((value) => (
                    <option key={value} value={value}>
                      {meta.assignmentRoleLabels[value]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button variant="primary" onClick={submit} disabled={busy}>
              {busy ? 'Assigning…' : 'Assign'}
            </Button>
          </div>
          <p className="mt-2 text-[12px] text-slate-500">
            The assignee is notified instantly. Assigning someone who is already on this record
            updates their role.
          </p>
          {error && <div className="mt-2"><ErrorText>{error}</ErrorText></div>}
        </div>
      )}
    </section>
  );
}
