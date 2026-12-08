import { useState, useEffect, type MouseEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Link } from 'react-router-dom';
import { ArrowLeft, Sparkles, BookOpen, AlertCircle, CheckCircle2, Loader2, BellOff, CreditCard, Bell, CheckCheck, Trash2 } from 'lucide-react';
const timeAgo = (date: Date) => {
 const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
 const fmt = (val: number, unit: string) => `${val} ${unit}${val === 1 ? '' : 's'} ago`;
 if (seconds < 10) return 'Just now';
 if (seconds < 60) return fmt(seconds, 'second');
 const minutes = Math.floor(seconds / 60);
 if (minutes < 60) return fmt(minutes, 'minute');
 const hours = Math.floor(minutes / 60);
 if (hours < 24) return fmt(hours, 'hour');
 const days = Math.floor(hours / 24);
 if (days < 30) return fmt(days, 'day');
 const months = Math.floor(days / 30);
 if (months < 12) return fmt(months, 'month');
 return fmt(Math.floor(days / 365), 'year');
};

const StudentNotificationsPage = () => {
 const { token } = useAuth();
 const [notifications, setNotifications] = useState<any[]>([]);
 const [loading, setLoading] = useState(true);
 const [markingAll, setMarkingAll] = useState(false);
 const [deletingId, setDeletingId] = useState<string | null>(null);

 const fetchNotifications = async () => {
 try {
 setLoading(true);
 const res = await apiFetch('/profile/notifications', { token: token! });
 setNotifications(res.notifications || []);
 } catch (err) {

 } finally {
 setLoading(false);
 }
 };

 useEffect(() => {
 if (token) fetchNotifications();
 }, [token]);

 const markAllAsRead = async () => {
 if (markingAll) return;
 setMarkingAll(true);
 try {
 await apiFetch('/profile/notifications/read-all', { method: 'PATCH', token: token! });
 setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
 window.dispatchEvent(new CustomEvent('notifications_updated'));
 } catch (err) {

 } finally {
 setMarkingAll(false);
 }
 };

 const markAsRead = async (id: string) => {
 try {
 await apiFetch(`/profile/notifications/${id}/read`, { method: 'PATCH', token: token! });
 setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
 window.dispatchEvent(new CustomEvent('notifications_updated'));
 } catch (err) {

 }
 };

 const deleteNotification = async (e: MouseEvent<HTMLButtonElement>, id: string) => {
 e.stopPropagation();
 if (deletingId === id) return;
 setDeletingId(id);
 try {
 await apiFetch(`/profile/notifications/${id}`, { method: 'DELETE', token: token! });
 setNotifications((prev) => prev.filter((n) => n.id !== id));
 window.dispatchEvent(new CustomEvent('notifications_updated'));
 } catch (err) {

 } finally {
 setDeletingId(null);
 }
 };

 const getIcon = (type: string) => {
 switch (type) {
 case 'ai': return Sparkles;
 case 'paper': return BookOpen;
 case 'success': return CheckCircle2;
 case 'payment': return CreditCard;
 case 'system': return Bell;
 default: return AlertCircle;
 }
 };

 const getColor = (type: string) => {
 switch (type) {
 case 'ai': return 'text-[var(--accent)]';
 case 'paper': return 'text-[var(--accent)]';
 case 'success': return 'text-[var(--semantic-positive)]';
 case 'payment': return 'text-[var(--semantic-positive)]';
 case 'system': return 'text-[var(--accent)]';
 default: return 'text-[var(--accent)]';
 }
 };

 const getBg = (type: string) => {
 switch (type) {
 case 'ai': return 'bg-purple-500/10';
 case 'paper': return 'bg-[var(--accent)]/10';
 case 'success': return 'bg-[var(--semantic-positive)]/8';
 case 'payment': return 'bg-[var(--semantic-positive)]/8';
 case 'system': return 'bg-[var(--accent)]/10';
 default: return 'bg-[var(--accent)]/10';
 }
 };

 return (
 <div className="w-full flex-grow flex flex-col items-center px-4 md:px-8 max-w-4xl mx-auto py-12">
 <div className="w-full mb-6">
 <Link to="/profile" className="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors w-fit mb-4">
 <ArrowLeft className="w-4 h-4" />
 Back to Profile
 </Link>
 <div className="flex flex-wrap items-center justify-between gap-4">
 <div>
 <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-2">Notifications</h1>
 <p className="text-[var(--text-muted)]">Stay updated with your account and new features.</p>
 </div>
 {notifications.some(n => !n.is_read) && (
 <button
 type="button"
 onClick={markAllAsRead}
 disabled={markingAll}
 className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 border border-indigo-500/35 text-[var(--accent)] text-xs sm:text-sm font-bold shadow-sm transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-50"
 >
 {markingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCheck className="w-4 h-4" />}
 <span>{markingAll ? 'Marking...' : 'Mark all as read'}</span>
 </button>
 )}
 </div>
 </div>

 <div className="w-full flex flex-col gap-4">
 {loading ? (
 <div className="py-20 flex flex-col items-center justify-center text-[var(--text-muted)] gap-4">
 <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
 <p>Loading your updates...</p>
 </div>
 ) : notifications.length === 0 ? (
 <div className="py-16 flex flex-col items-center justify-center text-center gap-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-[var(--border)]">
 <div className="p-4 rounded-2xl bg-[var(--accent)]/10 text-[var(--accent)]">
 <BellOff className="w-8 h-8" />
 </div>
 <div>
 <h3 className="font-semibold text-[var(--text-primary)] mb-1">No notifications yet</h3>
 <p className="text-sm text-[var(--text-muted)] max-w-xs">
 You'll see updates here when you upgrade your plan, use AI features, or access papers.
 </p>
 </div>
 </div>
 ) : (
 notifications.map((notif) => {
 const Icon = getIcon(notif.type);
 return (
 <div
 key={notif.id}
 onClick={() => !notif.is_read && markAsRead(notif.id)}
 className={`rounded-xl border border-[var(--border)] p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4 transition-colors cursor-pointer ${
 !notif.is_read
 ? 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-2)]/80'
 : 'bg-[var(--bg-surface)] opacity-75 hover:opacity-100'
 }`}
 >
 <div className={`p-2.5 sm:p-3 rounded-xl ${getBg(notif.type)} ${getColor(notif.type)} shrink-0`}>
 <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
 </div>

 <div className="flex-1 min-w-0">
 <div className="flex items-start justify-between gap-3">
 <div className="min-w-0">
 <div className="flex items-center gap-2">
 {!notif.is_read && (
 <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" title="Unread" />
 )}
 <h3 className={`text-sm sm:text-base font-semibold leading-snug ${!notif.is_read ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
 {notif.title}
 </h3>
 </div>
 <span className="block text-xs text-[var(--text-muted)] mt-0.5">
 {timeAgo(new Date(notif.created_at))}
 </span>
 </div>

 <button
 type="button"
 onClick={(e) => deleteNotification(e, notif.id)}
 disabled={deletingId === notif.id}
 title="Delete notification"
 aria-label="Delete notification"
 className="p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--semantic-negative)]/15 border border-[var(--border)] hover:border-red-500/30 text-[var(--text-muted)] hover:text-[var(--semantic-negative)] transition-colors duration-150 cursor-pointer shrink-0 disabled:opacity-50"
 >
 {deletingId === notif.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
 </button>
 </div>

 <p className="text-sm text-[var(--text-muted)] whitespace-pre-line leading-relaxed mt-2.5">
 {notif.description || notif.message}
 </p>
 </div>
 </div>
 );
 })
 )}
 </div>
 </div>
 );
};

export default StudentNotificationsPage;
