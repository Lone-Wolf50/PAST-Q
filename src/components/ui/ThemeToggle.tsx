import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { clsx } from 'clsx';

export const ThemeToggle = () => {
 const { theme, toggleTheme } = useTheme();
 const isDark = theme === 'dark';

 return (
 <button
 onClick={toggleTheme}
 className={clsx(
 "relative flex items-center w-16 h-8 rounded-full p-1",
 isDark 
 ? "bg-[var(--bg-surface)]/50 border-[var(--border)]/50" 
 : "bg-blue-100/50 border-white/50 shadow-[inset_0_2px_4px_rgba(0,0,0,0.05)]"
 )}
 style={{
 backdropFilter: 'blur(10px)',
 borderWidth: '1px',
 }}
 >
 {/* Sliding thumb */}
 <div 
 className={clsx(
 "absolute h-6 w-7 rounded-full transition-transform duration-200 ease-out",
 isDark 
 ? "translate-x-7 bg-[var(--bg-surface-2)]/80 shadow-md" 
 : "translate-x-0 bg-white/60 shadow-sm border border-white/80"
 )}
 />

 <div className="flex justify-between items-center w-full px-1 z-10">
 <Sun className={clsx(
 "w-4 h-4", 
 isDark ? "text-[var(--accent)]/50" : "text-[var(--accent)]"
 )} />
 <Moon className={clsx(
 "w-3.5 h-3.5 mr-0.5", 
 isDark ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]/50"
 )} />
 </div>
 </button>
 );
};
