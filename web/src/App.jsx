import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { Spinner } from './components/ui';
import { useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { Companies } from './pages/Companies';
import { CompanyDetail } from './pages/CompanyDetail';
import { ContactDetail } from './pages/ContactDetail';
import { Contacts } from './pages/Contacts';
import { Dashboard } from './pages/Dashboard';
import { Jobs } from './pages/Jobs';
import { Login } from './pages/Login';
import { MyBook } from './pages/MyBook';
import { Notifications } from './pages/Notifications';

function Protected({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AdminOnly({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <Protected>
            {/* The socket only exists inside the authenticated tree. */}
            <NotificationProvider>
              <AppShell />
            </NotificationProvider>
          </Protected>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="companies" element={<Companies />} />
        <Route path="companies/:id" element={<CompanyDetail />} />
        <Route path="contacts" element={<Contacts />} />
        <Route path="contacts/:id" element={<ContactDetail />} />
        <Route path="my-book" element={<MyBook />} />
        <Route path="notifications" element={<Notifications />} />
        <Route
          path="jobs"
          element={
            <AdminOnly>
              <Jobs />
            </AdminOnly>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
