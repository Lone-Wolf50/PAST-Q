import { useState, useEffect } from 'react';
import { useBlocker } from 'react-router-dom';
import { Send, Mail, AlertTriangle, CheckCircle2, Loader2, Users, FileText, Type, AlignLeft, User, X, Plus, Save, Trash2, Bell, RotateCw } from 'lucide-react';
import AdminSidebar from '../components/AdminSidebar';
import { apiFetch } from '../lib/api';

const AdminBroadcastPage = () => {
 const [sidebarOpen, setSidebarOpen] = useState(false);

 // Broadcast mode fields
 const [broadcastSubject, setBroadcastSubject] = useState(() => localStorage.getItem('broadcast_draft_subject') || '');
 const [broadcastTitle, setBroadcastTitle] = useState(() => localStorage.getItem('broadcast_draft_title') || '');
 const [broadcastBody, setBroadcastBody] = useState(() => localStorage.getItem('broadcast_draft_body') || '');

 // Individual mode fields
 const [individualSubject, setIndividualSubject] = useState(() => localStorage.getItem('individual_draft_subject') || '');
 const [individualTitle, setIndividualTitle] = useState(() => localStorage.getItem('individual_draft_title') || '');
 const [individualBody, setIndividualBody] = useState(() => localStorage.getItem('individual_draft_body') || '');

 const [sending, setSending] = useState(false);
 const [progress, setProgress] = useState<{ processed: number; total: number; sent: number; failed: number } | null>(null);
 const [result, setResult] = useState<{
 total: number;
 sent: number;
 sentViaBrevo?: number;
 sentViaGmail?: number;
 failed: number;
 inAppSent?: number;
 inAppOnly?: boolean;
 errors?: string[];
 broadcastId?: string;
 } | null>(null);
 const [error, setError] = useState('');
 const [confirmOpen, setConfirmOpen] = useState(false);
 const [confirmInAppOnly, setConfirmInAppOnly] = useState(false);
 const [sendInAppNotification, setSendInAppNotification] = useState(false);
 const [retrying, setRetrying] = useState(false);

 // Preserve the last sent message fields for retry
 const [lastSentSubject, setLastSentSubject] = useState('');
 const [lastSentTitle, setLastSentTitle] = useState('');
 const [lastSentBody, setLastSentBody] = useState('');

 // Individual mode
 const [mode, setMode] = useState<'broadcast' | 'individual'>(() => 
 (localStorage.getItem('broadcast_draft_mode') as 'broadcast' | 'individual') || 'broadcast'
 );
 const [recipientInput, setRecipientInput] = useState('');
 const [recipients, setRecipients] = useState<string[]>(() => {
 try {
 const stored = localStorage.getItem('broadcast_draft_recipients');
 return stored ? JSON.parse(stored) : [];
 } catch {
 return [];
 }
 });

 const [blockerOpen, setBlockerOpen] = useState(false);

 const isBroadcastDirty = !!(broadcastSubject.trim() || broadcastTitle.trim() || broadcastBody.trim());
 const isIndividualDirty = !!(individualSubject.trim() || individualTitle.trim() || individualBody.trim() || recipients.length > 0);
 const isDirty = isBroadcastDirty || isIndividualDirty;

 // Auto-save changes to localStorage
 useEffect(() => {
 if (broadcastSubject.trim() || broadcastTitle.trim() || broadcastBody.trim()) {
 localStorage.setItem('broadcast_draft_subject', broadcastSubject);
 localStorage.setItem('broadcast_draft_title', broadcastTitle);
 localStorage.setItem('broadcast_draft_body', broadcastBody);
 } else {
 localStorage.removeItem('broadcast_draft_subject');
 localStorage.removeItem('broadcast_draft_title');
 localStorage.removeItem('broadcast_draft_body');
 }
 }, [broadcastSubject, broadcastTitle, broadcastBody]);

 useEffect(() => {
 if (individualSubject.trim() || individualTitle.trim() || individualBody.trim() || recipients.length > 0) {
 localStorage.setItem('individual_draft_subject', individualSubject);
 localStorage.setItem('individual_draft_title', individualTitle);
 localStorage.setItem('individual_draft_body', individualBody);
 localStorage.setItem('broadcast_draft_recipients', JSON.stringify(recipients));
 } else {
 localStorage.removeItem('individual_draft_subject');
 localStorage.removeItem('individual_draft_title');
 localStorage.removeItem('individual_draft_body');
 localStorage.removeItem('broadcast_draft_recipients');
 }
 }, [individualSubject, individualTitle, individualBody, recipients]);

 useEffect(() => {
 localStorage.setItem('broadcast_draft_mode', mode);
 }, [mode]);

 // Window unload warning (browser close / tab refresh)
 useEffect(() => {
 const handleBeforeUnload = (e: BeforeUnloadEvent) => {
 if (isDirty) {
 e.preventDefault();
 e.returnValue = '';
 }
 };
 window.addEventListener('beforeunload', handleBeforeUnload);
 return () => window.removeEventListener('beforeunload', handleBeforeUnload);
 }, [isDirty]);

 // Client-side router navigation blocker
 const blocker = useBlocker(
 ({ currentLocation, nextLocation }) =>
 isDirty && currentLocation.pathname !== nextLocation.pathname
 );

 useEffect(() => {
 if (blocker.state === 'blocked') {
 setBlockerOpen(true);
 }
 }, [blocker.state]);

 const handleSaveDraft = () => {
 localStorage.setItem('broadcast_draft_subject', broadcastSubject);
 localStorage.setItem('broadcast_draft_title', broadcastTitle);
 localStorage.setItem('broadcast_draft_body', broadcastBody);
 localStorage.setItem('individual_draft_subject', individualSubject);
 localStorage.setItem('individual_draft_title', individualTitle);
 localStorage.setItem('individual_draft_body', individualBody);
 localStorage.setItem('broadcast_draft_mode', mode);
 localStorage.setItem('broadcast_draft_recipients', JSON.stringify(recipients));
 setBlockerOpen(false);
 if (blocker.state === 'blocked') {
 blocker.proceed();
 }
 };

 const handleClearAll = () => {
 setBroadcastSubject('');
 setBroadcastTitle('');
 setBroadcastBody('');
 setIndividualSubject('');
 setIndividualTitle('');
 setIndividualBody('');
 setRecipients([]);
 localStorage.removeItem('broadcast_draft_subject');
 localStorage.removeItem('broadcast_draft_title');
 localStorage.removeItem('broadcast_draft_body');
 localStorage.removeItem('individual_draft_subject');
 localStorage.removeItem('individual_draft_title');
 localStorage.removeItem('individual_draft_body');
 localStorage.removeItem('broadcast_draft_mode');
 localStorage.removeItem('broadcast_draft_recipients');
 setBlockerOpen(false);
 if (blocker.state === 'blocked') {
 blocker.proceed();
 }
 };

 const handleStay = () => {
 setBlockerOpen(false);
 if (blocker.state === 'blocked') {
 blocker.reset();
 }
 };

 const addRecipient = () => {
 const email = recipientInput.trim().toLowerCase();
 if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !recipients.includes(email)) {
 setRecipients([...recipients, email]);
 setRecipientInput('');
 }
 };

 const removeRecipient = (email: string) => {
 setRecipients(recipients.filter((r) => r !== email));
 };

 const handleKeyDown = (e: React.KeyboardEvent) => {
 if (e.key === 'Enter' || e.key === ',') {
 e.preventDefault();
 addRecipient();
 }
 };

 const handleSend = async (inAppOnly = false) => {
 setConfirmOpen(false);
 setConfirmInAppOnly(false);
 setSending(true);
 setProgress(null);
 setError('');
 setResult(null);

 const activeSubject = mode === 'broadcast' ? broadcastSubject : individualSubject;
 const activeTitle = mode === 'broadcast' ? broadcastTitle : individualTitle;
 const activeBody = mode === 'broadcast' ? broadcastBody : individualBody;

 try {
 const token = localStorage.getItem('admin_token')!;

 if (mode === 'individual' || inAppOnly) {
 const data = await apiFetch('/hq-management/broadcast', {
 method: 'POST',
 token,
 body: {
 subject: activeSubject,
 title: activeTitle,
 body: activeBody,
 sendInAppNotification: inAppOnly ? true : sendInAppNotification,
 inAppOnly,
 ...(mode === 'individual' ? { recipients } : {}),
 },
 });
 setResult({
 total: data.total,
 sent: data.sent,
 sentViaBrevo: inAppOnly ? undefined : data.sentViaBrevo,
 sentViaGmail: inAppOnly ? undefined : data.sentViaGmail,
 failed: data.failed,
 inAppSent: data.inAppSent,
 inAppOnly,
 errors: data.errors,
 broadcastId: data.broadcastId,
 });
 } else {
 // Chunked broadcast mode (50 students per request) so large audiences never hit Vercel's 60s function timeout
 const CHUNK_SIZE = 50;
 let offset = 0;
 let hasMore = true;
 let sharedBroadcastId: string | undefined;
 let totalAudience = 0;
 let cumulativeSent = 0;
 let cumulativeBrevo = 0;
 let cumulativeGmail = 0;
 let cumulativeFailed = 0;
 let cumulativeInAppSent = 0;
 const collectedErrors: string[] = [];

 while (hasMore) {
 const data = await apiFetch('/hq-management/broadcast', {
 method: 'POST',
 token,
 body: {
 subject: activeSubject,
 title: activeTitle,
 body: activeBody,
 sendInAppNotification: offset === 0 ? sendInAppNotification : false,
 offset,
 limit: CHUNK_SIZE,
 broadcastId: sharedBroadcastId,
 cumulativeSent,
 cumulativeFailed,
 },
 });

 sharedBroadcastId = data.broadcastId || sharedBroadcastId;
 totalAudience = data.total ?? totalAudience;
 cumulativeSent += data.sent || 0;
 cumulativeBrevo += data.sentViaBrevo || 0;
 cumulativeGmail += data.sentViaGmail || 0;
 cumulativeFailed += data.failed || 0;
 cumulativeInAppSent += data.inAppSent || 0;
 if (Array.isArray(data.errors)) {
 collectedErrors.push(...data.errors);
 }

 const processed = Math.min(offset + (data.chunkCount || CHUNK_SIZE), totalAudience);
 setProgress({
 processed,
 total: totalAudience,
 sent: cumulativeSent,
 failed: cumulativeFailed,
 });

 hasMore = Boolean(data.hasMore);
 offset += CHUNK_SIZE;
 }

 setResult({
 total: totalAudience,
 sent: cumulativeSent,
 sentViaBrevo: cumulativeBrevo,
 sentViaGmail: cumulativeGmail,
 failed: cumulativeFailed,
 inAppSent: cumulativeInAppSent,
 inAppOnly: false,
 errors: collectedErrors.slice(0, 10),
 broadcastId: sharedBroadcastId,
 });
 }

 // Save the last sent message fields so retry can re-use them
 setLastSentSubject(activeSubject);
 setLastSentTitle(activeTitle);
 setLastSentBody(activeBody);
 if (mode === 'broadcast') {
 setBroadcastSubject('');
 setBroadcastTitle('');
 setBroadcastBody('');
 } else {
 setIndividualSubject('');
 setIndividualTitle('');
 setIndividualBody('');
 setRecipients([]);
 }
 setSendInAppNotification(false);
 } catch (err: any) {
 setError(err.message || 'Failed to send broadcast.');
 } finally {
 setSending(false);
 setProgress(null);
 }
 };

 const handleRetry = async () => {
 if (!result?.broadcastId) return;
 setRetrying(true);
 setError('');
 try {
 const token = localStorage.getItem('admin_token')!;
 const data = await apiFetch('/hq-management/broadcast/retry', {
 method: 'POST',
 token,
 body: {
 broadcastId: result.broadcastId,
 subject: lastSentSubject,
 title: lastSentTitle,
 body: lastSentBody,
 },
 });
 setResult({
 total: data.total,
 sent: data.sent,
 failed: data.failed,
 broadcastId: data.broadcastId || undefined,
 });
 } catch (err: any) {
 setError(err.message || 'Failed to retry broadcast.');
 } finally {
 setRetrying(false);
 }
 };

 const activeSubject = mode === 'broadcast' ? broadcastSubject : individualSubject;
 const activeTitle = mode === 'broadcast' ? broadcastTitle : individualTitle;
 const activeBody = mode === 'broadcast' ? broadcastBody : individualBody;
 const canSend = activeSubject.trim() && activeTitle.trim() && activeBody.trim() && !sending && (mode === 'broadcast' || recipients.length > 0);
 const canSendInAppOnly = activeTitle.trim() && activeBody.trim() && !sending && (mode === 'broadcast' || recipients.length > 0);

 return (
 <div className="min-h-screen bg-[var(--bg-base)] flex">
 <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

 <div className="flex-1 lg:ml-64">
 {/* Top Bar */}
 <div className="sticky top-0 z-30 bg-[var(--bg-base)]/80 border-b border-[var(--border)]">
 <div className="flex items-center gap-4 px-6 py-4 max-w-5xl mx-auto">
 <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-surface)] transition-colors">
 <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>
 </button>
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
 <Mail className="w-5 h-5 text-[var(--accent)]" />
 </div>
 <div>
 <h1 className="text-xl font-bold text-[var(--text-primary)]">Broadcast Email</h1>
 <p className="text-xs text-[var(--text-muted)]">Send a message to students</p>
 </div>
 </div>
 </div>
 </div>

 {/* Content */}
 <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">

 {/* Mode Toggle */}
 <div className="bg-[var(--bg-surface)]/50 border border-[var(--border)] rounded-2xl p-1.5 flex">
 <button
 onClick={() => setMode('broadcast')}
 className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-colors duration-150 ${
 mode === 'broadcast'
 ? 'bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--border)] shadow-sm'
 : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
 }`}
 >
 <Users className="w-4 h-4" />
 All Students
 </button>
 <button
 onClick={() => setMode('individual')}
 className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-colors duration-150 ${
 mode === 'individual'
 ? 'bg-purple-500/15 text-[var(--accent)] border border-purple-500/20 shadow-sm'
 : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
 }`}
 >
 <User className="w-4 h-4" />
 Individual
 </button>
 </div>

 {/* Info Card */}
 <div className={`${mode === 'broadcast' ? 'bg-[var(--accent)]/5 border-[var(--border)]' : 'bg-[var(--accent-soft)] border-purple-500/10'} border rounded-2xl p-5 flex items-start gap-4`}>
 {mode === 'broadcast' ? (
 <Users className="w-5 h-5 text-[var(--accent)] mt-0.5 flex-shrink-0" />
 ) : (
 <User className="w-5 h-5 text-[var(--accent)] mt-0.5 flex-shrink-0" />
 )}
 <div>
 <p className={`text-sm ${mode === 'broadcast' ? 'text-[var(--accent)]' : 'text-[var(--accent)]'} font-medium`}>
 {mode === 'broadcast'
 ? "This message will be sent to every verified student's email address."
 : 'Send a targeted email to specific recipients.'}
 </p>
 <p className="text-xs text-[var(--text-muted)] mt-1">
 {mode === 'broadcast'
 ? 'Emails are sent in batches to avoid rate limits. Large audiences may take a few minutes.'
 : 'Add one or more email addresses below. Press Enter or comma to add.'}
 </p>
 </div>
 </div>

 {/* Recipients Input (Individual mode only) */}
 {mode === 'individual' && (
 <div className="bg-[var(--bg-surface)]/50 border border-[var(--border)] rounded-2xl overflow-hidden">
 <div className="p-5 border-b border-[var(--border)] flex items-center gap-2">
 <User className="w-4 h-4 text-[var(--text-secondary)]" />
 <span className="text-sm font-bold text-[var(--text-secondary)]">Recipients</span>
 {recipients.length > 0 && (
 <span className="ml-auto text-xs px-2 py-0.5 bg-purple-500/10 text-[var(--accent)] rounded-full font-bold">{recipients.length}</span>
 )}
 </div>
 <div className="p-5 space-y-3">
 <div className="flex gap-2">
 <input
 id="recipient-input"
 type="email"
 value={recipientInput}
 onChange={(e) => setRecipientInput(e.target.value)}
 onKeyDown={handleKeyDown}
 placeholder="Enter email address..."
 className="flex-1 px-4 py-3 bg-[var(--bg-base)]/60 border border-[var(--border)] rounded-xl text-[var(--text-primary)] font-medium placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500/50 transition-colors duration-150 text-sm"
 />
 <button
 onClick={addRecipient}
 disabled={!recipientInput.trim()}
 className="px-4 py-3 bg-purple-500/10 border border-purple-500/20 text-[var(--accent)] rounded-xl hover:bg-purple-500/20 disabled:opacity-30 disabled:cursor-not-allowed transition-colors duration-150"
 >
 <Plus className="w-4 h-4" />
 </button>
 </div>
 {recipients.length > 0 && (
 <div className="flex flex-wrap gap-2">
 {recipients.map((email) => (
 <span key={email} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/10 border border-purple-500/15 text-[var(--accent)] rounded-lg text-xs font-medium">
 {email}
 <button onClick={() => removeRecipient(email)} className="text-[var(--accent)]/60 hover:text-[var(--semantic-negative)] transition-colors">
 <X className="w-3 h-3" />
 </button>
 </span>
 ))}
 </div>
 )}
 </div>
 </div>
 )}

 {/* Compose Form */}
 <div className="bg-[var(--bg-surface)]/50 border border-[var(--border)] rounded-2xl overflow-hidden">
 <div className="p-5 border-b border-[var(--border)] flex items-center gap-2">
 <FileText className="w-4 h-4 text-[var(--text-secondary)]" />
 <span className="text-sm font-bold text-[var(--text-secondary)]">Compose Message</span>
 {(mode === 'broadcast' ? isBroadcastDirty : isIndividualDirty) && (
 <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-[var(--semantic-positive)] font-bold bg-[var(--semantic-positive)]/8 border border-emerald-500/15 px-2.5 py-0.5 rounded-full">
 <Save className="w-3.5 h-3.5" />
 Draft auto-saved
 </span>
 )}
 </div>

 <div className="p-5 space-y-5">
 {/* Subject */}
 <div className="space-y-2">
 <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
 <Type className="w-3.5 h-3.5" />
 Email Subject
 </label>
 <input
 id="broadcast-subject"
 type="text"
 value={mode === 'broadcast' ? broadcastSubject : individualSubject}
 onChange={(e) => mode === 'broadcast' ? setBroadcastSubject(e.target.value) : setIndividualSubject(e.target.value)}
 placeholder="e.g. Important Update from PastQ"
 className="w-full px-4 py-3 bg-[var(--bg-base)]/60 border border-[var(--border)] rounded-xl text-[var(--text-primary)] font-medium placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--border-hover)] transition-colors duration-150 text-sm"
 />
 </div>

 {/* Title (header inside the email) */}
 <div className="space-y-2">
 <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
 <Type className="w-3.5 h-3.5" />
 Email Title
 </label>
 <input
 id="broadcast-title"
 type="text"
 value={mode === 'broadcast' ? broadcastTitle : individualTitle}
 onChange={(e) => mode === 'broadcast' ? setBroadcastTitle(e.target.value) : setIndividualTitle(e.target.value)}
 placeholder="e.g. New Features Available"
 className="w-full px-4 py-3 bg-[var(--bg-base)]/60 border border-[var(--border)] rounded-xl text-[var(--text-primary)] font-medium placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--border-hover)] transition-colors duration-150 text-sm"
 />
 <p className="text-[11px] text-[var(--text-secondary)] font-medium">Shown in the email header banner alongside the PastQ logo.</p>
 </div>

 {/* Body */}
 <div className="space-y-2">
 <label className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
 <AlignLeft className="w-3.5 h-3.5" />
 Message Body
 </label>
 <textarea
 id="broadcast-body"
 value={mode === 'broadcast' ? broadcastBody : individualBody}
 onChange={(e) => mode === 'broadcast' ? setBroadcastBody(e.target.value) : setIndividualBody(e.target.value)}
 placeholder="Write your message here. Line breaks will be preserved in the email..."
 rows={8}
 className="w-full px-4 py-3 bg-[var(--bg-base)]/60 border border-[var(--border)] rounded-xl text-[var(--text-primary)] font-medium placeholder:text-[var(--text-muted)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--border-hover)] transition-colors duration-150 text-sm resize-none leading-relaxed"
 />
 </div>
 <div className="bg-[var(--accent)]/5 border border-[var(--border)] rounded-xl p-3 text-xs text-[var(--text-secondary)] space-y-1">
 <span className="font-bold text-[var(--accent)] flex items-center gap-1.5">
 ✨ Personalization Available
 </span>
 <p className="leading-relaxed">
 You can personalize the Subject, Title, and Message Body using these dynamic placeholder tags:
 </p>
 <div className="flex flex-wrap gap-2 pt-1">
 <span className="px-2 py-1 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] font-mono text-[10px]">
 <strong className="text-[var(--accent)]">{"{{name}}"}</strong> - Full Name (e.g., Jazz Max)
 </span>
 <span className="px-2 py-1 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] font-mono text-[10px]">
 <strong className="text-[var(--accent)]">{"{{first_name}}"}</strong> - First Name (e.g., Jazz)
 </span>
 </div>
 <p className="text-[10px] text-[var(--text-muted)] pt-1 leading-relaxed">
 Note: Existing greetings like <code className="text-[var(--accent)] font-mono">Hello PastQ Student</code> or <code className="text-[var(--accent)] font-mono">dear student</code> will also be automatically personalized with the student's first name.
 </p>
 </div>

 {/* Send In-App Notification Option */}
 <div className="flex items-center gap-3 pt-4 border-t border-[var(--border)]/30">
 <input
 id="broadcast-in-app-notification"
 type="checkbox"
 checked={sendInAppNotification}
 onChange={(e) => setSendInAppNotification(e.target.checked)}
 className="w-4 h-4 rounded border-[var(--border)] bg-[var(--bg-base)]/60 text-[var(--accent)] focus:ring-[var(--accent)]/30 transition-colors duration-150 cursor-pointer"
 />
 <label
 htmlFor="broadcast-in-app-notification"
 className="text-xs font-bold text-[var(--text-secondary)] cursor-pointer select-none flex items-center gap-1.5"
 >
 <Bell className="w-3.5 h-3.5 text-[var(--accent)]" />
 Also Send as In-App Notification (Student Dashboard)
 </label>
 </div>
 </div>

 {/* Actions */}
 <div className="p-5 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
 <p className="text-xs text-[var(--text-secondary)] font-bold">
 {canSend
 ? '✓ Ready to send'
 : canSendInAppOnly
 ? '✓ Ready for In-App notification (add Email Subject to also email)'
 : mode === 'individual' && recipients.length === 0
 ? 'Add at least one recipient'
 : 'Fill in title and body to continue'}
 </p>
 <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
 <button
 id="broadcast-in-app-only-btn"
 type="button"
 onClick={() => {
 setConfirmInAppOnly(true);
 setConfirmOpen(true);
 }}
 disabled={!canSendInAppOnly}
 className="flex items-center gap-2 px-4 py-2.5 bg-[var(--bg-base)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--text-primary)] rounded-xl font-semibold text-sm transition-colors duration-150 cursor-pointer"
 >
 <Bell className="w-4 h-4 text-[var(--accent)]" />
 In-App Only
 </button>
 <button
 id="broadcast-send-btn"
 type="button"
 onClick={() => {
 setConfirmInAppOnly(false);
 setConfirmOpen(true);
 }}
 disabled={!canSend}
 className={`flex items-center gap-2 px-5 py-2.5 ${mode === 'individual' ? 'bg-purple-500 hover:bg-purple-600  ' : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]  '} disabled:opacity-40 disabled:cursor-not-allowed text-[var(--accent-ink)] rounded-xl font-semibold text-sm transition-colors duration-150 shadow-lg cursor-pointer`}
 >
 {sending ? (
 <>
 <Loader2 className="w-4 h-4 animate-spin" />
 Sending...
 </>
 ) : (
 <>
 <Send className="w-4 h-4" />
 {mode === 'individual' ? `Send to ${recipients.length || 0}` : 'Send Broadcast'}
 </>
 )}
 </button>
 </div>
 </div>
 </div>

 {/* Confirmation Modal */}
 {confirmOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
 <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-in fade-in zoom-in-95">
 <div className="flex items-center gap-3 mb-4">
 <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/10 border border-amber-500/20 flex items-center justify-center">
 <AlertTriangle className="w-5 h-5 text-[var(--accent)]" />
 </div>
 <div>
 <h3 className="text-lg font-bold text-[var(--text-primary)]">
 {confirmInAppOnly
 ? 'Confirm In-App Notification'
 : mode === 'individual'
 ? 'Confirm Email'
 : 'Confirm Broadcast'}
 </h3>
 <p className="text-xs text-[var(--text-muted)]">This action cannot be undone</p>
 </div>
 </div>
 <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
 {confirmInAppOnly ? (
 mode === 'individual' ? (
 <>This will deliver an in-app notification to <strong className="text-[var(--accent)]">{recipients.length} recipient(s)</strong> without sending emails. Proceed?</>
 ) : (
 <>This will deliver an in-app notification to <strong className="text-[var(--accent)]">all verified students</strong> in their dashboard notifications without sending emails. Proceed?</>
 )
 ) : mode === 'individual' ? (
 <>This will send an email{sendInAppNotification ? ' and in-app notification' : ''} to <strong className="text-[var(--accent)]">{recipients.length} recipient(s)</strong>. Are you sure?</>
 ) : (
 <>This will send an email{sendInAppNotification ? ' and in-app notification' : ''} to <strong className="text-[var(--accent)]">all verified students</strong>. Are you sure you want to proceed?</>
 )}
 </p>
 {mode === 'individual' && recipients.length > 0 && (
 <div className="mb-4 bg-[var(--bg-base)]/50 border border-[var(--border)] rounded-xl p-3 max-h-24 overflow-y-auto">
 {recipients.map((e) => (
 <p key={e} className="text-xs text-[var(--text-muted)] font-mono">{e}</p>
 ))}
 </div>
 )}
 <div className="flex items-center gap-3 justify-end">
 <button
 onClick={() => setConfirmOpen(false)}
 className="px-4 py-2 text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-xl hover:bg-[var(--bg-base)]/50 transition-colors"
 >
 Cancel
 </button>
 <button
 onClick={() => handleSend(confirmInAppOnly)}
 className={`flex items-center gap-2 px-5 py-2.5 ${mode === 'individual' && !confirmInAppOnly ? 'bg-purple-500 hover:bg-purple-600 ' : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] '} text-[var(--accent-ink)] rounded-xl font-semibold text-sm transition-colors duration-150 shadow-lg cursor-pointer`}
 >
 {confirmInAppOnly ? <Bell className="w-4 h-4" /> : <Send className="w-4 h-4" />}
 {confirmInAppOnly
 ? (mode === 'individual' ? 'Yes, Notify' : 'Yes, Notify All')
 : (mode === 'individual' ? 'Yes, Send' : 'Yes, Send to All')}
 </button>
 </div>
 </div>
 </div>
 )}

 {/* Unsaved Changes Blocker Modal */}
 {blockerOpen && (
 <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
 <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl animate-in fade-in zoom-in-95">
 <div className="flex items-center gap-3 mb-4">
 <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/10 border border-[var(--border)] flex items-center justify-center">
 <Save className="w-5 h-5 text-[var(--accent)]" />
 </div>
 <div>
 <h3 className="text-lg font-bold text-[var(--text-primary)]">Unsaved Email Changes</h3>
 <p className="text-xs text-[var(--text-muted)]">You are about to leave this page</p>
 </div>
 </div>
 
 <p className="text-sm text-[var(--text-secondary)] mb-6 leading-relaxed">
 Would you like to save your composed message as a draft to resume later, discard the changes, or stay on this page?
 </p>

 <div className="flex flex-col gap-2">
 <button
 onClick={handleSaveDraft}
 className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] rounded-xl font-semibold text-sm transition-colors duration-150 cursor-pointer"
 >
 <Save className="w-4 h-4" />
 Save as Draft & Leave
 </button>
 <button
 onClick={handleClearAll}
 className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--semantic-negative)]/8 hover:bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-[var(--semantic-negative)] rounded-xl font-semibold text-sm transition-colors duration-150 cursor-pointer"
 >
 <Trash2 className="w-4 h-4" />
 Clear All & Leave
 </button>
 <button
 onClick={handleStay}
 className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--bg-base)]/60 hover:bg-[var(--bg-base)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-xl font-semibold text-sm transition-colors duration-150 cursor-pointer"
 >
 Keep Editing (Stay)
 </button>
 </div>
 </div>
 </div>
 )}

 {/* Error */}
 {error && (
 <div className="bg-red-500/5 border border-red-500/10 rounded-2xl p-5 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-2">
 <AlertTriangle className="w-5 h-5 text-[var(--semantic-negative)] mt-0.5 flex-shrink-0" />
 <div>
 <p className="text-sm font-semibold text-[var(--semantic-negative)]">Send Failed</p>
 <p className="text-xs text-[var(--text-muted)] mt-1">{error}</p>
 </div>
 </div>
 )}

 {/* Result */}
 {result && (
 <div className="bg-[var(--semantic-positive)]/8 border border-[var(--border)] rounded-2xl p-5 animate-in fade-in slide-in-from-bottom-2">
 <div className="flex items-start gap-3 mb-4">
 <CheckCircle2 className="w-5 h-5 text-[var(--semantic-positive)] mt-0.5 flex-shrink-0" />
 <div>
 <p className="text-sm font-semibold text-[var(--semantic-positive)]">
 {result.inAppOnly
 ? 'In-App Notifications Delivered!'
 : mode === 'individual'
 ? 'Email Sent!'
 : 'Broadcast Complete!'}
 </p>
 <p className="text-xs text-[var(--text-muted)] mt-1">
 {result.inAppOnly
 ? 'Your message now appears in students’ in-app notifications.'
 : 'Your message has been delivered.'}
 </p>
 </div>
 </div>

 <div className="grid grid-cols-3 gap-3 mt-4">
 <div className="bg-[var(--bg-base)]/50 border border-[var(--border)] rounded-xl p-3 text-center">
 <p className="text-2xl font-bold text-[var(--text-primary)]">{result.total}</p>
 <p className="text-[10px] font-semibold text-[var(--text-muted)] mt-1">Total</p>
 </div>
 <div className="bg-[var(--bg-base)]/50 border border-[var(--border)] rounded-xl p-3 text-center">
 <p className="text-2xl font-bold text-[var(--semantic-positive)]">{result.sent}</p>
 <p className="text-[10px] font-semibold text-[var(--text-muted)] mt-1">
 {result.inAppOnly ? 'Delivered' : 'Sent'}
 </p>
 {!result.inAppOnly && (result.sentViaBrevo !== undefined || result.sentViaGmail !== undefined) && result.sent > 0 && (
 <p className="text-[9px] text-[var(--text-muted)] mt-1">
 {result.sentViaBrevo || 0} Brevo · {result.sentViaGmail || 0} Gmail
 </p>
 )}
 </div>
 <div className="bg-[var(--bg-base)]/50 border border-red-500/10 rounded-xl p-3 text-center">
 <p className="text-2xl font-bold text-[var(--semantic-negative)]">{result.failed}</p>
 <p className="text-[10px] font-semibold text-[var(--text-muted)] mt-1">Failed</p>
 </div>
 </div>

 {!result.inAppOnly && (result.inAppSent ?? 0) > 0 && (
 <div className="mt-3 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--accent)]/10 border border-[var(--border)] text-xs text-[var(--accent)] font-semibold">
 <Bell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
 Also delivered as in-app notifications to {result.inAppSent} student(s).
 </div>
 )}

 {result.errors && result.errors.length > 0 && (
 <div className="mt-4 bg-red-500/5 border border-red-500/10 rounded-xl p-3">
 <p className="text-xs font-semibold text-[var(--semantic-negative)] mb-2">Failed deliveries (first 10):</p>
 <div className="space-y-1 max-h-32 overflow-y-auto">
 {result.errors.map((e, i) => (
 <p key={i} className="text-[11px] text-[var(--text-muted)] font-mono">{e}</p>
 ))}
 </div>
 </div>
 )}

 {result.failed > 0 && result.broadcastId && (
 <div className="mt-4 flex items-center justify-between bg-[var(--accent)]/5 border border-amber-500/10 rounded-xl p-4">
 <div className="flex items-center gap-2">
 <AlertTriangle className="w-4 h-4 text-[var(--accent)] flex-shrink-0" />
 <p className="text-xs font-semibold text-[var(--accent)]">{result.failed} email(s) failed to deliver</p>
 </div>
 <button
 onClick={handleRetry}
 disabled={retrying}
 className="flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)]/10 hover:bg-[var(--accent)]/20 border border-amber-500/20 text-[var(--accent)] rounded-xl font-semibold text-xs transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
 >
 {retrying ? (
 <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Retrying...</>
 ) : (
 <><RotateCw className="w-3.5 h-3.5" /> Retry Failed</>
 )}
 </button>
 </div>
 )}
 </div>
 )}

 {/* Sending Progress Overlay */}
 {sending && (
 <div className="bg-[var(--bg-surface)]/50 border border-[var(--border)] rounded-2xl p-8 text-center animate-in fade-in">
 <Loader2 className="w-10 h-10 text-[var(--accent)] animate-spin mx-auto mb-4" />
 <p className="text-sm font-semibold text-[var(--text-primary)]">
 {progress && progress.total > 0
 ? `Sending emails... (${progress.processed} / ${progress.total})`
 : 'Sending emails...'}
 </p>
 <p className="text-xs text-[var(--text-muted)] mt-2">
 {mode === 'individual'
 ? `Sending to ${recipients.length} recipient(s)...`
 : progress && progress.total > 0
 ? `Sent: ${progress.sent} · Failed: ${progress.failed}`
 : 'Preparing student batches...'}
 </p>
 <div className="mt-4 w-56 mx-auto h-1.5 bg-[var(--bg-base)] rounded-full overflow-hidden">
 <div
 className="h-full bg-[var(--accent)] rounded-full transition-colors duration-150 duration-300"
 style={{
 width:
 progress && progress.total > 0
 ? `${Math.min(100, Math.round((progress.processed / progress.total) * 100))}%`
 : '20%',
 }}
 />
 </div>
 </div>
 )}
 </div>
 </div>
 </div>
 );
};

export default AdminBroadcastPage;
