import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { Header } from './components/Header';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ReceptionistDashboard } from './pages/receptionist/ReceptionistDashboard';
import { DoctorDashboard } from './pages/doctor/DoctorDashboard';
import { Activity } from 'lucide-react';

const MainApp: React.FC = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-teal-500/20 text-teal-400 flex items-center justify-center animate-pulse">
          <Activity className="w-7 h-7 animate-spin" />
        </div>
        <div className="text-center">
          <h2 className="text-base font-bold tracking-tight text-white">MEDFLOW</h2>
          <p className="text-xs text-slate-400 mt-1">Authenticating Clinical Session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans antialiased">
      <Header />
      <div className="flex-1 flex flex-col">
        {user.role === 'admin' && <AdminDashboard />}
        {user.role === 'receptionist' && <ReceptionistDashboard />}
        {user.role === 'doctor' && <DoctorDashboard />}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
