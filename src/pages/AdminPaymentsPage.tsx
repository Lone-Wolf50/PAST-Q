import { useState, useEffect } from 'react';
import { Search, ArrowUpRight, CheckCircle2, XCircle, Menu, Filter, DollarSign, Users, AlertCircle, UserX, RotateCw } from 'lucide-react';
import AdminSidebar from '../components/AdminSidebar';
import { apiFetch } from '../lib/api';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { AlertModal } from '../components/ui/AlertModal';

const AdminPaymentsPage = () => {
 const [sidebarOpen, setSidebarOpen] = useState(false);
 const [payments, setPayments] = useState<any[]>([]);
 const [stats, setStats] = useState<any>(null);
 const [loading, setLoading] = useState(true);
 const [selectedStatus, setSelectedStatus] = useState('');
 const [searchTerm, setSearchTerm] = useState('');
 const [verifyRef, setVerifyRef] = useState('');
 const [verifyingRef, setVerifyingRef] = useState(false);
 const [syncingPaystack, setSyncingPaystack] = useState(false);

 // UI States
 const [alert, setAlert] = useState<{ show: boolean, title: string, message: string, variant: 'success' | 'error' | 'info' }>({
 show: false, title: '', message: '', variant: 'info'
 });
 const [confirm, setConfirm] = useState<{ show: boolean, id: string | null }>({
 show: false, id: null
 });

 const fetchData = async () => {
 try {
 const token = localStorage.getItem('admin_token');
 if (!token) return;
 const [payRes, statRes] = await Promise.all([
 apiFetch('/hq-management/payments', { token }),
 apiFetch('/hq-management/stats', { token })
 ]);
 setPayments(payRes.transactions || []);
 setStats(statRes);
 } catch (err) {

 } finally {
 setLoading(false);
 }
 };

 useEffect(() => {
 fetchData();
 }, []);

 const handleDeactivateClick = (userId: string) => {
 setConfirm({ show: true, id: userId });
 };

 const handleConfirmDeactivate = async () => {
 const userId = confirm.id;
 if (!userId) return;

 try {
 await apiFetch(`/hq-management/users/${userId}/status`, {
 method: 'PATCH',
 body: { status: 'deactivated' },
 token: localStorage.getItem('admin_token')!
 });
 setConfirm({ show: false, id: null });
 setAlert({ show: true, title: 'User deactivated', message: 'The user account has been successfully deactivated.', variant: 'success' });
 fetchData();
 } catch (err: any) {

 setAlert({
 show: true,
 title: 'Action failed',
 message: err.message || 'Could not deactivate the user account.',
 variant: 'error'
 });
 }
 };

 const handleVerifyReference = async (e: React.FormEvent) => {
  e.preventDefault();
  const ref = verifyRef.trim();
  if (!ref || verifyingRef) return;

  setVerifyingRef(true);
  try {
   const res = await apiFetch('/hq-management/payments/verify', {
    method: 'POST',
    body: { reference: ref },
    token: localStorage.getItem('admin_token') || undefined,
   });
   setVerifyRef('');
   setAlert({
    show: true,
    title: 'Payment Verified',
    message: res.message || `Reference ${ref} verified successfully.`,
    variant: 'success',
   });
   fetchData();
  } catch (err: any) {
   setAlert({
    show: true,
    title: 'Verification Failed',
    message: err?.message || 'Could not verify Paystack reference.',
    variant: 'error',
   });
  } finally {
   setVerifyingRef(false);
  }
 };

 const handleSyncPaystack = async () => {
  if (syncingPaystack) return;
  setSyncingPaystack(true);
  try {
   const res = await apiFetch('/hq-management/payments/sync', {
    method: 'POST',
    token: localStorage.getItem('admin_token') || undefined,
   });
   setAlert({
    show: true,
    title: 'Paystack Sync Complete',
    message: res.message || 'Paystack transactions synced.',
    variant: 'success',
   });
   fetchData();
  } catch (err: any) {
   setAlert({
    show: true,
    title: 'Sync Failed',
    message: err?.message || 'Could not sync transactions from Paystack.',
    variant: 'error',
   });
  } finally {
   setSyncingPaystack(false);
  }
 };

 const handleExportReport = () => {
 if (payments.length === 0) {
 setAlert({
 show: true,
 title: 'No data',
 message: 'There are no transactions to export.',
 variant: 'info'
 });
 return;
 }

 const headers = ['Transaction ID', 'Student Name', 'Student Email', 'Plan', 'Amount (GHS)', 'Status', 'Date'];

 const escapeCSV = (val: any) => {
 if (val === null || val === undefined) return '';
 const str = String(val);
 if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
 return `"${str.replace(/"/g, '""')}"`;
 }
 return str;
 };

 const csvRows = [
 headers.join(','),
 ...payments.map(p => [
 escapeCSV(p.reference),
 escapeCSV(p.upsa_users?.full_name),
 escapeCSV(p.upsa_users?.email),
 escapeCSV(p.plan),
 escapeCSV(p.amount),
 escapeCSV(p.status),
 escapeCSV(new Date(p.created_at).toLocaleDateString())
 ].join(','))
 ];

 const csvContent = '\uFEFF' + csvRows.join('\r\n');
 const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
 const url = URL.createObjectURL(blob);
 const link = document.createElement('a');

 const dateStr = new Date().toISOString().split('T')[0];
 link.setAttribute('href', url);
 link.setAttribute('download', `payment_report_${dateStr}.csv`);
 link.style.visibility = 'hidden';
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 URL.revokeObjectURL(url);

 setAlert({
 show: true,
 title: 'Export successful',
 message: `Successfully exported ${payments.length} transactions to CSV.`,
 variant: 'success'
 });
 };

 const filteredPayments = payments.filter(p => {
 const matchSearch = !searchTerm ||
 p.reference.toLowerCase().includes(searchTerm.toLowerCase()) ||
 p.upsa_users?.full_name.toLowerCase().includes(searchTerm.toLowerCase());
 const matchStatus = !selectedStatus || p.status === selectedStatus;
 return matchSearch && matchStatus;
 });

 return (
 <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex font-sans">
 <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

 <div className="flex-1 flex flex-col lg:ml-64">
 <header className="sticky top-0 z-20 bg-[var(--bg-base)] border-b border-[var(--border)] px-4 md:px-8 py-4 flex items-center justify-between">
 <div className="flex items-center gap-4">
 <button
 onClick={() => setSidebarOpen(true)}
 className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-secondary)] transition-colors duration-150"
 >
 <Menu className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </button>
 <h1 className="text-lg font-medium text-[var(--text-primary)]">Payments</h1>
 </div>
 <button
 onClick={() => fetchData()}
 className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-muted)] transition-colors duration-150"
 title="Refresh data"
 >
 <RotateCw className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </button>
 </header>

 <main className="flex-1 p-4 md:p-8">
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
 <div>
 <h1 className="text-2xl font-medium text-[var(--text-primary)] mb-1">Revenue & transactions</h1>
 <p className="text-sm text-[var(--text-muted)]">Monitor system financial health and manage subscriber statuses.</p>
 </div>
 <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
  <form onSubmit={handleVerifyReference} className="flex items-center gap-2">
   <input
    type="text"
    value={verifyRef}
    onChange={(e) => setVerifyRef(e.target.value)}
    placeholder="Paste Paystack ref..."
    className="h-9 px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] w-48"
   />
   <button
    type="submit"
    disabled={!verifyRef.trim() || verifyingRef}
    className="h-9 px-3.5 rounded-lg inline-flex items-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-medium transition-colors duration-150 disabled:opacity-50"
   >
    <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
    {verifyingRef ? 'Verifying...' : 'Verify Ref'}
   </button>
  </form>
  <button
   onClick={handleSyncPaystack}
   disabled={syncingPaystack}
   className="h-9 px-3.5 rounded-lg inline-flex items-center gap-2 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-sm font-medium text-[var(--text-primary)] transition-colors duration-150 disabled:opacity-50"
  >
   <RotateCw className={`w-4 h-4 text-[var(--text-muted)] ${syncingPaystack ? 'animate-spin' : ''}`} strokeWidth={1.5} />
   {syncingPaystack ? 'Syncing...' : 'Sync Paystack'}
  </button>
  <button
  onClick={handleExportReport}
  className="h-9 px-3.5 rounded-lg inline-flex items-center gap-2 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-sm font-medium text-[var(--text-primary)] transition-colors duration-150"
  >
  <ArrowUpRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
  Export report
  </button>
 </div>
 </div>

 {/* Quick Stats Grid */}
 <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
 <div className="bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-hover)] rounded-xl p-5 transition-colors duration-150">
 <div className="flex items-center gap-3 mb-4">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center">
 <DollarSign className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <p className="text-sm font-medium text-[var(--text-muted)]">Total revenue</p>
 </div>
 <h3 className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums font-mono">
 GH₵{Number(stats?.totalRevenue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
 </h3>
 <div className="flex items-center gap-1.5 mt-4 text-xs font-medium text-[var(--semantic-positive)]">
 <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
 Updated live
 </div>
 </div>

 <div className="bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-hover)] rounded-xl p-5 transition-colors duration-150">
 <div className="flex items-center gap-3 mb-4">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center">
 <Users className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <p className="text-sm font-medium text-[var(--text-muted)]">Active subs</p>
 </div>
 <h3 className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums font-mono">
 {stats?.activeSubscribers || 0}
 </h3>
 <div className="flex items-center gap-1.5 mt-4 text-xs font-medium text-[var(--semantic-positive)]">
 <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
 Currently paying
 </div>
 </div>

 <div className="bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-hover)] rounded-xl p-5 transition-colors duration-150">
 <div className="flex items-center gap-3 mb-4">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center">
 <AlertCircle className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <p className="text-sm font-medium text-[var(--text-muted)]">Failed attempts</p>
 </div>
 <h3 className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums font-mono">
 {stats?.failedTransactions || 0}
 </h3>
 <div className="flex items-center gap-1.5 mt-4 text-xs font-medium text-[var(--semantic-negative)]">
 <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
 Action required
 </div>
 </div>
 </div>

 {/* Mobile Cards View (Visible on mobile only) */}
 <div className="grid grid-cols-1 gap-4 lg:hidden">
 {loading ? (
 <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-6 text-center text-sm text-[var(--text-muted)]">
 Loading transactions...
 </div>
 ) : filteredPayments.length === 0 ? (
 <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-6 text-center text-sm text-[var(--text-muted)]">
 No records found.
 </div>
 ) : (
 filteredPayments.map((payment) => (
 <div key={payment.id} className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col gap-4">
 <div className="flex items-start justify-between gap-3">
 <div className="flex flex-col gap-1 min-w-0">
 <span className="text-sm font-medium text-[var(--text-primary)] truncate">{payment.upsa_users?.full_name}</span>
 <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums truncate">{payment.reference}</span>
 </div>
 <div className="flex flex-col items-end shrink-0">
 <span className="text-sm font-medium text-[var(--text-primary)] tabular-nums font-mono">
 GH₵{Number(payment.amount || 0).toFixed(2)}
 </span>
 <span className="text-xs font-medium text-[var(--accent)] capitalize">{payment.plan}</span>
 </div>
 </div>

 <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
 <div className="flex items-center gap-3">
 {payment.status === 'success' ? (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--semantic-positive)]/10 text-[var(--semantic-positive)] text-xs font-medium border border-[var(--semantic-positive)]/25">
 <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
 Success
 </span>
 ) : (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--semantic-negative)]/10 text-[var(--semantic-negative)] text-xs font-medium border border-[var(--semantic-negative)]/25">
 <XCircle className="w-4 h-4" strokeWidth={1.5} />
 Failed
 </span>
 )}
 <span className="text-xs text-[var(--text-muted)] tabular-nums font-mono">
 {new Date(payment.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
 </span>
 </div>

 {payment.status === 'failed' && payment.upsa_users?.status !== 'deactivated' ? (
 <button
 onClick={() => handleDeactivateClick(payment.user_id)}
 className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[var(--semantic-negative)]/10 text-[var(--semantic-negative)] border border-[var(--semantic-negative)]/25 hover:border-[var(--border-hover)] transition-colors duration-150"
 title="Deactivate user account"
 >
 <UserX className="w-4 h-4" strokeWidth={1.5} />
 </button>
 ) : (
 <span className="text-[var(--text-muted)] text-xs font-medium">-</span>
 )}
 </div>
 </div>
 ))
 )}
 </div>

 {/* Desktop Table (Hidden on mobile) */}
 <div className="hidden lg:block bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl overflow-hidden">
 <div className="p-5 border-b border-[var(--border)] flex flex-col lg:flex-row justify-between items-center gap-4">
 <div className="relative flex-1 w-full lg:w-auto">
 <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <input
 type="text"
 value={searchTerm}
 onChange={(e) => setSearchTerm(e.target.value)}
 placeholder="Search by ID or user..."
 className="h-9 w-full lg:w-80 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg pl-9 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-hover)] transition-colors duration-150"
 />
 </div>
 <div className="flex items-center gap-3 w-full lg:w-auto">
 <Filter className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <select
 value={selectedStatus}
 onChange={(e) => setSelectedStatus(e.target.value)}
 className="h-9 px-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-hover)] transition-colors duration-150"
 >
 <option value="">All statuses</option>
 <option value="success">Successful</option>
 <option value="failed">Failed</option>
 </select>
 </div>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse min-w-[900px]">
 <thead>
 <tr className="border-b border-[var(--border)] text-xs text-[var(--text-muted)] bg-[var(--bg-surface-2)] font-medium">
 <th className="px-6 py-3.5 font-medium">Transaction ID</th>
 <th className="px-6 py-3.5 font-medium">User details</th>
 <th className="px-6 py-3.5 font-medium">Plan / amount</th>
 <th className="px-6 py-3.5 font-medium text-center">Status</th>
 <th className="px-6 py-3.5 font-medium">Date</th>
 <th className="px-6 py-3.5 font-medium text-right">Moderation</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-[var(--border)]">
 {loading ? (
 <tr><td colSpan={6} className="py-16 text-center text-sm text-[var(--text-muted)]">Loading transactions...</td></tr>
 ) : filteredPayments.length === 0 ? (
 <tr><td colSpan={6} className="py-16 text-center text-sm text-[var(--text-muted)]">No records matching your search.</td></tr>
 ) : (
 filteredPayments.map((payment) => (
 <tr key={payment.id} className="hover:bg-[var(--bg-surface-2)] transition-colors duration-150">
 <td className="px-6 py-4 font-mono tabular-nums text-xs text-[var(--text-muted)]">{payment.reference}</td>
 <td className="px-6 py-4">
 <div className="flex flex-col">
 <span className="text-sm font-medium text-[var(--text-primary)]">{payment.upsa_users?.full_name}</span>
 <span className="text-xs text-[var(--text-muted)]">{payment.upsa_users?.email}</span>
 </div>
 </td>
 <td className="px-6 py-4">
 <div className="flex flex-col">
 <span className="text-sm font-medium text-[var(--text-primary)] tabular-nums font-mono">
 GH₵{Number(payment.amount || 0).toFixed(2)}
 </span>
 <span className="text-xs font-medium text-[var(--accent)] capitalize">{payment.plan}</span>
 </div>
 </td>
 <td className="px-6 py-4 text-center">
 {payment.status === 'success' ? (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--semantic-positive)]/10 text-[var(--semantic-positive)] text-xs font-medium border border-[var(--semantic-positive)]/25">
 <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
 Successful
 </span>
 ) : (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--semantic-negative)]/10 text-[var(--semantic-negative)] text-xs font-medium border border-[var(--semantic-negative)]/25">
 <XCircle className="w-4 h-4" strokeWidth={1.5} />
 Failed
 </span>
 )}
 </td>
 <td className="px-6 py-4 text-xs text-[var(--text-muted)] tabular-nums font-mono">
 {new Date(payment.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}
 </td>
 <td className="px-6 py-4 text-right">
 {payment.status === 'failed' && payment.upsa_users?.status !== 'deactivated' ? (
 <button
 onClick={() => handleDeactivateClick(payment.user_id)}
 title="Deactivate user account"
 className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[var(--semantic-negative)]/10 hover:bg-[var(--semantic-negative)]/20 text-[var(--semantic-negative)] border border-[var(--semantic-negative)]/25 transition-colors duration-150"
 >
 <UserX className="w-4 h-4" strokeWidth={1.5} />
 </button>
 ) : (
 <span className="text-[var(--text-muted)] text-xs font-medium">-</span>
 )}
 </td>
 </tr>
 ))
 )}
 </tbody>
 </table>
 </div>
 </div>
 </main>
 </div>

 {/* Custom UI Modals */}
 <ConfirmModal
 isOpen={confirm.show}
 onClose={() => setConfirm({ show: false, id: null })}
 onConfirm={handleConfirmDeactivate}
 title="Deactivate user"
 message="Are you sure you want to deactivate this user account? They will be blocked from accessing all paid features and the AI tutor."
 confirmText="Deactivate account"
 variant="danger"
 />

 <AlertModal
 isOpen={alert.show}
 onClose={() => setAlert({ ...alert, show: false })}
 title={alert.title}
 message={alert.message}
 variant={alert.variant}
 />
 </div>
 );
};

export default AdminPaymentsPage;
