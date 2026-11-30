import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, BookOpen, Shield, HelpCircle, Zap, FileText, ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';
import ContactModal from './ContactModal';
import { Modal } from './ui/Modal';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';

// ── Types ─────────────────────────────────────────────────────────────────────
interface FooterLink {
 label: string;
 href?: string;
 onClick?: () => void;
 desc: string;
 popover: { title: string; content: string };
}

interface FooterSection {
 title: string;
 icon: React.ElementType;
 links: FooterLink[];
}

// ── Data ──────────────────────────────────────────────────────────────────────
const buildSections = (openContact: (s?: string) => void): FooterSection[] => [
 {
 title: 'Platform',
 icon: Zap,
 links: [
 { label: 'Browse Papers', href: '/papers', desc: 'Search UPSA questions',
 popover: { title: 'UPSA Database', content: 'Access past exam questions from UPSA, organized by level, semester, and department.' } },
 { label: 'Pricing & Plans', href: '/pricing', desc: 'Flexible study tiers',
 popover: { title: 'Student Plans', content: 'Affordable plans for UPSA students. Get unlimited PDF downloads and AI tutoring.' } },
 { label: 'Cortana AI Tutor', href: '/ask-ai', desc: 'Instant AI explanations',
 popover: { title: 'Cortana AI Tutor', content: 'Get instant step-by-step explanations on any past paper question, 24/7.' } },
 { label: 'Join Today', href: '/register', desc: 'Create a free account',
 popover: { title: 'Start Free', content: 'Create an account in seconds. 5 free papers every month, no credit card needed.' } },
 ],
 },
 {
 title: 'Resources',
 icon: BookOpen,
 links: [
 { label: 'How It Works', href: '/#how-it-works', desc: 'Quick start guide',
 popover: { title: 'Easy Navigation', content: 'Search by course code, download the PDF, and use the AI sidebar while you study.' } },
 { label: 'Study Tips', href: '/#tips', desc: 'Preparation strategies',
 popover: { title: 'Exam Success', content: 'Use active recall and spaced repetition with our past papers to maximize your GPA.' } },
 { label: 'Departments', href: '/papers', desc: 'IT, Law, Business…',
 popover: { title: 'UPSA Departments', content: 'We cover IT, Business Admin, Marketing, Accounting, Logistics, Law, PR, and Actuarial Science.' } },
 { label: 'All Subjects', href: '/papers', desc: 'View all courses',
 popover: { title: 'Course Coverage', content: 'Every department from Level 100 foundations to Level 400 and professional programs.' } },
 ],
 },
 {
 title: 'Support',
 icon: HelpCircle,
 links: [
 { label: 'Help Centre', href: '/#faq', desc: 'FAQs and guides',
 popover: { title: 'Self-Service', content: 'Answers to common questions about your account, billing, and AI features.' } },
 { label: 'Contact Us', onClick: () => openContact('General Support'), desc: 'Get in touch',
 popover: { title: 'Talk to Us', content: 'Message our support team. We respond to UPSA students within 24 hours.' } },
 { label: 'Report an Issue', onClick: () => openContact('Technical Issue'), desc: 'Flag broken content',
 popover: { title: 'Fix Content', content: 'Found a typo or broken PDF? Report it and our team will fix it immediately.' } },
 { label: 'Feature Request', onClick: () => openContact('Feature Request'), desc: 'Tell us what you need',
 popover: { title: 'Your Voice', content: 'Want a new feature or subject added? We read every request and act on them.' } },
 ],
 },
 {
 title: 'Legal',
 icon: Shield,
 links: [
 { label: 'Privacy Policy', href: '/privacy', desc: 'Your data safety',
 popover: { title: 'Privacy Matters', content: 'We never sell your data or UPSA study history to third parties.' } },
 { label: 'Terms & Conditions', href: '/terms', desc: 'Platform rules',
 popover: { title: 'User Agreement', content: 'Our terms ensure fair usage of AI resources and a safe environment for all.' } },
 { label: 'Cookie Policy', href: '/cookies', desc: 'Browser cookies',
 popover: { title: 'Cookie Usage', content: 'Essential cookies for login sessions and theme preferences only.' } },
 { label: 'Academic Integrity', href: '/integrity', desc: 'Ethical studying',
 popover: { title: 'Our Pledge', content: 'PastQ is a study aid. Use past papers to understand concepts, not just memorize.' } },
 ],
 },
];

