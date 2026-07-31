import { useState } from 'react';
import { api } from '../lib/api';
import { useAsync, useUsers } from '../lib/hooks';
import { relativeTime, titleCase } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  PageHeader,
  Select,
  Spinner,
  statusTone,
} from '../components/ui';

/**
 * Admin view of the background pipeline. Nothing here is a shortcut around the
 * queue — both buttons enqueue real jobs that the worker picks up, which is
 * what makes the background flow demonstrable on demand.
 */
export function Jobs() {
  const users = useUsers();
  const { data, loading, error, refresh } = useAsync(() => api.jobs(), []);
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [actionError, setActionError] = useState(null);

  const run = async (label, fn) => {
    setBusy(true);
    setActionError(null);
    setMessage(null);
    try {
      const result = await fn();
      setMessage(`${label}: ${JSON.stringify(result)}`);
      // Give the worker a beat to drain before re-reading the table.
      setTimeout(refresh, 700);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const counts = data?.counts ?? {};

  return (
    <>
      <PageHeader
        title="Background jobs"
        subtitle="Durable queue. Assignment writes enqueue a job in the same transaction; the worker turns it into a notification."
        actions={<Button onClick={refresh}>Refresh</Button>}
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {['PENDING', 'PROCESSING', 'DONE', 'FAILED'].map((status) => (
          <Card key={status} className="px-4 py-3">
            <p className="text-[11.5px] font-medium uppercase tracking-wide text-slate-500">
              {titleCase(status)}
            </p>
            <p className="mt-1 text-[22px] font-semibold leading-none text-slate-900">
              {counts[status] ?? 0}
            </p>
          </Card>
        ))}
      </div>

      <Card className="mb-4 p-4">
        <h2 className="text-[13.5px] font-semibold text-slate-900">Trigger a background flow</h2>
        <p className="mt-1 text-[12.5px] text-slate-500">
          Use these to demo the background process without waiting for the timer.
        </p>

        <div className="mt-3.5 flex flex-wrap items-end gap-2.5">
          <div className="w-[240px]">
            <Field label="Send a portfolio digest to">
              <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Select a user…</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.assignmentCount} assigned)
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Button
            variant="primary"
            disabled={busy || !userId}
            onClick={() => run('Digest queued', () => api.queueDigest(userId))}
          >
            Queue digest job
          </Button>
          <Button disabled={busy} onClick={() => run('Sweep complete', () => api.runSweep())}>
            Run follow-up sweep
          </Button>
        </div>

        {message && (
          <p className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 font-mono text-[12px] text-emerald-800">
            {message}
          </p>
        )}
        {actionError && <div className="mt-3"><ErrorText>{actionError}</ErrorText></div>}
      </Card>

      <ErrorText>{error}</ErrorText>

      <Card className="overflow-hidden">
        <header className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-[13.5px] font-semibold text-slate-900">Recent jobs</h2>
        </header>
        {loading ? (
          <div className="flex justify-center py-14">
            <Spinner className="h-6 w-6" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="th">Type</th>
                  <th className="th">Status</th>
                  <th className="th">Attempts</th>
                  <th className="th">Run at</th>
                  <th className="th">Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.items ?? []).map((job) => (
                  <tr key={job.id}>
                    <td className="td font-medium text-slate-800">{titleCase(job.type)}</td>
                    <td className="td">
                      <Badge tone={statusTone(job.status)}>{titleCase(job.status)}</Badge>
                      {job.lastError && (
                        <p className="mt-1 max-w-[220px] truncate text-[11.5px] text-red-600">
                          {job.lastError}
                        </p>
                      )}
                    </td>
                    <td className="td tabular-nums">
                      {job.attempts}/{job.maxAttempts}
                    </td>
                    <td className="td whitespace-nowrap text-[12.5px]">
                      {relativeTime(job.runAt)}
                    </td>
                    <td className="td">
                      <code className="block max-w-[280px] truncate rounded bg-slate-50 px-1.5 py-0.5 font-mono text-[11.5px] text-slate-600">
                        {JSON.stringify(job.payload)}
                      </code>
                    </td>
                  </tr>
                ))}
                {(data?.items ?? []).length === 0 && (
                  <tr>
                    <td className="td py-8 text-center text-slate-500" colSpan={5}>
                      No jobs recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
