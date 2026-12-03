import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, CreditCard, ShieldCheck, CheckCircle2, Loader2, Info, RotateCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
interface PaystackTransaction {
 reference: string;
 status: string;
}

interface PaystackCallbacks {
 onSuccess: (transaction: PaystackTransaction) => void;
 onCancel?: () => void;
}

interface PaystackPopInstance {
 resumeTransaction: (accessCode: string, callbacks: PaystackCallbacks) => void;
}

interface WindowWithPaystack extends Window {
 PaystackPop?: new () => PaystackPopInstance;
}

const loadPaystackScript = (): Promise<boolean> => {
 return new Promise((resolve) => {
 if ((window as unknown as WindowWithPaystack).PaystackPop) {
 resolve(true);
 return;
 }
 const script = document.createElement('script');
 script.src = 'https://js.paystack.co/v2/inline.js';
 script.async = true;
 script.onload = () => resolve(true);
 script.onerror = () => resolve(false);
 document.body.appendChild(script);
 });
};

const UpgradePage = () => {
 const [searchParams, setSearchParams] = useSearchParams();
 const plan = searchParams.get('plan') || 'plus';
 const { user, token, updateUser } = useAuth(); // use token from context, not localStorage
 const [loading, setLoading] = useState(false);
 const [verifying, setVerifying] = useState(false);
 const [success, setSuccess] = useState(false);
 const [error, setError] = useState<string | null>(null);
 const [pendingReference, setPendingReference] = useState<string | null>(null);

 const isProcessing = useRef(false);
 const handledUrlRef = useRef<string | null>(null);

 const verifyWithRetry = useCallback(async (ref: string) => {
  setVerifying(true);
  setLoading(true);
  setError(null);
  setPendingReference(ref);

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
   try {
    const verifyRes = await apiFetch(`/payments/verify/${encodeURIComponent(ref)}`, {
     token: token || undefined,
    });
    updateUser({
     plan: verifyRes.plan || plan,
     ...(verifyRes.plan_expires ? { plan_expires: verifyRes.plan_expires } : {}),
    });
    setSuccess(true);
    setPendingReference(null);
    setVerifying(false);
    setLoading(false);
    isProcessing.current = false;
    return;
   } catch (err) {
    if (attempt < maxAttempts) {
     await new Promise((r) => setTimeout(r, 1500));
    } else {
     const msg = err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : 'Payment verification failed.';
     setError(
      `${msg} If you were charged, click "Retry Verification" or share reference ${ref} with support.`
     );
     setVerifying(false);
     setLoading(false);
     isProcessing.current = false;
    }
   }
  }
 }, [token, plan, updateUser]);

 // Handle Paystack hosted-checkout redirect (?reference=... or ?trxref=...)
 useEffect(() => {
  const urlRef = searchParams.get('reference') || searchParams.get('trxref');
  if (!urlRef || !token || handledUrlRef.current === urlRef) return;
  handledUrlRef.current = urlRef;
  setSearchParams((prev) => {
   const next = new URLSearchParams(prev);
   next.delete('reference');
   next.delete('trxref');
   return next;
  }, { replace: true });
  verifyWithRetry(urlRef);
 }, [searchParams, token, setSearchParams, verifyWithRetry]);

 const handlePayment = async () => {
  if (success || isProcessing.current) return;
  isProcessing.current = true;
  setLoading(true);
  setError(null);

  // Guard: make sure we have an email before proceeding
  const emailToUse = user?.email || '';
  if (!emailToUse) {
   setError('Could not read your email address. Please log out and log back in.');
   setLoading(false);
   isProcessing.current = false;
   return;
  }

  try {
   // Initialize transaction on backend and load Paystack script in parallel
   const [res, scriptLoaded] = await Promise.all([
    apiFetch('/payments/initialize', {
     method: 'POST',
     body: {
      plan,
      callback_url: `${window.location.origin}/upgrade?plan=${encodeURIComponent(plan)}`,
     },
     token: token || undefined
    }),
    loadPaystackScript()
   ]);

   const PaystackPopConstructor = (window as unknown as WindowWithPaystack).PaystackPop;

   if (scriptLoaded && PaystackPopConstructor) {
    const paystack = new PaystackPopConstructor();
    paystack.resumeTransaction(res.access_code, {
     onSuccess: (transaction) => {
      const ref = transaction.reference || res.reference;
      verifyWithRetry(ref);
     },
     onCancel: () => {
      setLoading(false);
      isProcessing.current = false;
     }
    });
   } else if (res.authorization_url) {
    // Fallback: redirect to hosted checkout page
    window.location.href = res.authorization_url;
   } else {
    setError('Failed to load Paystack checkout script or get payment URL.');
    setLoading(false);
    isProcessing.current = false;
   }
  } catch (err) {
   const errMsg = err && typeof err === 'object' && 'message' in err
    ? String((err as { message: unknown }).message)
    : 'Payment initialization failed. Please try again.';
   setError(errMsg);
   setLoading(false);
   isProcessing.current = false;
  }
 };

 // ── Fee calculation (mirrors backend exactly) ─────────────────────────────
 const planPrices: Record<string, number> = { basic: 10, plus: 25, pro: 50 };
 const baseAmount = planPrices[plan] || 25;
 const percentageFee = 0.0195;
 const flatFee = 0.50;
 const grossed = (baseAmount + flatFee) / (1 - percentageFee);
 const fee = parseFloat(Math.min(grossed - baseAmount, 2000).toFixed(2));
 const totalCharged = parseFloat((baseAmount + fee).toFixed(2));

 const planDetails: Record<string, { name: string; color: string; duration: string }> = {
 basic: { name: 'Basic', color: 'text-cyan-400', duration: 'week' },
 plus: { name: 'Plus', color: 'text-[var(--accent)]', duration: 'month' },
 pro: { name: 'Pro', color: 'text-orange-400', duration: 'month' },
 };
 const details = planDetails[plan] || planDetails['plus'];

 return (
 <div className="w-full flex-grow flex items-center justify-center px-4 py-12">
 <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-8">

 {/* Left: Order Summary */}
 <div className="flex flex-col justify-center">
 <Link to="/pricing" className="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mb-8 w-fit">
 <ArrowLeft className="w-4 h-4" />
 Back to Pricing
 </Link>

 <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-4">Complete your upgrade</h1>
 <p className="text-[var(--text-muted)] mb-8">
 You're upgrading to the <span className={`font-semibold ${details.color}`}>{details.name}</span> plan. Get ready to supercharge your studies.
 </p>

 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 border-[var(--border)] mb-6">
 <h3 className="text-lg font-medium text-[var(--text-primary)] mb-4">Order Summary</h3>

 <div className="flex justify-between items-center mb-3">
 <span className="text-[var(--text-muted)]">PastQ {details.name} Plan (per {details.duration})</span>
 <span className="text-[var(--text-primary)] font-medium">GH₵{baseAmount.toFixed(2)}</span>
 </div>

 <div className="flex justify-between items-center mb-4 pb-4 border-b border-[var(--border)]">
 <span className="flex items-center gap-1.5 text-[var(--text-muted)] text-sm">
 Paystack processing fee
 <span title="Paystack charges 1.95% + GH₵0.50 per transaction. This fee is passed on so you receive the full plan value." className="cursor-help">
 <Info className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-70" />
 </span>
 </span>
 <span className="text-[var(--accent)] font-medium text-sm">+ GH₵{fee.toFixed(2)}</span>
 </div>

 <div className="flex justify-between items-center">
 <span className="text-[var(--text-primary)] font-semibold">Total Due Today</span>
 <span className="text-2xl font-bold text-[var(--text-primary)]">GH₵{totalCharged.toFixed(2)}</span>
 </div>
 </div>

 <div className="flex items-center gap-3 text-sm text-[var(--text-muted)]">
 <ShieldCheck className="w-5 h-5 text-[var(--semantic-positive)] shrink-0" />
 <p>Payments are securely processed by Paystack. Cancel anytime from your profile.</p>
 </div>
 </div>

 {/* Right: Payment form */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-8 flex flex-col justify-center relative overflow-hidden">

 <h2 className="text-xl font-semibold text-[var(--text-primary)] mb-6 relative z-10">Payment Details</h2>

 {success ? (
 <div className="flex flex-col items-center text-center py-8 relative z-10 animate-in fade-in zoom-in duration-500">
 <div className="w-20 h-20 rounded-full bg-[var(--semantic-positive)]/12 flex items-center justify-center mb-6 ring-4 ring-emerald-500/10">
 <CheckCircle2 className="w-10 h-10 text-[var(--semantic-positive)]" />
 </div>
 <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-3">Upgrade Successful!</h2>
 <p className="text-[var(--text-muted)] mb-8 max-w-xs">
 Your account has been upgraded to the <strong>{details.name}</strong> plan. You now have full access to all features.
 </p>
 <Link
 to="/profile"
 className="w-full py-4 rounded-xl font-bold text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors duration-150 flex items-center justify-center gap-2"
 >
 Go to Profile
 </Link>
 </div>
 ) : (
 <form className="flex flex-col gap-5 relative z-10" onSubmit={(e) => { e.preventDefault(); handlePayment(); }}>
 {error && (
 <div className="p-4 bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-[var(--semantic-negative)] rounded-xl text-sm flex flex-col gap-3">
  <span>{error}</span>
  {pendingReference && (
   <button
    type="button"
    onClick={() => verifyWithRetry(pendingReference)}
    disabled={verifying}
    className="w-fit px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--bg-surface-2)] inline-flex items-center gap-1.5 disabled:opacity-60"
   >
    <RotateCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
    {verifying ? 'Verifying...' : 'Retry Verification'}
   </button>
  )}
 </div>
 )}

 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)] ml-1">Email Address</label>
 <input
 type="email"
 value={user?.email || ''}
 disabled
 className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 px-4 text-[var(--text-muted)] opacity-70 cursor-not-allowed"
 />
 </div>

 <div className="flex flex-col gap-1.5">
 <label className="text-sm font-medium text-[var(--text-secondary)] ml-1">Mobile Money / Card via Paystack</label>
 <div className="p-4 rounded-xl border border-[var(--border)] bg-[var(--accent)]/5 flex items-center justify-between">
 <div className="flex items-center gap-3">
 <CreditCard className="w-5 h-5 text-[var(--accent)]" />
 <span className="text-sm font-medium text-[var(--text-primary)]">Paystack Secure Checkout</span>
 </div>
 <CheckCircle2 className="w-5 h-5 text-[var(--accent)]" />
 </div>
 </div>

 {/* Fee breakdown before paying */}
 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-4 text-sm flex flex-col gap-2">
 <div className="flex justify-between text-[var(--text-muted)]">
 <span>Plan price</span>
 <span>GH₵{baseAmount.toFixed(2)}</span>
 </div>
 <div className="flex justify-between text-[var(--accent)]">
 <span>Processing fee (1.95% + GH₵0.50)</span>
 <span>+ GH₵{fee.toFixed(2)}</span>
 </div>
 <div className="flex justify-between text-[var(--text-primary)] font-bold border-t border-[var(--border)] pt-2 mt-1">
 <span>You will be charged</span>
 <span>GH₵{totalCharged.toFixed(2)}</span>
 </div>
 </div>

 <button
 type="submit"
 disabled={loading || !user?.email}
 className="mt-2 w-full py-4 rounded-xl font-bold text-[var(--accent-ink)] bg-[var(--semantic-positive)] hover:bg-emerald-600 transition-colors duration-150 hover:active:scale-[0.98] disabled:opacity-70 disabled:pointer-events-none flex items-center justify-center gap-2"
 >
 {loading ? (
 <>
 <Loader2 className="w-5 h-5 animate-spin" />
 {verifying ? 'Verifying Payment...' : 'Opening Paystack...'}
 </>
 ) : (
 `Pay GH₵${totalCharged.toFixed(2)} →`
 )}
 </button>
 </form>
 )}
 </div>
 </div>
 </div>
 );
};

export default UpgradePage;
