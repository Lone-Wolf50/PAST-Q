import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Search, Flame, Download,
  BookOpen, ArrowRight, RotateCcw, CheckCircle2, BrainCircuit
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '../context/AuthContext';

interface MathDemoItem {
  id: string;
  tag: string;
  course: string;
  prompt: string;
  steps: { label: string; detail: string; math: string }[];
  answer: string;
  explanation: string;
}

const MATH_DEMOS: MathDemoItem[] = [
  {
    id: 'linear',
    tag: 'Algebra',
    course: 'BGEC 102 · Quantitative Methods',
    prompt: 'Solve for x: 2x + 5 = 15',
    steps: [
      { label: 'Step 1', detail: 'Subtract 5 from both sides', math: '2x + 5 - 5 = 15 - 5 -> 2x = 10' },
      { label: 'Step 2', detail: 'Divide both sides by 2', math: '2x / 2 = 10 / 2 -> x = 5' },
    ],
    answer: 'x = 5',
    explanation: 'Check: 2(5) + 5 = 15',
  },
  {
    id: 'percent',
    tag: 'Percentages',
    course: 'ACCT 101 · Business Mathematics',
    prompt: 'Calculate 15% of 240',
    steps: [
      { label: 'Step 1', detail: 'Split 15% into 10% + 5%', math: '10% of 240 = 24, 5% of 240 = 12' },
      { label: 'Step 2', detail: 'Add the two parts', math: '24 + 12 = 36' },
    ],
    answer: '36',
    explanation: 'Check: 0.15 × 240 = 36',
  },
  {
    id: 'quadratic',
    tag: 'Quadratics',
    course: 'ITEC 108 · Discrete Math',
    prompt: 'Solve: x² - 9 = 0',
    steps: [
      { label: 'Step 1', detail: 'Factor difference of squares', math: '(x - 3)(x + 3) = 0' },
      { label: 'Step 2', detail: 'Set each factor to zero', math: 'x - 3 = 0 or x + 3 = 0' },
    ],
    answer: 'x = 3, -3',
    explanation: 'Check: (±3)² - 9 = 0',
  },
];

