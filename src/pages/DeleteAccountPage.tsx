import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Type, CheckCircle, X, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const MIN_REASON_LENGTH = 10;

interface DeletionStatus {
  eligible: boolean;
  state: 'ready' | 'account_too_new' | 'pending' | 'rejected_cooldown';
  unlockAt: string | null;
  pendingRequest: { id: string; reason: string; created_at: string } | null;
}

const formatUnlockTime = (iso: string | null) => {
  if (!iso) return '24 hours';
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return '24 hours';
  }
};

const DeleteAccountPage = () => {
  const { token: authToken } = useAuth();
  const navigate = useNavigate();
  const [confirmationWord, setConfirmationWord] = useState('');
  const [targetWord, setTargetWord] = useState('');
  const [token, setToken] = useState('');
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<DeletionStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSubmittedModal, setShowSubmittedModal] = useState(false);

  useEffect(() => {
    const fetchWord = async () => {
      try {
        const data = await apiFetch('/profile/delete-word', { token: authToken! });
        setTargetWord(data.word);
        setToken(data.token);
        if (data.status) setStatus(data.status);
      } catch (err: any) {
        setError(err.message || 'Failed to fetch deletion status.');
      }
    };
    fetchWord();
  }, [authToken]);

  const trimmedReason = reason.trim();
  const isReasonValid = trimmedReason.length >= MIN_REASON_LENGTH;
  const isWordValid = Boolean(targetWord) && confirmationWord.trim().toUpperCase() === targetWord;
  const isEligible = status ? status.eligible : true;
  const isSubmitDisabled = !isEligible || !isReasonValid || !isWordValid || loading;

  const handleDelete = async () => {
    if (isSubmitDisabled) return;
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/profile/me', {
        method: 'DELETE',
        token: authToken!,
        body: {
          confirmation_word: confirmationWord.trim().toUpperCase(),
          token,
          reason: trimmedReason,
        },
      });
      setStatus({
        eligible: false,
        state: 'pending',
        unlockAt: null,
        pendingRequest: {
          id: res?.requestId || 'pending',
          reason: trimmedReason,
          created_at: new Date().toISOString(),
        },
      });
      setShowSubmittedModal(true);
    } catch (err: any) {
      setError(err.message || 'Failed to submit deletion request.');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseModal = () => {
    setShowSubmittedModal(false);
    navigate('/profile');
  };

  return (
    <div className="w-full flex-grow flex items-center justify-center px-4 py-12">
      {/* Request Submitted Modal */}
      {showSubmittedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] max-w-md w-full p-8 text-center relative animate-fade-in">
            <div className="w-16 h-16 bg-[var(--semantic-negative)]/8 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-[var(--semantic-negative)]" />
            </div>
            <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Request Submitted</h2>
            <p className="text-[var(--text-muted)] mb-6">
              Your account deletion request has been sent for review. Your account will remain active until it is reviewed.
            </p>
            <button
              onClick={handleCloseModal}
              className="w-full py-3 rounded-xl font-medium text-[var(--accent-ink)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface)] transition-colors"
            >
              Back to Profile
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] w-full max-w-lg p-8 md:p-10 relative overflow-hidden">
        <div className="relative z-10">
          <div className="mb-6">
            <Link to="/profile" className="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors w-fit">
              <ArrowLeft className="w-4 h-4" />
              Back to Profile
            </Link>
          </div>

          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-xl bg-[var(--semantic-negative)]/8 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6 text-[var(--semantic-negative)]" />
            </div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">Delete Account</h1>
          </div>

          <p className="text-sm text-[var(--text-secondary)] mb-6 bg-red-500/5 p-4 rounded-xl border border-red-500/10">
            Once approved, this action is <strong className="text-[var(--semantic-negative)] font-semibold">permanent and cannot be undone</strong>. Your history, AI conversations, and premium plan access will be removed. Note: your email address will be retained to prevent re-registration and preserve platform integrity.
          </p>

          {status && !status.eligible && (
            <div className="mb-5 p-4 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)] text-sm text-[var(--text-secondary)] flex items-start gap-3">
              <Clock className="w-5 h-5 text-[var(--text-muted)] shrink-0 mt-0.5" />
              <div>
                {status.state === 'pending' && (
                  <>
                    <p className="font-semibold text-[var(--text-primary)] mb-1">Deletion request pending review</p>
                    <p className="text-[var(--text-muted)]">
                      You already have a request under review. Your account remains active while we review it.
                    </p>
                  </>
                )}
                {status.state === 'account_too_new' && (
                  <>
                    <p className="font-semibold text-[var(--text-primary)] mb-1">24-hour new account cooldown</p>
                    <p className="text-[var(--text-muted)]">
                      New accounts must be at least 24 hours old before requesting deletion. Available after <strong className="text-[var(--text-primary)]">{formatUnlockTime(status.unlockAt)}</strong>.
                    </p>
                  </>
                )}
                {status.state === 'rejected_cooldown' && (
                  <>
                    <p className="font-semibold text-[var(--text-primary)] mb-1">Previous request declined</p>
                    <p className="text-[var(--text-muted)]">
                      Your account remains active. You can submit a new deletion request after <strong className="text-[var(--text-primary)]">{formatUnlockTime(status.unlockAt)}</strong>.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[var(--semantic-negative)]/8 border border-[var(--border)] text-[var(--semantic-negative)] text-sm flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')}><X className="w-4 h-4" /></button>
            </div>
          )}

          <form className="flex flex-col gap-5" onSubmit={(e) => e.preventDefault()}>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between ml-1">
                <label className="text-sm font-medium text-[var(--text-secondary)]">
                  Why are you leaving? <span className="text-[var(--semantic-negative)]">*</span>
                </label>
                {!isReasonValid && (
                  <span className="text-xs text-[var(--text-muted)]">
                    {trimmedReason.length}/{MIN_REASON_LENGTH} min characters
                  </span>
                )}
              </div>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={!isEligible || loading}
                placeholder="Please tell us your reason for deleting your account..."
                className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 px-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-red-500/50 focus:bg-[var(--bg-surface-2)] transition-colors resize-none h-24 disabled:opacity-50 disabled:cursor-not-allowed"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[var(--text-secondary)] ml-1">
                Type <span className="font-bold text-[var(--semantic-negative)] select-all">{targetWord || '...'}</span> to confirm
              </label>
              <div className="relative">
                <Type className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={confirmationWord}
                  onChange={(e) => setConfirmationWord(e.target.value.toUpperCase())}
                  disabled={!isEligible || loading}
                  placeholder={`Enter ${targetWord}`}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl py-3 pl-10 pr-4 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-red-500/50 focus:bg-[var(--bg-surface-2)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  required
                />
              </div>
            </div>

            <div className="flex gap-3 mt-4">
              <Link
                to="/profile"
                className="flex-1 py-3 rounded-xl font-medium text-center text-[var(--text-primary)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-2)] transition-colors"
              >
                Cancel
              </Link>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isSubmitDisabled}
                className="flex-1 py-3 rounded-xl font-medium text-[var(--accent-ink)] bg-[var(--semantic-negative)] hover:bg-[var(--semantic-negative)] disabled:bg-[var(--bg-surface-2)] disabled:text-[var(--text-muted)] disabled:cursor-not-allowed transition-colors duration-150 active:scale-[0.98]"
              >
                {loading ? 'Submitting...' : 'Delete Account'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default DeleteAccountPage;
