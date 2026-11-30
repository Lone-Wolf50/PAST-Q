import { Modal } from './Modal';
import { Info, CheckCircle2, AlertTriangle } from 'lucide-react';
import { clsx } from 'clsx';

interface AlertModalProps {
 isOpen: boolean;
 onClose: () => void;
 title: string;
 message: string;
 variant?: 'success' | 'error' | 'info';
}

export const AlertModal = ({
 isOpen,
 onClose,
 title,
 message,
 variant = 'info'
}: AlertModalProps) => {
 const icons = {
 success: <CheckCircle2 className="w-8 h-8 text-[var(--semantic-positive)]" />,
 error: <AlertTriangle className="w-8 h-8 text-[var(--semantic-negative)]" />,
 info: <Info className="w-8 h-8 text-[var(--accent)]" />
 };

 return (
 <Modal isOpen={isOpen} onClose={onClose} title={title}>
 <div className="flex flex-col items-center text-center">
 <div className={clsx(
 "w-16 h-16 rounded-2xl flex items-center justify-center mb-6 border",
 variant === 'success' ? "bg-[var(--semantic-positive)]/8 border-[var(--border)]" :
 variant === 'error' ? "bg-[var(--semantic-negative)]/8 border-[var(--border)]" :
 "bg-[var(--accent)]/10 border-[var(--border)]"
 )}>
 {icons[variant]}
 </div>

 <p className="text-[var(--text-secondary)] mb-8 leading-relaxed font-medium">
 {message}
 </p>

 <button
 onClick={onClose}
 className="w-full px-6 py-3 rounded-2xl font-bold text-[var(--accent-ink)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors duration-150"
 >
 Got it
 </button>
 </div>
 </Modal>
 );
};
