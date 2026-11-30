import { useState } from 'react';
import { Flag, X, AlertTriangle, Loader2, CheckCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface ReportModalProps {
 paperId: string;
 paperTitle: string;
 token: string;
 onClose: () => void;
}

const REASONS = [
 { value: 'blurry_pdf', label: 'PDF is blurry or unreadable' },
 { value: 'missing_pages', label: 'Pages are missing from the document' },
 { value: 'wrong_paper', label: 'Wrong paper has been uploaded' },
 { value: 'other', label: 'Other issue' },
];

export const ReportModal = ({ paperId, paperTitle, token, onClose }: ReportModalProps) => {
 const [reason, setReason] = useState('');
 const [details, setDetails] = useState('');
 const [loading, setLoading] = useState(false);
 const [success, setSuccess] = useState(false);
 const [error, setError] = useState('');

 const handleSubmit = async () => {
 if (!reason) { setError('Please select a reason.'); return; }
 setLoading(true);
 setError('');
 try {
 await apiFetch(`/papers/${paperId}/report`, {
 method: 'POST',
 token,
 body: { reason, details: details.trim() || undefined },
 });
 setSuccess(true);
 } catch (err: any) {
 setError(err.message || 'Failed to submit report. Please try again.');
 } finally {
 setLoading(false);
 }
 };

 return (
 <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60">
 <div className="max-w-md w-full bg-[var(--bg-base)] border border-[var(--border)] rounded-[2rem] overflow-hidden shadow-2xl">

 {/* Header */}
 <div className="p-6 border-b border-[var(--border)] flex items-center justify-between bg-red-500/5">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 bg-red-500/15 rounded-xl flex items-center justify-center text-[var(--semantic-negative)] border border-[var(--border)]">
 <Flag size={18} />
 </div>
 <div>
 <h2 className="font-bold text-[var(--text-primary)] text-sm">Report an Issue</h2>
 <p className="text-[10px] text-[var(--text-muted)] font-bold">Help us keep content accurate</p>
 </div>
 </div>
 <button
 onClick={onClose}
 className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors rounded-xl hover:bg-[var(--bg-surface)]"
 >
 <X size={18} />
 </button>
 </div>

 <div className="p-6">
 {success ? (
 /* ── Success State ── */
 <div className="flex flex-col items-center text-center gap-4 py-6">
 <div className="w-16 h-16 bg-[var(--semantic-positive)]/8 rounded-2xl flex items-center justify-center text-[var(--semantic-positive)] border border-[var(--border)]">
 <CheckCircle size={32} />
 </div>
 <div>
 <h3 className="font-bold text-[var(--text-primary)] text-lg mb-1">Report Submitted!</h3>
 <p className="text-sm text-[var(--text-muted)] leading-relaxed">
 Thank you for helping us improve. Our team will review this paper shortly.
 </p>
 </div>
 <button
 onClick={onClose}
 className="mt-2 px-8 py-3 bg-[var(--semantic-positive)] text-[var(--accent-ink)] rounded-2xl font-bold text-sm hover:bg-emerald-400 transition-colors duration-150"
 >
 Done
 </button>
 </div>
 ) : (
 /* ── Form ── */
 <>
 <div className="mb-4 p-3 bg-[var(--accent)]/5 border border-amber-500/20 rounded-xl flex items-start gap-3">
 <AlertTriangle size={16} className="text-[var(--accent)] shrink-0 mt-0.5" />
 <p className="text-[11px] text-[var(--accent)]/80 leading-relaxed font-medium">
 Reporting: <span className="font-bold text-[var(--accent)]">{paperTitle}</span>
 </p>
 </div>

 <p className="text-xs font-bold text-[var(--text-secondary)] mb-3">What's the issue?</p>
 <div className="flex flex-col gap-2 mb-5">
 {REASONS.map(r => (
 <label
 key={r.value}
 className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors duration-150 ${
 reason === r.value
 ? 'border-red-500/40 bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)]'
 : 'border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border)]'
 }`}
 >
 <input
 type="radio"
 name="report_reason"
 value={r.value}
 checked={reason === r.value}
 onChange={() => setReason(r.value)}
 className="accent-red-500"
 />
 <span className="text-xs font-semibold">{r.label}</span>
 </label>
 ))}
 </div>

 <div className="mb-5">
 <label className="text-xs font-bold text-[var(--text-secondary)] mb-2 block">
 Additional Details <span className="text-[var(--text-muted)] font-normal normal-case">(optional)</span>
 </label>
 <textarea
 value={details}
 onChange={e => setDetails(e.target.value)}
 placeholder="e.g. Page 3 is cut off, question 5 is missing..."
 maxLength={300}
 rows={3}
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-red-500/40 resize-none transition-colors"
 />
 </div>

 {error && (
 <div className="mb-4 px-4 py-3 bg-[var(--semantic-negative)]/8 border border-[var(--border)] rounded-xl text-xs text-[var(--semantic-negative)] font-medium">
 {error}
 </div>
 )}

 <div className="flex gap-3">
 <button
 onClick={onClose}
 className="flex-1 py-3 rounded-2xl border border-[var(--border)] text-[var(--text-muted)] text-sm font-bold hover:bg-[var(--bg-surface)] transition-colors"
 >
 Cancel
 </button>
 <button
 onClick={handleSubmit}
 disabled={loading || !reason}
 className="flex-1 py-3 rounded-2xl bg-[var(--semantic-negative)] hover:bg-red-400 disabled:opacity-50 text-[var(--accent-ink)] text-sm font-bold transition-colors duration-150 flex items-center justify-center gap-2 shadow-lg"
 >
 {loading ? <Loader2 size={14} className="animate-spin" /> : <Flag size={14} />}
 {loading ? 'Submitting...' : 'Submit Report'}
 </button>
 </div>
 </>
 )}
 </div>
 </div>
 </div>
 );
};

export default ReportModal;
