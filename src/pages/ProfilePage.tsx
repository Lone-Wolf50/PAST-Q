import { useState, useRef, useEffect, useMemo } from 'react';
import {
 User, Mail, CreditCard, LogOut, ShieldAlert, Bell, Camera,
 Sparkles, X as CloseIcon, Zap, MessageSquare,
 Target, Flame, ChevronRight, CheckCircle2,
 Award, Eye, Crown, Timer, CalendarDays, Shield,
 GraduationCap, Compass, Waves, Trophy, Bug, Moon, Sun, Ghost, Medal, Gem, Activity, BookOpen, Lock,
 Upload, FileText, Clock, ChevronDown, ChevronUp, History, Download
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { clsx } from 'clsx';
import ExamUploadModal from '../components/ExamUploadModal';
import ContactModal from '../components/ContactModal';

// ─── Reusable Row Component ───────────────────────────────────────────────────

interface SettingsRowProps {
 icon: React.ReactNode;
 iconBg: string;
 label: string;
 value?: string;
 to?: string;
 onClick?: () => void;
 danger?: boolean;
 last?: boolean;
 rightContent?: React.ReactNode;
}

const SettingsRow = ({ icon, iconBg, label, value, to, onClick, danger = false, last = false, rightContent }: SettingsRowProps) => {
 const inner = (
 <div className={clsx(
 "flex items-center gap-4 px-5 py-4 transition-colors duration-150",
 !last && "border-b border-[var(--border)]",
 (to || onClick) && "hover:bg-[var(--bg-surface-2)] cursor-pointer",
 )}>
 <div className={clsx("w-9 h-9 rounded-lg border border-[var(--border)] flex items-center justify-center shrink-0", iconBg)}>
 {icon}
 </div>
 <div className="flex-grow min-w-0">
 <span className={clsx("text-sm font-semibold", danger ? "text-[var(--semantic-negative)]" : "text-[var(--text-primary)]")}>
 {label}
 </span>
 {value && (
 <p className="text-xs text-[var(--text-muted)] font-medium mt-0.5 truncate">{value}</p>
 )}
 </div>
 <div className="flex items-center gap-2 shrink-0">
 {rightContent}
 {(to || onClick) && !rightContent && (
 <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 )}
 </div>
 </div>
 );

 if (to) return <Link to={to}>{inner}</Link>;
 if (onClick) return <button onClick={onClick} className="w-full text-left">{inner}</button>;
 return inner;
};

// ─── Section Container ────────────────────────────────────────────────────────
interface SettingsSectionProps {
 label?: string;
 children: React.ReactNode;
}
const SettingsSection = ({ label, children }: SettingsSectionProps) => (
 <div className="w-full">
 {label && (
 <p className="text-xs font-medium text-[var(--text-muted)] px-1 mb-2">
 {label}
 </p>
 )}
 <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden">
 {children}
 </div>
 </div>
);

// ─── Stat Pill ────────────────────────────────────────────────────────────────
interface StatPillProps {
 label: string;
 value: string | number;
 color: string;
 to?: string;
}
const StatPill = ({ label, value, color, to }: StatPillProps) => {
 const content = (
 <div className={clsx(
 "flex flex-col items-center justify-center p-5 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl text-center",
 to && "hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-2)] transition-colors duration-150 cursor-pointer"
 )}>
 <span className={clsx("text-2xl sm:text-3xl font-medium font-mono tabular-nums tracking-tight leading-none mb-1.5", color)}>{value}</span>
 <span className="text-xs font-normal text-[var(--text-muted)]">{label}</span>
 </div>
 );
 return to ? <Link to={to}>{content}</Link> : content;
};

const IconMap: Record<string, React.ComponentType<any>> = {
 Flame, Award, Zap, Eye, Crown, Timer, CheckCircle2, Target, ShieldAlert, CalendarDays, Shield, GraduationCap, Compass, Waves, Trophy, Sparkles, Bug, Moon, Sun, Ghost, Medal, Gem, Activity, BookOpen, Lock
};

// ─── Main Page ────────────────────────────────────────────────────────────────
const ProfilePage = () => {
 const { user, token, updateUser, logout } = useAuth();
 const [name, setName] = useState(user?.full_name || '');
 const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
 const [avatarBase64, setAvatarBase64] = useState<string | null>(null);
 const [avatarError, setAvatarError] = useState(false);
 const [isAvatarDeleted, setIsAvatarDeleted] = useState(false);
 const [isSaving, setIsSaving] = useState(false);
 const [message, setMessage] = useState('');
 const [showPersonalizeInfo, setShowPersonalizeInfo] = useState(false);
 const [isEditingName, setIsEditingName] = useState(false);
 const fileInputRef = useRef<HTMLInputElement>(null);
 const [streak, setStreak] = useState<number>(0);

 // Quiz stats & Badges states
 const [quizStats, setQuizStats] = useState<any>(null);
 const [badges, setBadges] = useState<any[]>([]);

 // Exam upload state
 const [showExamUpload, setShowExamUpload] = useState(false);
 const [showContactModal, setShowContactModal] = useState(false);
 const [examSubmissions, setExamSubmissions] = useState<any[]>([]);
 const [showPastSubmissions, setShowPastSubmissions] = useState(false);

 // Auto-archive window: keep reviewed submissions visible for 24 hours
 const ACTIVE_WINDOW_MS = 24 * 60 * 60 * 1000;
 const activeSubmissions = useMemo(() => {
 const cutoff = Date.now() - ACTIVE_WINDOW_MS;
 return examSubmissions.filter((sub: any) => {
 if (sub.status === 'pending') return true;
 const refTime = new Date(sub.reviewed_at || sub.submitted_at).getTime();
 return refTime > cutoff;
 });
 }, [examSubmissions]);

 const pastSubmissions = useMemo(() => {
 const cutoff = Date.now() - ACTIVE_WINDOW_MS;
 return examSubmissions.filter((sub: any) => {
 if (sub.status === 'pending') return false;
 const refTime = new Date(sub.reviewed_at || sub.submitted_at).getTime();
 return refTime <= cutoff;
 });
 }, [examSubmissions]);

 useEffect(() => {
 setAvatarError(false);
 }, [avatarUrl]);

 useEffect(() => {
 if (!token) return;
 const fetchProfile = async () => {
 try {
 const res = await apiFetch('/profile/me', { token: token || undefined });
 if (res.user) {
 setName(res.user.full_name);
 setAvatarUrl(res.user.avatar_url || '');
 setAvatarError(false);
 updateUser({
 full_name: res.user.full_name,
 avatar_url: res.user.avatar_url,
 plan: res.user.plan,
 plan_expires: res.user.plan_expires,
 ai_usage_count: res.user.ai_usage_count,
 pdf_downloads_count: res.user.pdf_downloads_count,
 pdf_views_count: res.user.pdf_views_count
 });
 if (res.user.streak_count !== undefined) {
 setStreak(res.user.streak_count);
 }
 }
 } catch { /* silent */ }
 };

 const fetchQuizStats = async () => {
 try {
 const res = await apiFetch('/quiz/stats', { token: token || undefined });
 if (res) {
 setQuizStats(res.stats);
 setBadges(res.badges || []);
 }
 } catch { /* silent */ }
 };

 const fetchExamSubmissions = async () => {
 try {
 const res = await apiFetch('/exam-submissions', { token: token || undefined });
 setExamSubmissions(res.submissions || []);
 } catch { /* silent */ }
 };

 fetchProfile();
 fetchQuizStats();
 fetchExamSubmissions();
 const cached = sessionStorage.getItem('streak_count');
 if (cached) setStreak(parseInt(cached, 10));
 }, [token]);

 const refreshSubmissions = async () => {
 try {
 const res = await apiFetch('/exam-submissions', { token: token || undefined });
 setExamSubmissions(res.submissions || []);
 } catch { /* silent */ }
 };

 const handleRemoveAvatar = () => {
 setAvatarUrl('');
 setAvatarBase64(null);
 setAvatarError(false);
 setIsAvatarDeleted(true);
 if (fileInputRef.current) fileInputRef.current.value = '';
 };

 const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;

 const reader = new FileReader();
 reader.onload = (event) => {
 const rawDataUrl = event.target?.result as string;
 if (!rawDataUrl) return;

 const applyAvatar = (dataUrl: string) => {
 setAvatarUrl(dataUrl);
 setAvatarBase64(dataUrl);
 setAvatarError(false);
 setIsAvatarDeleted(false);
 setMessage('');
 };

 const img = new Image();
 img.onload = () => {
 try {
 const MAX_DIM = 400;
 let { width, height } = img;
 if (width > MAX_DIM || height > MAX_DIM) {
 const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
 width = Math.max(1, Math.round(width * scale));
 height = Math.max(1, Math.round(height * scale));
 }
 const canvas = document.createElement('canvas');
 canvas.width = width;
 canvas.height = height;
 const ctx = canvas.getContext('2d');
 if (!ctx) {
 applyAvatar(rawDataUrl);
 return;
 }
 ctx.drawImage(img, 0, 0, width, height);
 const compressedBase64 = canvas.toDataURL('image/jpeg', 0.85);
 applyAvatar(compressedBase64);
 } catch {
 applyAvatar(rawDataUrl);
 }
 };
 img.onerror = () => applyAvatar(rawDataUrl);
 img.src = rawDataUrl;
 };
 reader.readAsDataURL(file);
 };

 const handleSaveChanges = async () => {
 setIsSaving(true);
 setMessage('');
 try {
 const trimmedName = name.trim();
 const shouldUpdateName =
 trimmedName.length >= 2 &&
 (isEditingName || trimmedName !== (user?.full_name || '').trim());

 if (shouldUpdateName) {
 await apiFetch('/profile/me', {
 method: 'PATCH',
 token: token || undefined,
 body: { full_name: trimmedName }
 });
 }

 let finalAvatarUrl = avatarUrl;
 if (isAvatarDeleted) {
 await apiFetch('/profile/me/avatar', { method: 'DELETE', token: token || undefined });
 finalAvatarUrl = '';
 } else if (avatarBase64) {
 const res = await apiFetch('/profile/me/avatar', {
 method: 'POST',
 token: token || undefined,
 body: { avatar_base64: avatarBase64 }
 });
 finalAvatarUrl = res.avatar_url || avatarBase64;
 }

 setAvatarUrl(finalAvatarUrl);
 setAvatarError(false);
 updateUser({
 ...(trimmedName.length >= 2 ? { full_name: trimmedName } : {}),
 avatar_url: finalAvatarUrl
 });
 setMessage('Changes saved.');
 setAvatarBase64(null);
 setIsAvatarDeleted(false);
 setIsEditingName(false);
 if (fileInputRef.current) fileInputRef.current.value = '';
 } catch (err: any) {
 setMessage(err.message || 'Failed to save.');
 } finally {
 setIsSaving(false);
 }
 };

 const planName = (user?.plan || 'Free').charAt(0).toUpperCase() + (user?.plan || 'free').slice(1).toLowerCase();
 const isPremium = ['plus', 'pro'].includes(user?.plan?.toLowerCase() || '');
 const queriesLimit = user?.plan?.toLowerCase() === 'free' ? 3 : user?.plan?.toLowerCase() === 'basic' ? 20 : '∞';

 return (
 <div className="w-full flex-grow flex flex-col items-center px-4 md:px-6 max-w-xl mx-auto py-10 pb-32 md:pb-16 gap-8">

 {/* ── Hero Profile Section ─────────────────────────────────────────── */}
 <div className="w-full flex flex-col items-center gap-4 pt-4">

 {/* Avatar */}
 <div className="relative group">
 <div className="w-24 h-24 rounded-full overflow-hidden border border-[var(--border)] bg-[var(--bg-surface)]">
 {avatarUrl && !isAvatarDeleted && !avatarError ? (
 <img
 key={avatarUrl}
 src={avatarUrl}
 alt={name || 'Student'}
 referrerPolicy="no-referrer"
 onError={() => setAvatarError(true)}
 className="w-full h-full object-cover"
 />
 ) : (
 <div className="w-full h-full bg-[var(--bg-surface-2)] flex items-center justify-center">
 <span className="text-3xl font-medium text-[var(--text-primary)] select-none">
 {name?.charAt(0).toUpperCase() || 'S'}
 </span>
 </div>
 )}
 </div>
 <button
 onClick={() => fileInputRef.current?.click()}
 className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] border-2 border-[var(--bg-base)] flex items-center justify-center transition-colors duration-150 cursor-pointer"
 title="Change photo"
 >
 <Camera className="w-4 h-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
 </button>
 <input
 type="file"
 ref={fileInputRef}
 onChange={handleAvatarChange}
 accept="image/*"
 className="hidden"
 />
 </div>

 {/* Immediate Save / Remove photo pills right under avatar */}
 {(avatarBase64 || isAvatarDeleted) ? (
 <div className="flex items-center gap-2.5 px-4 py-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl">
 <span className="text-xs font-medium text-[var(--text-secondary)]">
 {isAvatarDeleted ? 'Photo marked for removal' : 'New photo selected'}
 </span>
 <button
 onClick={handleSaveChanges}
 disabled={isSaving}
 className="h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50"
 >
 {isSaving ? 'Saving…' : 'Save photo'}
 </button>
 {avatarUrl && !isAvatarDeleted && (
 <button
 onClick={handleRemoveAvatar}
 className="h-8 px-3 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--semantic-negative)] text-xs font-medium transition-colors duration-150 cursor-pointer"
 >
 Remove
 </button>
 )}
 </div>
 ) : (avatarUrl && !isAvatarDeleted) ? (
 <button
 onClick={handleRemoveAvatar}
 className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--semantic-negative)] transition-colors duration-150 cursor-pointer"
 >
 Remove photo
 </button>
 ) : null}

 {/* Immediate save/error feedback near avatar */}
 {message && (
 <div className={clsx(
 "flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border bg-[var(--bg-surface)] border-[var(--border)]",
 message.includes('saved') || message.includes('Changes')
 ? "text-[var(--semantic-positive)]"
 : "text-[var(--semantic-negative)]"
 )}>
 {message.includes('saved') || message.includes('Changes')
 ? <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
 : <ShieldAlert className="w-4 h-4 shrink-0" strokeWidth={1.5} />}
 {message}
 </div>
 )}

 {/* Name & Plan Badge */}
 <div className="text-center">
 <h1 className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight">
 {name || 'Student'}
 </h1>
 <p className="text-sm text-[var(--text-muted)] font-normal mt-1">{user?.email}</p>
 <div className={clsx(
 "inline-flex items-center gap-1.5 mt-3 h-8 px-3 rounded-lg text-xs font-medium border",
 isPremium
 ? "bg-[var(--accent-soft)] border-[var(--border-hover)] text-[var(--accent)]"
 : "bg-[var(--bg-surface)] border-[var(--border)] text-[var(--text-muted)]"
 )}>
 {isPremium && <Sparkles className="w-4 h-4" strokeWidth={1.5} />}
 {planName} plan
 </div>
 </div>

 {/* Streak chip */}
 {streak > 0 && (
 <div className="flex items-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-secondary)] h-8 px-3 rounded-lg text-xs font-medium">
 <Flame className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <span><span className="font-mono tabular-nums text-[var(--text-primary)]">{streak}</span>-day study streak</span>
 </div>
 )}
 </div>

 {/* ── Quick Stats ─────────────────────────────────────────────────── */}
 <div className="w-full grid grid-cols-3 gap-3">
 <StatPill
 label="AI queries"
 value={user?.ai_usage_count || 0}
 color="text-[var(--accent)]"
 />
 <StatPill
 label="Study hours"
 value={`${Math.round((user?.ai_usage_count || 0) * 2 / 60 * 10) / 10}h`}
 color="text-[var(--text-primary)]"
 />
 <StatPill
 label="Day streak"
 value={streak}
 color="text-[var(--text-primary)]"
 />
 </div>

 {/* ── Quiz Performance Stats ─────────────────────────────────────── */}
 <div className="w-full">
 <p className="text-xs font-medium text-[var(--text-muted)] px-1 mb-2">
 Quiz performance
 </p>
 <div className="w-full grid grid-cols-3 gap-3">
 <StatPill
 label="Quiz points"
 value={quizStats?.points || 0}
 color="text-[var(--accent)]"
 />
 <StatPill
 label="Global rank"
 value={quizStats?.rank ? `#${quizStats.rank}` : '—'}
 color="text-[var(--text-primary)]"
 to="/leaderboard"
 />
 <StatPill
 label="Accuracy"
 value={quizStats ? `${quizStats.accuracy}%` : '0%'}
 color="text-[var(--semantic-positive)]"
 />
 </div>
 </div>

 {/* ── Badges Collection ────────────────────────────────────────────── */}
 <div className="w-full flex flex-col gap-3">
 <p className="text-xs font-medium text-[var(--text-muted)] px-1">
 Badges collection (<span className="font-mono tabular-nums">{badges.filter(b => b.is_earned).length}/{badges.filter(b => !b.hidden || b.is_earned).length}</span>)
 </p>
 <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] p-5">
 {badges.length === 0 ? (
 <p className="text-xs font-medium text-[var(--text-muted)] text-center py-4">Loading achievements...</p>
 ) : (
 <div className="grid grid-cols-4 sm:grid-cols-5 gap-4">
 {badges.map((badge) => {
 const IconComponent = IconMap[badge.icon] || Award;
 return (
 <div
 key={badge.slug}
 className="flex flex-col items-center group relative cursor-pointer"
 >
 <div
 className={clsx(
 "w-12 h-12 rounded-xl flex items-center justify-center border transition-colors duration-150 relative",
 badge.is_earned
 ? "bg-[var(--accent-soft)] border-[var(--border-hover)] text-[var(--accent)]"
 : "bg-[var(--bg-surface-2)] border-[var(--border)] text-[var(--text-muted)] opacity-50"
 )}
 >
 <IconComponent className="w-4 h-4" strokeWidth={1.5} />
 {!badge.is_earned && (
 <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] flex items-center justify-center">
 <Lock className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 )}
 </div>
 <span className={clsx(
 "text-xs font-medium text-center mt-1.5 truncate max-w-full leading-tight",
 badge.is_earned ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
 )}>
 {badge.name}
 </span>

 {/* Custom tooltip on hover */}
 <div className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 w-48 p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-hover)] text-xs text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-50 text-center leading-relaxed">
 <p className="font-semibold text-[var(--text-primary)] mb-1">{badge.name}</p>
 <p className="mb-1 text-[var(--text-muted)]">{badge.description}</p>
 <p className="text-xs text-[var(--accent)] font-medium font-mono tabular-nums border-t border-[var(--border)] pt-1 mt-1">
 {badge.is_earned
 ? `Unlocked on ${new Date(badge.earned_at).toLocaleDateString()}`
 : `To unlock: ${badge.condition}`
 }
 </p>
 </div>
 </div>
 );
 })}
 </div>
 )}
 </div>
 </div>

 {/* ── Profile Section ──────────────────────────────────────────────── */}
 <SettingsSection label="Profile">
 <div className={clsx(
 "px-5 py-4 border-b border-[var(--border)]",
 !isEditingName && "cursor-pointer hover:bg-[var(--bg-surface-2)] transition-colors duration-150"
 )}
 onClick={() => !isEditingName && setIsEditingName(true)}
 >
 <div className="flex items-center gap-4">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <User className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow min-w-0">
 <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Full name</p>
 {isEditingName ? (
 <input
 autoFocus
 type="text"
 value={name}
 onChange={(e) => setName(e.target.value)}
 onKeyDown={(e) => e.key === 'Enter' && handleSaveChanges()}
 className="w-full h-9 px-3 rounded-lg bg-[var(--bg-base)] border border-[var(--border-hover)] text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] transition-colors duration-150"
 />
 ) : (
 <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{name || '—'}</p>
 )}
 </div>
 {isEditingName ? (
 <div className="flex gap-2 shrink-0">
 <button
 onClick={(e) => { e.stopPropagation(); setIsEditingName(false); }}
 className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors duration-150 cursor-pointer"
 >
 Cancel
 </button>
 <button
 onClick={(e) => { e.stopPropagation(); handleSaveChanges(); }}
 disabled={isSaving}
 className="h-8 px-3 rounded-lg text-xs font-medium bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] transition-colors duration-150 cursor-pointer disabled:opacity-50"
 >
 {isSaving ? 'Saving…' : 'Save'}
 </button>
 </div>
 ) : (
 <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
 )}
 </div>
 </div>

 <SettingsRow
 icon={<Mail className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Email"
 value={user?.email || '—'}
 last
 rightContent={
 <span className="text-xs font-medium text-[var(--semantic-positive)] bg-[var(--bg-surface-2)] border border-[var(--border)] px-2.5 py-1 rounded-lg">Verified</span>
 }
 />
 </SettingsSection>

 {/* Save Changes feedback */}
 {message && (
 <div className={clsx(
 "w-full flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border bg-[var(--bg-surface)] border-[var(--border)]",
 message.includes('saved') || message.includes('Changes')
 ? "text-[var(--semantic-positive)]"
 : "text-[var(--semantic-negative)]"
 )}>
 <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
 {message}
 </div>
 )}

 {/* ── Cortana AI Section ───────────────────────────────────────────── */}
 <SettingsSection label="Cortana AI">
 {/* Plan status row */}
 <div className="px-5 py-4 border-b border-[var(--border)]">
 <div className="flex items-center gap-4">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <Sparkles className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow">
 <p className="text-sm font-semibold text-[var(--text-primary)]">{planName} plan</p>
 <p className="text-xs text-[var(--text-muted)] mt-0.5">
 {isPremium ? 'Unlimited AI queries · Full access' : (
 <>
 <span className="font-mono tabular-nums">{user?.ai_usage_count || 0}</span> of <span className="font-mono tabular-nums">{queriesLimit}</span> queries used
 </>
 )}
 </p>
 {!isPremium && typeof queriesLimit === 'number' && (
 <div className="mt-2 w-full h-1.5 bg-[var(--bg-surface-2)] rounded-sm overflow-hidden">
 <div
 className="h-full bg-[var(--accent)] rounded-sm transition-colors duration-150"
 style={{ width: `${Math.min(((user?.ai_usage_count || 0) / queriesLimit) * 100, 100)}%` }}
 />
 </div>
 )}
 {isPremium && (
 <div className="mt-2 w-full h-1.5 bg-[var(--accent-soft)] rounded-sm overflow-hidden">
 <div className="h-full w-full bg-[var(--accent)] rounded-sm" />
 </div>
 )}
 </div>
 {!isPremium && (
 <Link to="/pricing" className="shrink-0 h-8 px-3 rounded-lg inline-flex items-center text-xs font-medium text-[var(--accent)] hover:text-[var(--accent-hover)] transition-colors duration-150">
 Upgrade
 </Link>
 )}
 </div>
 </div>

 {/* Engine status */}
 <div className="px-5 py-4 border-b border-[var(--border)] flex items-center gap-4">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <div className="w-2.5 h-2.5 rounded-full bg-[var(--semantic-positive)]" />
 </div>
 <div className="flex-grow">
 <p className="text-sm font-semibold text-[var(--text-primary)]">Cortana AI engine</p>
 <p className="text-xs text-[var(--text-muted)] mt-0.5">Online · Ready · <span className="font-mono tabular-nums">v3.0</span></p>
 </div>
 <span className="text-xs font-medium text-[var(--semantic-positive)]">Active</span>
 </div>

 {/* Personalization */}
 <SettingsRow
 icon={<Zap className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Personalize AI tutor"
 value={isPremium ? 'Configure response style & persona' : 'Requires Plus or Pro'}
 onClick={() => setShowPersonalizeInfo(true)}
 last
 />
 </SettingsSection>

 {/* ── PDF Quota (Free/Basic) ───────────────────────────────────────── */}
 {!isPremium && (
 <SettingsSection label="Quotas">
 <div className="px-5 py-4 border-b border-[var(--border)]">
 <div className="flex items-center justify-between mb-2">
 <div className="flex items-center gap-3">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <Eye className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div>
 <p className="text-sm font-semibold text-[var(--text-primary)]">PDF views</p>
 <p className="text-xs text-[var(--text-muted)]">
 <span className="font-mono tabular-nums">{(user as any)?.pdf_views_count || 0}</span> of <span className="font-mono tabular-nums">4</span> used · Resets every <span className="font-mono tabular-nums">3</span> days
 </p>
 </div>
 </div>
 <span className="text-xs font-medium font-mono tabular-nums text-[var(--text-muted)]">{(user as any)?.pdf_views_count || 0}/4</span>
 </div>
 <div className="pl-12">
 <div className="w-full h-1.5 bg-[var(--bg-surface-2)] rounded-sm overflow-hidden">
 <div
 className="h-full bg-[var(--accent)] rounded-sm transition-colors duration-150"
 style={{ width: `${Math.min((((user as any)?.pdf_views_count || 0) / 4) * 100, 100)}%` }}
 />
 </div>
 </div>
 </div>
 <div className="px-5 py-4">
 <div className="flex items-center justify-between mb-2">
 <div className="flex items-center gap-3">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <Download className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div>
 <p className="text-sm font-semibold text-[var(--text-primary)]">PDF downloads</p>
 <p className="text-xs text-[var(--text-muted)]">
 <span className="font-mono tabular-nums">{(user as any)?.pdf_downloads_count || 0}</span> of <span className="font-mono tabular-nums">4</span> used · Resets every <span className="font-mono tabular-nums">3</span> days
 </p>
 </div>
 </div>
 <span className="text-xs font-medium font-mono tabular-nums text-[var(--text-muted)]">{(user as any)?.pdf_downloads_count || 0}/4</span>
 </div>
 <div className="pl-12">
 <div className="w-full h-1.5 bg-[var(--bg-surface-2)] rounded-sm overflow-hidden">
 <div
 className="h-full bg-[var(--accent)] rounded-sm transition-colors duration-150"
 style={{ width: `${Math.min((((user as any)?.pdf_downloads_count || 0) / 4) * 100, 100)}%` }}
 />
 </div>
 </div>
 </div>
 </SettingsSection>
 )}

 {/* ── Study Streak ─────────────────────────────────────────────────── */}
 <SettingsSection label="Activity">
 <div className="px-5 py-5">
 <div className="flex items-center gap-4 mb-4">
 <div className={clsx(
 "w-9 h-9 rounded-lg border flex items-center justify-center shrink-0",
 streak >= 7
 ? "bg-[var(--accent-soft)] border-[var(--border-hover)]"
 : "bg-[var(--bg-surface-2)] border-[var(--border)]"
 )}>
 <Flame className={clsx(
 "w-4 h-4",
 streak >= 7 ? "text-[var(--accent)]" : streak > 0 ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"
 )} strokeWidth={1.5} />
 </div>
 <div className="flex-grow">
 <p className="text-sm font-semibold text-[var(--text-primary)]">Revision streak</p>
 <p className="text-xs text-[var(--text-muted)] mt-0.5">
 {streak === 0 ? 'Log in daily to start your streak' : `${streak} consecutive day${streak !== 1 ? 's' : ''} · ${streak >= 7 ? 'Unstoppable' : `${7 - streak} days to 7-day milestone`}`}
 </p>
 </div>
 <div className={clsx(
 "text-2xl font-medium font-mono tabular-nums tracking-tight",
 streak > 0 ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
 )}>
 {streak}
 </div>
 </div>
 {/* 7-dot progress */}
 <div className="flex gap-1.5 ml-12">
 {Array.from({ length: 7 }).map((_, i) => (
 <div
 key={i}
 className={clsx(
 "h-1.5 flex-1 rounded-sm transition-colors duration-150",
 i < streak
 ? "bg-[var(--accent)]"
 : "bg-[var(--bg-surface-2)] border border-[var(--border)]"
 )}
 />
 ))}
 </div>
 <p className="text-xs text-[var(--text-muted)] mt-1.5 ml-12 font-medium">7-day goal</p>
 </div>
 </SettingsSection>

 {/* ── Earn Premium — Exam Upload ─────────────────────────────────── */}
 <div className="w-full">
 <p className="text-xs font-medium text-[var(--text-muted)] px-1 mb-2">
 Earn premium
 </p>

 {/* Upload CTA */}
 <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] p-5 mb-3">
 <div className="flex items-center gap-4">
 <div className="w-11 h-11 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <Camera className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow">
 <p className="text-sm font-semibold text-[var(--text-primary)]">Upload exam papers</p>
 <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
 Snap photos of your past papers and earn <span className="font-medium font-mono tabular-nums text-[var(--accent)]">24hrs</span> premium per approved paper.
 </p>
 </div>
 </div>
 <button
 onClick={() => setShowExamUpload(true)}
 className="w-full mt-4 h-9 px-3.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] rounded-lg text-sm font-medium transition-colors duration-150 cursor-pointer flex items-center justify-center gap-2"
 >
 <Upload className="w-4 h-4" strokeWidth={1.5} />
 Upload paper
 </button>
 </div>

 {/* Active Submissions */}
 {activeSubmissions.length > 0 && (
 <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden">
 <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
 <span className="text-xs font-medium text-[var(--text-muted)]">My submissions</span>
 <span className="text-xs font-medium font-mono tabular-nums text-[var(--accent)]">
 {activeSubmissions.filter((s: any) => s.status === 'pending').length > 0
 ? `${activeSubmissions.filter((s: any) => s.status === 'pending').length} Under review`
 : `${activeSubmissions.length} Active`}
 </span>
 </div>
 <div className="divide-y divide-[var(--border)]">
 {activeSubmissions.map((sub: any) => {
 const statusMap: Record<string, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
 pending: { label: 'Under review', color: 'text-[var(--text-secondary)]', bg: 'bg-[var(--bg-surface-2)] border-[var(--border)]', icon: <Clock className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} /> },
 approved: { label: 'Approved', color: 'text-[var(--semantic-positive)]', bg: 'bg-[var(--bg-surface-2)] border-[var(--border)]', icon: <CheckCircle2 className="w-4 h-4 text-[var(--semantic-positive)]" strokeWidth={1.5} /> },
 rejected: { label: 'Not approved', color: 'text-[var(--semantic-negative)]', bg: 'bg-[var(--bg-surface-2)] border-[var(--border)]', icon: <ShieldAlert className="w-4 h-4 text-[var(--semantic-negative)]" strokeWidth={1.5} /> },
 };
 const statusConfig = statusMap[sub.status] || { label: sub.status, color: 'text-[var(--text-muted)]', bg: 'bg-[var(--bg-surface-2)] border-[var(--border)]', icon: null };

 return (
 <div key={sub.id} className="px-5 py-3.5 flex items-center gap-3">
 <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <FileText className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow min-w-0">
 <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
 {sub.subject_name || sub.course_code || 'Exam paper'}
 </p>
 <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
 {sub.year && `${sub.year}`}{sub.semester && ` · Sem ${sub.semester}`}
 {!sub.year && !sub.semester && new Date(sub.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
 {sub.status === 'approved' && sub.premium_hours > 0 && (
 <span className="text-[var(--accent)] font-medium ml-1.5">+{sub.premium_hours}hrs</span>
 )}
 </p>
 {sub.status === 'rejected' && sub.admin_notes && (
 <p className="text-xs text-[var(--semantic-negative)] mt-0.5 truncate">Reason: {sub.admin_notes}</p>
 )}
 </div>
 <div className={clsx('flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border shrink-0', statusConfig.bg, statusConfig.color)}>
 {statusConfig.icon}
 {statusConfig.label}
 </div>
 </div>
 );
 })}
 </div>

 {/* History toggle inside active card if older submissions exist */}
 {pastSubmissions.length > 0 && (
 <>
 <button
 type="button"
 onClick={() => setShowPastSubmissions((prev) => !prev)}
 className="w-full px-5 py-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border-t border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-between transition-colors duration-150 cursor-pointer"
 >
 <span className="flex items-center gap-1.5">
 <History className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 {showPastSubmissions ? 'Hide past history' : (
 <span>View past history (<span className="font-mono tabular-nums">{pastSubmissions.length}</span>)</span>
 )}
 </span>
 {showPastSubmissions ? <ChevronUp className="w-4 h-4" strokeWidth={1.5} /> : <ChevronDown className="w-4 h-4" strokeWidth={1.5} />}
 </button>
 {showPastSubmissions && (
 <div className="divide-y divide-[var(--border)] bg-[var(--bg-base)]">
 {pastSubmissions.map((sub: any) => {
 const isApproved = sub.status === 'approved';
 return (
 <div key={sub.id} className="px-5 py-3 flex items-center gap-3 opacity-80 hover:opacity-100 transition-opacity duration-150">
 <div className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <FileText className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow min-w-0">
 <p className="text-xs font-medium text-[var(--text-secondary)] truncate">
 {sub.subject_name || sub.course_code || 'Exam paper'}
 </p>
 <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
 {new Date(sub.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
 {isApproved && <span className="text-[var(--semantic-positive)] ml-1.5 font-medium">Approved (+{sub.premium_hours || 24}hrs)</span>}
 {sub.status === 'rejected' && <span className="text-[var(--semantic-negative)] ml-1.5">Not approved</span>}
 </p>
 </div>
 </div>
 );
 })}
 </div>
 )}
 </>
 )}
 </div>
 )}

 {/* When no active submissions, but past submissions exist */}
 {activeSubmissions.length === 0 && pastSubmissions.length > 0 && (
 <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] overflow-hidden">
 <button
 type="button"
 onClick={() => setShowPastSubmissions((prev) => !prev)}
 className="w-full px-5 py-3 flex items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] transition-colors duration-150 cursor-pointer"
 >
 <div className="flex items-center gap-2">
 <History className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <span>Past submissions</span>
 <span className="text-xs font-medium font-mono tabular-nums text-[var(--text-muted)] bg-[var(--bg-surface-2)] border border-[var(--border)] px-2 py-0.5 rounded-lg">
 {pastSubmissions.length}
 </span>
 </div>
 {showPastSubmissions ? <ChevronUp className="w-4 h-4" strokeWidth={1.5} /> : <ChevronDown className="w-4 h-4" strokeWidth={1.5} />}
 </button>
 {showPastSubmissions && (
 <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] bg-[var(--bg-base)]">
 {pastSubmissions.map((sub: any) => {
 const isApproved = sub.status === 'approved';
 return (
 <div key={sub.id} className="px-5 py-3 flex items-center gap-3 opacity-80 hover:opacity-100 transition-opacity duration-150">
 <div className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <FileText className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow min-w-0">
 <p className="text-xs font-medium text-[var(--text-secondary)] truncate">
 {sub.subject_name || sub.course_code || 'Exam paper'}
 </p>
 <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
 {new Date(sub.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
 {isApproved && <span className="text-[var(--semantic-positive)] ml-1.5 font-medium">Approved (+{sub.premium_hours || 24}hrs)</span>}
 {sub.status === 'rejected' && <span className="text-[var(--semantic-negative)] ml-1.5">Not approved</span>}
 </p>
 </div>
 </div>
 );
 })}
 </div>
 )}
 </div>
 )}
 </div>

 {/* ── Account & Settings ───────────────────────────────────────────── */}
 <SettingsSection label="Account">
 <SettingsRow
 icon={<CreditCard className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Subscription plan"
 value={`${planName} · ${isPremium ? 'Active premium' : 'Free tier'}`}
 to="/subscription"
 />
 <SettingsRow
 icon={<Bell className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Notifications"
 value="Updates and announcements"
 to="/notifications"
 />
 <SettingsRow
 icon={<MessageSquare className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Contact support"
 value="Report an issue or ask for help"
 onClick={() => setShowContactModal(true)}
 last
 />
 </SettingsSection>

 {/* ── Support ──────────────────────────────────────────────────────── */}
 {!isPremium && (
 <div className="w-full rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] p-5 flex items-center gap-4">
 <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center shrink-0">
 <Sparkles className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
 </div>
 <div className="flex-grow">
 <p className="text-sm font-semibold text-[var(--text-primary)]">Unlock Cortana Pro</p>
 <p className="text-xs text-[var(--text-muted)] mt-0.5">Unlimited queries, file analysis, and more.</p>
 </div>
 <Link to="/pricing" className="shrink-0 h-9 px-3.5 rounded-lg text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors duration-150 inline-flex items-center cursor-pointer">
 Upgrade
 </Link>
 </div>
 )}

 {/* ── Session / Danger ─────────────────────────────────────────────── */}
 <SettingsSection>
 <SettingsRow
 icon={<LogOut className="w-4 h-4 text-[var(--semantic-negative)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Sign out"
 onClick={logout}
 danger
 />
 <SettingsRow
 icon={<ShieldAlert className="w-4 h-4 text-[var(--semantic-negative)]" strokeWidth={1.5} />}
 iconBg="bg-[var(--bg-surface-2)]"
 label="Delete account"
 value="Permanently remove all data"
 to="/delete-account"
 danger
 last
 />
 </SettingsSection>

 {/* ── Personalization Modal ────────────────────────────────────────── */}
 {showPersonalizeInfo && (
 <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[var(--bg-deep)]/80">
 <div className="w-full sm:max-w-sm bg-[var(--bg-surface)] border border-[var(--border)] rounded-t-2xl sm:rounded-2xl p-6 relative overflow-hidden">
 <button
 onClick={() => setShowPersonalizeInfo(false)}
 className="absolute top-5 right-5 w-8 h-8 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors duration-150 cursor-pointer"
 >
 <CloseIcon className="w-4 h-4" strokeWidth={1.5} />
 </button>

 <div className="w-10 h-10 bg-[var(--accent-soft)] rounded-xl flex items-center justify-center mb-5 border border-[var(--border)]">
 <Sparkles className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
 </div>

 <h3 className="text-xl font-semibold text-[var(--text-primary)] mb-1.5 tracking-tight">AI personalization</h3>
 <p className="text-xs text-[var(--text-muted)] mb-6 leading-relaxed">
 {isPremium
 ? `Configure your ${planName} AI Tutor to match your exact learning style.`
 : 'Upgrade to Plus or Pro to access AI persona customization.'}
 </p>

 <div className="space-y-4 mb-6">
 {[
 { icon: <Zap className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />, bg: "bg-[var(--bg-surface-2)]", label: "Custom persona", desc: "Supportive Coach, Strict Examiner, or Simplified Tutor." },
 { icon: <Target className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />, bg: "bg-[var(--bg-surface-2)]", label: "Subject focus", desc: "Tailor responses to your major — Law, Business, Science." },
 { icon: <MessageSquare className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />, bg: "bg-[var(--bg-surface-2)]", label: "Response format", desc: "Visual outlines, summaries, or local language translations." },
 ].map(({ icon, bg, label, desc }) => (
 <div key={label} className="flex gap-4 items-start">
 <div className={clsx("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-[var(--border)]", bg)}>
 {icon}
 </div>
 <div>
 <p className="text-xs font-semibold text-[var(--text-primary)] mb-0.5">{label}</p>
 <p className="text-xs text-[var(--text-muted)] leading-relaxed">{desc}</p>
 </div>
 </div>
 ))}
 </div>

 {isPremium ? (
 <button
 onClick={() => setShowPersonalizeInfo(false)}
 className="w-full h-9 px-3.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] rounded-lg font-medium text-sm transition-colors duration-150 cursor-pointer"
 >
 Got it
 </button>
 ) : (
 <div className="flex flex-col gap-3">
 <Link
 to="/pricing"
 onClick={() => setShowPersonalizeInfo(false)}
 className="w-full h-9 px-3.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] rounded-lg font-medium text-sm transition-colors duration-150 cursor-pointer inline-flex items-center justify-center"
 >
 Upgrade to Plus
 </Link>
 <button
 onClick={() => setShowPersonalizeInfo(false)}
 className="w-full h-9 px-3.5 bg-[var(--bg-surface-2)] hover:border-[var(--border-hover)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg font-medium text-sm transition-colors duration-150 cursor-pointer"
 >
 Maybe later
 </button>
 </div>
 )}
 </div>
 </div>
 )}

 {/* ── Exam Upload Modal ─────────────────────────────────────────────── */}
 {showExamUpload && (
 <ExamUploadModal
 onClose={() => setShowExamUpload(false)}
 onSuccess={refreshSubmissions}
 />
 )}

 {/* ── Contact Support Modal ────────────────────────────────────────── */}
 <ContactModal
 isOpen={showContactModal}
 onClose={() => setShowContactModal(false)}
 defaultName={user?.full_name || name || ''}
 defaultEmail={user?.email || ''}
 />

 </div>
 );
};

export default ProfilePage;
