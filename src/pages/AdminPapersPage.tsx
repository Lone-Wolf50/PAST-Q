import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
 Plus, Search, Edit2, Trash2, Menu, FileText, CheckCircle2, CloudUpload, X, Filter,
 ExternalLink, FileCheck, RotateCw, Sparkles, Loader2, BookOpen, Target, Lightbulb, ShieldAlert,
 ChevronLeft, ChevronRight, Eye, Layers
} from 'lucide-react';
import { clsx } from 'clsx';
import { ThemeToggle } from '../components/ui/ThemeToggle';

import AdminSidebar from '../components/AdminSidebar';
import { apiFetch, apiFetchMultipart } from '../lib/api';

import { ConfirmModal } from '../components/ui/ConfirmModal';
import { AlertModal } from '../components/ui/AlertModal';
import BulkUploadModal from '../components/BulkUploadModal';
import QuestionScannerModal from '../components/QuestionScannerModal';
import { getBulkUploadDraft } from '../lib/bulkUploadDb';

const AdminPapersPage = () => {
 const location = useLocation();

 const [sidebarOpen, setSidebarOpen] = useState(false);
 const [showModal, setShowModal] = useState(false);
 const [showBulkModal, setShowBulkModal] = useState(false);
 const [papers, setPapers] = useState<any[]>([]);
 const [subjects, setSubjects] = useState<any[]>([]);
 const [loading, setLoading] = useState(true);
 const [isUploading, setIsUploading] = useState(false);
 const [uploadSuccess, setUploadSuccess] = useState(false);
 const [searchTerm, setSearchTerm] = useState('');
 const [aiHealth, setAiHealth] = useState<any>({ status: 'online' });
 const [elapsedTimes, setElapsedTimes] = useState<Record<string, string>>({});
 const elapsedRef = useRef<ReturnType<typeof setInterval> | null>(null);

 // UI States
 const [alert, setAlert] = useState<{ show: boolean, title: string, message: string, variant: 'success' | 'error' | 'info' }>({
 show: false, title: '', message: '', variant: 'info'
 });
 const [confirm, setConfirm] = useState<{ show: boolean, id: string | null }>({
 show: false, id: null
 });
 const [duplicatePrompt, setDuplicatePrompt] = useState<{ show: boolean, paper: any | null, continueUpload: (() => void) | null }>({ show: false, paper: null, continueUpload: null });

 // Modal Form States
 const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');
 const [hasAnswers, setHasAnswers] = useState(false);
 const [answerMode, setAnswerMode] = useState<'file' | 'url'>('file');
 const [pdfFiles, setPdfFiles] = useState<File[]>([]);
 const [externalUrl, setExternalUrl] = useState('');

 // Draft Persistence States
 const [draftTitle, setDraftTitle] = useState('');
 const [draftSubjectId, setDraftSubjectId] = useState('');
 const [draftYear, setDraftYear] = useState('');
 const [draftSemester, setDraftSemester] = useState('First');
 const [draftAnswerUrl, setDraftAnswerUrl] = useState('');
 const [isDraftRestored, setIsDraftRestored] = useState(false);

 // Filters
 const [filterSubject, setFilterSubject] = useState('');
 const [filterYear, setFilterYear] = useState('');

 // Pagination
 const [currentPage, setCurrentPage] = useState(1);
 const papersPerPage = 10;

 useEffect(() => {
 setCurrentPage(1);
 }, [searchTerm, filterSubject, filterYear]);

 // Editing state
 const [editingPaper, setEditingPaper] = useState<any>(null);

 // Restore Draft on Mount
 useEffect(() => {
 const savedDraft = localStorage.getItem('admin_paper_upload_draft');
 if (savedDraft) {
 try {
 const parsed = JSON.parse(savedDraft);
 setDraftTitle(parsed.title || '');
 setDraftSubjectId(parsed.subjectId || '');
 setDraftYear(parsed.year || '');
 setDraftSemester(parsed.semester || 'First');
 setDraftAnswerUrl(parsed.answerUrl || '');
 setUploadMode(parsed.uploadMode || 'file');
 setHasAnswers(!!parsed.hasAnswers);
 setAnswerMode(parsed.answerMode || 'file');
 setExternalUrl(parsed.externalUrl || '');
 setIsDraftRestored(true);
 setShowModal(true);
 setAlert({
 show: true,
 title: 'Draft Restored',
 message: 'Your unsaved paper upload form draft was restored. Note: You will need to re-select any local PDF file(s).',
 variant: 'success'
 });
 } catch (e) {
 console.error('Failed to parse paper upload draft', e);
 }
 }
 }, []);

 // Restore Bulk Draft on Mount
 useEffect(() => {
 const checkBulkDraft = async () => {
 try {
 const draftRows = await getBulkUploadDraft();
 if (draftRows && draftRows.length > 0) {
 setShowBulkModal(true);
 setAlert({
 show: true,
 title: 'Bulk Draft Restored',
 message: `Your unsaved bulk upload session with ${draftRows.length} paper(s) was restored.`,
 variant: 'success'
 });
 }
 } catch (e) {
 console.error('Failed to restore bulk upload draft', e);
 }
 };
 checkBulkDraft();
 }, []);

 // Save Draft to localStorage
 useEffect(() => {
 if (showModal && !editingPaper) {
 const draft = {
 title: draftTitle,
 subjectId: draftSubjectId,
 year: draftYear,
 semester: draftSemester,
 answerUrl: draftAnswerUrl,
 uploadMode,
 hasAnswers,
 answerMode,
 externalUrl
 };
 localStorage.setItem('admin_paper_upload_draft', JSON.stringify(draft));
 }
 }, [showModal, editingPaper, draftTitle, draftSubjectId, draftYear, draftSemester, draftAnswerUrl, uploadMode, hasAnswers, answerMode, externalUrl]);

 // Insight preview modal
 const [insightModal, setInsightModal] = useState<{ show: boolean; paper: any | null; insights: any | null; loading: boolean }>({
 show: false, paper: null, insights: null, loading: false
 });

 // Question scanner modal
 const [scannerModal, setScannerModal] = useState<{ show: boolean; paper: any | null }>({
 show: false,
 paper: null
 });

 const handleOpenScanner = (paper: any) => {
 setScannerModal({ show: true, paper });
 };

 const handleViewInsights = async (paper: any) => {
 setInsightModal({ show: true, paper, insights: null, loading: true });
 try {
 const token = localStorage.getItem('admin_token');
 const res = await apiFetch(`/hq-management/papers/${paper.id}/insights`, { token: token! });
 setInsightModal(prev => ({ ...prev, insights: res.insights, loading: false }));
 } catch {
 setInsightModal(prev => ({ ...prev, loading: false }));
 }
 };

 const fetchPapers = useCallback(async () => {
 try {
 const token = localStorage.getItem('admin_token');
 if (!token) return;
 const res = await apiFetch('/hq-management/papers', { token });
 setPapers(res.papers || []);
 if (res.ai_health) setAiHealth(res.ai_health);
 } catch (err) {

 } finally {
 setLoading(false);
 }
 }, []);

 const fetchSubjects = async () => {
 try {
 const token = localStorage.getItem('admin_token');
 if (!token) return;
 const res = await apiFetch('/hq-management/subjects', { token });
 const sortedSubjects = (res.subjects || []).sort((a: any, b: any) => (a.name || '').trim().localeCompare((b.name || '').trim()));
 setSubjects(sortedSubjects);
 } catch (err) {

 }
 };

 useEffect(() => {
 fetchPapers();
 fetchSubjects();
 }, []);

 // Polling: runs while any paper is actively crawling
 useEffect(() => {
 const hasActiveCrawl = papers.some(p => {
 const isR2 = p.file_url?.includes('.r2.dev') || p.file_url?.includes('.cloudflarestorage.com');
 return isR2 && !p.has_insights && p.ai_processing_started_at;
 });

 // Still poll if there are pending R2 papers without insights (server may be processing)
 const hasPending = papers.some(p => {
 const isR2 = p.file_url?.includes('.r2.dev') || p.file_url?.includes('.cloudflarestorage.com');
 return isR2 && !p.has_insights;
 });

 if ((!hasActiveCrawl && !hasPending) || aiHealth.status === 'limited') return;

 const interval = setInterval(() => {
 fetchPapers();
 }, hasActiveCrawl ? 8000 : 15000);

 return () => clearInterval(interval);
 }, [papers, aiHealth.status, fetchPapers]);

 // Handle deep linking from Subjects Page
 useEffect(() => {
 if (location.state?.openUploadForSubjectCode && subjects.length > 0) {
 const targetSubject = subjects.find(s => s.code === location.state.openUploadForSubjectCode);
 if (targetSubject) {
 resetModal();
 setDraftSubjectId(targetSubject.id);
 setShowModal(true);
 if (location.state.filterToSubject === location.state.openUploadForSubjectCode) {
 setFilterSubject(targetSubject.code);
 }
 // Clear the state so it doesn't reopen on subsequent renders
 window.history.replaceState({}, document.title);
 }
 }
 }, [location.state, subjects]);

 // Elapsed-time ticker: updates every second for actively-processing papers
 useEffect(() => {
 if (elapsedRef.current) clearInterval(elapsedRef.current);

 const processingPapers = papers.filter(p => p.ai_processing_started_at);
 if (processingPapers.length === 0) {
 setElapsedTimes({});
 return;
 }

 const tick = () => {
 const now = Date.now();
 const updated: Record<string, string> = {};
 processingPapers.forEach(p => {
 const startedAt = new Date(p.ai_processing_started_at).getTime();
 const secs = Math.floor((now - startedAt) / 1000);
 const m = Math.floor(secs / 60);
 const s = secs % 60;
 updated[p.id] = m > 0 ? `${m}m ${s}s` : `${s}s`;
 });
 setElapsedTimes(updated);
 };

 tick(); // immediate
 elapsedRef.current = setInterval(tick, 1000);
 return () => {
 if (elapsedRef.current) clearInterval(elapsedRef.current);
 };
 }, [papers]);

 const resetModal = () => {
 setEditingPaper(null);
 setShowModal(false);
 setUploadSuccess(false);
 setUploadMode('file');
 setPdfFiles([]);
 setExternalUrl('');
 setHasAnswers(false);
 setAnswerMode('file');
 setDraftTitle('');
 setDraftSubjectId('');
 setDraftYear('');
 setDraftSemester('First');
 setDraftAnswerUrl('');
 setIsDraftRestored(false);
 localStorage.removeItem('admin_paper_upload_draft');
 };

 const handleOpenEdit = (paper: any) => {
 setEditingPaper(paper);
 setUploadMode('url'); // When editing, we default to URL if they don't upload a new file
 setExternalUrl(paper.file_url);
 setHasAnswers(paper.has_answers);
 setAnswerMode(paper.answer_url ? 'url' : 'file');
 setDraftTitle(paper.title || '');
 setDraftSubjectId(paper.subject_id || '');
 setDraftYear(paper.year || '');
 setDraftSemester(paper.semester || 'First');
 setDraftAnswerUrl(paper.answer_url || '');
 setShowModal(true);
 };

 const processUpload = async (fd: FormData) => {
 const token = localStorage.getItem('admin_token');
 if (!token) return;

 // Vercel Serverless Function Payload Limit Check (4.5 MB)
 const MAX_FILE_SIZE = 4.5 * 1024 * 1024;
 let isOversized = false;
 let oversizeMessage = "";

 if (uploadMode === 'file' && pdfFiles.length > 0) {
 if (pdfFiles.some(f => f.size > MAX_FILE_SIZE)) {
 isOversized = true;
 oversizeMessage = "One or more selected PDF files exceeds the 4.5 MB limit for this platform. Please compress the PDF(s) or provide an external URL.";
 }
 }

 if (!isOversized && hasAnswers && answerMode === 'file') {
 const answerFile = fd.get('answer_file') as File;
 if (answerFile && answerFile.size > MAX_FILE_SIZE) {
 isOversized = true;
 oversizeMessage = "The selected Answer PDF file exceeds the 4.5 MB limit for this platform. Please compress the PDF or provide an external URL.";
 }
 }

 if (isOversized) {
 setAlert({
 show: true,
 title: 'File Too Large',
 message: oversizeMessage,
 variant: 'error'
 });
 return;
 }

 setIsUploading(true);
 try {
 if (editingPaper) {
 const payload = new FormData();
 payload.append('title', (fd.get('title') as string).toUpperCase());
 payload.append('subject_id', fd.get('subject_id') as string);
 payload.append('year', fd.get('year') as string);
 payload.append('semester', fd.get('semester') as string);
 payload.append('has_answers', String(hasAnswers));

 if (uploadMode === 'file' && pdfFiles.length > 0) {
 payload.append('file', pdfFiles[0], pdfFiles[0].name);
 } else if (uploadMode === 'url') {
 payload.append('file_url', externalUrl.trim());
 }

 if (hasAnswers) {
 const answerFile = fd.get('answer_file') as File;
 const answerUrl = fd.get('answer_url') as string;
 if (answerMode === 'file' && answerFile && answerFile.size > 0) {
 payload.append('answer_file', answerFile, answerFile.name);
 } else if (answerMode === 'url' && answerUrl?.trim()) {
 payload.append('answer_url', answerUrl.trim());
 }
 }
 await apiFetchMultipart(`/hq-management/papers/${editingPaper.id}`, payload, { method: 'PATCH', token });
 } else {
 if (uploadMode === 'file' && pdfFiles.length > 0) {
 for (const file of pdfFiles) {
 const payload = new FormData();
 payload.append('title', (fd.get('title') as string).toUpperCase());
 payload.append('subject_id', fd.get('subject_id') as string);
 payload.append('year', fd.get('year') as string);
 payload.append('semester', fd.get('semester') as string);
 payload.append('has_answers', String(hasAnswers));
 payload.append('file', file, file.name);

 if (hasAnswers) {
 const answerFile = fd.get('answer_file') as File;
 const answerUrl = fd.get('answer_url') as string;
 if (answerMode === 'file' && answerFile && answerFile.size > 0) {
 payload.append('answer_file', answerFile, answerFile.name);
 } else if (answerMode === 'url' && answerUrl?.trim()) {
 payload.append('answer_url', answerUrl.trim());
 }
 }
 await apiFetchMultipart('/hq-management/papers', payload, { token });
 }
 } else if (uploadMode === 'url') {
 const payload = new FormData();
 payload.append('title', (fd.get('title') as string).toUpperCase());
 payload.append('subject_id', fd.get('subject_id') as string);
 payload.append('year', fd.get('year') as string);
 payload.append('semester', fd.get('semester') as string);
 payload.append('has_answers', String(hasAnswers));
 payload.append('file_url', externalUrl.trim());

 if (hasAnswers) {
 const answerFile = fd.get('answer_file') as File;
 const answerUrl = fd.get('answer_url') as string;
 if (answerMode === 'file' && answerFile && answerFile.size > 0) {
 payload.append('answer_file', answerFile, answerFile.name);
 } else if (answerMode === 'url' && answerUrl?.trim()) {
 payload.append('answer_url', answerUrl.trim());
 }
 }
 await apiFetchMultipart('/hq-management/papers', payload, { token });
 }
 }

 setUploadSuccess(true);
 setTimeout(() => {
 resetModal();
 fetchPapers();
 }, 1200);
 } catch (err: any) {

 setAlert({
 show: true,
 title: 'Upload Failed',
 message: err.message || 'Failed to save paper. Please check your connection and try again.',
 variant: 'error'
 });
 } finally {
 setIsUploading(false);
 }
 };

 const handleSavePaper = async (e: React.FormEvent<HTMLFormElement>) => {
 e.preventDefault();
 const token = localStorage.getItem('admin_token');
 if (!token) return;

 const fd = new FormData(e.currentTarget);


 // Duplicate Detection
 const duplicatePaper = papers.find(p => {
 if (p.id === editingPaper?.id) return false;

 const title = (fd.get('title') as string).toLowerCase().trim();
 const subjectId = fd.get('subject_id') as string;
 const year = fd.get('year') as string;
 const semester = fd.get('semester') as string;

 return p.title.toLowerCase().trim() === title && p.subject_id === subjectId && String(p.year) === String(year) && p.semester === semester;
 });

 if (duplicatePaper) {
 setDuplicatePrompt({ show: true, paper: duplicatePaper, continueUpload: () => processUpload(fd) });
 return;
 }

 await processUpload(fd);
 };

 const handleDeleteClick = (id: string) => {
 setConfirm({ show: true, id });
 };

 const handleConfirmDelete = async () => {
 const id = confirm.id;
 if (!id) return;

 try {
 await apiFetch(`/hq-management/papers/${id}`, { method: 'DELETE', token: localStorage.getItem('admin_token')! });
 setConfirm({ show: false, id: null });
 fetchPapers();
 } catch (err: any) {

 setAlert({
 show: true,
 title: 'Delete Failed',
 message: err.message || 'Could not delete the paper.',
 variant: 'error'
 });
 }
 };

 const filteredPapers = [...papers]
 .sort((a, b) => {
 const subjectA = (a.upsa_subjects?.name || '').toLowerCase();
 const subjectB = (b.upsa_subjects?.name || '').toLowerCase();
 if (subjectA < subjectB) return -1;
 if (subjectA > subjectB) return 1;

 const titleA = (a.title || '').toLowerCase();
 const titleB = (b.title || '').toLowerCase();
 if (titleA < titleB) return -1;
 if (titleA > titleB) return 1;
 return 0;
 })
 .filter((p) => {
 const matchSearch = !searchTerm || p.title.toLowerCase().includes(searchTerm.toLowerCase());
 const matchSubject = !filterSubject || p.upsa_subjects?.code === filterSubject;
 const matchYear = !filterYear || p.year === filterYear;
 return matchSearch && matchSubject && matchYear;
 });

 const totalPages = Math.ceil(filteredPapers.length / papersPerPage);
 const paginatedPapers = filteredPapers.slice(
 (currentPage - 1) * papersPerPage,
 currentPage * papersPerPage
 );

 return (
 <div className="min-h-screen bg-transparent flex font-sans">
 <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

 <div className="flex-1 flex flex-col lg:ml-64">
 <header className="sticky top-0 z-20 bg-transparent/80 border-b border-[var(--border)] px-4 md:px-8 py-4 flex items-center justify-between">
 <div className="flex items-center gap-4">
 <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-xl bg-[var(--bg-surface)] text-[var(--text-muted)]">
 <Menu className="w-5 h-5" />
 </button>
 <h1 className="text-lg font-bold text-[var(--text-primary)]">Manage Papers</h1>
 </div>
 <div className="flex items-center gap-2">
 {aiHealth.status === 'limited' && (
 <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--accent)]/10 border border-amber-500/20 text-[var(--accent)] text-[10px] font-bold mr-2">
 <Sparkles className="w-3 h-3" />
 AI RECHARGING
 </div>
 )}
 <div className="mr-1"><ThemeToggle /></div>
 <button
 onClick={() => { fetchPapers(); fetchSubjects(); }}
 className="p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] transition-colors group"
 title="Refresh Data"
 >
 <RotateCw className="w-5 h-5 group-active:rotate-180 transition-transform duration-500" />
 </button>
 </div>
 </header>

 <main className="flex-1 p-4 md:p-8">
 <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
 <div>
 <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-2">Past Papers</h1>
 <p className="text-[var(--text-muted)]">Manage the database of available past examination papers.</p>
 </div>

 <div className="flex items-center gap-3">
 <button
 onClick={() => setShowBulkModal(true)}
 className="flex items-center justify-center gap-2 px-5 py-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] text-[var(--text-primary)] rounded-xl transition-colors duration-150 font-semibold hover:scale-[1.02]"
 >
 <Layers className="w-5 h-5 text-[var(--accent)]" />
 Bulk Upload
 </button>
 <button
 onClick={() => {
 if (subjects.length === 0) {
 setAlert({
 show: true,
 title: 'No Subjects Found',
 message: 'You haven\'t created any subjects yet. Please go to the Subjects page to create one first.',
 variant: 'info'
 });
 } else {
 resetModal();
 setShowModal(true);
 }
 }}
 className="flex items-center justify-center gap-2 px-6 py-3 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] rounded-xl transition-colors duration-150 font-semibold hover:scale-[1.02]"
 >
 <Plus className="w-5 h-5" />
 Upload New Paper
 </button>
 </div>
 </div>

 {/* Search & Filters */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 md:p-6 mb-8 border-[var(--border)] flex flex-col md:flex-row gap-4">
 <div className="flex-1 relative">
 <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
 <input
 type="text"
 placeholder="Search paper titles..."
 value={searchTerm}
 onChange={(e) => setSearchTerm(e.target.value)}
 className="w-full bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl py-2.5 pl-9 pr-4 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-hover)]"
 />
 </div>
 <div className="flex items-center gap-3">
 <Filter className="w-4 h-4 text-[var(--text-muted)]" />
 <select
 value={filterSubject}
 onChange={(e) => setFilterSubject(e.target.value)}
 className="theme-select text-sm py-2 px-3"
 >
 <option value="">All Subjects</option>
 {subjects.map(s => <option key={s.id} value={s.code}>{s.name}</option>)}
 </select>
 <select
 value={filterYear}
 onChange={(e) => setFilterYear(e.target.value)}
 className="theme-select text-sm py-2 px-3"
 >
 <option value="">All Years</option>
 {[2024, 2023, 2022, 2021, 2020].map(y => <option key={y} value={y}>{y}</option>)}
 </select>
 </div>
 </div>

 {/* Mobile Cards View (Visible on mobile only) */}
 <div className="grid grid-cols-1 gap-4 lg:hidden">
 {loading ? (
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-12 text-center text-[var(--text-muted)]">Loading papers...</div>
 ) : paginatedPapers.length === 0 ? (
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-12 text-center text-[var(--text-muted)]">No papers found.</div>
 ) : (
 paginatedPapers.map((paper) => {
 const isR2 = paper.file_url?.includes('.r2.dev') || paper.file_url?.includes('.cloudflarestorage.com');
 return (
 <div key={paper.id} className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-5 border-[var(--border)] flex flex-col gap-5 relative overflow-hidden group">
 <div className="flex items-start justify-between relative z-10">
 <div className="flex items-center gap-3">
 <div className="p-2.5 rounded-xl bg-[var(--accent)]/10 border border-[var(--border)]">
 <FileText className="w-5 h-5 text-[var(--accent)]" />
 </div>
 <div className="flex flex-col">
 <span className="text-sm font-bold text-[var(--text-primary)] line-clamp-1">{paper.title}</span>
 <span className="text-[10px] text-[var(--text-muted)] font-bold">{paper.upsa_subjects?.name || 'Unknown Subject'}</span>
 </div>
 </div>
 <div className="flex flex-col items-end bg-[var(--bg-surface)]/50 px-2 py-1 rounded-lg border border-[var(--border)]">
 <span className="text-xs font-medium text-[var(--text-primary)]">{paper.year}</span>
 <span className="text-[9px] text-[var(--text-muted)] font-bold">{paper.semester}</span>
 </div>
 </div>

 <div className="flex items-center justify-between py-4 border-y border-[var(--border)]/50 relative z-10">
 <div className="flex flex-col gap-2">
 <span className="text-[9px] font-bold text-[var(--text-muted)]">Metadata & AI</span>
 <div className="flex items-center gap-2">
 {isR2 ? (
 <span className="px-2 py-0.5 rounded bg-[var(--semantic-positive)]/8 text-[var(--semantic-positive)] text-[9px] font-bold border border-[var(--border)]">R2 STORAGE</span>
 ) : (
 <span className="px-2 py-0.5 rounded bg-[var(--accent)]/10 text-[var(--accent)] text-[9px] font-bold border border-blue-500/20">EXTERNAL</span>
 )}

 {paper.has_insights ? (
 <button
 onClick={() => handleViewInsights(paper)}
 className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-[9px] font-medium border border-[var(--border)]"
 >
 <Sparkles className="w-2.5 h-2.5" /> READY
 </button>
 ) : isR2 && paper.ai_processing_started_at && (
 <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-[9px] font-medium border border-blue-500/20">
 <Loader2 className="w-2.5 h-2.5 animate-spin" /> ANALYZING
 </span>
 )}

 {paper.questions_verified ? (
 <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--semantic-positive)]/8 text-[var(--semantic-positive)] text-[9px] font-bold border border-[var(--border)]">
 <CheckCircle2 className="w-2.5 h-2.5" /> VERIFIED
 </span>
 ) : (
 <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-muted)] text-[9px] font-bold border border-[var(--border)]">
 NOT SCANNED
 </span>
 )}

 {paper.has_answers && (
 <div className="p-1 rounded-md bg-[var(--semantic-positive)]/8 border border-[var(--border)]">
 <FileCheck className="w-3 h-3 text-[var(--semantic-positive)]" />
 </div>
 )}
 </div>
 </div>

 <div className="flex items-center gap-2">
 <button
 onClick={() => handleOpenScanner(paper)}
 title="Scan & Verify Questions"
 className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
 >
 <Layers className="w-4 h-4" />
 </button>
 <a
 href={paper.file_url}
 target="_blank"
 rel="noreferrer"
 title="View Paper"
 className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
 >
 <Eye className="w-4 h-4" />
 </a>
 <button
 onClick={() => handleOpenEdit(paper)}
 className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
 >
 <Edit2 className="w-4 h-4" />
 </button>
 <button
 onClick={() => handleDeleteClick(paper.id)}
 className="p-2.5 rounded-xl bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-[var(--semantic-negative)] transition-colors"
 >
 <Trash2 className="w-4 h-4" />
 </button>
 </div>
 </div>
 </div>
 );
 })
 )}
 </div>

 {/* Desktop Table (Hidden on mobile) */}
 <div className="hidden lg:block rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] border-[var(--border)] overflow-hidden">
 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse min-w-[800px]">
 <thead>
 <tr className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)] bg-[var(--bg-surface)]/30">
 <th className="px-6 py-4 font-bold">Paper Title</th>
 <th className="px-6 py-4 font-bold">Subject</th>
 <th className="px-6 py-4 font-bold text-center">Year / Sem</th>
 <th className="px-6 py-4 font-bold text-center">Source</th>
 <th className="px-6 py-4 font-bold text-center">AI Insights</th>
 <th className="px-6 py-4 font-bold text-center">Scan Status</th>
 <th className="px-6 py-4 font-bold text-center">Answers</th>
 <th className="px-6 py-4 font-bold text-right">Actions</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-theme-border">
 {loading ? (
 <tr><td colSpan={7} className="py-20 text-center text-[var(--text-muted)]">Loading papers...</td></tr>
 ) : paginatedPapers.length === 0 ? (
 <tr><td colSpan={7} className="py-20 text-center text-[var(--text-muted)]">No papers found matching filters.</td></tr>
 ) : (
 paginatedPapers.map((paper) => {
 const isR2 = paper.file_url?.includes('.r2.dev') || paper.file_url?.includes('.cloudflarestorage.com');
 return (
 <tr key={paper.id} className="hover:bg-[var(--bg-surface)]/50 transition-colors">
 <td className="px-6 py-4">
 <div className="flex items-center gap-3">
 <div className="p-2 rounded-lg bg-[var(--accent)]/10">
 <FileText className="w-4 h-4 text-[var(--accent)]" />
 </div>
 <span className="text-sm font-semibold text-[var(--text-primary)]">{paper.title}</span>
 </div>
 </td>
 <td className="px-6 py-4 text-sm text-[var(--text-secondary)]">
 {paper.upsa_subjects?.name || 'Unknown'}
 </td>
 <td className="px-6 py-4 text-center">
 <div className="flex flex-col items-center">
 <span className="text-xs font-bold text-[var(--text-primary)]">{paper.year}</span>
 <span className="text-[10px] text-[var(--text-muted)]">{paper.semester}</span>
 </div>
 </td>
 <td className="px-6 py-4 text-center">
 {isR2 ? (
 <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--semantic-positive)]/8 border border-[var(--border)] text-[var(--semantic-positive)] text-[10px] font-bold">
 R2 STORAGE
 </span>
 ) : (
 <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--accent)]/10 border border-blue-500/20 text-[var(--accent)] text-[10px] font-bold">
 EXTERNAL
 </span>
 )}
 </td>
 <td className="px-6 py-4 text-center">
 {paper.has_insights ? (
 <div className="flex flex-col items-center gap-1">
 <button
 onClick={() => handleViewInsights(paper)}
 className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--accent)]/10 border border-[var(--border)] text-[var(--accent)] text-[9px] font-medium tracking-tighter hover:bg-[var(--accent)]/20 transition-colors"
 title="View AI Insights"
 >
 <Sparkles className="w-2.5 h-2.5" />
 READY · VIEW
 </button>
 </div>
 ) : isR2 ? (
 <div className="flex flex-col items-center gap-1">
 {aiHealth.status === 'limited' ? (
 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold border bg-[var(--accent)]/10 border-amber-500/20 text-[var(--accent)]/70">
 <Sparkles className="w-2.5 h-2.5" />
 PAUSED
 </div>
 ) : paper.ai_processing_started_at ? (
 <div className="flex flex-col items-center gap-0.5">
 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--accent)]/10 border border-blue-500/20 text-[var(--accent)] text-[9px] font-medium tracking-tighter">
 <Loader2 className="w-2.5 h-2.5 animate-spin" />
 ANALYZING
 </div>
 <span className="text-[8px] font-bold text-[var(--text-muted)]">{elapsedTimes[paper.id] || '...'}</span>
 </div>
 ) : (
 <div className="flex flex-col items-center gap-1.5">
 <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-muted)] text-[9px] font-medium tracking-tighter">
 WAITING ON STUDENTS
 </div>
 </div>
 )}
 </div>
 ) : (
 <span className="text-xs text-[var(--text-muted)]">N/A</span>
 )}
 </td>
 <td className="px-6 py-4 text-center">
 {paper.questions_verified ? (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--semantic-positive)]/8 border border-[var(--border)] text-[var(--semantic-positive)] text-[10px] font-bold">
 <CheckCircle2 className="w-3 h-3" /> VERIFIED
 </span>
 ) : (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-muted)] text-[10px] font-bold">
 NOT SCANNED
 </span>
 )}
 </td>
 <td className="px-6 py-4 text-center">
 {paper.has_answers ? (
 <div className="flex justify-center">
 <FileCheck className="w-5 h-5 text-[var(--semantic-positive)]" />
 </div>
 ) : (
 <span className="text-xs text-[var(--text-muted)]">-</span>
 )}
 </td>
 <td className="px-6 py-4 text-right">
 <div className="flex items-center justify-end gap-2">
 <button
 onClick={() => handleOpenScanner(paper)}
 title="Scan & Verify Questions"
 className="p-2 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
 >
 <Layers className="w-4 h-4" />
 </button>
 <a
 href={paper.file_url}
 target="_blank"
 rel="noreferrer"
 title="View Paper"
 className="p-2 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
 >
 <Eye className="w-4 h-4" />
 </a>
 <button
 onClick={() => handleOpenEdit(paper)}
 className="p-2 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
 >
 <Edit2 className="w-4 h-4" />
 </button>
 <button
 onClick={() => handleDeleteClick(paper.id)}
 className="p-2 rounded-lg bg-[var(--semantic-negative)]/8 hover:bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)] transition-colors"
 >
 <Trash2 className="w-4 h-4" />
 </button>
 </div>
 </td>
 </tr>
 );
 })
 )}
 </tbody>
 </table>
 </div>
 </div>

 {/* Pagination Controls */}
 {totalPages > 1 && (
 <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 border-[var(--border)]">
 <span className="text-sm text-[var(--text-muted)]">
 Showing <span className="font-bold text-[var(--text-primary)]">{((currentPage - 1) * papersPerPage) + 1}</span> to <span className="font-bold text-[var(--text-primary)]">{Math.min(currentPage * papersPerPage, filteredPapers.length)}</span> of <span className="font-bold text-[var(--text-primary)]">{filteredPapers.length}</span> papers
 </span>
 <div className="flex items-center gap-3">
 <button
 onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
 disabled={currentPage === 1}
 className="flex items-center gap-1 px-4 py-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] disabled:opacity-50 disabled:hover:bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] transition-colors duration-150"
 >
 <ChevronLeft className="w-4 h-4" /> Prev
 </button>
 <span className="text-sm font-bold text-[var(--text-primary)]">
 {currentPage} / {totalPages}
 </span>
 <button
 onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
 disabled={currentPage === totalPages}
 className="flex items-center gap-1 px-4 py-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] border border-[var(--border)] disabled:opacity-50 disabled:hover:bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-primary)] transition-colors duration-150"
 >
 Next <ChevronRight className="w-4 h-4" />
 </button>
 </div>
 </div>
 )}
 </main>
 </div>

 {/* ── Add / Edit Paper Modal ── */}
 {showModal && (
 <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-3xl border-[var(--border)] relative flex flex-col max-h-[90vh] overflow-hidden">
 <button onClick={resetModal} className="absolute top-4 right-4 p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors z-10">
 <X className="w-6 h-6" />
 </button>


 <div className="p-6 overflow-y-auto scrollbar-hide">
 {uploadSuccess ? (
 <div className="flex flex-col items-center justify-center py-20 gap-4">
 <div className="w-20 h-20 rounded-full bg-[var(--semantic-positive)]/12 flex items-center justify-center">
 <CheckCircle2 className="w-10 h-10 text-[var(--semantic-positive)]" />
 </div>
 <h2 className="text-2xl font-bold text-[var(--text-primary)]">Paper Saved!</h2>
 <p className="text-[var(--text-muted)] text-center max-w-sm">The database has been updated and files are synced.</p>
 </div>
 ) : (
 <>
 <div className="flex items-center gap-4 mb-8">
 <div className="p-3 rounded-2xl bg-[var(--accent)]/10">
 <CloudUpload className="w-6 h-6 text-[var(--accent)]" />
 </div>
 <div>
 <h2 className="text-2xl font-bold text-[var(--text-primary)]">{editingPaper ? 'Edit Paper' : 'Upload Paper'}</h2>
 <p className="text-xs text-[var(--text-muted)]">Configure paper metadata and file hosting.</p>
 </div>
 </div>

 <form className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-6" onSubmit={handleSavePaper}>
 {/* Column 1: Metadata */}
 <div className="flex flex-col gap-5">
 <div className="flex flex-col gap-2">
 <label className="text-[10px] font-bold tracking-[0.2em] text-[var(--text-muted)] ml-1">Title</label>
 <input
 name="title"
 required
 value={draftTitle}
 onChange={(e) => setDraftTitle(e.target.value)}
 onBlur={(e) => setDraftTitle(e.target.value.toUpperCase())}
 className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-[var(--text-primary)] focus:border-[var(--border-hover)] outline-none transition-colors"
 placeholder="e.g. 2023 PRINCIPLES OF MANAGEMENT"
 />
 </div>

 <div className="flex flex-col gap-2">
 <label className="text-[10px] font-bold tracking-[0.2em] text-[var(--text-muted)] ml-1">Subject</label>
 <select
 name="subject_id"
 required
 value={draftSubjectId}
 onChange={(e) => setDraftSubjectId(e.target.value)}
 className="theme-select"
 >
 <option value="">Select Subject</option>
 {subjects.map(s => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
 </select>
 </div>

 <div className="grid grid-cols-2 gap-4">
 <div className="flex flex-col gap-2">
 <label className="text-[10px] font-bold tracking-[0.2em] text-[var(--text-muted)] ml-1">Year</label>
 <input
 name="year"
 required
 maxLength={4}
 value={draftYear}
 onChange={(e) => setDraftYear(e.target.value)}
 className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-[var(--text-primary)] focus:border-[var(--border-hover)] outline-none"
 placeholder="2024"
 />
 </div>
 <div className="flex flex-col gap-2">
 <label className="text-[10px] font-bold tracking-[0.2em] text-[var(--text-muted)] ml-1">Semester</label>
 <select
 name="semester"
 required
 value={draftSemester}
 onChange={(e) => setDraftSemester(e.target.value)}
 className="theme-select"
 >
 <option value="First">First Semester</option>
 <option value="Second">Second Semester</option>
 </select>
 </div>
 </div>
 </div>

 {/* Column 2: File Sources */}
 <div className="flex flex-col gap-5">
 <div className="flex flex-col gap-3">
 <div className="flex items-center justify-between">
 <label className="text-sm font-bold text-[var(--text-primary)]">PDF Source</label>
 <div className="flex bg-[var(--bg-surface)] p-1 rounded-lg border border-[var(--border)] scale-90 origin-right">
 <button
 type="button"
 onClick={() => setUploadMode('file')}
 className={clsx("px-3 py-1 rounded text-[10px] font-bold transition-colors duration-150", uploadMode === 'file' ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "text-[var(--text-muted)]")}
 >
 FILE
 </button>
 <button
 type="button"
 onClick={() => setUploadMode('url')}
 className={clsx("px-3 py-1 rounded text-[10px] font-bold transition-colors duration-150", uploadMode === 'url' ? "bg-[var(--accent)] text-[var(--accent-ink)]" : "text-[var(--text-muted)]")}
 >
 URL
 </button>
 </div>
 </div>

 {uploadMode === 'file' ? (
 <div className="relative group">
 <input
 type="file"
 accept=".pdf"
 multiple={!editingPaper}
 onChange={(e) => setPdfFiles(Array.from(e.target.files || []))}
 className="hidden"
 id="pdf-upload"
 />
 <label
 htmlFor="pdf-upload"
 className="flex flex-col items-center justify-center py-8 border-2 border-dashed border-[var(--border)] rounded-2xl group-hover:border-indigo-500/40 transition-colors cursor-pointer"
 >
 <CloudUpload className="w-8 h-8 text-[var(--text-muted)] group-hover:text-[var(--accent)] mb-2 transition-colors" />
 <span className="text-xs font-semibold text-[var(--text-secondary)] text-center px-4">
 {pdfFiles.length > 0 ? `${pdfFiles.length} file(s) selected` : 'Choose PDF file(s)'}
 </span>
 </label>
 {pdfFiles.length > 0 && (
 <button
 type="button"
 onClick={(e) => {
 e.stopPropagation();
 setPdfFiles([]);
 const fileInput = document.getElementById('pdf-upload') as HTMLInputElement;
 if (fileInput) fileInput.value = '';
 }}
 className="absolute top-2 right-2 p-1.5 bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)] hover:bg-[var(--semantic-negative)] hover:text-[var(--accent-ink)] rounded-lg transition-colors z-10"
 title="Clear files"
 >
 <X className="w-4 h-4" />
 </button>
 )}
 {isDraftRestored && pdfFiles.length === 0 && (
 <p className="text-[10px] text-[var(--accent)] font-bold mt-1 text-center">
 ⚠️ Draft restored! Please re-select the local PDF file(s) to upload.
 </p>
 )}
 </div>
 ) : (
 <div className="relative">
 <ExternalLink className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
 <input
 type="url"
 value={externalUrl}
 onChange={(e) => setExternalUrl(e.target.value)}
 placeholder="https://example.com/paper.pdf"
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 pl-10 pr-4 text-[var(--text-primary)] outline-none focus:border-[var(--border-hover)]"
 />
 </div>
 )}
 </div>

 {/* Answer Key Toggle */}
 <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-surface)]/30 border border-[var(--border)]">
 <div className="flex items-center gap-3">
 <div className={clsx("p-2 rounded-lg", hasAnswers ? "bg-[var(--semantic-positive)]/8" : "bg-[var(--bg-surface)]")}>
 <FileCheck className={clsx("w-4 h-4", hasAnswers ? "text-[var(--semantic-positive)]" : "text-[var(--text-muted)]")} />
 </div>
 <div>
 <h4 className="text-xs font-bold text-[var(--text-primary)]">Answer Key</h4>
 <p className="text-[10px] text-[var(--text-muted)]">Include solved solution</p>
 </div>
 </div>
 <label className="relative inline-flex items-center cursor-pointer">
 <input type="checkbox" checked={hasAnswers} onChange={(e) => setHasAnswers(e.target.checked)} className="sr-only peer" />
 <div className="w-9 h-5 bg-[var(--bg-surface)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-colors duration-150 peer-checked:bg-[var(--semantic-positive)]"></div>
 </label>
 </div>

 {/* Answer File Upload (Conditional) */}
 {hasAnswers && (
 <div className="border border-[var(--border)] rounded-xl p-4 bg-[var(--semantic-positive)]/8 flex flex-col gap-3">
 <div className="flex items-center justify-between">
 <label className="text-xs font-bold text-[var(--semantic-positive)]">Answer Source</label>
 <div className="flex bg-[var(--bg-surface)] p-0.5 rounded-md border border-[var(--border)] scale-75 origin-right">
 <button
 type="button"
 onClick={() => setAnswerMode('file')}
 className={clsx("px-2 py-0.5 rounded text-[9px] font-bold transition-colors duration-150", answerMode === 'file' ? "bg-[var(--semantic-positive)] text-[var(--accent-ink)]" : "text-[var(--text-muted)]")}
 >
 FILE
 </button>
 <button
 type="button"
 onClick={() => setAnswerMode('url')}
 className={clsx("px-2 py-0.5 rounded text-[9px] font-bold transition-colors duration-150", answerMode === 'url' ? "bg-[var(--semantic-positive)] text-[var(--accent-ink)]" : "text-[var(--text-muted)]")}
 >
 URL
 </button>
 </div>
 </div>

 {answerMode === 'file' ? (
 <div className="relative group">
 <input type="file" name="answer_file" accept=".pdf" className="hidden" id="answer-pdf-upload" />
 <label htmlFor="answer-pdf-upload" className="flex items-center gap-3 px-4 py-3 border border-dashed border-[var(--border)] rounded-xl hover:border-emerald-500/60 transition-colors cursor-pointer bg-[var(--bg-surface)]">
 <CloudUpload className="w-5 h-5 text-[var(--semantic-positive)]" />
 <span className="text-xs font-semibold text-[var(--text-secondary)]">Select Answer PDF</span>
 </label>
 </div>
 ) : (
 <div className="relative">
 <ExternalLink className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--text-muted)]" />
 <input
 type="url"
 name="answer_url"
 value={draftAnswerUrl}
 onChange={(e) => setDraftAnswerUrl(e.target.value)}
 placeholder="https://example.com/answer.pdf"
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-2.5 pl-9 pr-4 text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500/60"
 />
 </div>
 )}
 </div>
 )}
 </div>

 <div className="lg:col-span-2 flex justify-end gap-3 pt-6 border-t border-[var(--border)] mt-2">
 <button
 type="button"
 onClick={() => {
 setPdfFiles([]);
 setDraftTitle('');
 setDraftSubjectId('');
 setDraftYear('');
 setDraftSemester('First');
 setExternalUrl('');
 setDraftAnswerUrl('');
 setHasAnswers(false);
 const fileInput = document.getElementById('pdf-upload') as HTMLInputElement;
 if (fileInput) fileInput.value = '';
 const ansInput = document.getElementById('answer-pdf-upload') as HTMLInputElement;
 if (ansInput) ansInput.value = '';
 }}
 className="px-6 py-3 rounded-xl text-[var(--accent)] border border-amber-500/20 bg-[var(--accent)]/10 font-bold hover:bg-[var(--accent)]/20 transition-colors duration-150 text-sm"
 >
 Clear Form
 </button>
 <button
 type="button"
 onClick={resetModal}
 className="px-6 py-3 rounded-xl text-[var(--text-secondary)] font-bold hover:bg-[var(--bg-surface)] transition-colors duration-150 text-sm"
 >
 Cancel
 </button>
 <button
 type="submit"
 disabled={isUploading}
 className="flex-1 lg:flex-none lg:min-w-[200px] flex items-center justify-center gap-2 px-8 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-bold transition-colors duration-150 disabled:opacity-50 text-sm"
 >
 {isUploading ? (
 <>
 <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
 Saving...
 </>
 ) : (
 <>{editingPaper ? 'Update Paper' : 'Upload Paper'}</>
 )}
 </button>
 </div>
 </form>
 </>
 )}
 </div>
 </div>
 </div>
 )}

 {/* ── Custom UI Modals ── */}
 <ConfirmModal
 isOpen={confirm.show}
 onClose={() => setConfirm({ show: false, id: null })}
 onConfirm={handleConfirmDelete}
 title="Delete Paper"
 message="Are you sure you want to permanently delete this paper and its associated files from R2? This action cannot be undone."
 confirmText="Delete Paper"
 variant="danger"
 />

 <AlertModal
 isOpen={alert.show}
 onClose={() => setAlert({ ...alert, show: false })}
 title={alert.title}
 message={alert.message}
 variant={alert.variant}
 />

 {/* ── Duplicate Prompt Modal ── */}
 {duplicatePrompt.show && duplicatePrompt.paper && (
 <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-md border-[var(--border)] relative flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
 <button
 onClick={() => setDuplicatePrompt({ show: false, paper: null, continueUpload: null })}
 className="absolute top-4 right-4 p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors z-10"
 >
 <X className="w-5 h-5" />
 </button>
 <div className="p-6">
 <div className="flex items-center gap-3 mb-4">
 <div className="p-2.5 rounded-xl bg-[var(--accent)]/10 border border-amber-500/20">
 <ShieldAlert className="w-6 h-6 text-[var(--accent)]" />
 </div>
 <div>
 <h3 className="text-lg font-bold text-[var(--text-primary)]">Possible Duplicate Found</h3>
 <p className="text-[10px] text-[var(--accent)] font-bold">Are These Papers The Same?</p>
 </div>
 </div>

 <p className="text-sm text-[var(--text-secondary)] mb-5 leading-relaxed">
 A paper with the <span className="font-bold text-[var(--text-primary)]">same title, subject, year, and semester</span> already exists in the database. Please compare the existing paper with your new upload to confirm if they are identical or different.
 </p>

 <div className="bg-[var(--bg-surface)]/50 border border-amber-500/20 rounded-xl p-4 mb-6 flex items-center justify-between">
 <div className="flex flex-col gap-1 pr-4">
 <p className="text-sm font-bold text-[var(--text-primary)] line-clamp-1">{duplicatePrompt.paper.title}</p>
 <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-muted)]">
 <span className="text-[var(--accent)]">{duplicatePrompt.paper.year}</span>
 <span>•</span>
 <span>{duplicatePrompt.paper.semester} Sem</span>
 <span>•</span>
 <span>{duplicatePrompt.paper.upsa_subjects?.name || 'Unknown Subject'}</span>
 </div>
 </div>
 <a
 href={duplicatePrompt.paper.file_url}
 target="_blank"
 rel="noreferrer"
 className="p-2.5 shrink-0 rounded-xl bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--border)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition-colors duration-150"
 title="View Existing Paper"
 >
 <Eye className="w-5 h-5" />
 </a>
 </div>

 <div className="flex flex-col gap-3">
 {pdfFiles.length > 0 && (
 <button
 onClick={() => {
 window.open(URL.createObjectURL(pdfFiles[0]), '_blank');
 }}
 className="w-full py-3.5 rounded-xl bg-[var(--accent)]/10 hover:bg-[var(--accent)]/20 border border-blue-500/20 text-[var(--accent)] font-bold transition-colors duration-150 flex justify-center items-center gap-2 text-sm"
 >
 <Eye className="w-4 h-4" />
 Preview New Uploaded PDF
 </button>
 )}

 <p className="text-xs text-[var(--text-muted)] text-center font-bold pt-2 border-t border-[var(--border)]/50">Are they the same?</p>

 <button
 onClick={() => {
 const cb = duplicatePrompt.continueUpload;
 setDuplicatePrompt({ show: false, paper: null, continueUpload: null });
 if (cb) cb();
 }}
 className="w-full py-3.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-bold transition-colors duration-150 flex justify-center items-center gap-2 text-sm"
 >
 <CloudUpload className="w-4 h-4" />
 No, They're Different — Proceed to Upload
 </button>
 <button
 onClick={() => {
 const paper = duplicatePrompt.paper;
 setDuplicatePrompt({ show: false, paper: null, continueUpload: null });
 resetModal();
 handleOpenEdit(paper);
 }}
 className="w-full py-3.5 rounded-xl bg-[var(--accent)]/10 hover:bg-[var(--accent)]/20 border border-amber-500/20 text-[var(--accent)] font-bold transition-colors duration-150 flex justify-center items-center gap-2 text-sm"
 >
 <Edit2 className="w-4 h-4" />
 Yes, Same Paper — Edit Existing
 </button>
 <button
 onClick={() => {
 setDuplicatePrompt({ show: false, paper: null, continueUpload: null });
 resetModal();
 }}
 className="w-full py-3.5 rounded-xl bg-[var(--semantic-negative)]/8 hover:bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-[var(--semantic-negative)] font-bold transition-colors duration-150 flex justify-center items-center gap-2 text-sm"
 >
 <X className="w-4 h-4" />
 Yes, Same Paper — Cancel Upload
 </button>
 <button
 onClick={() => setDuplicatePrompt({ show: false, paper: null, continueUpload: null })}
 className="w-full py-2.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold transition-colors duration-150 text-sm flex justify-center items-center gap-2"
 >
 Cancel
 </button>
 </div>
 </div>
 </div>
 </div>
 )}

 {/* ── AI Insight Preview Modal ── */}
 {insightModal.show && insightModal.paper && (
 <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-2xl p-6 border-[var(--border)] relative my-8 flex flex-col gap-6">
 <button
 onClick={() => setInsightModal({ show: false, paper: null, insights: null, loading: false })}
 className="absolute top-4 right-4 p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
 >
 <X className="w-5 h-5" />
 </button>

 <div className="flex items-center gap-4">
 <div className="p-3 rounded-2xl bg-[var(--accent)]/10">
 <Sparkles className="w-6 h-6 text-[var(--accent)]" />
 </div>
 <div>
 <h2 className="text-xl font-bold text-[var(--text-primary)]">AI Insights</h2>
 <p className="text-xs text-[var(--text-muted)]">{insightModal.paper.title}</p>
 </div>
 </div>

 {insightModal.loading ? (
 <div className="py-12 flex flex-col items-center gap-3 text-[var(--text-muted)]">
 <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
 <p className="text-sm font-medium">Loading insights…</p>
 </div>
 ) : !insightModal.insights ? (
 <div className="py-10 text-center text-[var(--text-muted)] text-sm">No insight data found for this paper.</div>
 ) : (() => {
 const ins = insightModal.insights;
 return (
 <div className="flex flex-col gap-6 max-h-[60vh] overflow-y-auto pr-1 scrollbar-hide">

 {/* Summary */}
 <div className="space-y-2">
 <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--accent)]">
 <BookOpen className="w-3 h-3" /><span>Executive Summary</span>
 </div>
 <p className="text-sm leading-relaxed text-[var(--text-secondary)] font-medium">{ins.summary}</p>
 </div>

 {/* Topics */}
 {ins.topics?.length > 0 && (
 <div className="space-y-3">
 <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--accent)]">
 <Target className="w-3 h-3" /><span>Key Focus Areas</span>
 </div>
 <div className="flex flex-wrap gap-2">
 {ins.topics.map((t: string) => (
 <span key={t} className="px-3 py-1.5 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-[10px] font-bold text-[var(--text-primary)]">{t}</span>
 ))}
 </div>
 </div>
 )}

 {/* Difficulty */}
 <div className="p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border)] flex justify-between items-center">
 <span className="text-[10px] font-bold text-[var(--text-muted)]">Difficulty Rating</span>
 <span className={clsx(
 "px-3 py-1 rounded-lg text-[9px] font-medium er",
 ins.difficulty === 'Advanced' ? "bg-[var(--semantic-negative)]/8 text-[var(--semantic-negative)]" :
 ins.difficulty === 'Intermediate' ? "bg-[var(--accent)]/20 text-[var(--accent)]" :
 "bg-[var(--semantic-positive)]/12 text-[var(--semantic-positive)]"
 )}>{ins.difficulty}</span>
 </div>

 {/* Hardest Question */}
 {ins.hardest_question && (
 <div className="space-y-3">
 <div className="flex items-center gap-2 text-[10px] font-bold text-rose-400">
 <ShieldAlert className="w-3 h-3" /><span>Hardest Question &amp; Solution</span>
 </div>
 <div className="p-4 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-2xl text-xs font-medium leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
 {ins.hardest_question}
 </div>
 </div>
 )}

 {/* Exam Tips */}
 {ins.exam_tips && (
 <div className="p-4 bg-[var(--accent)]/5 border border-[var(--border)] rounded-2xl space-y-3">
 <div className="flex items-center gap-2 text-[10px] font-bold text-[var(--accent)]">
 <Lightbulb className="w-3 h-3" /><span>Exam Tips</span>
 </div>
 <p className="text-xs leading-relaxed text-[var(--text-secondary)] font-medium whitespace-pre-wrap italic">{ins.exam_tips}</p>
 </div>
 )}

 </div>
 );
 })()}
 </div>
 </div>
 )}
 {/* ── Bulk Upload Modal ── */}
 {showBulkModal && (
 <BulkUploadModal
 subjects={subjects}
 papers={papers}
 onClose={() => setShowBulkModal(false)}
 fetchPapers={fetchPapers}
 fetchSubjects={fetchSubjects}
 onEditPaper={(paper) => {
 setShowBulkModal(false);
 handleOpenEdit(paper);
 }}
 />
 )}

 {/* ── Question Scanner Modal ── */}
 {scannerModal.show && scannerModal.paper && (
 <QuestionScannerModal
 paper={scannerModal.paper}
 onClose={() => setScannerModal({ show: false, paper: null })}
 onSaveSuccess={() => {
 setScannerModal({ show: false, paper: null });
 fetchPapers();
 }}
 />
 )}
 </div>
 );
};

export default AdminPapersPage;