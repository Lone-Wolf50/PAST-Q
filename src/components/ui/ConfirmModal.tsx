import { Modal } from './Modal';
import { AlertCircle, Trash2, HelpCircle } from 'lucide-react';
import { clsx } from 'clsx';

interface ConfirmModalProps {
 isOpen: boolean;
 onClose: () => void;
 onConfirm: () => void;
 title: string;
 message: string;
 confirmText?: string;
 cancelText?: string;
 variant?: 'danger' | 'warning' | 'info';
 isLoading?: boolean;
}

export const ConfirmModal = ({
 isOpen,
 onClose,
 onConfirm,
 title,
 message,
 confirmText = 'Confirm',
 cancelText = 'Cancel',
 variant = 'danger',
 isLoading = false
}: ConfirmModalProps) => {
 const icons = {
 danger: <Trash2 className="w-6 h-6 text-[var(--semantic-negative)]" />,
 warning: <AlertCircle className="w-6 h-6 text-[var(--accent)]" />,
 info: <HelpCircle className="w-6 h-6 text-[var(--accent)]" />
 };

 const buttonStyles = {
 danger: "bg-[var(--semantic-negative)] hover:bg-[var(--semantic-negative)] ",
 warning: "bg-[var(--accent)] hover:bg-amber-600 ",
 info: "bg-[var(--accent)] hover:bg-[var(--accent-hover)] "
 };

 return (
 <Modal isOpen={isOpen} onClose={onClose} title={title}>
 <div className="flex flex-col items-center text-center">
 <div className={clsx(
 "w-16 h-16 rounded-2xl flex items-center justify-center mb-6 border",
 variant === 'danger' ? "bg-[var(--semantic-negative)]/8 border-[var(--border)]" :
 variant === 'warning' ? "bg-[var(--accent)]/10 border-amber-500/20" :
 "bg-[var(--accent)]/10 border-[var(--border)]"
 )}>
 {icons[variant]}
 </div>

 <p className="text-[var(--text-secondary)] mb-8 leading-relaxed">
 {message}
 </p>

 <div className="flex items-center gap-3 w-full">
 <button
 onClick={onClose}
 disabled={isLoading}
 className="flex-1 px-6 py-3 rounded-2xl font-bold text-[var(--text-muted)] bg-[var(--bg-surface-2)] border border-[var(--border)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] transition-colors duration-150 disabled:opacity-50"
 >
 {cancelText}
 </button>
 <button
 onClick={() => { onConfirm(); }}
 disabled={isLoading}
 className={clsx(
 "flex-1 px-6 py-3 rounded-2xl font-bold text-[var(--accent-ink)] transition-colors duration-150 shadow-lg disabled:opacity-70 flex items-center justify-center gap-2",
 buttonStyles[variant]
 )}
 >
 {isLoading && (
 <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
 <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="32 10" className="opacity-30" />
 <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="10 32" />
 </svg>
 )}
 {isLoading ? 'Deleting...' : confirmText}
 </button>
 </div>
 </div>
 </Modal>
 );
};