const CortanaMathDemo = () => {
  const [demoIdx, setDemoIdx] = useState(0);
  // Phase: 0 = typing prompt, 1 = sent & thinking, 2 = step 1, 3 = step 2, 4 = final answer
  const [phase, setPhase] = useState<number>(0);
  const [typedChars, setTypedChars] = useState<number>(0);

  const currentDemo = MATH_DEMOS[demoIdx];

  useEffect(() => {
    setPhase(0);
    setTypedChars(0);
  }, [demoIdx]);

  useEffect(() => {
    if (phase !== 0) return;
    if (typedChars < currentDemo.prompt.length) {
      const t = setTimeout(() => setTypedChars((c) => c + 1), 40);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setPhase(1), 420);
    return () => clearTimeout(t);
  }, [phase, typedChars, currentDemo.prompt.length]);

  useEffect(() => {
    if (phase === 1) {
      const t = setTimeout(() => setPhase(2), 700);
      return () => clearTimeout(t);
    }
    if (phase === 2) {
      const t = setTimeout(() => setPhase(3), 1100);
      return () => clearTimeout(t);
    }
    if (phase === 3) {
      const t = setTimeout(() => setPhase(4), 1100);
      return () => clearTimeout(t);
    }
    if (phase === 4) {
      const t = setTimeout(() => {
        setDemoIdx((prev) => (prev + 1) % MATH_DEMOS.length);
      }, 3600);
      return () => clearTimeout(t);
    }
  }, [phase]);

  const handleSelectDemo = (idx: number) => {
    if (idx === demoIdx) {
      setPhase(0);
      setTypedChars(0);
    } else {
      setDemoIdx(idx);
    }
  };

  return (
    <div className="min-w-0 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-4 sm:p-6 flex flex-col justify-between min-h-[440px] order-2 lg:order-1">
      {/* Header & Problem Switcher */}
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-surface-2)] flex items-center justify-center shrink-0">
              <BrainCircuit className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[15px] font-bold text-[var(--text-primary)]">Cortana tutor</span>
                <span className="text-[12px] font-mono font-medium text-[var(--text-muted)] truncate">
                  {currentDemo.course}
                </span>
              </div>
              <p className="text-[13px] font-medium text-[var(--text-muted)]">
                {phase === 0 && 'Entering question'}
                {phase === 1 && 'Reading question'}
                {(phase === 2 || phase === 3) && 'Writing solution steps'}
                {phase === 4 && 'Solution complete'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSelectDemo(demoIdx)}
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--bg-base)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)] flex items-center justify-center transition-colors duration-150 shrink-0"
            title="Replay demonstration"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Interactive Problem Tabs */}
        <div className="flex items-center gap-2 mt-4 overflow-x-auto pb-1">
          {MATH_DEMOS.map((item, idx) => {
            const active = idx === demoIdx;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => handleSelectDemo(idx)}
                className={clsx(
                  "h-8 px-3 rounded-lg text-[13px] font-semibold whitespace-nowrap border transition-colors duration-150",
                  active
                    ? "bg-[var(--bg-surface-2)] text-[var(--text-primary)] border-[var(--border-hover)]"
                    : "bg-transparent text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-secondary)]"
                )}
              >
                {item.tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation Canvas */}
      <div className="flex-grow flex flex-col justify-center gap-3 my-5 min-w-0">
        <div
          className={clsx(
            "self-end max-w-[90%] rounded-xl px-4 py-3 border transition-opacity duration-200",
            phase >= 1 ? "opacity-100" : "opacity-60",
            "bg-[var(--bg-surface-2)] border-[var(--border)] text-[var(--text-primary)]"
          )}
        >
          <p className="text-[12px] font-semibold text-[var(--text-muted)] mb-1">Student question</p>
          <p className="text-[14px] sm:text-[15px] font-mono font-semibold break-words">
            {phase === 0 ? currentDemo.prompt.slice(0, typedChars) : currentDemo.prompt}
            {phase === 0 && <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[var(--accent)] align-middle" />}
          </p>
        </div>

        <div className="w-full rounded-xl p-3.5 sm:p-4 border border-[var(--border)] bg-[var(--bg-base)] min-h-[208px] flex flex-col justify-center min-w-0">
          {phase === 0 && (
            <p className="text-[14px] font-medium text-[var(--text-muted)] text-center">
              Waiting for question
            </p>
          )}

          {phase === 1 && (
            <p className="text-[14px] font-medium text-[var(--text-secondary)] text-center">
              Working through the steps...
            </p>
          )}

          {phase >= 2 && (
            <div className="space-y-2.5 min-w-0">
              <div className="rounded-lg p-3 border border-[var(--border)] bg-[var(--bg-surface)]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] mb-1">
                  <span className="font-bold text-[var(--accent)]">{currentDemo.steps[0].label}</span>
                  <span className="font-medium text-[var(--text-muted)]">{currentDemo.steps[0].detail}</span>
                </div>
                <p className="text-[13px] sm:text-[14px] font-mono font-medium text-[var(--text-primary)] tabular-nums break-words">
                  {currentDemo.steps[0].math}
                </p>
              </div>

              {phase >= 3 && (
                <div className="rounded-lg p-3 border border-[var(--border)] bg-[var(--bg-surface)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] mb-1">
                    <span className="font-bold text-[var(--accent)]">{currentDemo.steps[1].label}</span>
                    <span className="font-medium text-[var(--text-muted)]">{currentDemo.steps[1].detail}</span>
                  </div>
                  <p className="text-[13px] sm:text-[14px] font-mono font-medium text-[var(--text-primary)] tabular-nums break-words">
                    {currentDemo.steps[1].math}
                  </p>
                </div>
              )}

              {phase >= 4 && (
                <div className="rounded-lg p-3 border border-[var(--border-hover)] bg-[var(--bg-surface-2)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[var(--semantic-positive)] shrink-0" strokeWidth={1.75} />
                      <span className="text-[14px] font-bold text-[var(--text-primary)] font-mono tabular-nums">
                        {currentDemo.answer}
                      </span>
                    </div>
                    <p className="text-[12px] font-mono font-medium text-[var(--text-muted)] mt-0.5 tabular-nums">
                      {currentDemo.explanation}
                    </p>
                  </div>
                  <span className="text-[12px] font-mono font-semibold text-[var(--semantic-positive)] shrink-0">
                    Verified
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Input Preview */}
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-base)] min-w-0">
        <span className="text-[13px] font-mono font-medium text-[var(--text-muted)] truncate min-w-0">
          {phase === 0
            ? currentDemo.prompt.slice(0, typedChars) || 'Ask Cortana a question'
            : 'Ask Cortana any UPSA past paper question'}
        </span>
        <span className="h-7 px-3 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border)] text-[12px] font-semibold text-[var(--text-secondary)] inline-flex items-center shrink-0">
          Send
        </span>
      </div>
    </div>
  );
};

const LandingPage = () => {
  const { isLoggedIn } = useAuth();

  return (
    <div className="w-full max-w-full flex-grow flex flex-col overflow-x-hidden">

      {/* ── HERO: Asymmetric Split ───────────────────────────── */}
      <section className="w-full px-4 sm:px-6 md:px-8 pt-10 pb-16 md:pt-20 md:pb-28">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">

          {/* Left: Headline & Actions */}
          <div className="lg:col-span-6 min-w-0">
            <p className="text-[13px] sm:text-[14px] font-mono font-semibold text-[var(--accent)] mb-4">
              UPSA · Level 100–400
            </p>

            <h1 className="text-[clamp(2.35rem,5vw,4rem)] font-bold text-[var(--text-primary)] tracking-[-0.025em] leading-[1.08] mb-5">
              UPSA past papers, worked step by step
            </h1>

            <p className="text-[17px] md:text-[19px] text-[var(--text-secondary)] leading-[1.6] max-w-[36rem] mb-8 font-medium">
              Browse 1,500+ indexed exam papers across 50+ UPSA subjects, check your working against faculty-reviewed keys, and ask Cortana to walk through any question.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {isLoggedIn ? (
                <>
                  <Link
                    to="/papers"
                    className="h-12 px-6 rounded-lg font-semibold text-[15px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] inline-flex items-center justify-center transition-colors duration-150"
                  >
                    Browse papers
                  </Link>
                  <Link
                    to="/ask-ai"
                    className="h-12 px-6 rounded-lg font-semibold text-[15px] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border)] inline-flex items-center justify-center gap-2 transition-colors duration-150"
                  >
                    Open Cortana
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} />
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="h-12 px-6 rounded-lg font-semibold text-[15px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] inline-flex items-center justify-center transition-colors duration-150"
                  >
                    Create free account
                  </Link>
                  <Link
                    to="/papers"
                    className="h-12 px-6 rounded-lg font-semibold text-[15px] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border)] inline-flex items-center justify-center gap-2 transition-colors duration-150"
                  >
                    Browse papers
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} />
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Right: Editorial Study Photo */}
          <div className="lg:col-span-6 min-w-0">
            <div className="relative rounded-2xl overflow-hidden h-[260px] sm:h-[360px] lg:h-[420px] border border-[var(--border)] bg-[var(--bg-surface)]">
              <img
                src="/elasticcomputefarm-library-1147815_1920.jpg"
                alt="University library study archive"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── CAPABILITY INDEX STRIP ───────────────────────────── */}
      <section className="w-full border-y border-[var(--border)] bg-[var(--bg-surface)] py-5 px-4 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { icon: BrainCircuit, label: 'Cortana tutor' },
            { icon: BookOpen, label: '20-year archive' },
            { icon: ShieldCheck, label: 'Verified keys' },
            { icon: Search, label: 'Course search' },
            { icon: Download, label: 'Offline PDFs' },
            { icon: Flame, label: 'Study streaks' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-2.5 text-[var(--text-primary)] min-w-0">
              <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.75} />
              <span className="text-[14px] sm:text-[15px] font-semibold truncate">{label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── SPOTLIGHT 1: Cortana Tutor ──────────────────────── */}
      <section className="w-full py-16 md:py-28 px-4 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <CortanaMathDemo />

          <div className="order-1 lg:order-2 min-w-0">
            <p className="text-[13px] sm:text-[14px] font-mono font-semibold text-[var(--accent)] mb-3">
              Cortana · Syllabus-aware tutor
            </p>
            <h2 className="text-[clamp(1.85rem,3.8vw,2.75rem)] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.12] mb-5">
              Step-by-step solutions for your course
            </h2>
            <p className="text-[16px] md:text-[18px] text-[var(--text-secondary)] leading-[1.65] mb-8 max-w-lg font-medium">
              Cortana is tuned to the UPSA syllabus. Ask it to explain a concept, break down a past paper question, or structure a revision plan for your upcoming exams.
            </p>
            <Link
              to="/ask-ai"
              className="h-11 px-5 rounded-lg text-[14px] font-semibold bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border)] inline-flex items-center gap-2 transition-colors duration-150"
            >
              Try Cortana
              <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </section>

      {/* ── SPOTLIGHT 2: Department Archive ─────────────────── */}
      <section className="w-full py-16 md:py-28 px-4 sm:px-6 md:px-8 border-y border-[var(--border)] bg-[var(--bg-surface)]">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <div className="min-w-0">
            <p className="text-[13px] sm:text-[14px] font-mono font-semibold text-[var(--accent)] mb-3">
              Archive · UPSA Departments
            </p>
            <h2 className="text-[clamp(1.85rem,3.8vw,2.75rem)] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.12] mb-5">
              Every UPSA department, organized clearly
            </h2>
            <p className="text-[16px] md:text-[18px] text-[var(--text-secondary)] leading-[1.65] mb-8 max-w-lg font-medium">
              An indexed vault spanning Level 100 foundations through Level 400 finals across Accounting, Business Administration, Law, IT, Marketing, and Public Relations.
            </p>
            <Link
              to="/papers"
              className="h-11 px-5 rounded-lg text-[14px] font-semibold bg-[var(--bg-base)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border)] inline-flex items-center gap-2 transition-colors duration-150"
            >
              Browse all papers
              <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} />
            </Link>
          </div>

          <div className="min-w-0 relative rounded-2xl overflow-hidden h-[320px] sm:h-[420px] border border-[var(--border)]">
            <img
              src="/ahmadardity-books-2463779_1920.jpg"
              alt="UPSA academic book archive"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#12110f]/85 via-[#12110f]/25 to-transparent" />

            <div className="absolute bottom-4 left-4 right-4 grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { v: '1,500+', l: 'Papers' },
                { v: '20 yrs', l: 'Coverage' },
                { v: '50+', l: 'Subjects' },
              ].map((s) => (
                <div
                  key={s.l}
                  className="rounded-xl border border-white/15 bg-[#161513]/90 p-2.5 sm:p-3 text-center"
                >
                  <p className="font-mono font-bold text-[17px] sm:text-[21px] leading-none text-[#efe9de] tabular-nums">
                    {s.v}
                  </p>
                  <p className="text-[12px] sm:text-[13px] font-semibold text-[#aaa398] mt-1.5">{s.l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── SPOTLIGHT 3: Verified Solutions ─────────────────── */}
      <section className="w-full py-16 md:py-28 px-4 sm:px-6 md:px-8">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">

          {/* Worked Solution Card Preview */}
          <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-5 sm:p-6 order-2 lg:order-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[13px] font-mono font-bold text-[var(--accent)] shrink-0">ACCT 301</span>
                <span className="text-[14px] font-bold text-[var(--text-primary)] truncate">Corporate Reporting</span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--semantic-positive)] shrink-0">
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                Faculty verified
              </span>
            </div>

            <div className="py-5 space-y-4">
              <div>
                <p className="text-[13px] font-mono font-semibold text-[var(--text-muted)] mb-1.5">Question 2 (b) · 12 marks</p>
                <p className="text-[15px] font-medium text-[var(--text-primary)] leading-relaxed">
                  Calculate the goodwill arising on acquisition of the subsidiary as at 31 December 2023.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-base)] p-3.5 sm:p-4 font-mono text-[13px] space-y-2.5 tabular-nums">
                <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                  <span className="min-w-0">Consideration transferred</span>
                  <span className="font-semibold text-[var(--text-primary)] shrink-0">GHS 4,200,000</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                  <span className="min-w-0">Less: Net assets (80%)</span>
                  <span className="font-semibold text-[var(--text-primary)] shrink-0">(GHS 3,640,000)</span>
                </div>
                <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between gap-2 font-bold text-[var(--text-primary)]">
                  <span>Goodwill on acquisition</span>
                  <span className="text-[var(--semantic-positive)] shrink-0">GHS 560,000</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[13px] font-medium text-[var(--text-muted)]">
              <span>Reviewed by UPSA Accounting Dept</span>
              <span className="font-mono font-semibold">PDF · 2.4 MB</span>
            </div>
          </div>

          {/* Text */}
          <div className="order-1 lg:order-2 min-w-0">
            <p className="text-[13px] sm:text-[14px] font-mono font-semibold text-[var(--accent)] mb-3">
              Verification · Faculty-reviewed
            </p>
            <h2 className="text-[clamp(1.85rem,3.8vw,2.75rem)] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.12] mb-5">
              Working you can check before the exam
            </h2>
            <p className="text-[16px] md:text-[18px] text-[var(--text-secondary)] leading-[1.65] mb-8 max-w-lg font-medium">
              Solution keys are reviewed by UPSA faculty and senior tutors so you learn the method and marking breakdown, not just the final answer.
            </p>
            <div className="flex flex-col gap-3.5">
              {[
                { icon: ShieldCheck, text: 'Faculty-verified marking schemes' },
                { icon: Flame, text: 'Daily study streaks and progress tracking' },
                { icon: Download, text: 'Offline PDF downloads for revision anywhere' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.75} />
                  <span className="text-[15px] font-semibold text-[var(--text-primary)]">{text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── STATS BANNER ────────────────────────────────────── */}
      <section className="w-full py-16 md:py-20 px-4 sm:px-6 md:px-8 border-y border-[var(--border)] bg-[var(--bg-surface)]">
        <div className="max-w-5xl mx-auto grid grid-cols-3 gap-4 sm:gap-6 md:gap-12 text-center">
          {[
            { num: '1,500+', label: 'Past papers' },
            { num: '20 yrs', label: 'Archive coverage' },
            { num: '50+', label: 'UPSA subjects' },
          ].map((s) => (
            <div key={s.label} className="min-w-0">
              <p className="text-[26px] sm:text-[36px] md:text-[46px] font-mono font-bold tracking-tight text-[var(--text-primary)] tabular-nums leading-none">
                {s.num}
              </p>
              <p className="text-[13px] sm:text-[15px] font-semibold text-[var(--text-muted)] mt-2.5">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── BOTTOM CTA ──────────────────────────────────────── */}
      {!isLoggedIn && (
        <section className="w-full py-16 md:py-28 px-4 sm:px-6 md:px-8">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="text-[clamp(1.85rem,3.8vw,2.75rem)] font-bold text-[var(--text-primary)] tracking-[-0.02em] leading-[1.1] mb-4">
              Start revising with real past papers
            </h2>
            <p className="text-[16px] md:text-[18px] text-[var(--text-secondary)] font-medium mb-8 leading-[1.6]">
              Create a free account for 5 monthly paper downloads and access to Cortana.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                to="/register"
                className="w-full sm:w-auto h-12 px-6 rounded-lg font-semibold text-[15px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] inline-flex items-center justify-center transition-colors duration-150"
              >
                Create free account
              </Link>
              <Link
                to="/papers"
                className="w-full sm:w-auto h-12 px-6 rounded-lg border border-[var(--border)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition-colors duration-150"
              >
                Browse papers
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.75} />
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export default LandingPage;
