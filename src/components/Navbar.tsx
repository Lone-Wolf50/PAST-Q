import { Link, useLocation } from 'react-router-dom';
import { Home, FileText, User, Tag, BrainCircuit, HelpCircle, Trophy, Bell, FolderDown } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { clsx } from 'clsx';
import { Fragment, useState, useEffect } from 'react';
import { ThemeToggle } from './ui/ThemeToggle';
import { apiFetch } from '../lib/api';

const Navbar = () => {
 const location = useLocation();
 const { isLoggedIn, user, token } = useAuth();
 const [unreadCount, setUnreadCount] = useState(0);
 const [avatarError, setAvatarError] = useState(false);

 useEffect(() => {
 setAvatarError(false);
 }, [user?.avatar_url]);

 const fetchUnreadCount = async () => {
 if (!token) return;
 try {
 const res = await apiFetch('/profile/notifications', { token });
 if (res.notifications) {
 const unread = res.notifications.filter((n: any) => !n.is_read).length;
 setUnreadCount(unread);
 }
 } catch (err) {
 // ignore
 }
 };

 useEffect(() => {
 if (token) {
 fetchUnreadCount();
 } else {
 setUnreadCount(0);
 }

 const handleUpdate = () => {
 fetchUnreadCount();
 };

 window.addEventListener('notifications_updated', handleUpdate);
 const interval = setInterval(fetchUnreadCount, 30000);

 return () => {
 window.removeEventListener('notifications_updated', handleUpdate);
 clearInterval(interval);
 };
 }, [token]);

 const desktopNavLinks = [
 { name: 'Home', path: '/', icon: Home },
 { name: 'Papers', path: '/papers', icon: FileText },
 { name: 'Downloads', path: '/downloads', icon: FolderDown },
 { name: 'Quiz', path: '/quiz', icon: HelpCircle },
 { name: 'Leaderboard', path: '/leaderboard', icon: Trophy },
 { name: 'Pricing', path: '/pricing', icon: Tag },
 ];

 const mobileNavLinks = [
 { name: 'Papers', path: '/papers', icon: FileText },
 { name: 'Downloads', path: '/downloads', icon: FolderDown },
 { name: 'Quiz', path: '/quiz', icon: HelpCircle },
 { name: 'Account', path: '/profile', icon: User },
 ];

 return (
 <Fragment>
 {/* Top Navbar */}
 <header className="sticky top-0 z-50 w-full border-b border-[var(--border)] bg-[var(--bg-base)]/95 shrink-0">
 <nav className="w-full flex items-center justify-between h-14 px-4 md:px-8 max-w-7xl mx-auto">
 <div className="flex items-center gap-6 lg:gap-8">
 <Link
 to="/"
 className="flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-md"
 >
 <div className="flex items-center justify-center w-7 h-7 rounded-md overflow-hidden border border-[var(--border)] bg-[var(--bg-surface)]">
 <img src="/pwa-icon-512.png" alt="PastQ Logo" className="w-full h-full object-cover" />
 </div>
 <span className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
 PastQ
 </span>
 </Link>

 {/* PC & Tablet Navigation Links */}
 {isLoggedIn && (
 <ul className="hidden md:flex items-center gap-1">
 {desktopNavLinks.map((link) => {
 const isActive = location.pathname === link.path;
 const Icon = link.icon;

 return (
 <li key={link.name}>
 <Link
 to={link.path}
 className={clsx(
 "flex items-center gap-2 h-8 px-3 rounded-lg text-[13px] font-medium transition-colors duration-150",
 isActive
 ? "bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border)]"
 : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
 )}
 >
 <Icon
 className={clsx(
 "w-4 h-4 shrink-0",
 isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 strokeWidth={1.5}
 />
 <span>{link.name}</span>
 </Link>
 </li>
 );
 })}

 <li>
 <Link
 to="/ask-ai"
 className={clsx(
 "flex items-center gap-2 h-8 px-3 rounded-lg text-[13px] font-medium transition-colors duration-150",
 location.pathname === '/ask-ai'
 ? "bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border)]"
 : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
 )}
 >
 <BrainCircuit
 className={clsx(
 "w-4 h-4 shrink-0",
 location.pathname === '/ask-ai' ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 strokeWidth={1.5}
 />
 <span>Cortana</span>
 </Link>
 </li>
 </ul>
 )}
 </div>

 <div className="flex items-center gap-2 md:gap-3">
 <ThemeToggle />

 {isLoggedIn ? (
 <>
 <Link
 to="/leaderboard"
 className={clsx(
 "md:hidden relative flex items-center justify-center w-8 h-8 rounded-lg border transition-colors duration-150",
 location.pathname === '/leaderboard'
 ? "bg-[var(--bg-surface-2)] border-[var(--border-hover)] text-[var(--accent)]"
 : "bg-[var(--bg-surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
 )}
 title="Leaderboard"
 >
 <Trophy className="w-4 h-4" strokeWidth={1.5} />
 </Link>

 <Link
 to="/notifications"
 className={clsx(
 "relative flex items-center justify-center w-8 h-8 rounded-lg border transition-colors duration-150",
 location.pathname === '/notifications'
 ? "bg-[var(--bg-surface-2)] border-[var(--border-hover)] text-[var(--accent)]"
 : "bg-[var(--bg-surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
 )}
 title="Notifications"
 >
 <Bell className="w-4 h-4" strokeWidth={1.5} />
 {unreadCount > 0 && (
 <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-[var(--semantic-negative)] text-[10px] font-mono font-medium text-[var(--accent-ink)] rounded-full flex items-center justify-center tabular-nums">
 {unreadCount}
 </span>
 )}
 </Link>

 <Link
 to="/profile"
 className={clsx(
 "hidden md:flex items-center gap-2 h-8 pl-1.5 pr-3 rounded-lg border transition-colors duration-150",
 location.pathname === '/profile'
 ? "bg-[var(--bg-surface-2)] border-[var(--border-hover)]"
 : "bg-[var(--bg-surface)] border-[var(--border)] hover:border-[var(--border-hover)]"
 )}
 >
 <div className="w-5 h-5 rounded overflow-hidden bg-[var(--bg-surface-2)] flex items-center justify-center border border-[var(--border)] shrink-0">
 {user?.avatar_url && !avatarError ? (
 <img
 src={user.avatar_url}
 alt={user.full_name || 'Profile'}
 referrerPolicy="no-referrer"
 onError={() => setAvatarError(true)}
 className="w-full h-full object-cover"
 />
 ) : (
 <User className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={1.5} />
 )}
 </div>
 <span className="text-[13px] font-medium text-[var(--text-primary)] max-w-[100px] truncate">
 {user?.full_name || 'Account'}
 </span>
 </Link>
 </>
 ) : (
 <div className="flex items-center gap-2">
 <Link
 to="/login"
 className="flex items-center h-8 px-3 rounded-lg text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
 >
 Log in
 </Link>
 <Link
 to="/register"
 className="hidden sm:flex items-center h-8 px-3.5 rounded-lg text-[13px] font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] transition-colors duration-150"
 >
 Create account
 </Link>
 </div>
 )}
 </div>
 </nav>
 </header>

 {/* Bottom Mobile Navigation — solid, clean bar */}
 {isLoggedIn && (
 <div className="md:hidden fixed bottom-0 left-0 w-full z-50 pointer-events-none">
 <div className="pointer-events-auto mx-3 mb-3 flex items-center justify-between px-1 py-1.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)]">
 {/* Left two links */}
 {mobileNavLinks.slice(0, 2).map((link) => {
 const isActive = location.pathname === link.path;
 const Icon = link.icon;
 return (
 <Link
 key={link.name}
 to={link.path}
 className="flex flex-col items-center gap-0.5 flex-1 min-w-0 py-1"
 >
 <div
 className={clsx(
 "flex items-center justify-center w-9 h-7 rounded-lg transition-colors duration-150",
 isActive
 ? "bg-[var(--accent-soft)]"
 : "bg-transparent"
 )}
 >
 <Icon
 className={clsx(
 "w-[18px] h-[18px]",
 isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 strokeWidth={1.5}
 />
 </div>
 <span
 className={clsx(
 "text-[10px] font-medium",
 isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 >
 {link.name}
 </span>
 </Link>
 );
 })}

 {/* Centre — Cortana button */}
 <Link
 to="/ask-ai"
 className="flex flex-col items-center gap-0.5 flex-1 min-w-0 py-1 -mt-1"
 >
 <div
 className={clsx(
 "flex items-center justify-center w-11 h-9 rounded-xl transition-colors duration-150",
 location.pathname === '/ask-ai'
 ? "bg-[var(--accent)] text-[var(--accent-ink)]"
 : "bg-[var(--accent-soft)] text-[var(--accent)]"
 )}
 >
 <BrainCircuit className="w-5 h-5" strokeWidth={1.5} />
 </div>
 <span
 className={clsx(
 "text-[10px] font-semibold",
 location.pathname === '/ask-ai' ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 >
 Cortana
 </span>
 </Link>

 {/* Right two links */}
 {mobileNavLinks.slice(2, 4).map((link) => {
 const isActive = location.pathname === link.path;
 const Icon = link.icon;
 return (
 <Link
 key={link.name}
 to={link.path}
 className="flex flex-col items-center gap-0.5 flex-1 min-w-0 py-1 relative"
 >
 <div
 className={clsx(
 "flex items-center justify-center w-9 h-7 rounded-lg transition-colors duration-150",
 isActive
 ? "bg-[var(--accent-soft)]"
 : "bg-transparent"
 )}
 >
 {link.name === 'Account' && user?.avatar_url && !avatarError ? (
 <div className="w-5 h-5 rounded-full overflow-hidden border border-[var(--border)] shrink-0">
 <img
 src={user.avatar_url}
 alt={user.full_name || 'Profile'}
 referrerPolicy="no-referrer"
 onError={() => setAvatarError(true)}
 className="w-full h-full object-cover"
 />
 </div>
 ) : (
 <Icon
 className={clsx(
 "w-[18px] h-[18px]",
 isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 strokeWidth={1.5}
 />
 )}
 </div>
 {link.name === 'Account' && unreadCount > 0 && (
 <span className="absolute top-0.5 right-[calc(50%-8px)] w-2 h-2 bg-[var(--semantic-negative)] rounded-full border border-[var(--bg-surface)]" />
 )}
 <span
 className={clsx(
 "text-[10px] font-medium",
 isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}
 >
 {link.name}
 </span>
 </Link>
 );
 })}
 </div>
 </div>
 )}
 </Fragment>
 );
};

export default Navbar;
