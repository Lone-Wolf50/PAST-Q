import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
 ArrowLeft, Download, Sparkles, AlertCircle,
 BookOpen, Target, Lightbulb, ShieldAlert,
 Loader2, ChevronDown, ChevronUp, Star, Flag, FileCheck,
 Trophy
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, apiDownload } from '../lib/api';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx } from 'clsx';
import ReportModal from '../components/ReportModal';
import PdfPaperViewer from '../components/PdfPaperViewer';
import { AlertModal } from '../components/ui/AlertModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const PaperViewerPage = () => {
 const { id } = useParams();
 const navigate = useNavigate();
 const { token, user } = useAuth();

 const [paper, setPaper] = useState<any>(null);
 const [viewUrl, setViewUrl] = useState<string | null>(null);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState<string | null>(null);
 const [isInsightsOpen, setIsInsightsOpen] = useState(true);
 const [downloading, setDownloading] = useState(false);
 const [generatingQuiz, setGeneratingQuiz] = useState(false);

 const [isRevealing, setIsRevealing] = useState(false);
 const [isRevealed, setIsRevealed] = useState(false);
 const [insightsError, setInsightsError] = useState(false);
 const insightsPromiseRef = useRef<Promise<any> | null>(null);

 // Bookmark state
 const isPremium = ['basic', 'plus', 'pro'].includes(user?.plan?.toLowerCase() || '');
 const [isBookmarked, setIsBookmarked] = useState(false);
 const [bookmarkLoading, setBookmarkLoading] = useState(false);

 // Report modal
 const [showReport, setShowReport] = useState(false);

 const [alert, setAlert] = useState<{ show: boolean; title: string; message: string; variant: 'success' | 'error' | 'info' }>({
 show: false,
 title: '',
 message: '',
 variant: 'info'
 });

 const generateOrFetchInsights = async () => {
 if (!id || !token) return null;
 if (insightsPromiseRef.current) return insightsPromiseRef.current;

 const task = apiFetch(`/papers/${id}/insights`, { method: 'POST', token })
 .then((res) => {
 if (res?.insights) {
 setInsightsError(false);
 setPaper((prev: any) => (prev ? { ...prev, insights: res.insights } : prev));
 return res.insights;
 }
 return null;
 })
 .catch(() => {
 setInsightsError(true);
 return null;
 })
 .finally(() => {
 insightsPromiseRef.current = null;
 });

 insightsPromiseRef.current = task;
 return task;
 };

 useEffect(() => {
 const fetchPaper = async () => {
 try {
 const res = await apiFetch(`/papers/${id}`, { token: token! });
 setPaper(res.paper);

 // If this paper doesn't have cached insights yet, generate them automatically in the background
 if (res.paper && !res.paper.insights) {
 void generateOrFetchInsights();
 }

 // Auto-fetch view URL
 try {
 const dl = await apiFetch(`/papers/${id}/view`, { method: 'POST', token: token! });
 setViewUrl(dl.file_url);
 } catch (dlErr: any) {

 }
 } catch (err: any) {
 setError(err.message || 'Failed to load paper.');
 } finally {
 setLoading(false);
 }
 };

 if (id && token) fetchPaper();
 }, [id, token]);

 // Load bookmark state for premium users
 useEffect(() => {
 if (!id || !token || !isPremium) return;
 apiFetch('/papers/bookmarks/ids', { token: token! })
 .then(res => setIsBookmarked((res.ids || []).includes(id)))
 .catch(() => { });
 }, [id, token, isPremium]);

 const handleToggleBookmark = async () => {
 if (bookmarkLoading) return;
 setBookmarkLoading(true);
 try {
 const res = await apiFetch(`/papers/${id}/bookmark`, { method: 'POST', token: token! });
 setIsBookmarked(res.bookmarked);
 } catch {
 // silently fail
 } finally {
 setBookmarkLoading(false);
 }
 };



 const handleDownload = async () => {
 if (downloading) return;
 setDownloading(true);
 try {
 const fileName = paper?.title
 ? `${paper.title.replace(/[^a-zA-Z0-9_\- ]/g, '').trim()}.pdf`
 : 'past-question.pdf';
 const blob = await apiDownload(`/papers/${id}/download`, token!);
 const blobUrl = URL.createObjectURL(blob);
 const link = document.createElement('a');
 link.href = blobUrl;
 link.download = fileName;
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 URL.revokeObjectURL(blobUrl);
 } catch (err: any) {
 const body = err?.body || err?.response;
 if (body?.error === 'limit_reached') {
 setAlert({
 show: true,
 title: 'Limit Reached',
 message: body.message,
 variant: 'info'
 });
 } else {
 setAlert({
 show: true,
 title: 'Download Failed',
 message: err.message || 'Download failed.',
 variant: 'error'
 });
 }
 } finally {
 setDownloading(false);
 }
 };

 const [showUpgradeModal, setShowUpgradeModal] = useState(false);
 const [upgradeModalConfig, setUpgradeModalConfig] = useState({
 title: '',
 message: '',
 confirmText: 'View Plans',
 cancelText: 'Maybe Later'
 });

 const handleAskAI = () => {
 if (!isPremium) {
 setUpgradeModalConfig({
 title: 'Premium Feature',
 message: 'Cortana paper analysis is only available on premium plans. Upgrade to Basic, Plus, or Pro to chat with Cortana about this paper!',
 confirmText: 'View Pricing',
 cancelText: 'Maybe Later'
 });
 setShowUpgradeModal(true);
 return;
 }
 navigate(`/ask-ai?paperId=${id}`);
 };

 const handleConfirmUpgrade = () => {
 setShowUpgradeModal(false);
 navigate('/pricing');
 };

 const handleGeneratePracticeQuiz = async () => {
 if (generatingQuiz) return;
 setGeneratingQuiz(true);
 try {
 const res = await apiFetch('/quiz/generate-from-paper', {
 method: 'POST',
 token: token!,
 body: { paper_id: id }
 });
 if (res.session_id) {
 navigate(`/quiz?session_id=${res.session_id}`);
 } else {
 throw new Error('Failed to generate practice quiz.');
 }
 } catch (err: any) {
 const body = err?.body || err?.response || err;
 if (body?.error === 'quiz_limit_reached') {
 setUpgradeModalConfig({
 title: '📝 Quiz Limit Reached',
 message: body.message || 'You have reached your daily quiz limit. Upgrade your plan for more practice quizzes!',
 confirmText: 'View Plans',
 cancelText: 'Maybe Later',
 });
 setShowUpgradeModal(true);
 } else {
 setAlert({
 show: true,
 title: 'Quiz Generation Failed',
 message: err.message || 'Cortana had trouble compiling questions from this paper. Please try again.',
 variant: 'error'
 });
 }
 } finally {
 setGeneratingQuiz(false);
 }
 };


 if (loading) {
 return (
 <div className="flex-1 flex flex-col items-center justify-center gap-4 text-[var(--text-muted)]">
 <Loader2 className="w-10 h-10 animate-spin text-[var(--accent)]" />
 <p className="font-medium">Opening academic archives...</p>
 </div>
 );
 }

 if (error || !paper) {
 return (
 <div className="flex-1 flex flex-col items-center justify-center gap-6 px-4 text-center">
 <div className="w-20 h-20 bg-[var(--semantic-negative)]/8 rounded-3xl flex items-center justify-center text-[var(--semantic-negative)] border border-[var(--border)] shadow-lg">
 <ShieldAlert size={40} />
 </div>
 <div>
 <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Paper Not Found</h2>
 <p className="text-[var(--text-muted)] max-w-md mx-auto">
 {error || "The paper you are looking for might have been moved or doesn't exist anymore."}
 </p>
 </div>
 <Link to="/papers" className="px-6 py-3 bg-[var(--bg-surface-2)] rounded-2xl font-bold text-[var(--text-primary)] border border-[var(--border)] hover:bg-[var(--bg-surface)] transition-colors duration-150">
 Return to Papers
 </Link>
 </div>
 );
 }

 const insights = paper.insights;
 const subjectName = paper.upsa_subjects?.name || paper.subject;
 const subjectCode = paper.upsa_subjects?.code || paper.code;

 return (
 <div className="w-full flex-grow flex flex-col px-4 md:px-8 max-w-7xl mx-auto py-4 md:py-6 lg:h-[calc(100vh-72px)] lg:overflow-hidden">

 {/* ── Header ──────────────────────────────────────────────────────── */}
 <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6 shrink-0">
 <div className="flex items-center gap-4">
 <Link
 to="/papers"
 className="flex items-center justify-center w-11 h-11 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors duration-150 group shrink-0"
 >
 <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
 </Link>
 <div>
 <div className="flex items-center gap-2 mb-0.5">
 <span className="text-[10px] font-bold text-[var(--accent)]">{subjectCode}</span>
 <span className="w-1 h-1 rounded-full bg-theme-border" />
 <span className="text-[10px] font-bold text-[var(--text-muted)]">{paper.year} • {paper.semester} Sem</span>
 </div>
 <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] tracking-tight leading-none">{subjectName}</h1>
 </div>
 </div>

 <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
 {/* Flag / Report button — visible to all users */}
 <button
 onClick={() => setShowReport(true)}
 title="Report an issue with this paper"
 className="w-11 h-11 flex items-center justify-center rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--semantic-negative)] hover:border-red-500/30 transition-colors duration-150 group relative"
 >
 <Flag className="w-4 h-4 group- transition-transform" />
 {/* Tooltip */}
 <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg">
 Report an issue
 </span>
 </button>

 {/* Bookmark button — premium only */}
 {isPremium ? (
 <button
 onClick={handleToggleBookmark}
 disabled={bookmarkLoading}
 title={isBookmarked ? 'Remove bookmark' : 'Save this paper'}
 className={clsx(
 'w-11 h-11 flex items-center justify-center rounded-2xl border transition-colors duration-150 group relative',
 isBookmarked
 ? 'bg-[var(--accent)]/15 border-amber-500/40 text-[var(--accent)]'
 : 'bg-[var(--bg-surface)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--accent)] hover:border-amber-500/30'
 )}
 >
 <Star className={clsx('w-4 h-4 group- transition-transform', isBookmarked && 'fill-amber-400')} />
 <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg">
 {isBookmarked ? 'Remove bookmark' : 'Save paper'}
 </span>
 </button>
 ) : (
 <div title="Upgrade to save papers" className="w-11 h-11 flex items-center justify-center rounded-2xl bg-[var(--bg-surface)] border border-dashed border-[var(--border)] text-[var(--text-muted)]/40 cursor-not-allowed relative group">
 <Star className="w-4 h-4" />
 <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-lg text-[10px] font-bold text-[var(--text-secondary)] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-lg">
 Upgrade to save papers
 </span>
 </div>
 )}

 {paper.has_answers && paper.answer_url && (
 <a
 href={paper.answer_url}
 target="_blank"
 rel="noreferrer"
 className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-xs font-bold text-[var(--accent-ink)] bg-emerald-600 hover:bg-[var(--semantic-positive)] transition-colors duration-150 shadow-lg"
 >
 <FileCheck size={16} />
 View Answers
 </a>
 )}

 <button
 onClick={handleDownload}
 disabled={downloading}
 className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-xs font-bold text-[var(--text-primary)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface)] border border-[var(--border)] transition-colors duration-150 disabled:opacity-50"
 >
 {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download className="w-4 h-4" />}
 Download
 </button>

 <button
 onClick={handleAskAI}
 className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-xs font-bold text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors duration-150"
 >
 <Sparkles className="w-4 h-4" />
 <span className="whitespace-nowrap">Ask Tutor</span>
 {!isPremium && <span className="ml-1 px-1.5 py-0.5 text-[9px] bg-white/20 rounded-md font-medium tracking-wider">Basic+</span>}
 </button>
 </div>
 </div>

 <div className="flex-1 flex flex-col lg:flex-row gap-6 lg:min-h-0 pb-6 lg:pb-0">

 {/* ── Document Viewer ─────────────────────────────────────────────── */}
 <div className="flex-[1.5] flex flex-col h-[75svh] min-h-[480px] lg:h-auto lg:min-h-0 bg-[var(--bg-surface)] border border-[var(--border)] rounded-2xl sm:rounded-[2rem] overflow-hidden shadow-xl relative group">
 {viewUrl ? (
 <PdfPaperViewer
 paperId={id!}
 viewUrl={viewUrl}
 title={subjectName || paper.title || 'Past Paper'}
 token={token || undefined}
 />
 ) : (
 <div className="w-full h-full flex flex-col items-center justify-center gap-6 p-12 text-center bg-[var(--bg-surface-2)]/30">
 <div className="w-20 h-20 bg-[var(--accent)]/10 rounded-full flex items-center justify-center text-[var(--accent)] border border-amber-500/20">
 <ShieldAlert size={32} />
 </div>
 <div>
 <h3 className="text-xl font-bold text-[var(--text-primary)] mb-2">Access Restricted</h3>
 <p className="text-sm text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed font-medium">
 You have reached your free view limit. Upgrade to a premium plan to continue studying!
 </p>
 </div>
 <Link to="/pricing" className="px-8 py-3 bg-[var(--accent)] text-black text-xs font-bold rounded-2xl hover:bg-amber-400 transition-colors duration-150 shadow-lg">
 Upgrade Now
 </Link>
 </div>
 )}

 {/* Answer Key Badge Overlay */}
 {paper.has_answers && (
 <div className="absolute bottom-4 left-4 right-4 bg-emerald-500/90 text-[var(--accent-ink)] px-4 py-3 rounded-2xl flex items-center gap-3 shadow-lg border border-emerald-400/20 pointer-events-none z-10">
 <AlertCircle size={18} className="shrink-0" />
 <p className="text-[11px] font-bold leading-tight">Official Answer Key Attached • Verified Content</p>
 </div>
 )}
 </div>

 {/* ── AI Insights Sidebar ─────────────────────────────────────────── */}
 <aside className="lg:w-[380px] flex flex-col gap-4 min-h-[500px] lg:min-h-0 shrink-0">

 {/* Insights Card */}
 <div className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[2rem] flex flex-col overflow-hidden shadow-xl">
 <header className="p-5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-surface-2)]/30">
 <div className="flex items-center gap-3">
 <div className="w-9 h-9 bg-[var(--accent)]/10 rounded-xl flex items-center justify-center text-[var(--accent)]">
 <Sparkles size={18} />
 </div>
 <div>
 <h3 className="font-bold text-sm text-[var(--text-primary)] tracking-tight">Tutor Insights</h3>
 <p className="text-[10px] text-[var(--text-muted)] font-bold">AI Powered Analysis</p>
 </div>
 </div>
 <button
 onClick={() => setIsInsightsOpen(!isInsightsOpen)}
 className="p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
 >
 {isInsightsOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
 </button>
 </header>

 <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-hide">
 {(!isRevealed || !insights) ? (
 <div className="h-full flex flex-col items-center justify-center text-center p-6 bg-[var(--bg-surface-2)]/20 rounded-3xl border border-dashed border-[var(--border)]">
 <div className={clsx(
 "w-12 h-12 rounded-2xl flex items-center justify-center mb-4",
 insightsError && !insights
 ? "bg-[var(--accent)]/10 text-[var(--accent)]"
 : insights
 ? "bg-[var(--semantic-positive)]/8 text-[var(--semantic-positive)]"
 : "bg-[var(--accent)]/10 text-[var(--accent)]"
 )}>
 <Sparkles size={24} />
 </div>
 <h4 className="text-sm font-bold text-[var(--text-primary)] mb-2 tracking-wide">
 {insightsError && !insights
 ? 'Insights Unavailable Right Now'
 : insights
 ? 'Insights Available'
 : 'AI Study Insights'}
 </h4>
 <p className="text-[10px] text-[var(--text-muted)] font-bold leading-relaxed mb-6">
 {insightsError && !insights
 ? 'Could not finish generating insights automatically. Tap below to retry now.'
 : insights
 ? 'Our AI Tutor has analyzed this paper and prepared helpful study notes!'
 : 'Tap below to generate key topics, difficulty analysis, and study tips for this paper.'}
 </p>

 <button
 onClick={async () => {
 if (isRevealing) return;
 setIsRevealing(true);
 setInsightsError(false);
 if (insights) {
 setTimeout(() => {
 setIsRevealed(true);
 setIsRevealing(false);
 }, 600);
 } else {
 const fetched = await generateOrFetchInsights();
 if (fetched) {
 setIsRevealed(true);
 }
 setIsRevealing(false);
 }
 }}
 disabled={isRevealing}
 className="w-full py-3 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[10px] font-medium rounded-xl disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
 >
 {isRevealing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
 {isRevealing
 ? (insights ? 'Decoding Analysis...' : 'Generating Study Insights...')
 : insights
 ? 'Reveal Study Insights'
 : 'Generate Study Insights'}
 </button>
 </div>
 ) : (
 <AnimatePresence>
 {isInsightsOpen && (
 <motion.div
 initial={{ opacity: 0, y: 10 }}
 animate={{ opacity: 1, y: 0 }}
 className="space-y-6"
 >
 {/* Summary */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--accent)]">
 <BookOpen size={12} />
 <span>Executive Summary</span>
 </div>
 <p className="text-xs leading-relaxed text-[var(--text-secondary)] font-medium">
 {insights.summary}
 </p>
 </div>

 {/* Topics */}
 <div className="space-y-3">
 <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--accent)]">
 <Target size={12} />
 <span>Key Focus Areas</span>
 </div>
 <div className="flex flex-wrap gap-2">
 {insights.topics?.map((topic: string) => (
 <span key={topic} className="px-3 py-1.5 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-[10px] font-bold text-[var(--text-primary)] shadow-sm hover:border-[var(--border)] transition-colors">
 {topic}
 </span>
 ))}
 </div>
 </div>

 {/* Difficulty Card */}
 <div className="p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border)] shadow-inner">
 <div className="flex justify-between items-center">
 <span className="text-[10px] font-bold text-[var(--text-muted)]">Difficulty Rating</span>
 <span className={clsx(
 "px-3 py-1 rounded-lg text-[9px] font-medium er",
 insights.difficulty === 'Advanced' ? "bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)]" :
 insights.difficulty === 'Intermediate' ? "bg-[var(--accent)]/20 text-[var(--accent)]" :
 "bg-[var(--semantic-positive)]/12 text-[var(--semantic-positive)]"
 )}>
 {insights.difficulty}
 </span>
 </div>
 </div>

 {/* Hardest Question */}
 <div className="space-y-3">
 <div className="flex items-center gap-2 text-[10px] font-bold text-rose-400">
 <ShieldAlert size={12} />
 <span>Hardest Question & Solution</span>
 </div>
 <div className="p-4 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-2xl text-[11px] font-medium leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap shadow-sm">
 {insights.hardest_question}
 </div>
 </div>

 {/* Exam Tips */}
 <div className="p-4 bg-[var(--accent)]/5 border border-[var(--border)] rounded-2xl space-y-3">
 <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--accent)]">
 <Lightbulb size={12} />
 <span>Tutor's Secret Tips</span>
 </div>
 <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] font-medium whitespace-pre-wrap italic">
 "{insights.exam_tips}"
 </p>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 )}
 </div>

 <div className="p-5 bg-[var(--bg-surface-2)]/50 border-t border-[var(--border)] shrink-0 flex flex-col gap-2">
 <button
 onClick={handleAskAI}
 className="w-full py-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] text-xs font-bold transition-colors duration-150 flex items-center justify-center gap-2"
 >
 <Sparkles size={14} className="text-[var(--accent)]" />
 <span>Explain this paper more</span>
 {!isPremium && <span className="px-1.5 py-0.5 text-[9px] bg-[var(--accent)]/10 text-[var(--accent)] rounded-md font-medium tracking-wider">Basic+</span>}
 </button>
 <button
 onClick={handleGeneratePracticeQuiz}
 disabled={generatingQuiz}
 className="w-full py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-ink)] text-xs font-bold transition-colors duration-150 flex items-center justify-center gap-2"
 >
 {generatingQuiz ? (
 <>
 <Loader2 size={14} className="animate-spin" />
 <span>Cortana is compiling your test...</span>
 </>
 ) : (
 <>
 <Trophy size={14} className="text-[var(--accent)]" />
 <span>Practice with AI Quiz</span>
 </>
 )}
 </button>
 </div>
 </div>

 </aside>

 </div>

 {/* Report Modal */}
 {showReport && paper && (
 <ReportModal
 paperId={id!}
 paperTitle={paper.upsa_subjects?.name || paper.title || 'This Paper'}
 token={token!}
 onClose={() => setShowReport(false)}
 />
 )}

 {/* Alert Modal */}
 <AlertModal
 isOpen={alert.show}
 onClose={() => setAlert({ ...alert, show: false })}
 title={alert.title}
 message={alert.message}
 variant={alert.variant}
 />

 {/* Upgrade Modal */}
 <ConfirmModal
 isOpen={showUpgradeModal}
 onClose={() => setShowUpgradeModal(false)}
 onConfirm={handleConfirmUpgrade}
 title={upgradeModalConfig.title}
 message={upgradeModalConfig.message}
 confirmText={upgradeModalConfig.confirmText}
 cancelText={upgradeModalConfig.cancelText}
 variant="info"
 />
 </div>
 );
};

export default PaperViewerPage;
