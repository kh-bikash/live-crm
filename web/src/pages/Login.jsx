import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, ErrorText, Field, Input } from '../components/ui';

// Seeded accounts — shown as one-click buttons so a reviewer can open two
// browsers and be signed in as two different people in seconds.
const DEMO_ACCOUNTS = [
  { email: 'admin@livecrm.test', name: 'Ava Reyes', role: 'Admin' },
  { email: 'daniel@livecrm.test', name: 'Daniel Okafor', role: 'Member' },
  { email: 'mei@livecrm.test', name: 'Mei Tanaka', role: 'Member' },
  { email: 'sofia@livecrm.test', name: 'Sofia Marchetti', role: 'Member' },
];

export function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@livecrm.test');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim().toLowerCase(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-900 text-[14px] font-bold text-white">
            LC
          </span>
          <div>
            <p className="text-[15px] font-semibold leading-tight text-slate-900">Live CRM</p>
            <p className="text-[12px] leading-tight text-slate-500">Accounts &amp; assignments</p>
          </div>
        </div>

        <div className="card p-6">
          <h1 className="text-[17px] font-semibold text-slate-900">Sign in</h1>
          <p className="mt-1 text-[13px] text-slate-500">
            Use one of the seeded accounts below to explore the demo.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="Email">
              <Input
                type="email"
                value={email}
                autoComplete="username"
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                value={password}
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>

            <ErrorText>{error}</ErrorText>

            <Button type="submit" variant="primary" disabled={busy} className="w-full">
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </div>

        <div className="mt-4 card p-4">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Demo accounts · password123
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword('password123');
                }}
                className="rounded-md border border-slate-200 px-2.5 py-2 text-left transition hover:border-slate-300 hover:bg-slate-50"
              >
                <span className="block truncate text-[12.5px] font-medium text-slate-800">
                  {account.name}
                </span>
                <span className="block text-[11px] text-slate-500">{account.role}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
