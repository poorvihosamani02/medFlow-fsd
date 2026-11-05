import React, { useState, useEffect } from 'react';
import { useAuth, RegisterHospitalPayload } from '../context/AuthContext';
import {
  Building2,
  Lock,
  Mail,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Copy,
  Plus,
  Trash2,
  Stethoscope,
  Users,
  Shield,
  Layers,
} from 'lucide-react';
import { apiRequest } from '../api/client';

type PortalType = 'receptionist' | 'doctor' | 'admin';
type AdminMode = 'login' | 'register';

interface InitialStaffItem {
  full_name: string;
  role: 'receptionist' | 'doctor';
  department_name?: string;
  department_id?: string;
  password: string;
}

export const LoginPage: React.FC = () => {
  const { loginAdmin, loginReceptionist, loginDoctor, registerHospital } = useAuth();
  const [activePortal, setActivePortal] = useState<PortalType>('receptionist');
  const [adminMode, setAdminMode] = useState<AdminMode>('login');

  // Common Form States
  const [hospitalCode, setHospitalCode] = useState('HOSP-701');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Doctor Form States
  const [availableDepartments, setAvailableDepartments] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [isLoadingDepts, setIsLoadingDepts] = useState(false);

  // Admin Login States
  const [adminEmail, setAdminEmail] = useState('');

  // Admin Registration States (Section A)
  const [regHospitalName, setRegHospitalName] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAdminName, setRegAdminName] = useState('');
  const [regAdminEmail, setRegAdminEmail] = useState('');
  const [regAdminPassword, setRegAdminPassword] = useState('');
  const [regAdminConfirmPassword, setRegAdminConfirmPassword] = useState('');

  // Admin Registration States (Section B: Initial Staff Builder)
  const [staffList, setStaffList] = useState<InitialStaffItem[]>([]);
  const [newStaffRole, setNewStaffRole] = useState<'receptionist' | 'doctor'>('doctor');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffDept, setNewStaffDept] = useState('General Medicine');
  const [newStaffPassword, setNewStaffPassword] = useState('');

  // Registration Success Modal
  const [registeredData, setRegisteredData] = useState<{
    code: string;
    name: string;
    email: string;
    staff_count: number;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // When Doctor Portal is selected or hospitalCode changes, fetch departments
  const fetchDepartmentsForHospital = async (code: string) => {
    if (!code || code.trim().length < 3) return;
    setIsLoadingDepts(true);
    try {
      const res = await apiRequest<{
        hospital: { id: string; code: string; name: string };
        departments: Array<{ id: string; name: string; code: string }>;
      }>(`/api/auth/departments?hospitalCode=${encodeURIComponent(code.trim())}`);

      setAvailableDepartments(res.departments || []);
      if (res.departments && res.departments.length > 0) {
        setSelectedDeptId(res.departments[0].id);
      }
    } catch {
      setAvailableDepartments([]);
    } finally {
      setIsLoadingDepts(false);
    }
  };

  useEffect(() => {
    if (activePortal === 'doctor') {
      fetchDepartmentsForHospital(hospitalCode);
    }
  }, [activePortal, hospitalCode]);

  const switchPortal = (portal: PortalType) => {
    setActivePortal(portal);
    setErrorMessage(null);
    setPassword('');
  };

  const handleAddStaffRow = () => {
    if (!newStaffName.trim() || !newStaffPassword.trim()) {
      setErrorMessage('Please provide both staff member name and secure passcode.');
      return;
    }
    setErrorMessage(null);
    setStaffList([
      ...staffList,
      {
        full_name: newStaffName.trim(),
        role: newStaffRole,
        department_name: newStaffRole === 'doctor' ? newStaffDept : undefined,
        password: newStaffPassword.trim(),
      },
    ]);
    setNewStaffName('');
    setNewStaffPassword('');
  };

  const handleRemoveStaffRow = (index: number) => {
    setStaffList(staffList.filter((_, i) => i !== index));
  };

  const handleCopyHospitalCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMessage(null);

    try {
      if (activePortal === 'receptionist') {
        if (!hospitalCode.trim() || !password.trim()) {
          throw new Error('Please enter both Hospital ID and Receptionist Passcode.');
        }
        await loginReceptionist(hospitalCode.trim(), password.trim());
      } else if (activePortal === 'doctor') {
        if (!hospitalCode.trim() || !selectedDeptId || !password.trim()) {
          throw new Error('Please enter Hospital ID, select your Department, and enter Doctor Passcode.');
        }
        await loginDoctor(hospitalCode.trim(), selectedDeptId, password.trim());
      } else if (activePortal === 'admin') {
        if (adminMode === 'login') {
          if (!hospitalCode.trim() || !adminEmail.trim() || !password.trim()) {
            throw new Error('Please enter Hospital ID, Admin Email, and Passcode.');
          }
          await loginAdmin(hospitalCode.trim(), adminEmail.trim(), password.trim());
        } else {
          // Register New Hospital
          if (regAdminPassword !== regAdminConfirmPassword) {
            throw new Error('Administrator passcodes do not match.');
          }
          if (regAdminPassword.length < 5) {
            throw new Error('Administrator passcode must be at least 5 characters.');
          }

          const payload: RegisterHospitalPayload = {
            hospital_name: regHospitalName.trim(),
            address: regAddress.trim() || undefined,
            phone: regPhone.trim() || undefined,
            admin_name: regAdminName.trim(),
            admin_email: regAdminEmail.trim(),
            admin_password: regAdminPassword,
            initial_staff: staffList,
          };

          const result = await registerHospital(payload);
          setRegisteredData({
            code: result.hospital.code,
            name: result.hospital.name,
            email: result.hospital.admin_email,
            staff_count: result.hospital.staff_count,
          });
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication error. Please check your inputs.');
    } finally {
      setIsLoading(false);
    }
  };

  const proceedFromRegistrationToLogin = () => {
    if (registeredData) {
      setHospitalCode(registeredData.code);
      setAdminEmail(registeredData.email);
    }
    setRegisteredData(null);
    setAdminMode('login');
    setPassword('');
  };

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#141518] flex flex-col justify-between selection:bg-[#1a56db] selection:text-white">
      {/* Top Header */}
      <header className="border-b border-[#e6e4df] bg-[#f7f6f2]/90 backdrop-blur-md px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#141518] text-white flex items-center justify-center font-black text-sm">
              *
            </div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-tight text-[#141518] uppercase">
                MEDFLOW
              </span>
              <span className="text-[11px] font-mono text-[#64676e] tracking-wider uppercase hidden sm:inline">
                / CLINICAL OPERATIONS PLATFORM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono text-[#64676e]">
            <span className="text-[#141518] font-semibold">MULTI-HOSPITAL ISOLATED TENANCY</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 md:py-16 flex flex-col lg:flex-row gap-12 lg:gap-16 items-start justify-between">
        {/* Left Column: Editorial Display Typography */}
        <div className="w-full lg:w-1/2 space-y-8">
          <div className="space-y-4">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#64676e]">
              ENTERPRISE HEALTHCARE NETWORK &bull; 2026
            </div>

            <h1 className="text-5xl sm:text-7xl font-black tracking-tight text-[#141518] leading-[0.95]">
              MedFlow<span className="inline-block w-3.5 h-3.5 sm:w-4 sm:h-4 bg-[#1a56db] ml-1 align-baseline rounded-xs"></span>
            </h1>

            <div className="pt-2 text-xl sm:text-2xl text-[#141518] font-normal leading-snug max-w-lg">
              <span className="text-[#1a56db] font-semibold mr-2">+</span>
              I turn complex clinical workflows into systems that feel simple.
            </div>

            <p className="text-sm text-[#64676e] leading-relaxed max-w-md pt-2">
              Dynamic hospital isolation, decentralized staff authentication, real-time department quotas, and AI-assisted clinical distribution.
            </p>
          </div>

          <div className="pt-6 border-t border-[#e6e4df] flex flex-wrap gap-6 text-xs font-mono text-[#64676e]">
            <div>
              <span className="block text-[10px] uppercase text-[#94969e]">TENANCY</span>
              <span className="text-[#141518] font-semibold mt-0.5 block">STRICT HOSPITAL-ID PARTITION</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-[#94969e]">ACCESS MODEL</span>
              <span className="text-[#141518] font-semibold mt-0.5 block">ROLE-SCOPED AUTHENTICATION</span>
            </div>
            <div>
              <span className="block text-[10px] uppercase text-[#94969e]">CAPACITY</span>
              <span className="text-[#141518] font-semibold mt-0.5 block">LIVE OVERFLOW PROTECTION</span>
            </div>
          </div>
        </div>

        {/* Right Column: Refined Authentication Card */}
        <div className="w-full lg:w-[460px] shrink-0">
          <div className="bg-white border border-[#e6e4df] rounded-2xl p-6 sm:p-8 shadow-xs">
            {/* Minimalist Portal Selector */}
            <div className="flex border-b border-[#e6e4df] mb-6">
              {[
                { id: 'receptionist', label: 'Receptionist' },
                { id: 'doctor', label: 'Physician' },
                { id: 'admin', label: 'Administrator' },
              ].map((p) => {
                const isSelected = activePortal === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => switchPortal(p.id as PortalType)}
                    className={`flex-1 pb-3 text-xs font-semibold tracking-tight transition-all border-b-2 cursor-pointer text-center ${
                      isSelected
                        ? 'border-[#1a56db] text-[#1a56db]'
                        : 'border-transparent text-[#64676e] hover:text-[#141518]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Portal Title & Subtitle */}
            <div className="mb-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#141518] tracking-tight">
                  {activePortal === 'receptionist' && 'Reception Terminal'}
                  {activePortal === 'doctor' && 'Physician Clinical Portal'}
                  {activePortal === 'admin' && (adminMode === 'login' ? 'Administrator Login' : 'Register New Hospital')}
                </h2>

                {activePortal === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminMode(adminMode === 'login' ? 'register' : 'login');
                      setErrorMessage(null);
                    }}
                    className="text-xs font-semibold text-[#1a56db] hover:underline cursor-pointer"
                  >
                    {adminMode === 'login' ? 'Register New Hospital ↗' : 'Back to Login ↗'}
                  </button>
                )}
              </div>
              <p className="text-xs text-[#64676e] mt-1">
                {activePortal === 'receptionist' && 'Sign in to the intake station using your assigned Hospital ID and passcode.'}
                {activePortal === 'doctor' && 'Select your assigned clinical department to access live patient queues.'}
                {activePortal === 'admin' &&
                  (adminMode === 'login'
                    ? 'Administrative oversight, staff credential setup, and quota enforcement.'
                    : 'Bootstrap an isolated hospital tenant with custom administrative credentials.')}
              </p>
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            )}

            {/* 1. RECEPTIONIST LOGIN FORM */}
            {activePortal === 'receptionist' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Hospital ID
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="text"
                      value={hospitalCode}
                      onChange={(e) => setHospitalCode(e.target.value.toUpperCase())}
                      placeholder="e.g. HOSP-701"
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm font-mono text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Receptionist Passcode
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 py-3 bg-[#141518] hover:bg-[#1a56db] disabled:opacity-60 text-white font-semibold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLoading ? (
                    <span>Validating Passcode...</span>
                  ) : (
                    <>
                      <span>Enter Reception Terminal</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* 2. DOCTOR LOGIN FORM */}
            {activePortal === 'doctor' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Hospital ID
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="text"
                      value={hospitalCode}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setHospitalCode(val);
                      }}
                      onBlur={() => fetchDepartmentsForHospital(hospitalCode)}
                      placeholder="e.g. HOSP-701"
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm font-mono text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#141518]">
                      Assigned Department
                    </label>
                    {isLoadingDepts && (
                      <span className="text-[10px] font-mono text-[#1a56db] animate-pulse">
                        Loading departments...
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Stethoscope className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <select
                      value={selectedDeptId}
                      onChange={(e) => setSelectedDeptId(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors cursor-pointer"
                    >
                      {availableDepartments.length === 0 ? (
                        <option value="">No departments loaded (verify Hospital ID)</option>
                      ) : (
                        availableDepartments.map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name} ({dept.code})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Physician Passcode
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 py-3 bg-[#141518] hover:bg-[#1a56db] disabled:opacity-60 text-white font-semibold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLoading ? (
                    <span>Authenticating Physician...</span>
                  ) : (
                    <>
                      <span>Enter Physician Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* 3. ADMIN PORTAL (LOGIN OR REGISTER) */}
            {activePortal === 'admin' && adminMode === 'login' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Hospital ID
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="text"
                      value={hospitalCode}
                      onChange={(e) => setHospitalCode(e.target.value.toUpperCase())}
                      placeholder="e.g. HOSP-701"
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm font-mono text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Admin Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@hospital.org"
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141518] mb-1.5">
                    Administrator Passcode
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94969e]" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2.5 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-sm text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db] focus:bg-white focus:ring-1 focus:ring-[#1a56db] transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 py-3 bg-[#141518] hover:bg-[#1a56db] disabled:opacity-60 text-white font-semibold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLoading ? (
                    <span>Verifying Administrator...</span>
                  ) : (
                    <>
                      <span>Enter Administration Console</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* 4. REGISTER NEW HOSPITAL (SECTION A + SECTION B) */}
            {activePortal === 'admin' && adminMode === 'register' && (
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Section A: Hospital & Admin Profile */}
                <div className="space-y-3.5">
                  <div className="border-b border-[#e6e4df] pb-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#1a56db] font-semibold">
                      SECTION A &bull; HOSPITAL & ADMIN PROFILE
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#141518] mb-1">
                      Hospital Facility Name *
                    </label>
                    <input
                      type="text"
                      value={regHospitalName}
                      onChange={(e) => setRegHospitalName(e.target.value)}
                      required
                      placeholder="e.g. Metro Health Medical Center"
                      className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#141518] mb-1">
                        Facility Address
                      </label>
                      <input
                        type="text"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        placeholder="Clinical Ave 101"
                        className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#141518] mb-1">
                        Contact Number
                      </label>
                      <input
                        type="text"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+1 (555) 012-3456"
                        className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#141518] mb-1">
                        Admin Full Name *
                      </label>
                      <input
                        type="text"
                        value={regAdminName}
                        onChange={(e) => setRegAdminName(e.target.value)}
                        required
                        placeholder="Dr. Eleanor Vance"
                        className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#141518] mb-1">
                        Admin Email Address *
                      </label>
                      <input
                        type="email"
                        value={regAdminEmail}
                        onChange={(e) => setRegAdminEmail(e.target.value)}
                        required
                        placeholder="admin@metrohealth.org"
                        className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#141518] mb-1">
                        Admin Passcode *
                      </label>
                      <input
                        type="password"
                        value={regAdminPassword}
                        onChange={(e) => setRegAdminPassword(e.target.value)}
                        required
                        placeholder="••••••••"
                        className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#141518] mb-1">
                        Confirm Passcode *
                      </label>
                      <input
                        type="password"
                        value={regAdminConfirmPassword}
                        onChange={(e) => setRegAdminConfirmPassword(e.target.value)}
                        required
                        placeholder="••••••••"
                        className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-lg text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:bg-white transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Section B: Staff Credential Setup */}
                <div className="space-y-3.5 pt-2">
                  <div className="border-b border-[#e6e4df] pb-2 flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#1a56db] font-semibold">
                      SECTION B &bull; INITIAL STAFF CREDENTIALS
                    </span>
                    <span className="text-[10px] font-mono text-[#64676e]">
                      {staffList.length} STAFF CONFIGURED
                    </span>
                  </div>

                  {/* Configured Staff List */}
                  {staffList.length > 0 && (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {staffList.map((st, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2 rounded-lg bg-[#faf9f6] border border-[#e6e4df] text-xs"
                        >
                          <div>
                            <span className="font-semibold text-[#141518]">{st.full_name}</span>
                            <span className="text-[10px] font-mono uppercase ml-2 px-1.5 py-0.5 rounded bg-[#e6e4df] text-[#64676e]">
                              {st.role}
                            </span>
                            {st.department_name && (
                              <span className="text-[10px] text-[#1a56db] ml-2">
                                &bull; {st.department_name}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveStaffRow(idx)}
                            className="p-1 text-[#94969e] hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Staff Row Builder */}
                  <div className="p-3 bg-[#faf9f6] border border-[#e6e4df] rounded-xl space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#141518] flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5 text-[#1a56db]" />
                      <span>Add Staff Member</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-[#64676e] mb-1">
                          Staff Role
                        </label>
                        <select
                          value={newStaffRole}
                          onChange={(e) => setNewStaffRole(e.target.value as any)}
                          className="w-full px-2 py-1.5 bg-white border border-[#e6e4df] rounded-lg text-xs text-[#141518]"
                        >
                          <option value="doctor">Physician</option>
                          <option value="receptionist">Receptionist</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-[#64676e] mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={newStaffName}
                          onChange={(e) => setNewStaffName(e.target.value)}
                          placeholder="e.g. Dr. John Chen"
                          className="w-full px-2 py-1.5 bg-white border border-[#e6e4df] rounded-lg text-xs text-[#141518]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {newStaffRole === 'doctor' ? (
                        <div>
                          <label className="block text-[10px] font-semibold text-[#64676e] mb-1">
                            Department
                          </label>
                          <select
                            value={newStaffDept}
                            onChange={(e) => setNewStaffDept(e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-[#e6e4df] rounded-lg text-xs text-[#141518]"
                          >
                            <option value="General Medicine">General Medicine</option>
                            <option value="Cardiology">Cardiology</option>
                            <option value="Orthopedics">Orthopedics</option>
                            <option value="Pediatrics">Pediatrics</option>
                            <option value="Emergency / Triage">Emergency / Triage</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[10px] font-semibold text-[#64676e] mb-1">
                            Desk Assignment
                          </label>
                          <input
                            type="text"
                            disabled
                            value="Central Intake Desk"
                            className="w-full px-2 py-1.5 bg-[#f0eee9] border border-[#e6e4df] rounded-lg text-xs text-[#64676e]"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[10px] font-semibold text-[#64676e] mb-1">
                          Staff Passcode
                        </label>
                        <input
                          type="password"
                          value={newStaffPassword}
                          onChange={(e) => setNewStaffPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-2 py-1.5 bg-white border border-[#e6e4df] rounded-lg text-xs text-[#141518]"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddStaffRow}
                      className="w-full py-1.5 bg-white hover:bg-[#e6e4df] border border-[#e6e4df] text-xs font-semibold text-[#141518] rounded-lg transition-colors cursor-pointer"
                    >
                      + Add Staff to Hospital
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 bg-[#141518] hover:bg-[#1a56db] disabled:opacity-60 text-white font-semibold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isLoading ? (
                    <span>Provisioning Hospital Infrastructure...</span>
                  ) : (
                    <>
                      <span>Register Hospital & Provision Infrastructure</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      {/* Registration Confirmation Modal */}
      {registeredData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#e6e4df] rounded-2xl p-6 sm:p-8 max-w-md w-full shadow-2xl space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#141518] tracking-tight">
                  Hospital Provisioned Successfully
                </h3>
                <p className="text-xs text-[#64676e]">
                  Your multi-hospital tenant and staff database are live.
                </p>
              </div>
            </div>

            {/* Generated Hospital ID Banner */}
            <div className="p-4 rounded-xl bg-[#faf9f6] border border-[#e6e4df] space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#64676e] tracking-wider">
                ASSIGNED HOSPITAL IDENTIFIER
              </div>
              <div className="flex items-center justify-between">
                <span className="text-3xl font-black font-mono tracking-tight text-[#141518]">
                  {registeredData.code}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyHospitalCode(registeredData.code)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#e6e4df] hover:border-[#141518] rounded-lg text-xs font-semibold text-[#141518] transition-all cursor-pointer"
                >
                  {copiedCode ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[#64676e] leading-snug pt-1">
                Share this Hospital ID with your clinical staff. Receptionists and Doctors must provide this ID alongside their passcodes to log in.
              </p>
            </div>

            <div className="space-y-1.5 text-xs text-[#64676e]">
              <div className="flex justify-between py-1 border-b border-[#e6e4df]">
                <span>Hospital Name</span>
                <span className="font-semibold text-[#141518]">{registeredData.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#e6e4df]">
                <span>Admin Email</span>
                <span className="font-mono text-[#141518]">{registeredData.email}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[#e6e4df]">
                <span>Initial Staff Provisioned</span>
                <span className="font-semibold text-[#1a56db]">{registeredData.staff_count} Accounts</span>
              </div>
            </div>

            <button
              type="button"
              onClick={proceedFromRegistrationToLogin}
              className="w-full py-3 bg-[#141518] hover:bg-[#1a56db] text-white font-semibold text-xs rounded-xl transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Proceed to Administrator Login</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Editorial Footer */}
      <footer className="border-t border-[#e6e4df] bg-[#f7f6f2] py-4 px-6 text-xs text-[#64676e] flex flex-col sm:flex-row items-center justify-between max-w-6xl w-full mx-auto">
        <div>MEDFLOW &bull; MULTI-TENANT HEALTHCARE SYSTEM</div>
        <div className="font-mono text-[11px] mt-1 sm:mt-0">CLARITY IS A DESIGN DECISION.</div>
      </footer>
    </div>
  );
};
