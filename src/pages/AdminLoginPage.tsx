import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Eye, EyeOff, ShieldAlert, Mail } from 'lucide-react';
import { apiFetch } from '../lib/api';

const AdminLoginPage = () => {
 const [email, setEmail] = useState('');
 const [password, setPassword] = useState('');
 const [showPassword, setShowPassword] = useState(false);
 const [error, setError] = useState('');
 const [loading, setLoading] = useState(false);
 const navigate = useNavigate();

 const handleSubmit = async (e: React.FormEvent) => {
 e.preventDefault();
 setError('');
 setLoading(true);

 try {
 const data = await apiFetch('/hq-management/auth/login', {
 method: 'POST',
 body: { email, password }
 });

 localStorage.setItem('admin_token', data.token);
 navigate('/hq-portal');
 } catch (err: any) {
 if (err.status === 404) {
 setError('Cannot reach the server. Endpoint not found.');
 } else {
 setError(err.message || 'Cannot reach the server. Make sure the backend is running.');
 }
 } finally {
 setLoading(false);
 }
 };

 return (
 <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] font-sans flex items-center justify-center px-4">
 <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-6">
 <div>
 <div className="flex items-center gap-3 mb-6">
 <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] shrink-0">
 <ShieldAlert className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div>
 <h1 className="text-xl font-medium text-[var(--text-primary)]">Admin portal</h1>
 <p className="text-xs text-[var(--text-muted)]">Restricted access only</p>
 </div>
 </div>

 <form onSubmit={handleSubmit} className="flex flex-col gap-5">
 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)]">Admin email</label>
 <div className="relative">
 <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <input
 type="email"
 value={email}
 onChange={(e) => setEmail(e.target.value)}
 placeholder="admin@pastq.com"
 className="w-full h-10 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg pl-9 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)] transition-colors duration-150"
 required
 autoFocus
 />
 </div>
 </div>

 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)]">Admin password</label>
 <div className="relative">
 <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <input
 type={showPassword ? 'text' : 'password'}
 value={password}
 onChange={(e) => setPassword(e.target.value)}
 placeholder="••••••••••••"
 className="w-full h-10 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg pl-9 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)] transition-colors duration-150"
 required
 />
 <button
 type="button"
 onClick={() => setShowPassword(!showPassword)}
 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors duration-150"
 >
 {showPassword ? (
 <EyeOff className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 ) : (
 <Eye className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 )}
 </button>
 </div>
 </div>

 {error && (
 <div className="bg-[var(--semantic-negative)]/10 border border-[var(--semantic-negative)]/25 rounded-lg px-3.5 py-2.5 text-sm text-[var(--semantic-negative)]">
 {error}
 </div>
 )}

 <button
 type="submit"
 disabled={loading || !email || !password}
 className="w-full h-11 px-5 rounded-lg font-medium text-sm text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:bg-[var(--bg-surface-2)] disabled:text-[var(--text-muted)] transition-colors duration-150"
 >
 {loading ? 'Verifying...' : 'Access dashboard'}
 </button>
 </form>

 <div className="mt-6 text-center">
 <Link
 to="/"
 className="text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors duration-150"
 >
 ← Back to PastQ
 </Link>
 </div>
 </div>
 </div>
 </div>
 );
};

export default AdminLoginPage;
