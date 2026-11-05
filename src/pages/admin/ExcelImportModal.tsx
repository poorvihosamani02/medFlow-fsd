import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { apiRequest } from '../../api/client';
import {
  X,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ClipboardPaste,
  Sparkles,
  Trash2,
  Edit2,
  Check,
} from 'lucide-react';

interface Props {
  onClose: () => void;
  onSuccess: (count: number) => void;
}

export interface ParsedPatientRow {
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  department: string;
  isValid: boolean;
  validationError?: string;
}

export const DatasetImportModal: React.FC<Props> = ({ onClose, onSuccess }) => {
  const [activeMode, setActiveMode] = useState<'file' | 'paste'>('file');
  const [rows, setRows] = useState<ParsedPatientRow[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<{ imported: number; errors: any[] } | null>(null);

  // Quick preset sample dataset
  const sampleDataset: ParsedPatientRow[] = [
    {
      full_name: 'Beatrice Lawson',
      age: 63,
      gender: 'Female',
      phone: '+1 555-0912',
      address: '22 Elm Street, District 4',
      department: 'Cardiology',
      isValid: true,
    },
    {
      full_name: 'Ethan Walker',
      age: 28,
      gender: 'Male',
      phone: '+1 555-0944',
      address: '501 University Ave, Apt 3',
      department: 'Orthopedics',
      isValid: true,
    },
    {
      full_name: 'Lily Zhang',
      age: 5,
      gender: 'Female',
      phone: '+1 555-0967',
      address: '14 Sunburst Lane',
      department: 'Pediatrics',
      isValid: true,
    },
    {
      full_name: 'Gregory Scott',
      age: 41,
      gender: 'Male',
      phone: '+1 555-0988',
      address: '99 River Parkway',
      department: 'Dermatology',
      isValid: true,
    },
    {
      full_name: 'Marcus Vance',
      age: 52,
      gender: 'Male',
      phone: '+1 555-0821',
      address: '88 North Medical Dr',
      department: 'General',
      isValid: true,
    },
  ];

  const validateRow = (r: any): ParsedPatientRow => {
    const name = (r.full_name || r['Full Name'] || r.name || r['Patient Name'] || '').toString().trim();
    const ageNum = parseInt(r.age || r['Age'] || 0, 10);
    const gender = (r.gender || r['Gender'] || 'Other').toString().trim();
    const phone = (r.phone || r['Phone'] || r['Contact'] || 'N/A').toString().trim();
    const address = (r.address || r['Address'] || 'Hospital District').toString().trim();
    const dept = (r.department || r['Department'] || 'General').toString().trim();

    let valid = true;
    let msg = '';

    if (!name) {
      valid = false;
      msg = 'Missing patient full name';
    } else if (isNaN(ageNum) || ageNum < 0 || ageNum > 130) {
      valid = false;
      msg = `Invalid age: "${r.age}"`;
    }

    return {
      full_name: name,
      age: isNaN(ageNum) ? 0 : ageNum,
      gender: gender || 'Other',
      phone: phone || 'N/A',
      address: address || 'Hospital District',
      department: dept,
      isValid: valid,
      validationError: msg,
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError(null);
    setImportResult(null);

    const ext = file.name.split('.').pop()?.toLowerCase();

    if (ext === 'pdf') {
      // PDF Processing via backend
      setIsParsing(true);
      try {
        const reader = new FileReader();
        reader.onload = async (evt) => {
          try {
            const dataUrl = evt.target?.result as string;
            const base64 = dataUrl.split(',')[1];
            const parseRes = await apiRequest<{ rows: any[]; count: number }>('/api/patients/parse-file', {
              method: 'POST',
              body: JSON.stringify({ base64, fileType: 'pdf' }),
            });

            if (!parseRes.rows || parseRes.rows.length === 0) {
              setError('Could not extract tabular patient records from this PDF.');
              setIsParsing(false);
              return;
            }

            const parsed = parseRes.rows.map(validateRow);
            setRows(parsed);
          } catch (pdfErr: any) {
            setError(pdfErr.message || 'Failed to parse PDF document.');
          } finally {
            setIsParsing(false);
          }
        };
        reader.readAsDataURL(file);
      } catch (err: any) {
        setError('Error reading PDF file: ' + err.message);
        setIsParsing(false);
      }
    } else {
      // Excel (.xlsx, .xls) or CSV
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target?.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const rawJson: any[] = XLSX.utils.sheet_to_json(ws);

          if (!rawJson || rawJson.length === 0) {
            setError('The uploaded spreadsheet contains no data rows.');
            return;
          }

          const parsed = rawJson.map(validateRow);
          setRows(parsed);
        } catch (err: any) {
          setError('Failed to parse spreadsheet: ' + err.message);
        }
      };
      reader.readAsBinaryString(file);
    }
  };

  const handleParseText = async () => {
    if (!rawText.trim()) {
      setError('Please enter or paste patient records.');
      return;
    }

    setIsParsing(true);
    setError(null);
    try {
      const res = await apiRequest<{ rows: any[]; count: number }>('/api/patients/parse-file', {
        method: 'POST',
        body: JSON.stringify({ text: rawText }),
      });

      if (!res.rows || res.rows.length === 0) {
        setError('No valid patient rows could be identified in the text.');
        return;
      }

      const parsed = res.rows.map(validateRow);
      setRows(parsed);
    } catch (err: any) {
      setError(err.message || 'Failed to parse text input.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleLoadSample = () => {
    setFileName('medflow_hospital_census.xlsx');
    setRows(sampleDataset);
    setError(null);
    setImportResult(null);
  };

  const handleRemoveRow = (index: number) => {
    setRows(rows.filter((_, i) => i !== index));
  };

  const handleUpdateRow = (index: number, field: keyof ParsedPatientRow, val: any) => {
    const updated = [...rows];
    updated[index] = { ...updated[index], [field]: val };
    // Revalidate
    updated[index] = validateRow(updated[index]);
    setRows(updated);
  };

  const handleConfirmImport = async () => {
    const validRows = rows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setError('No valid rows available to import.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await apiRequest<{ imported_count: number; errors: any[] }>('/api/patients/import', {
        method: 'POST',
        body: JSON.stringify({ patients: validRows }),
      });

      setImportResult({
        imported: res.imported_count,
        errors: res.errors || [],
      });
      onSuccess(res.imported_count);
    } catch (err: any) {
      setError(err.message || 'Dataset import processing failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const validCount = rows.filter((r) => r.isValid).length;
  const invalidCount = rows.filter((r) => !r.isValid).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-4xl w-full border border-[#e6e4df] shadow-2xl overflow-hidden animate-fadeIn flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e6e4df] bg-[#faf9f6]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#141518] text-white rounded-lg">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#141518] text-base">Hospital Dataset Ingestion</h3>
              <p className="text-xs text-[#64676e] font-mono">
                Support for PDF clinical rosters, Excel (.xlsx/.xls), CSV, and structured notes
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#64676e] hover:text-[#141518] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher: File Upload vs Direct Text */}
        <div className="flex border-b border-[#e6e4df] px-6 bg-[#faf9f6] text-xs">
          <button
            onClick={() => setActiveMode('file')}
            className={`py-3 px-4 font-semibold border-b-2 flex items-center gap-2 cursor-pointer ${
              activeMode === 'file'
                ? 'border-[#141518] text-[#141518]'
                : 'border-transparent text-[#64676e] hover:text-[#141518]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload File (PDF / CSV / Excel)</span>
          </button>
          <button
            onClick={() => setActiveMode('paste')}
            className={`py-3 px-4 font-semibold border-b-2 flex items-center gap-2 cursor-pointer ${
              activeMode === 'paste'
                ? 'border-[#141518] text-[#141518]'
                : 'border-transparent text-[#64676e] hover:text-[#141518]'
            }`}
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Paste Census Records</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {importResult ? (
            <div className="p-8 text-center space-y-3 bg-[#faf9f6] rounded-2xl border border-[#e6e4df]">
              <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-[#141518] text-lg">Batch Import Complete</h4>
              <p className="text-xs text-[#64676e] font-mono">
                Successfully registered <strong className="text-[#141518]">{importResult.imported}</strong> patients into this hospital's database with isolated medical identifiers and audit trail.
              </p>
              {importResult.errors.length > 0 && (
                <div className="p-3 bg-amber-50 rounded-xl text-amber-800 text-xs text-left max-w-md mx-auto font-mono">
                  <div className="font-bold mb-1">Warnings ({importResult.errors.length}):</div>
                  {importResult.errors.map((e, idx) => (
                    <div key={idx} className="truncate">&bull; {e.reason || e.error}</div>
                  ))}
                </div>
              )}
              <div className="pt-2">
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-[#141518] text-white rounded-xl text-xs font-semibold hover:bg-[#1a56db] transition-colors cursor-pointer"
                >
                  Done & Close
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeMode === 'file' ? (
                <div className="space-y-4">
                  <div className="border-2 border-dashed border-[#e6e4df] rounded-2xl p-8 text-center bg-[#faf9f6] hover:bg-white hover:border-[#1a56db]/50 transition-all">
                    <input
                      type="file"
                      id="dataset-file-input"
                      accept=".xlsx,.xls,.csv,.pdf"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="dataset-file-input"
                      className="cursor-pointer flex flex-col items-center justify-center space-y-3"
                    >
                      <div className="p-3 bg-white text-[#1a56db] rounded-full border border-[#e6e4df] shadow-xs">
                        <Upload className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="font-bold text-[#141518] text-sm">
                          Select hospital dataset file to upload
                        </div>
                        <div className="text-[11px] text-[#64676e] font-mono mt-1">
                          Compatible with .PDF (patient rosters), .XLSX, .XLS, or .CSV formats
                        </div>
                      </div>
                      <span className="px-3.5 py-1.5 bg-[#141518] text-white rounded-xl text-xs font-semibold shadow-xs hover:bg-[#1a56db] transition-colors">
                        Browse Local Files
                      </span>
                    </label>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="text-[#1a56db] hover:underline font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Load Sample Census Dataset (5 Demo Patients)</span>
                    </button>
                    {fileName && (
                      <span className="font-mono text-[#64676e] bg-[#f7f6f2] px-2.5 py-1 rounded-md border border-[#e6e4df]">
                        Loaded: {fileName}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-[#141518] mb-1">
                      Paste Patient Roster / Intake Text
                    </label>
                    <textarea
                      rows={5}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      placeholder="Format: Name, Age, Gender, Phone, Address, Department
Example:
Arthur Morgan, 36, Male, +1 555-0101, 100 Main St, Cardiology
Sadie Adler, 29, Female, +1 555-0102, 220 West Wing, General"
                      className="w-full p-3 border border-[#e6e4df] rounded-xl font-mono text-xs focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#64676e] font-mono">
                      Comma, semicolon, or tab-delimited values accepted
                    </span>
                    <button
                      type="button"
                      onClick={handleParseText}
                      disabled={isParsing || !rawText.trim()}
                      className="px-4 py-2 bg-[#141518] text-white rounded-xl font-semibold hover:bg-[#1a56db] transition-colors cursor-pointer"
                    >
                      {isParsing ? 'Parsing...' : 'Parse Records'}
                    </button>
                  </div>
                </div>
              )}

              {isParsing && (
                <div className="p-4 text-center text-[#64676e] font-mono">
                  Extracting and validating patient records...
                </div>
              )}

              {/* Data Review Table */}
              {rows.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-[#e6e4df]">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-[#141518] text-sm">Review Records Prior to Ingestion</h4>
                      <div className="text-[11px] text-[#64676e] font-mono mt-0.5">
                        Total {rows.length} rows &bull;{' '}
                        <span className="text-emerald-700 font-bold">{validCount} valid</span> &bull;{' '}
                        <span className={invalidCount > 0 ? 'text-rose-600 font-bold' : 'text-[#64676e]'}>
                          {invalidCount} invalid
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border border-[#e6e4df] rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#faf9f6] text-[#141518] font-bold border-b border-[#e6e4df] sticky top-0">
                        <tr>
                          <th className="p-2.5">Status</th>
                          <th className="p-2.5">Full Name</th>
                          <th className="p-2.5">Age</th>
                          <th className="p-2.5">Gender</th>
                          <th className="p-2.5">Phone</th>
                          <th className="p-2.5">Department</th>
                          <th className="p-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e6e4df]">
                        {rows.map((row, idx) => (
                          <tr
                            key={idx}
                            className={`hover:bg-[#faf9f6] ${
                              !row.isValid ? 'bg-rose-50/30' : ''
                            }`}
                          >
                            <td className="p-2.5">
                              {row.isValid ? (
                                <span className="inline-flex items-center text-emerald-700 font-mono font-bold text-[10px]">
                                  <Check className="w-3.5 h-3.5 mr-0.5" /> OK
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center text-rose-600 font-mono font-bold text-[10px]"
                                  title={row.validationError}
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 mr-0.5" /> ERR
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 font-bold text-[#141518]">
                              <input
                                type="text"
                                value={row.full_name}
                                onChange={(e) => handleUpdateRow(idx, 'full_name', e.target.value)}
                                className="w-full px-1.5 py-0.5 border border-transparent hover:border-[#e6e4df] focus:border-[#1a56db] rounded bg-transparent"
                              />
                            </td>
                            <td className="p-2.5">
                              <input
                                type="number"
                                value={row.age}
                                onChange={(e) =>
                                  handleUpdateRow(idx, 'age', parseInt(e.target.value, 10) || 0)
                                }
                                className="w-16 px-1.5 py-0.5 border border-transparent hover:border-[#e6e4df] focus:border-[#1a56db] rounded bg-transparent font-mono"
                              />
                            </td>
                            <td className="p-2.5">
                              <select
                                value={row.gender}
                                onChange={(e) => handleUpdateRow(idx, 'gender', e.target.value)}
                                className="px-1 py-0.5 border border-transparent hover:border-[#e6e4df] rounded bg-transparent"
                              >
                                <option value="Female">Female</option>
                                <option value="Male">Male</option>
                                <option value="Other">Other</option>
                              </select>
                            </td>
                            <td className="p-2.5 font-mono text-[#64676e]">
                              <input
                                type="text"
                                value={row.phone}
                                onChange={(e) => handleUpdateRow(idx, 'phone', e.target.value)}
                                className="w-full px-1.5 py-0.5 border border-transparent hover:border-[#e6e4df] focus:border-[#1a56db] rounded bg-transparent"
                              />
                            </td>
                            <td className="p-2.5 font-semibold text-[#141518]">
                              <input
                                type="text"
                                value={row.department}
                                onChange={(e) => handleUpdateRow(idx, 'department', e.target.value)}
                                className="w-full px-1.5 py-0.5 border border-transparent hover:border-[#e6e4df] focus:border-[#1a56db] rounded bg-transparent"
                              />
                            </td>
                            <td className="p-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(idx)}
                                className="p-1 text-[#64676e] hover:text-rose-600 rounded cursor-pointer"
                                title="Remove Row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!importResult && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-[#e6e4df] bg-[#faf9f6]">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 border border-[#e6e4df] rounded-xl text-[#64676e] hover:text-[#141518] hover:bg-[#f7f6f2] font-semibold text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={isLoading || validCount === 0}
              className="px-6 py-2 bg-[#141518] hover:bg-[#1a56db] disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isLoading ? 'Processing Ingestion...' : `Commit Import (${validCount} Records)`}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// Compatibility export
export const ExcelImportModal = DatasetImportModal;
