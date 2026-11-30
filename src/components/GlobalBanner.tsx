import { useState, useEffect } from 'react';
import { Megaphone, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

export const GlobalBanner = () => {
 const [banner, setBanner] = useState('');
 const [isVisible, setIsVisible] = useState(false);
 const [isDismissed, setIsDismissed] = useState(false);

 useEffect(() => {
 // Check if dismissed in this session or permanently
 const dismissedBanner = sessionStorage.getItem('dismissed_banner') || localStorage.getItem('dismissed_banner');

 apiFetch('/public/site-config')
 .then(data => {
 if (data.globalBannerActive && data.globalBanner) {
 if (dismissedBanner !== data.globalBanner) {
 setBanner(data.globalBanner);
 setIsVisible(true);
 }
 }
 })
 .catch(() => {});
 }, []);

 if (!isVisible || isDismissed) return null;

 const handleDismiss = () => {
 sessionStorage.setItem('dismissed_banner', banner);
 localStorage.setItem('dismissed_banner', banner);
 setIsDismissed(true);
 };

 return (
 <div className="w-full bg-[var(--bg-deep)] border-b border-[var(--border)] text-[var(--text-primary)] sticky top-0 z-[100]">
 <div className="max-w-7xl mx-auto flex items-center justify-between px-4 md:px-8 py-2 gap-3">
 <div className="flex items-center gap-2.5 min-w-0">
 <Megaphone className="h-4 w-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} aria-hidden="true" />
 <p className="text-[13px] font-normal text-[var(--text-secondary)] truncate">
 {banner}
 </p>
 </div>

 <button
 type="button"
 onClick={handleDismiss}
 aria-label="Dismiss banner"
 className="shrink-0 p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-colors duration-150"
 >
 <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
 </button>
 </div>
 </div>
 );
};

export default GlobalBanner;
