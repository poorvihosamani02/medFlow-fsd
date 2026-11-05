import React from 'react';
import { useAuth } from '../context/AuthContext';
import { LogOut, Stethoscope, Building2 } from 'lucide-react';

interface HeaderProps {
  onToggleSidebar?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();

  return (
    <header className="h-16 bg-white border-b border-[#e6e4df] sticky top-0 z-20 px-6 flex items-center justify-between shadow-xs">
      <div className="flex items-center gap-4">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="md:hidden p-2 text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] rounded-lg"
            aria-label="Toggle Navigation"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        )}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#141518] text-white flex items-center justify-center font-black text-sm">
            *
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-[#141518] tracking-tight text-sm uppercase">MEDFLOW</span>
              <span className="w-1.5 h-1.5 bg-[#1a56db] rounded-xs inline-block"></span>
            </div>
            <p className="text-[11px] font-mono text-[#64676e] leading-none mt-0.5 hidden sm:block">
              {user?.hospital_name || 'St. Jude Regional Medical Center'} &bull; {user?.hospital_code || 'HOSP-701'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        {user?.department_name && (
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#141518] bg-[#f7f6f2] px-3 py-1.5 rounded-lg border border-[#e6e4df] font-mono">
            <span className="text-[#1a56db] font-bold">DEPT:</span>
            <span>{user.department_name.toUpperCase()}</span>
          </div>
        )}

        <div className="flex items-center gap-3 pl-3 border-l border-[#e6e4df]">
          <div className="text-right hidden sm:block">
            <div className="text-xs font-bold text-[#141518] leading-tight">
              {user?.full_name}
            </div>
            <div className="text-[11px] font-mono text-[#64676e] capitalize">
              {user?.role === 'admin' ? (user?.email || 'Administrator') : user?.role === 'doctor' ? 'Attending Physician' : 'Reception Desk'}
            </div>
          </div>

          <button
            onClick={logout}
            title="Sign out"
            className="px-3 py-1.5 text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] border border-[#e6e4df] rounded-lg transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
};
