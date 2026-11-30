import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MessageSquare, ArrowLeft, Send, CheckCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';

const AccountAppealPage = () => {
 const [email, setEmail] = useState('');
 const [reason, setReason] = useState('');
 const [loading, setLoading] = useState(false);
 const [error, setError] = useState('');
 const [success, setSuccess] = useState(false);

 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError('');

 if (!email.trim() || !reason.trim()) {
 setError('Please fill in both your email and your reason.');
 return;
 }

 if (reason.trim().length < 20) {
 setError('Please provide a more detailed reason (at least 20 characters).');
 return;
 }

 setLoading(true);
 try {
 await apiFetch('/auth/appeal', {
 method: 'POST',
 body: { email: email.trim(), reason: reason.trim() },
 });
 setSuccess(true);
 } catch (err: any) {
 setError(err.message || 'Failed to submit appeal. Please try again.');
 } finally {
 setLoading(false);
 }
 };

 if (success) {
 return (
 <div className="w-full flex-grow flex items-center justify-center px-4 py-12">
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-md p-8 md:p-10 relative overflow-hidden">

 <div className="relative z-10 text-center">
 <div className="w-16 h-16 bg-[var(--semantic-positive)]/8 border border-[var(--border)] rounded-full flex items-center justify-center mx-auto mb-6">
 <CheckCircle className="w-8 h-8 text-[var(--semantic-positive)]" />
 </div>
 <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-3">Appeal Submitted</h1>
 <p className="text-sm text-[var(--text-muted)] mb-6">
 Your account restoration request has been sent to our team. We'll review it and get back to you via email if approved.
 </p>
 <p className="text-xs text-[var(--text-muted)] mb-8">
 This process may take up to 24–48 hours. Please be patient.
 </p>
 <Link
 to="/login"
 className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors duration-150 active:scale-[0.98]"
 >
 <ArrowLeft className="w-4 h-4" />
 Back to Login
 </Link>
 </div>
 </div>
 </div>
 );
 }

 return (
 <div className="w-full flex-grow flex items-center justify-center px-4 py-12">
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-md p-8 md:p-10 relative overflow-hidden">

 <div className="relative z-10">
 <div className="mb-6">
 <Link to="/login" className="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors w-fit">
 <ArrowLeft className="w-4 h-4" />
 Back to Login
 </Link>
 </div>

 <div className="text-center mb-8">
 <div className="w-16 h-16 bg-[var(--accent)]/10 border border-amber-500/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
 <MessageSquare className="w-8 h-8 text-[var(--accent)]" />
 </div>
 <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Request Account Restoration</h1>
 <p className="text-sm text-[var(--text-muted)]">
 If your account was previously deleted and you'd like it restored, submit an appeal below. Our team will review your request.
 </p>
 </div>

 {error && (
 <div className="mb-4 px-4 py-3 rounded-xl bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-sm text-[var(--semantic-negative)]">
 {error}
 </div>
 )}

 <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)] ml-1">Email Address</label>
 <div className="relative">
 <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-muted)]" />
 <input
 type="email"
 placeholder="your@gmail.com"
 value={email}
 onChange={(e) => setEmail(e.target.value)}
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 pl-10 pr-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)] focus:bg-[var(--bg-surface-2)] transition-colors"
 required
 />
 </div>
 <p className="text-xs text-[var(--text-muted)] ml-1">Enter the email associated with your deleted account.</p>
 </div>

 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)] ml-1">Reason for Restoration</label>
 <div className="relative">
 <MessageSquare className="absolute left-3 top-3 w-5 h-5 text-[var(--text-muted)]" />
 <textarea
 placeholder="Please explain why you'd like your account restored..."
 value={reason}
 onChange={(e) => {
 // Strip emojis from input
 const stripped = e.target.value.replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2702}-\u{27B0}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu, '');
 setReason(stripped);
 }}
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 pl-10 pr-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)] focus:bg-[var(--bg-surface-2)] transition-colors resize-none h-28"
 required
 />
 </div>
 <p className="text-[10px] text-[var(--text-muted)] ml-1">Emojis are not allowed in your appeal.</p>
 </div>

 <button
 type="submit"
 disabled={loading}
 className="mt-2 w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-150 hover:active:scale-[0.98]"
 >
 <Send className="w-4 h-4" />
 {loading ? 'Submitting...' : 'Submit Appeal'}
 </button>
 </form>
 </div>
 </div>
 </div>
 );
};

export default AccountAppealPage;
