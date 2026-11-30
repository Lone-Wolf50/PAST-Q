import { useState, useEffect } from 'react';
import { Bell, Check, Trash2, Menu, Flag, Loader2, UserX, TriangleAlert } from 'lucide-react';
import AdminSidebar from '../components/AdminSidebar';
import { apiFetch } from '../lib/api';

const AdminNotificationsPage = () => {
 const [sidebarOpen, setSidebarOpen] = useState(false);
 const [notifications, setNotifications] = useState<any[]>([]);
 const [markingId, setMarkingId] = useState<string | null>(null);
 const [markingAll, setMarkingAll] = useState(false);

 const fetchNotifications = async () => {
 try {
 const token = localStorage.getItem('admin_token');
 if (!token) return;
 const res = await apiFetch('/hq-management/notifications', { token });
 setNotifications(res.notifications || []);
 } catch {
 }
 };

 useEffect(() => {
 fetchNotifications();
 }, []);

 const markAsRead = async (id: string) => {
 setMarkingId(id);
 try {
 await apiFetch(`/hq-management/notifications/${id}`, { method: 'PATCH', token: localStorage.getItem('admin_token')! });
 await fetchNotifications();
 } catch { /* console log removed */ } finally {
 setMarkingId(null);
 }
 };

 const markAllRead = async () => {
 setMarkingAll(true);
 try {
 await apiFetch('/hq-management/notifications/read-all', { method: 'PATCH', token: localStorage.getItem('admin_token')! });
 await fetchNotifications();
 } catch { /* console log removed */ } finally {
 setMarkingAll(false);
 }
 };

 const deleteNotification = async (id: string) => {
 try {
 await apiFetch(`/hq-management/notifications/${id}`, { method: 'DELETE', token: localStorage.getItem('admin_token')! });
 fetchNotifications();
 } catch { /* console log removed */ }
 };

 return (
 <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex font-sans">
 <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

 <div className="flex-1 flex flex-col lg:ml-64">
 <header className="sticky top-0 z-20 bg-[var(--bg-base)] border-b border-[var(--border)] px-4 md:px-8 py-4 flex items-center gap-4 lg:hidden">
 <button
 onClick={() => setSidebarOpen(true)}
 className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-secondary)] transition-colors duration-150"
 >
 <Menu className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </button>
 <h1 className="text-lg font-medium text-[var(--text-primary)]">Notifications</h1>
 </header>

 <main className="flex-1 p-4 md:p-8 max-w-4xl">
 <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
 <div>
 <h1 className="text-2xl font-medium text-[var(--text-primary)] mb-1">Notifications</h1>
 <p className="text-sm text-[var(--text-muted)]">View and manage system alerts and user activity.</p>
 </div>
 <button
 className="h-9 px-3.5 rounded-lg inline-flex items-center gap-2 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-primary)] transition-colors duration-150 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto"
 onClick={markAllRead}
 disabled={markingAll}
 >
 {markingAll ? (
 <Loader2 className="w-4 h-4 text-[var(--text-muted)] animate-spin" strokeWidth={1.5} />
 ) : (
 <Check className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 )}
 {markingAll ? 'Marking...' : 'Mark all read'}
 </button>
 </div>

 <div className="flex flex-col gap-4">
 {notifications.length === 0 ? (
 <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl p-6 text-center text-sm text-[var(--text-muted)]">
 <Bell className="w-4 h-4 text-[var(--text-muted)] mx-auto mb-3" strokeWidth={1.5} />
 <p>No notifications right now.</p>
 </div>
 ) : (
 notifications.map((notif) => {
 const isReport = notif.type === 'report';
 const isAlert = notif.type === 'alert'; // account deletion
 const isWarning = notif.type === 'warning'; // failed attempts

 const cardSurface = (isReport || isAlert) && !notif.is_read
 ? 'bg-[var(--bg-surface)] border-[var(--semantic-negative)]/40'
 : isWarning && !notif.is_read
 ? 'bg-[var(--bg-surface-2)] border-[var(--border-hover)]'
 : !notif.is_read
 ? 'bg-[var(--bg-surface)] border-[var(--accent)]/40'
 : 'bg-[var(--bg-surface)] border-[var(--border)]';

 const iconColor = (isReport || isAlert) && !notif.is_read
 ? 'text-[var(--semantic-negative)]'
 : !notif.is_read && !isWarning
 ? 'text-[var(--accent)]'
 : 'text-[var(--text-muted)]';

 const NotifIcon = isReport ? Flag : isAlert ? UserX : isWarning ? TriangleAlert : Bell;

 return (
 <div
 key={notif.id}
 className={`rounded-xl border p-5 flex items-start gap-4 transition-colors duration-150 ${cardSurface}`}
 >
 <div className="w-8 h-8 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0 mt-0.5">
 <NotifIcon className={`w-4 h-4 ${iconColor}`} strokeWidth={1.5} />
 </div>
 <div className="flex-grow min-w-0">
 <div className="flex items-start justify-between gap-4">
 <div className="min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <h3 className={`text-sm font-medium ${!notif.is_read ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
 {notif.title}
 </h3>
 {isReport && (
 <span className="px-2 py-0.5 rounded-md bg-[var(--semantic-negative)]/10 text-[var(--semantic-negative)] text-xs font-medium border border-[var(--semantic-negative)]/25">
 Content report
 </span>
 )}
 {isAlert && (
 <span className="px-2 py-0.5 rounded-md bg-[var(--semantic-negative)]/10 text-[var(--semantic-negative)] text-xs font-medium border border-[var(--semantic-negative)]/25">
 Account deleted
 </span>
 )}
 {isWarning && (
 <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] text-[var(--text-secondary)] text-xs font-medium border border-[var(--border)]">
 Warning
 </span>
 )}
 </div>
 <p className="text-sm text-[var(--text-secondary)] mt-1">{notif.message}</p>
 <p className="text-xs text-[var(--text-muted)] mt-2 tabular-nums font-mono">
 {new Date(notif.created_at).toLocaleString()}
 </p>
 </div>
 <div className="flex items-center gap-2 shrink-0">
 {!notif.is_read && (
 <button
 onClick={() => markAsRead(notif.id)}
 disabled={markingId === notif.id}
 className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[var(--bg-surface-2)] hover:border-[var(--border-hover)] border border-[var(--border)] text-[var(--semantic-positive)] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
 title="Mark as read"
 >
 {markingId === notif.id ? (
 <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
 ) : (
 <Check className="w-4 h-4" strokeWidth={1.5} />
 )}
 </button>
 )}
 <button
 onClick={() => deleteNotification(notif.id)}
 className="h-8 w-8 rounded-lg inline-flex items-center justify-center bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-muted)] hover:text-[var(--semantic-negative)] transition-colors duration-150"
 title="Delete"
 >
 <Trash2 className="w-4 h-4" strokeWidth={1.5} />
 </button>
 </div>
 </div>
 </div>
 </div>
 );
 })
 )}
 </div>
 </main>
 </div>
 </div>
 );
};

export default AdminNotificationsPage;
