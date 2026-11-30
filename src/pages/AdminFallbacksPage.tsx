import { useState, useEffect } from 'react';
import { 
 Shuffle, Trash2, Menu, CheckCircle2, XCircle, Search, 
 RefreshCw, ShieldAlert, ArrowRight, Activity, Cpu, 
 HelpCircle, ChevronDown, ChevronUp, AlertTriangle,
 Zap, TrendingDown, Clock
} from 'lucide-react';
import AdminSidebar from '../components/AdminSidebar';
import { apiFetch } from '../lib/api';

interface Attempt {
 model_or_service: string;
 status: 'success' | 'failed';
 error_code?: string;
 error_message?: string;
 error_meaning?: string;
}

interface FallbackLog {
 id: string;
 title: string;
 message: string;
 created_at: string;
 is_read: boolean;
 metadata: {
 is_fallback: boolean;
 request_type: 'AI Chat' | 'OCR Pipeline' | 'Insights Generator';
 success: boolean;
 selected_model_or_service: string | null;
 attempts: Attempt[];
 };
}

const AdminFallbacksPage = () => {
 const [sidebarOpen, setSidebarOpen] = useState(false);
 const [logs, setLogs] = useState<FallbackLog[]>([]);
 const [loading, setLoading] = useState(true);
 const [searchQuery, setSearchQuery] = useState('');
 const [typeFilter, setTypeFilter] = useState<'ALL' | 'AI Chat' | 'OCR Pipeline' | 'Insights Generator'>('ALL');
 const [statusFilter, setStatusFilter] = useState<'ALL' | 'RESOLVED' | 'FAILED'>('ALL');
 const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
 const [actionLoading, setActionLoading] = useState<string | null>(null);
 const [confirmClear, setConfirmClear] = useState(false);

 const fetchLogs = async () => {
 setLoading(true);
 try {
 const token = localStorage.getItem('admin_token') ?? undefined;
 if (!token) return;
 const res = await apiFetch('/hq-management/fallbacks', { token });
 setLogs(res.fallbacks || []);
 } catch (err) {
 console.error('Failed to fetch fallback logs:', err);
 } finally {
 setLoading(false);
 }
 };

 useEffect(() => {
 fetchLogs();
 }, []);

 const toggleExpand = (id: string) => {
 setExpandedLogs(prev => ({
 ...prev,
 [id]: !prev[id]
 }));
 };

 const deleteLog = async (id: string) => {
 setActionLoading(id);
 try {
 const token = localStorage.getItem('admin_token') ?? undefined;
 await apiFetch(`/hq-management/fallbacks/${id}`, { method: 'DELETE', token });
 setLogs(prev => prev.filter(log => log.id !== id));
 } catch (err) {
 console.error('Failed to delete fallback log:', err);
 } finally {
 setActionLoading(null);
 }
 };

 const clearAllLogs = async () => {
 setActionLoading('clear-all');
 setConfirmClear(false);
 try {
 const token = localStorage.getItem('admin_token') ?? undefined;
 await apiFetch('/hq-management/fallbacks', { method: 'DELETE', token });
 setLogs([]);
 } catch (err) {
 console.error('Failed to clear fallback logs:', err);
 } finally {
 setActionLoading(null);
 }
 };

 // Filter logs
 const filteredLogs = logs.filter(log => {
 const matchesSearch = 
 log.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
 log.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
 log.metadata?.attempts?.some(a => 
 a.model_or_service.toLowerCase().includes(searchQuery.toLowerCase()) ||
 (a.error_message && a.error_message.toLowerCase().includes(searchQuery.toLowerCase())) ||
 (a.error_meaning && a.error_meaning.toLowerCase().includes(searchQuery.toLowerCase()))
 );

 const matchesType = typeFilter === 'ALL' || log.metadata?.request_type === typeFilter;
 
 let matchesStatus = true;
 if (statusFilter === 'RESOLVED') {
 matchesStatus = log.metadata?.success === true;
 } else if (statusFilter === 'FAILED') {
 matchesStatus = log.metadata?.success === false;
 }

 return matchesSearch && matchesType && matchesStatus;
 });

 // Calculate statistics
 const totalEvents = logs.length;
 
 const chatLogs = logs.filter(l => l.metadata?.request_type === 'AI Chat');
 const chatSuccessCount = chatLogs.filter(l => l.metadata?.success === true).length;
 const chatResiliency = chatLogs.length > 0 
 ? Math.round((chatSuccessCount / chatLogs.length) * 100) 
 : 100;

 const ocrLogs = logs.filter(l => l.metadata?.request_type === 'OCR Pipeline');
 const ocrSuccessCount = ocrLogs.filter(l => l.metadata?.success === true).length;
 const ocrResiliency = ocrLogs.length > 0 
 ? Math.round((ocrSuccessCount / ocrLogs.length) * 100) 
 : 100;

 const quotaIssues = logs.filter(l =>
 l.metadata?.attempts?.some(a => a.error_code?.includes('429') || a.error_message?.includes('429'))
 ).length;

 // ── Model Intelligence: per-model usage breakdown ────────────────────────────
 const modelStatsMap: Record<string, { successes: number; failures: number; lastUsed: string | null; wasFallback: boolean }> = {};
 for (const log of logs) {
 const attempts = log.metadata?.attempts || [];
 for (const attempt of attempts) {
 const key = attempt.model_or_service;
 if (!modelStatsMap[key]) modelStatsMap[key] = { successes: 0, failures: 0, lastUsed: null, wasFallback: false };
 if (attempt.status === 'success') {
 modelStatsMap[key].successes++;
 if (!modelStatsMap[key].lastUsed || log.created_at > modelStatsMap[key].lastUsed!) {
 modelStatsMap[key].lastUsed = log.created_at;
 }
 // Mark as fallback if it wasn't the first attempt
 const attemptIndex = attempts.indexOf(attempt);
 if (attemptIndex > 0) modelStatsMap[key].wasFallback = true;
 } else {
 modelStatsMap[key].failures++;
 }
 }
 }
 const modelStats = Object.entries(modelStatsMap)
 .map(([name, s]) => ({ name, ...s, total: s.successes + s.failures, rate: s.successes + s.failures > 0 ? Math.round((s.successes / (s.successes + s.failures)) * 100) : 0 }))
 .sort((a, b) => b.successes - a.successes);

 // Most recently active model (last success across all logs)
 const activeModel = logs
 .flatMap(l => (l.metadata?.attempts || []).filter(a => a.status === 'success').map(a => ({ model: a.model_or_service, at: l.created_at })))
 .sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;

 // Recent fallback events (logs where a fallback was used = attempt index > 0 on success)
 const recentFallbacks = logs
 .filter(l => {
 const attempts = l.metadata?.attempts || [];
 const successIdx = attempts.findIndex(a => a.status === 'success');
 return successIdx > 0;
 })
 .slice(0, 5)
 .map(l => {
 const attempts = l.metadata?.attempts || [];
 const successIdx = attempts.findIndex(a => a.status === 'success');
 return {
 id: l.id,
 title: l.title,
 at: l.created_at,
 primary: attempts[0]?.model_or_service,
 fallbackTo: attempts[successIdx]?.model_or_service,
 attemptCount: successIdx + 1,
 };
 });

 return (
 <div className="min-h-screen bg-transparent flex font-sans">
 <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
 
 <div className="flex-1 flex flex-col lg:ml-64">
 {/* Mobile Header */}
 <header className="sticky top-0 z-20 bg-transparent/85 border-b border-[var(--border)] px-4 md:px-8 py-4 flex items-center justify-between lg:hidden">
 <div className="flex items-center gap-4">
 <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)]">
 <Menu className="w-5 h-5" />
 </button>
 <h1 className="text-lg font-bold text-[var(--text-primary)]">Fallback Monitor</h1>
 </div>
 </header>
 
 <main className="flex-1 p-4 md:p-8 max-w-7xl">
 {/* Top Title and Actions */}
 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
 <div>
 <h1 className="text-3xl font-medium tracking-tight text-[var(--text-primary)] flex items-center gap-3">
 <Shuffle className="w-8 h-8 text-[var(--accent)]" />
 Model Fallback Monitor
 </h1>
 <p className="text-[var(--text-muted)] mt-1">Track and inspect AI routing, API failovers, and cloud OCR resilience in real-time.</p>
 </div>
 
 <div className="flex items-center gap-3">
 <button 
 onClick={fetchLogs} 
 className="p-2.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors duration-150"
 title="Refresh Logs"
 >
 <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
 </button>
 
 {confirmClear ? (
 <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-2 duration-150">
 <span className="text-xs text-[var(--semantic-negative)] font-semibold whitespace-nowrap">Clear all logs?</span>
 <button
 onClick={clearAllLogs}
 disabled={actionLoading === 'clear-all'}
 className="flex items-center gap-1.5 px-3 py-2 bg-[var(--semantic-negative)] hover:bg-[var(--semantic-negative)] text-[var(--accent-ink)] rounded-xl transition-colors duration-150 font-bold text-sm disabled:opacity-50"
 >
 <Trash2 className="w-3.5 h-3.5" />
 Yes, clear
 </button>
 <button
 onClick={() => setConfirmClear(false)}
 className="px-3 py-2 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-xl transition-colors duration-150 font-semibold text-sm"
 >
 Cancel
 </button>
 </div>
 ) : (
 <button
 onClick={() => setConfirmClear(true)}
 disabled={actionLoading === 'clear-all' || logs.length === 0}
 className="flex items-center gap-2 px-4 py-2.5 bg-[var(--semantic-negative)]/8 hover:bg-[var(--semantic-negative)]/8 border border-[var(--border)] hover:border-red-500/30 text-[var(--semantic-negative)] rounded-xl transition-colors duration-150 font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
 >
 <Trash2 className="w-4 h-4" />
 {actionLoading === 'clear-all' ? 'Clearing...' : 'Clear Logs'}
 </button>
 )}
 </div>
 </div>

 {/* Stats Cards */}
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
 {/* Total Fallbacks */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] relative overflow-hidden group">
 <div className="flex items-center justify-between">
 <div>
 <span className="text-sm font-semibold text-[var(--text-muted)]">Total Fallback Events</span>
 <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-2">{totalEvents}</h3>
 </div>
 <div className="p-3 rounded-xl bg-[var(--accent)]/10 border border-[var(--border)] text-[var(--accent)]">
 <Activity className="w-5 h-5" />
 </div>
 </div>
 <div className="absolute bottom-0 left-0 right-0 h-1 bg-[var(--accent)] hover:bg-[var(--accent-hover)] scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-left" />
 </div>

 {/* Chat Resiliency */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] relative overflow-hidden group">
 <div className="flex items-center justify-between">
 <div>
 <span className="text-sm font-semibold text-[var(--text-muted)]">Chat Resiliency</span>
 <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-2">{chatResiliency}%</h3>
 </div>
 <div className="p-3 rounded-xl bg-[var(--semantic-positive)]/8 border border-[var(--border)] text-[var(--semantic-positive)]">
 <Cpu className="w-5 h-5" />
 </div>
 </div>
 <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500 scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-left" />
 </div>

 {/* OCR Resiliency */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] relative overflow-hidden group">
 <div className="flex items-center justify-between">
 <div>
 <span className="text-sm font-semibold text-[var(--text-muted)]">OCR Resiliency</span>
 <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-2">{ocrResiliency}%</h3>
 </div>
 <div className="p-3 rounded-xl bg-[var(--accent)]/10 border border-blue-500/20 text-[var(--accent)]">
 <ShieldAlert className="w-5 h-5" />
 </div>
 </div>
 <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-cyan-500 scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-left" />
 </div>

 {/* Quota Exceeded Outages */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] relative overflow-hidden group">
 <div className="flex items-center justify-between">
 <div>
 <span className="text-sm font-semibold text-[var(--text-muted)]">Rate Limits Hit</span>
 <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-2">{quotaIssues}</h3>
 </div>
 <div className="p-3 rounded-xl bg-[var(--accent)]/10 border border-amber-500/20 text-[var(--accent)]">
 <AlertTriangle className="w-5 h-5" />
 </div>
 </div>
 <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-yellow-500 scale-x-0 group-hover:scale-x-100 transition-transform duration-500 origin-left" />
 </div>
 </div>

 {/* ── Model Intelligence Panel ─────────────────────────────────── */}
 <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-8">

 {/* Active Model */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] flex flex-col gap-3">
 <div className="flex items-center gap-2 mb-1">
 <Zap className="w-4 h-4 text-[var(--semantic-positive)]" />
 <span className="text-xs font-bold text-[var(--text-muted)]">Currently Active Model</span>
 </div>
 {activeModel ? (
 <>
 <div className="flex items-center gap-3">
 <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
 <p className="text-sm font-bold text-[var(--text-primary)] truncate">{activeModel.model}</p>
 </div>
 <p className="text-xs text-[var(--text-muted)]">
 Last seen: {new Date(activeModel.at).toLocaleString()}
 </p>
 </>
 ) : (
 <p className="text-sm text-[var(--text-muted)]">No successful model recorded yet.</p>
 )}

 <div className="mt-auto pt-3 border-t border-[var(--border)]/50">
 <div className="flex items-center gap-2">
 <TrendingDown className="w-4 h-4 text-[var(--accent)]" />
 <span className="text-xs font-bold text-[var(--text-muted)]">Recent Fallbacks</span>
 </div>
 {recentFallbacks.length === 0 ? (
 <p className="text-xs text-[var(--text-muted)] mt-2">No fallback events recorded.</p>
 ) : (
 <div className="flex flex-col gap-2 mt-2">
 {recentFallbacks.map(fb => (
 <div key={fb.id} className="flex items-start gap-2">
 <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />
 <div className="min-w-0">
 <p className="text-[11px] text-[var(--text-primary)] font-semibold truncate">{fb.title}</p>
 <p className="text-[10px] text-[var(--text-muted)]">
 <span className="text-[var(--semantic-negative)]">{fb.primary}</span>
 <ArrowRight className="w-2.5 h-2.5 inline mx-1" />
 <span className="text-[var(--semantic-positive)]">{fb.fallbackTo}</span>
 &nbsp;·&nbsp;{new Date(fb.at).toLocaleTimeString()}
 </p>
 </div>
 </div>
 ))}
 </div>
 )}
 </div>
 </div>

 {/* Model Breakdown */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] lg:col-span-2">
 <div className="flex items-center gap-2 mb-4">
 <Cpu className="w-4 h-4 text-[var(--accent)]" />
 <span className="text-xs font-bold text-[var(--text-muted)]">Model / Service Breakdown</span>
 <span className="ml-auto text-[10px] text-[var(--text-muted)]">{modelStats.length} provider{modelStats.length !== 1 ? 's' : ''} seen</span>
 </div>

 {modelStats.length === 0 ? (
 <p className="text-sm text-[var(--text-muted)]">No model data yet.</p>
 ) : (
 <div className="flex flex-col gap-3">
 {modelStats.map(m => (
 <div key={m.name} className="group">
 <div className="flex items-center justify-between mb-1">
 <div className="flex items-center gap-2 min-w-0">
 {m.wasFallback && (
 <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-[var(--accent)]/10 text-[var(--accent)] border border-amber-500/15 shrink-0">Fallback</span>
 )}
 <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{m.name}</span>
 </div>
 <div className="flex items-center gap-3 shrink-0 ml-2">
 <span className="text-[11px] text-[var(--semantic-positive)] font-bold">{m.successes}✓</span>
 <span className="text-[11px] text-[var(--semantic-negative)] font-bold">{m.failures}✗</span>
 <span className={`text-xs font-medium w-10 text-right ${
 m.rate >= 80 ? 'text-[var(--semantic-positive)]' : m.rate >= 50 ? 'text-[var(--accent)]' : 'text-[var(--semantic-negative)]'
 }`}>{m.rate}%</span>
 </div>
 </div>
 {/* Progress bar */}
 <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
 <div
 className={`h-full rounded-full transition-colors duration-150 duration-700 ${
 m.rate >= 80 ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
 : m.rate >= 50 ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
 : 'bg-gradient-to-r from-red-500 to-rose-400'
 }`}
 style={{ width: `${m.rate}%` }}
 />
 </div>
 {m.lastUsed && (
 <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Last used: {new Date(m.lastUsed).toLocaleString()}</p>
 )}
 </div>
 ))}
 </div>
 )}
 </div>

 </div>

 {/* Filter Bar */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 border-[var(--border)] mb-8 flex flex-col md:flex-row gap-4 items-center justify-between">
 <div className="relative w-full md:w-80">
 <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
 <input 
 type="text"
 value={searchQuery}
 onChange={(e) => setSearchQuery(e.target.value)}
 placeholder="Search models, errors, or codes..."
 className="w-full pl-10 pr-4 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] focus:border-indigo-500 text-sm text-[var(--text-primary)] focus:outline-none transition-colors duration-150 placeholder:text-[var(--text-muted)]"
 />
 </div>
 
 <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
 <div className="flex items-center gap-1.5 bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border)]">
 {(['ALL', 'AI Chat', 'OCR Pipeline', 'Insights Generator'] as const).map(type => (
 <button
 key={type}
 onClick={() => setTypeFilter(type)}
 className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${
 typeFilter === type
 ? 'bg-[var(--accent)]/10 text-[var(--accent)] shadow-sm'
 : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 {type === 'ALL' ? 'All Types' : type}
 </button>
 ))}
 </div>

 <div className="flex items-center gap-1.5 bg-[var(--bg-surface)] p-1 rounded-xl border border-[var(--border)]">
 {(['ALL', 'RESOLVED', 'FAILED'] as const).map(status => (
 <button
 key={status}
 onClick={() => setStatusFilter(status)}
 className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-150 ${
 statusFilter === status
 ? status === 'RESOLVED'
 ? 'bg-[var(--semantic-positive)]/8 text-[var(--semantic-positive)]'
 : status === 'FAILED'
 ? 'bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)]'
 : 'bg-[var(--accent)]/10 text-[var(--accent)]'
 : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
 }`}
 >
 {status === 'ALL' ? 'All Outcomes' : status === 'RESOLVED' ? 'Resolved' : 'Failed'}
 </button>
 ))}
 </div>
 </div>
 </div>

 {/* Logs List */}
 {loading ? (
 <div className="flex flex-col items-center justify-center py-20 text-[var(--text-muted)]">
 <RefreshCw className="w-8 h-8 animate-spin text-[var(--accent)] mb-3" />
 <p className="font-medium">Loading fallback monitoring logs...</p>
 </div>
 ) : filteredLogs.length === 0 ? (
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-12 text-center text-[var(--text-muted)] border-[var(--border)]">
 <HelpCircle className="w-12 h-12 mx-auto mb-4 text-[var(--accent)]/50" />
 <h3 className="text-lg font-bold text-[var(--text-primary)] mb-1">No Fallback Logs Found</h3>
 <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
 {logs.length === 0 
 ? 'All services are functioning perfectly on primary models! No fallback events have been recorded yet.'
 : 'No logs match your current search queries or filter settings. Try clearing your filters.'}
 </p>
 </div>
 ) : (
 <div className="flex flex-col gap-4">
 {filteredLogs.map((log) => {
 const isExpanded = !!expandedLogs[log.id];
 const requestType = log.metadata?.request_type || 'AI Request';
 const isSuccess = log.metadata?.success !== false;
 const attempts = log.metadata?.attempts || [];
 
 return (
 <div 
 key={log.id} 
 className={`rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border border-[var(--border)] transition-colors duration-150 duration-300 ${
 isExpanded ? 'bg-[var(--bg-surface)]/30' : 'hover:bg-[var(--bg-surface)]/10'
 }`}
 >
 {/* Header Summary Row */}
 <div 
 onClick={() => toggleExpand(log.id)}
 className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer select-none"
 >
 <div className="flex items-start gap-4 min-w-0">
 <div className={`p-2.5 rounded-xl shrink-0 ${
 isSuccess
 ? 'bg-[var(--semantic-positive)]/8 text-[var(--semantic-positive)] border border-[var(--border)]'
 : 'bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)] border border-red-500/10'
 }`}>
 <Shuffle className="w-5 h-5" />
 </div>
 
 <div className="min-w-0">
 <div className="flex items-center gap-2 flex-wrap">
 <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
 requestType === 'AI Chat'
 ? 'bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--border)]'
 : requestType === 'OCR Pipeline'
 ? 'bg-[var(--accent)]/15 text-[var(--accent)] border border-blue-500/10'
 : 'bg-violet-500/15 text-[var(--accent)] border border-violet-500/10'
 }`}>
 {requestType}
 </span>
 <span className="text-xs text-[var(--text-muted)]">
 {new Date(log.created_at).toLocaleString()}
 </span>
 </div>
 
 <h3 className="text-base font-bold text-[var(--text-primary)] mt-1 truncate">{log.title}</h3>
 <p className="text-sm text-[var(--text-muted)] mt-0.5 truncate">{log.message}</p>
 </div>
 </div>

 <div className="flex items-center justify-between md:justify-end gap-4">
 <div className="text-right hidden md:block">
 <p className="text-xs text-[var(--text-muted)]">Final Outcome</p>
 <div className="flex items-center gap-1.5 mt-0.5 justify-end">
 {isSuccess ? (
 <>
 <CheckCircle2 className="w-4 h-4 text-[var(--semantic-positive)]" />
 <span className="text-sm font-semibold text-[var(--semantic-positive)]">Resolved</span>
 </>
 ) : (
 <>
 <XCircle className="w-4 h-4 text-[var(--semantic-negative)]" />
 <span className="text-sm font-semibold text-[var(--semantic-negative)]">Failed</span>
 </>
 )}
 </div>
 </div>

 <div className="flex items-center gap-2">
 <button 
 onClick={(e) => {
 e.stopPropagation();
 deleteLog(log.id);
 }}
 disabled={actionLoading === log.id}
 className="p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--semantic-negative)]/8 text-[var(--text-muted)] hover:text-[var(--semantic-negative)] border border-[var(--border)] hover:border-red-500/25 transition-colors duration-150"
 title="Dismiss Log"
 >
 <Trash2 className="w-4.5 h-4.5" />
 </button>
 
 <div className="p-2 text-[var(--text-muted)]">
 {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
 </div>
 </div>
 </div>
 </div>

 {/* Expandable Fallback Steps */}
 {isExpanded && (
 <div className="px-5 pb-5 pt-3 border-t border-[var(--border)]/50 bg-[var(--bg-surface)]/5">
 <h4 className="text-xs font-bold text-[var(--text-muted)] mb-4">
 Routing Execution Chain ({attempts.length} attempts)
 </h4>
 
 <div className="flex flex-col gap-4 relative pl-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-theme-border">
 {attempts.map((attempt, index) => {
 const isAttemptSuccess = attempt.status === 'success';
 
 return (
 <div key={index} className="relative group">
 {/* Bullet indicator */}
 <div className={`absolute -left-6.5 top-1 w-3.5 h-3.5 rounded-full border-2 bg-[var(--bg-base)] z-10 transition-transform ${
 isAttemptSuccess 
 ? 'border-emerald-400 scale-110' 
 : 'border-red-400/50'
 }`} />
 
 <div className="flex flex-col md:flex-row md:items-start justify-between gap-2">
 <div>
 <div className="flex items-center gap-2">
 <span className={`text-sm font-bold ${
 isAttemptSuccess ? 'text-[var(--semantic-positive)]' : 'text-[var(--text-secondary)]'
 }`}>
 Attempt #{index + 1}: {attempt.model_or_service}
 </span>
 
 <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
 isAttemptSuccess 
 ? 'bg-[var(--semantic-positive)]/8 text-[var(--semantic-positive)]' 
 : 'bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)]'
 }`}>
 {attempt.status}
 </span>
 </div>

 {/* Error Details */}
 {!isAttemptSuccess && (
 <div className="mt-2 pl-3 border-l-2 border-[var(--border)] max-w-3xl">
 <div className="flex items-center gap-2">
 <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border)] text-[10px] font-mono text-[var(--semantic-negative)] font-semibold">
 CODE: {attempt.error_code || 'UNKNOWN'}
 </span>
 <span className="text-xs font-semibold text-[var(--text-primary)]">
 {attempt.error_meaning || 'Service connection error.'}
 </span>
 </div>
 {attempt.error_message && (
 <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1 select-all">
 {attempt.error_message}
 </p>
 )}
 </div>
 )}
 </div>
 
 {index < attempts.length - 1 && (
 <div className="text-[10px] font-medium tracking-widest text-[var(--accent)] flex items-center gap-1 mt-1 md:mt-0 shrink-0">
 <span>Failover Route</span>
 <ArrowRight className="w-3 h-3" />
 </div>
 )}
 </div>
 </div>
 );
 })}
 </div>
 </div>
 )}
 </div>
 );
 })}
 </div>
 )}
 </main>
 </div>
 </div>
 );
};

export default AdminFallbacksPage;
