import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, ArrowRight, ArrowLeft } from 'lucide-react';
import { apiFetch } from '../lib/api';

const ForgotPasswordPage = () => {
 const navigate = useNavigate();
 const [email, setEmail] = useState('');
 const [loading, setLoading] = useState(false);
 const [error, setError] = useState('');

 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError('');
 setLoading(true);

 try {
 await apiFetch('/auth/forgot-password', {
 method: 'POST',
 body: { email },
 });
 // Always navigate — backend never reveals whether email exists
 navigate('/reset-password', { state: { email } });
 } catch (err: any) {
 setError(err.message);
 } finally {
 setLoading(false);
 }
 };

 return (
 <div className="w-full flex-grow flex items-center justify-center px-4 py-12">
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-md p-8 md:p-10 relative overflow-hidden">

 <div className="relative z-10">
 <div className="mb-6">
 <Link to="/login" className="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors w-fit">
 <ArrowLeft className="w-4 h-4" />
 Back to login
 </Link>
 </div>

 <div className="mb-8">
 <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Reset password</h1>
 <p className="text-sm text-[var(--text-muted)]">
 Enter the email address associated with your account and we'll send you a verification code.
 </p>
 </div>

 {error && (
 <div className="mb-5 px-4 py-3 rounded-xl bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-sm text-[var(--semantic-negative)]">
 {error}
 </div>
 )}

 <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)] ml-1">Email address</label>
 <div className="relative">
 <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-muted)]" />
 <input
 type="email"
 placeholder="name@university.edu"
 value={email}
 onChange={(e) => setEmail(e.target.value)}
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 pl-10 pr-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)] focus:bg-[var(--bg-surface-2)] transition-colors"
 required
 />
 </div>
 </div>

 <button
 type="submit"
 disabled={loading}
 className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-150 active:scale-[0.98]"
 >
 {loading ? 'Sending...' : 'Send Code'}
 {!loading && <ArrowRight className="w-4 h-4" />}
 </button>
 </form>
 </div>
 </div>
 </div>
 );
};

export default ForgotPasswordPage;

