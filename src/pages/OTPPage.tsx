import { useState, useEffect } from 'react';

import { KeyRound, ArrowRight } from 'lucide-react';

const OTPPage = () => {
 const [otp, setOtp] = useState(['', '', '', '', '', '']);
 const [timeLeft, setTimeLeft] = useState(300); // 5 minutes

 useEffect(() => {
 if (timeLeft <= 0) return;
 const timerId = setInterval(() => {
 setTimeLeft((prev) => prev - 1);
 }, 1000);
 return () => clearInterval(timerId);
 }, [timeLeft]);

 const formatTime = (seconds: number) => {
 const mins = Math.floor(seconds / 60);
 const secs = seconds % 60;
 return `${mins}:${secs.toString().padStart(2, '0')}`;
 };

 const handleResend = () => {
 // Add logic to actually call resend API if needed
 setTimeLeft(300);
 };

 const handleChange = (index: number, value: string) => {
 if (value.length > 1) return;
 const newOtp = [...otp];
 newOtp[index] = value;
 setOtp(newOtp);
 
 // Auto focus next
 if (value && index < 5) {
 const nextInput = document.getElementById(`otp-${index + 1}`);
 if (nextInput) nextInput.focus();
 }
 };

 return (
 <div className="flex-grow flex items-center justify-center p-4 py-12">
 <div className="w-full max-w-md">
 <div className="text-center mb-8">
 <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--accent)]/10 border border-[var(--border)] mb-6">
 <KeyRound className="w-8 h-8 text-[var(--accent)]" />
 </div>
 <h1 className="text-3xl font-bold text-[var(--text-primary)] mb-2">Verify Your Email</h1>
 <p className="text-[var(--text-muted)]">
 We've sent a 6-digit verification code to your email address.
 </p>
 {timeLeft > 0 ? (
 <p className="text-sm font-medium text-[var(--accent)] mt-3">
 Code expires in {formatTime(timeLeft)}
 </p>
 ) : (
 <p className="text-sm font-medium text-[var(--semantic-negative)] mt-3">
 Code has expired. Please request a new one.
 </p>
 )}
 </div>

 <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border)] p-6 md:p-8">
 <form className="flex flex-col gap-6" onSubmit={(e) => e.preventDefault()}>
 <div className="flex justify-between gap-2 sm:gap-3">
 {otp.map((digit, index) => (
 <input
 key={index}
 id={`otp-${index}`}
 type="text"
 inputMode="numeric"
 value={digit}
 onChange={(e) => handleChange(index, e.target.value)}
 className="flex-1 min-w-0 max-w-[3rem] h-12 sm:h-14 text-center text-lg sm:text-xl font-bold bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-hover)]"
 maxLength={1}
 />
 ))}
 </div>

 <button type="submit" className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] font-medium transition-colors">
 Verify Account
 <ArrowRight className="w-4 h-4" />
 </button>
 </form>

 <div className="mt-6 text-center">
 <p className="text-sm text-[var(--text-muted)]">
 Didn't receive the code?{' '}
 <button onClick={handleResend} className="text-[var(--accent)] hover:text-[var(--accent)] font-medium transition-colors">
 Resend Code
 </button>
 </p>
 </div>
 </div>
 </div>
 </div>
 );
};

export default OTPPage;
