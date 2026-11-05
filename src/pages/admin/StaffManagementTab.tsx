import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../api/client';
import { StaffMember, Department } from '../../types';
import {
  Users,
  UserPlus,
  Stethoscope,
  Copy,
  CheckCircle2,
  Lock,
  RefreshCw,
  Search,
  Shield,
  KeyRound,
  Trash2,
  Building2,
  Power,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';

interface StaffManagementTabProps {
  hospitalCode?: string;
  hospitalName?: string;
  departments: Department[];
  onShowToast: (msg: string) => void;
}

export const StaffManagementTab: React.FC<StaffManagementTabProps> = ({
  hospitalCode = 'HOSP-701',
  hospitalName = 'Medical Center',
  departments,
  onShowToast,
}) => {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'doctor' | 'receptionist'>('all');
  const [copiedCode, setCopiedCode] = useState(false);

  // Modals state
  const [isAddRecOpen, setIsAddRecOpen] = useState(false);
  const [isAddDocOpen, setIsAddDocOpen] = useState(false);
  const [staffForPasswordReset, setStaffForPasswordReset] = useState<StaffMember | null>(null);
  const [doctorForDeptChange, setDoctorForDeptChange] = useState<StaffMember | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formDeptId, setFormDeptId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadStaff = async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest<{ staff: StaffMember[] }>('/api/staff');
      setStaffList(res.staff || []);
    } catch (err: any) {
      console.error('Failed to load staff list:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStaff();
  }, []);

  const handleCopyHospitalCode = () => {
    navigator.clipboard.writeText(hospitalCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 3000);
    onShowToast(`Hospital ID "${hospitalCode}" copied to clipboard.`);
  };

  const handleAddReceptionist = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setModalError(null);
    try {
      await apiRequest('/api/staff/receptionist', {
        method: 'POST',
        body: JSON.stringify({
          full_name: formName.trim(),
          password: formPassword.trim(),
        }),
      });
      setIsAddRecOpen(false);
      setFormName('');
      setFormPassword('');
      onShowToast(`Receptionist "${formName}" created successfully.`);
      loadStaff();
    } catch (err: any) {
      setModalError(err.message || 'Failed to create receptionist.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setModalError(null);
    try {
      await apiRequest('/api/staff/doctor', {
        method: 'POST',
        body: JSON.stringify({
          full_name: formName.trim(),
          department_id: formDeptId || departments[0]?.id,
          password: formPassword.trim(),
        }),
      });
      setIsAddDocOpen(false);
      setFormName('');
      setFormPassword('');
      setFormDeptId('');
      onShowToast(`Physician "${formName}" assigned to clinical department.`);
      loadStaff();
    } catch (err: any) {
      setModalError(err.message || 'Failed to create physician.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForPasswordReset) return;
    setIsSubmitting(true);
    setModalError(null);
    try {
      await apiRequest(`/api/staff/${staffForPasswordReset.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ new_password: formPassword.trim() }),
      });
      setStaffForPasswordReset(null);
      setFormPassword('');
      onShowToast(`Passcode reset for "${staffForPasswordReset.full_name}".`);
      loadStaff();
    } catch (err: any) {
      setModalError(err.message || 'Failed to reset passcode.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorForDeptChange) return;
    setIsSubmitting(true);
    setModalError(null);
    try {
      await apiRequest(`/api/staff/${doctorForDeptChange.id}/department`, {
        method: 'PATCH',
        body: JSON.stringify({ department_id: formDeptId }),
      });
      setDoctorForDeptChange(null);
      setFormDeptId('');
      onShowToast(`Physician reassigned to new clinical department.`);
      loadStaff();
    } catch (err: any) {
      setModalError(err.message || 'Failed to change department.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (staff: StaffMember) => {
    const nextStatus = !staff.is_active;
    try {
      await apiRequest(`/api/staff/${staff.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: nextStatus }),
      });
      onShowToast(`${staff.full_name} is now ${nextStatus ? 'Active' : 'Deactivated'}.`);
      loadStaff();
    } catch (err: any) {
      alert(err.message || 'Failed to update staff status');
    }
  };

  const handleDeleteStaff = async (staff: StaffMember) => {
    if (!window.confirm(`Permanently remove staff account for "${staff.full_name}"?`)) return;
    try {
      await apiRequest(`/api/staff/${staff.id}`, { method: 'DELETE' });
      onShowToast(`Staff account for "${staff.full_name}" removed.`);
      loadStaff();
    } catch (err: any) {
      alert(err.message || 'Failed to delete staff account');
    }
  };

  const filteredStaff = staffList.filter((s) => {
    const matchesSearch =
      s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.department_name && s.department_name.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesRole = roleFilter === 'all' || s.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const doctorsCount = staffList.filter((s) => s.role === 'doctor').length;
  const receptionistCount = staffList.filter((s) => s.role === 'receptionist').length;

  return (
    <div className="space-y-6">
      {/* 1. Prominent Hospital ID & Multi-Hospital Credential Banner */}
      <div className="p-6 rounded-2xl bg-white border border-[#e6e4df] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#e6e4df] text-[#141518] font-bold">
              ISOLATED TENANT CREDENTIALS
            </span>
            <span className="text-xs font-semibold text-[#1a56db]">
              {hospitalName}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-black font-mono tracking-tight text-[#141518]">
              {hospitalCode}
            </h2>
            <button
              type="button"
              onClick={handleCopyHospitalCode}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#faf9f6] border border-[#e6e4df] hover:border-[#141518] rounded-lg text-xs font-semibold text-[#141518] transition-all cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Hospital ID</span>
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-[#64676e] max-w-xl">
            Clinical staff must use this <strong className="text-[#141518]">Hospital ID ({hospitalCode})</strong> alongside their individual assigned passcode to access Reception Terminals and Physician Queues. Data is isolated to this facility.
          </p>
        </div>

        {/* Quick Counters */}
        <div className="flex items-center gap-4 shrink-0 border-t lg:border-t-0 lg:border-l border-[#e6e4df] pt-4 lg:pt-0 lg:pl-6 text-xs font-mono">
          <div>
            <span className="block text-[10px] uppercase text-[#94969e]">PHYSICIANS</span>
            <span className="text-lg font-bold text-[#141518]">{doctorsCount} Active</span>
          </div>
          <div className="h-8 w-px bg-[#e6e4df]" />
          <div>
            <span className="block text-[10px] uppercase text-[#94969e]">RECEPTION DESK</span>
            <span className="text-lg font-bold text-[#141518]">{receptionistCount} Active</span>
          </div>
        </div>
      </div>

      {/* 2. Controls & Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94969e]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search staff by name or department..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-[#e6e4df] rounded-xl text-xs text-[#141518] placeholder-[#94969e] focus:outline-hidden focus:border-[#1a56db]"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="px-3 py-2 bg-white border border-[#e6e4df] rounded-xl text-xs text-[#141518] focus:outline-hidden focus:border-[#1a56db] cursor-pointer"
          >
            <option value="all">All Roles</option>
            <option value="doctor">Physicians</option>
            <option value="receptionist">Receptionists</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setFormName('');
              setFormPassword('');
              setIsAddRecOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs font-semibold text-[#141518] transition-colors cursor-pointer shadow-2xs"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#1a56db]" />
            <span>+ Add Receptionist</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setFormName('');
              setFormPassword('');
              setFormDeptId(departments[0]?.id || '');
              setIsAddDocOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#141518] hover:bg-[#1a56db] text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>+ Add Physician</span>
          </button>

          <button
            type="button"
            onClick={loadStaff}
            title="Refresh Staff Directory"
            className="p-2 bg-white border border-[#e6e4df] hover:border-[#141518] rounded-xl text-[#64676e] hover:text-[#141518] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3. Staff Directory Table */}
      <div className="bg-white border border-[#e6e4df] rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#e6e4df] bg-[#faf9f6] text-[10px] font-mono uppercase text-[#64676e] tracking-wider">
                <th className="p-3.5 font-bold">Staff Member</th>
                <th className="p-3.5 font-bold">Role</th>
                <th className="p-3.5 font-bold">Clinical Assignment</th>
                <th className="p-3.5 font-bold">Status</th>
                <th className="p-3.5 font-bold">Date Added</th>
                <th className="p-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e4df]">
              {isLoading && staffList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#64676e]">
                    Loading staff directory from MongoDB Atlas...
                  </td>
                </tr>
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-[#64676e]">
                    No staff members matching current criteria.
                  </td>
                </tr>
              ) : (
                filteredStaff.map((staff) => (
                  <tr key={staff.id} className="hover:bg-[#faf9f6]/70 transition-colors">
                    <td className="p-3.5">
                      <div className="font-semibold text-[#141518]">{staff.full_name}</div>
                      <div className="text-[10px] font-mono text-[#94969e] mt-0.5">{staff.username}</div>
                    </td>

                    <td className="p-3.5">
                      {staff.role === 'doctor' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-[#1a56db] border border-blue-200">
                          <Stethoscope className="w-3 h-3" />
                          Physician
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                          <Users className="w-3 h-3" />
                          Receptionist
                        </span>
                      )}
                    </td>

                    <td className="p-3.5">
                      {staff.role === 'doctor' ? (
                        <span className="font-medium text-[#141518]">
                          {staff.department_name || 'General Medicine'}
                          {staff.department_code && (
                            <span className="font-mono text-[#64676e] text-[10px] ml-1">
                              ({staff.department_code})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-[#64676e]">Central Intake Desk</span>
                      )}
                    </td>

                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(staff)}
                        title="Click to toggle active status"
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer border transition-colors ${
                          staff.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-neutral-100 text-neutral-500 border-neutral-200 hover:bg-neutral-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${staff.is_active ? 'bg-emerald-600' : 'bg-neutral-400'}`} />
                        <span>{staff.is_active ? 'Active' : 'Inactive'}</span>
                      </button>
                    </td>

                    <td className="p-3.5 text-[#64676e] font-mono text-[11px]">
                      {staff.createdAt ? new Date(staff.createdAt).toLocaleDateString() : 'Active'}
                    </td>

                    <td className="p-3.5 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setModalError(null);
                          setFormPassword('');
                          setStaffForPasswordReset(staff);
                        }}
                        className="px-2 py-1 rounded-lg border border-[#e6e4df] hover:border-[#141518] text-[#141518] font-medium text-[11px] transition-colors cursor-pointer"
                      >
                        Reset Passcode
                      </button>

                      {staff.role === 'doctor' && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalError(null);
                            setFormDeptId(staff.department_id || departments[0]?.id || '');
                            setDoctorForDeptChange(staff);
                          }}
                          className="px-2 py-1 rounded-lg border border-[#e6e4df] hover:border-[#1a56db] text-[#1a56db] font-medium text-[11px] transition-colors cursor-pointer"
                        >
                          Change Dept
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(staff)}
                        className="p-1 text-[#94969e] hover:text-rose-600 transition-colors cursor-pointer align-middle"
                        title="Delete Staff Account"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: Add Receptionist */}
      {isAddRecOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#e6e4df] rounded-2xl p-6 max-w-sm w-full shadow-xl space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#141518]">Provision Receptionist</h3>
              <p className="text-xs text-[#64676e] mt-0.5">
                Staff member will log in using Hospital ID <strong className="text-[#141518]">{hospitalCode}</strong> + this passcode.
              </p>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 text-xs flex items-start gap-1.5 border border-rose-200">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleAddReceptionist} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Maria Gonzalez"
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">Assign Passcode</label>
                <input
                  type="password"
                  required
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddRecOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-[#e6e4df] text-xs font-semibold text-[#64676e] hover:text-[#141518] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 rounded-xl bg-[#141518] hover:bg-[#1a56db] text-xs font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? 'Provisioning...' : 'Add Receptionist'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add Physician */}
      {isAddDocOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#e6e4df] rounded-2xl p-6 max-w-sm w-full shadow-xl space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#141518]">Provision Physician</h3>
              <p className="text-xs text-[#64676e] mt-0.5">
                Assigned to a specific departmental clinical queue for Hospital <strong className="text-[#141518]">{hospitalCode}</strong>.
              </p>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 text-xs flex items-start gap-1.5 border border-rose-200">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleAddDoctor} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">Doctor Full Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Dr. Samantha Vance"
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">Assigned Department</label>
                <select
                  value={formDeptId}
                  onChange={(e) => setFormDeptId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">Assign Doctor Passcode</label>
                <input
                  type="password"
                  required
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddDocOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-[#e6e4df] text-xs font-semibold text-[#64676e] hover:text-[#141518] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 rounded-xl bg-[#141518] hover:bg-[#1a56db] text-xs font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? 'Provisioning...' : 'Add Physician'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Reset Passcode */}
      {staffForPasswordReset && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#e6e4df] rounded-2xl p-6 max-w-sm w-full shadow-xl space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#141518]">Reset Staff Passcode</h3>
              <p className="text-xs text-[#64676e] mt-0.5">
                Set a new secure passcode for <strong className="text-[#141518]">{staffForPasswordReset.full_name}</strong>.
              </p>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 text-xs flex items-start gap-1.5 border border-rose-200">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">New Passcode</label>
                <input
                  type="password"
                  required
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="Minimum 4 characters"
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStaffForPasswordReset(null)}
                  className="flex-1 py-2 rounded-xl border border-[#e6e4df] text-xs font-semibold text-[#64676e] hover:text-[#141518] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 rounded-xl bg-[#141518] hover:bg-[#1a56db] text-xs font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? 'Updating...' : 'Update Passcode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Change Department */}
      {doctorForDeptChange && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#e6e4df] rounded-2xl p-6 max-w-sm w-full shadow-xl space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#141518]">Reassign Clinical Department</h3>
              <p className="text-xs text-[#64676e] mt-0.5">
                Reassign <strong className="text-[#141518]">{doctorForDeptChange.full_name}</strong> to a different department queue.
              </p>
            </div>

            {modalError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 text-xs flex items-start gap-1.5 border border-rose-200">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleChangeDepartment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#141518] mb-1">New Department</label>
                <select
                  value={formDeptId}
                  onChange={(e) => setFormDeptId(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-[#faf9f6] border border-[#e6e4df] rounded-xl text-xs text-[#141518]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDoctorForDeptChange(null)}
                  className="flex-1 py-2 rounded-xl border border-[#e6e4df] text-xs font-semibold text-[#64676e] hover:text-[#141518] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2 rounded-xl bg-[#141518] hover:bg-[#1a56db] text-xs font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {isSubmitting ? 'Reassigning...' : 'Save Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
