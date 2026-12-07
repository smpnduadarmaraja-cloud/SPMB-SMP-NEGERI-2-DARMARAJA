import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ToastContainer } from './components/ToastContainer';
import { HomePage } from './pages/HomePage';
import { RegisterPage } from './pages/RegisterPage';
import { StatusPage } from './pages/StatusPage';
import { AnnouncementPage } from './pages/AnnouncementPage';
import { AdminPage } from './pages/AdminPage';

function AppShell() {
  const { activePage } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <Header />
      <div className="flex-1">
        {activePage === 'home' && <HomePage />}
        {activePage === 'register' && <RegisterPage />}
        {activePage === 'status' && <StatusPage />}
        {activePage === 'announcement' && <AnnouncementPage />}
        {activePage === 'admin' && <AdminPage />}
      </div>
      {activePage !== 'admin' && <Footer />}
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