// ── Single Link Row ────────────────────────────────────────────────────────────
// Clicking the label text opens an info modal explaining what it is.
function LinkRow({ link }: { link: FooterLink }) {
 const [infoOpen, setInfoOpen] = useState(false);

 const handleClick = (e: React.MouseEvent) => {
 e.preventDefault();
 setInfoOpen(true);
 };

 const label = (
 <span className="text-[13px] font-normal text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 cursor-pointer underline-offset-2 hover:underline">
 {link.label}
 </span>
 );

 return (
 <>
 {/* The text itself triggers the info modal */}
 {link.href ? (
 <Link to={link.href} onClick={handleClick}>{label}</Link>
 ) : (
 <button
 type="button"
 onClick={(e) => { handleClick(e); link.onClick?.(); }}
 className="text-left"
 >
 {label}
 </button>
 )}

 <Modal isOpen={infoOpen} onClose={() => setInfoOpen(false)} title={link.popover.title} maxWidth="max-w-xs">
 <p className="text-sm text-[var(--text-muted)] leading-relaxed">{link.popover.content}</p>
 </Modal>
 </>
 );
}

// ── Accordion Section (mobile) ─────────────────────────────────────────────────
function AccordionSection({
 section,
 isOpen,
 onToggle,
}: {
 section: FooterSection;
 isOpen: boolean;
 onToggle: () => void;
}) {
 const Icon = section.icon;

 return (
 <div className="border-b border-[var(--border)] last:border-b-0">
 <button
 type="button"
 onClick={onToggle}
 className="w-full flex items-center justify-between py-3.5 text-left focus:outline-none group"
 >
 <div className="flex items-center gap-2">
 <div className="p-1 rounded-md bg-[var(--accent)]/10 group-hover:bg-[var(--accent)]/20 transition-colors">
 <Icon className="w-3.5 h-3.5 text-[var(--accent)]" />
 </div>
 <span className="text-sm font-semibold text-[var(--text-primary)]">{section.title}</span>
 </div>
 <ChevronDown
 className={clsx(
 'w-4 h-4 text-[var(--text-muted)] transition-transform duration-300',
 isOpen && 'rotate-180'
 )}
 />
 </button>

 {/* Animated body — Framer Motion transition is hardware-accelerated and butter-smooth on mobile */}
 <AnimatePresence initial={false}>
 {isOpen && (
 <motion.div
 initial={{ height: 0, opacity: 0 }}
 animate={{ height: 'auto', opacity: 1 }}
 exit={{ height: 0, opacity: 0 }}
 transition={{ duration: 0.25, ease: 'easeInOut' }}
 className="overflow-hidden"
 >
 <div className="pb-4 flex flex-col gap-3 pl-1 pt-1">
 {section.links.map((link) => (
 <LinkRow key={link.label} link={link} />
 ))}
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 );
}




// ── Main Footer ────────────────────────────────────────────────────────────────
const Footer = () => {
 const { isLoggedIn } = useAuth();
 const [contactOpen, setContactOpen] = useState(false);
 const [contactSubject, setContactSubject] = useState('General Support');
 const [email, setEmail] = useState('');
 const [subscribed, setSubscribed] = useState(false);
 const [openAccordion, setOpenAccordion] = useState<number | null>(null);

 const toggleAccordion = (idx: number) =>
 setOpenAccordion((prev) => (prev === idx ? null : idx));

 const openContact = (subj?: string) => {
 if (subj) setContactSubject(subj);
 setContactOpen(true);
 };

 const handleSubscribe = (e: React.FormEvent) => {
 e.preventDefault();
 if (!email) return;
 setSubscribed(true);
 setEmail('');
 setTimeout(() => setSubscribed(false), 3000);
 };

 const sections = buildSections(openContact);

 return (
 <footer className="mt-2 md:mt-16 px-3 md:px-8 pb-28 md:pb-6 max-w-7xl mx-auto w-full">
 <ContactModal
 isOpen={contactOpen}
 onClose={() => setContactOpen(false)}
 initialSubject={contactSubject}
 />

 <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] overflow-hidden">
 {/* ── Brand + Newsletter ── */}
 <div className="px-6 md:px-10 pt-8 pb-6 border-b border-[var(--border)]">
 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
 {/* Brand */}
 <div>
 <Link to="/" className="inline-block mb-2">
 <span className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
 PastQ
 </span>
 </Link>
 <p className="text-[13px] text-[var(--text-secondary)] max-w-xs leading-relaxed">
 20 years of UPSA past papers and step-by-step explanations for university exam prep.
 </p>
 {/* Archive metadata */}
 <div className="flex items-center gap-4 mt-3 font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
 <span>1,500+ papers</span>
 <span>·</span>
 <span>50+ subjects</span>
 <span>·</span>
 <span>2005–2025</span>
 </div>
 </div>

 {/* Newsletter — hidden on mobile to keep footer clean */}
 <div className="hidden sm:block sm:max-w-[260px] w-full shrink-0">
 <p className="text-[13px] font-medium text-[var(--text-primary)] mb-0.5">Weekly paper alerts</p>
 <p className="text-[12px] text-[var(--text-muted)] mb-2.5">Get notified when new UPSA papers are added.</p>
 <form className="flex gap-2" onSubmit={handleSubscribe}>
 <div className="relative flex-1">
 <Mail className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <input
 type="email"
 value={email}
 onChange={(e) => setEmail(e.target.value)}
 placeholder="you@email.com"
 disabled={subscribed}
 className="w-full h-9 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg pl-8 pr-2.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors duration-150 disabled:opacity-50"
 />
 </div>
 <button
 type="submit"
 disabled={subscribed}
 className={clsx(
 'h-9 px-3.5 rounded-lg text-[13px] font-medium transition-colors duration-150 shrink-0',
 subscribed
 ? 'bg-[var(--bg-surface-2)] text-[var(--semantic-positive)] border border-[var(--border)]'
 : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)]'
 )}
 >
 {subscribed ? 'Subscribed' : 'Subscribe'}
 </button>
 </form>
 </div>
 </div>
 </div>

 {/* ── CTA Banner — hidden on mobile ── */}
 <div className="hidden md:block mx-6 md:mx-10 mt-6">
 {!isLoggedIn ? (
 <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[var(--bg-base)] border border-[var(--border)]">
 <div className="flex items-center gap-3">
 <FileText className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
 <div>
 <p className="text-[13px] font-medium text-[var(--text-primary)]">5 free papers every month</p>
 <p className="text-[12px] text-[var(--text-muted)]">No card required</p>
 </div>
 </div>
 <Link
 to="/register"
 className="shrink-0 h-8 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center transition-colors duration-150"
 >
 Create account
 </Link>
 </div>
 ) : (
 <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[var(--bg-base)] border border-[var(--border)]">
 <div className="flex items-center gap-3">
 <Zap className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
 <div>
 <p className="text-[13px] font-medium text-[var(--text-primary)]">Study hub active</p>
 <p className="text-[12px] text-[var(--text-muted)]">Pick up where you left off</p>
 </div>
 </div>
 <Link
 to="/papers"
 className="shrink-0 h-8 px-3.5 rounded-lg bg-[var(--bg-surface-2)] hover:border-[var(--border-hover)] border border-[var(--border)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center transition-colors duration-150"
 >
 Continue
 </Link>
 </div>
 )}
 </div>

 {/* ── Links Grid — Desktop/Tablet ── */}
 <div className="hidden md:block px-6 md:px-10 py-6">
 <div className="grid grid-cols-4 gap-6">
 {sections.map((section) => {
 const Icon = section.icon;
 return (
 <div key={section.title}>
 <div className="flex items-center gap-2 mb-3">
 <Icon className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
 <span className="text-[13px] font-medium text-[var(--text-primary)]">
 {section.title}
 </span>
 </div>
 <div className="flex flex-col gap-2">
 {section.links.map((link) => (
 <LinkRow key={link.label} link={link} />
 ))}
 </div>
 </div>
 );
 })}
 </div>
 </div>

 {/* ── Accordion — Mobile only ── */}
 <div className="md:hidden px-5 pt-4 pb-2">
 {sections.map((section, idx) => (
 <AccordionSection
 key={section.title}
 section={section}
 isOpen={openAccordion === idx}
 onToggle={() => toggleAccordion(idx)}
 />
 ))}
 </div>

 {/* ── Bottom Bar ── */}
 <div className="px-6 md:px-10 py-4 border-t border-[var(--border)] flex items-center justify-between gap-3">
 <p className="text-[12px] text-[var(--text-muted)] flex items-center gap-2 flex-wrap">
 <span>© {new Date().getFullYear()} PastQ</span>
 <span className="hidden sm:inline">·</span>
 <span className="hidden sm:inline">UPSA Past Questions & Study Archive</span>
 </p>
 <span className="text-[12px] font-mono text-[var(--text-muted)] shrink-0">
 Accra, GH
 </span>
 </div>
 </div>
 </footer>
 );
};

export default Footer;
