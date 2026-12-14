import React, { FormEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Apple, ArrowLeft, ArrowRight, Building2, Eye, EyeOff, Facebook, LockKeyhole, Mail, ShieldCheck, UserRound, X } from 'lucide-react';
import { ConnectfyLogo } from './UTestLogo';
import heroImage from '../../hero image2.png';

interface LoginPageProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onSignUp: (name: string, email: string, password: string, accountType: 'tester' | 'client', organizationName: string) => Promise<void>;
  onGoogleAuth: (intent: 'login' | 'signup', accountType: 'tester' | 'client', organizationName: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onBackToLanding: () => void;
  initialMode?: 'login' | 'signup';
  initialAccountType?: 'tester' | 'client';
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin, onSignUp, onGoogleAuth, onResetPassword, onBackToLanding, initialMode = 'login', initialAccountType = 'tester' }) => {
  const pageRef = useRef<HTMLDivElement>(null);
  const [isSignUp, setIsSignUp] = useState(initialMode === 'signup');
  const [name, setName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [accountType, setAccountType] = useState<'tester' | 'client'>(initialAccountType);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);

  useLayoutEffect(() => {
    const resetScroll = () => {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      pageRef.current?.scrollIntoView({ block: 'start' });
    };

    resetScroll();
    const frameId = window.requestAnimationFrame(resetScroll);
    const timeoutIdA = window.setTimeout(resetScroll, 60);
    const timeoutIdB = window.setTimeout(resetScroll, 220);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutIdA);
      window.clearTimeout(timeoutIdB);
    };
  }, [isSignUp]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (isSignUp && !name.trim()) {
      setError('Enter your name to create an account.');
      return;
    }
    if (isSignUp && accountType === 'client' && !organizationName.trim()) {
      setError('Enter your organization name to create an account.');
      return;
    }
    if (isSignUp && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      if (isSignUp) await onSignUp(name.trim(), email.trim(), password, accountType, organizationName.trim());
      else await onLogin(email.trim(), password);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email.trim() || !email.includes('@')) {
      setError('Enter your email address first.');
      return;
    }
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      await onResetPassword(email.trim());
      setMessage('Password reset instructions have been sent to your email.');
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to send reset instructions.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (isSignUp && accountType === 'client' && !organizationName.trim()) {
      setError('Enter your organization name to create an account.');
      return;
    }
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      await onGoogleAuth(isSignUp ? 'signup' : 'login', accountType, organizationName.trim());
    } catch (googleError) {
      setError(googleError instanceof Error ? googleError.message : 'Unable to continue with Google.');
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    setShowEmailForm(isSignUp && window.matchMedia('(min-width: 641px)').matches);
  }, [isSignUp]);

  return (
    <div ref={pageRef} className="login-page login-page-fiverr min-h-screen">
      <section className="login-overlay-card" role="dialog" aria-modal="true" aria-label={isSignUp ? 'Create account' : 'Sign in'}>
        <aside className="login-overlay-left" aria-hidden="true">
          <h2>Success starts here</h2>
          <ul>
            <li>Over 700 categories</li>
            <li>Quality work done faster</li>
            <li>Access to talent and businesses across the globe</li>
          </ul>
          <img src={heroImage} alt="" className="login-overlay-left-image" />
        </aside>
        <div className="login-overlay-right">
          <div className="login-brand-row">
            <ConnectfyLogo size="sm" />
            <button type="button" onClick={onBackToLanding} className="login-back-button"><ArrowLeft /> Back to home</button>
            <button type="button" onClick={onBackToLanding} className="login-mobile-close" aria-label="Close sign in">
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="login-heading">
            <h1>{isSignUp ? accountType === 'client' ? 'Join as an organization' : 'Join Trainluna' : 'Sign in to your account'}</h1>
            <p>{isSignUp ? 'Already have an account?' : `Don’t have an account?`} <button type="button" className="login-link" onClick={() => { setIsSignUp(!isSignUp); setError(''); setMessage(''); }}>{isSignUp ? 'Sign in here' : 'Join here'}</button></p>
          </div>

          {isSignUp && <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1" aria-label="Choose account type">
            <button type="button" onClick={() => setAccountType('tester')} aria-pressed={accountType === 'tester'} className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-xs font-bold transition ${accountType === 'tester' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}><UserRound className="h-4 w-4" />Freelancer</button>
            <button type="button" onClick={() => setAccountType('client')} aria-pressed={accountType === 'client'} className={`flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-xs font-bold transition ${accountType === 'client' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}><Building2 className="h-4 w-4" />Organization</button>
          </div>}

          <button
            type="button"
            onClick={() => void handleGoogleAuth()}
            disabled={isSubmitting}
            className="login-social-button login-google-button"
          >
            <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" transform="translate(0 4)" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.05 46.98 31.89 46.98 24.55Z" />
              <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.88.93 7.57 2.56 10.78l7.97-6.19Z" transform="translate(0 4)" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" transform="translate(0 -4)" />
            </svg>
            {isSubmitting ? 'Connecting to Google…' : 'Continue with Google'}
          </button>

          <button
            type="button"
            className="login-social-button login-email-choice"
            onClick={() => setShowEmailForm((previous) => !previous)}
          >
            <Mail />
            <span className="login-email-choice-desktop">Continue with email/username</span>
            <span className="login-email-choice-mobile">{isSignUp ? 'Sign up using email' : 'Sign in using email'}</span>
          </button>

          <div className="login-divider" aria-hidden="true">
            <span>or</span>
          </div>

          {!showEmailForm && (
            <div className="login-alt-providers">
              <button type="button"><Apple /> Apple</button>
              <button type="button"><Facebook /> Facebook</button>
            </div>
          )}

          {showEmailForm && (
            <form onSubmit={handleSubmit} className="login-form">
              {isSignUp && <label>
                Full name
                <span className="login-input-wrap"><input type="text" value={name} onChange={event => setName(event.target.value)} placeholder="Your full name" autoComplete="name" /></span>
              </label>}
              {isSignUp && accountType === 'client' && <label>
                Organization name
                <span className="login-input-wrap"><Building2 /><input type="text" value={organizationName} onChange={event => setOrganizationName(event.target.value)} placeholder="Your company or organization" autoComplete="organization" /></span>
              </label>}
              <label>
                Email address
                <span className="login-input-wrap"><Mail /><input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" autoComplete="email" /></span>
              </label>
              {isSignUp && <label>
                Confirm password
                <span className="login-input-wrap"><LockKeyhole /><input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Repeat your password" autoComplete="new-password" /></span>
              </label>}
              <label>
                Password
                <span className="login-input-wrap"><LockKeyhole /><input type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff /> : <Eye />}</button></span>
              </label>
              {error && <p className="login-error" role="alert">{error}</p>}
              {message && <p className="login-success" role="status">{message}</p>}
              {!isSignUp && <div className="login-options"><label className="login-checkbox"><input type="checkbox" /> Keep me signed in</label><button type="button" className="login-link" onClick={handleResetPassword}>Forgot password?</button></div>}
              <button type="submit" className="login-submit" disabled={isSubmitting}>{isSubmitting ? 'Please wait...' : isSignUp ? 'Create account' : 'Sign in'} {!isSubmitting && <ArrowRight />}</button>
            </form>
          )}

          <div className="login-trust"><ShieldCheck /> Secure workspace access for testers, clients, and operations teams.</div>
          <p className="login-mobile-legal">
            By continuing, you agree to Trainluna’s <a href="/terms">Terms of Service</a> and acknowledge our <a href="/privacy">Privacy Policy</a>.
          </p>
        </div>
      </section>
    </div>
  );
};
