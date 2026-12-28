import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MailCheck,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {auth} from '../lib/firebase';
import {
  getPortalName,
  getUserProfileOnce,
  loadPendingPortalRole,
  savePendingPortalRole,
} from '../lib/firestore';
import type {UserRole} from '../types';

type PortalMode = 'login' | 'signup' | 'verify' | 'forgot';

interface JoinPortalPageProps {
  initialMode?: 'login' | 'signup';
  initialPortal?: UserRole;
  unverifiedUser?: User | null;
  onAuthSuccess: (verifiedUser: User, portalRole: UserRole) => void;
  onPortalCheckChange?: (pending: boolean) => void;
  onSignedOut?: () => void;
}

const RESEND_COOLDOWN_SECONDS = 60;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return '';
}

function mapFirebaseAuthError(err: unknown, fallback: string): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in or resetting your password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/too-many-requests':
      return 'Too many requests in a short time. Please wait a minute and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    default:
      return fallback;
  }
}

export function JoinPortalPage({
  initialMode = 'login',
  initialPortal = 'seeker',
  unverifiedUser = null,
  onAuthSuccess,
  onPortalCheckChange,
  onSignedOut,
}: JoinPortalPageProps) {
  const [mode, setMode] = useState<PortalMode>(unverifiedUser ? 'verify' : initialMode);
  const [portalRole, setPortalRole] = useState<UserRole>(() => {
    if (unverifiedUser) {
      return loadPendingPortalRole(unverifiedUser.uid) ?? initialPortal;
    }
    return initialPortal;
  });
  const [pendingUser, setPendingUser] = useState<User | null>(unverifiedUser);
  const [mismatchRole, setMismatchRole] = useState<UserRole | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState(unverifiedUser?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [resendCooldown, setResendCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(
    unverifiedUser?.email
      ? `Your email (${unverifiedUser.email}) is not verified yet. Open the link we sent to your inbox to activate your account.`
      : '',
  );

  const lastFocusCheckRef = useRef(0);
  const portalName = getPortalName(portalRole);

  // Sync if parent passes an unverified Firebase user (e.g. page reload while unverified)
  useEffect(() => {
    if (unverifiedUser && !unverifiedUser.emailVerified) {
      setPendingUser(unverifiedUser);
      setEmail(unverifiedUser.email ?? '');
      const savedRole = loadPendingPortalRole(unverifiedUser.uid);
      if (savedRole) {
        setPortalRole(savedRole);
      }
      setMode('verify');
    }
  }, [unverifiedUser]);

  // Tick 60-second resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown > 0]);

  const checkVerificationStatus = useCallback(
    async (silentIfUnverified: boolean) => {
      const targetUser = auth.currentUser ?? pendingUser;
      if (!targetUser) {
        if (!silentIfUnverified) {
          setError('Your session expired. Please log in again to verify your email.');
          setMode('login');
        }
        return;
      }

      if (!silentIfUnverified) {
        setCheckingVerification(true);
        setError('');
        setSuccess('');
      }

      try {
        await reload(targetUser);
        const refreshed = auth.currentUser ?? targetUser;
        if (refreshed.emailVerified) {
          // Force-refresh ID token so Firestore rules immediately see email_verified=true
          await refreshed.getIdToken(true).catch(() => {});
          const savedRole = loadPendingPortalRole(refreshed.uid) ?? portalRole;
          setPassword('');
          onAuthSuccess(refreshed, savedRole);
          return;
        }
        if (!silentIfUnverified) {
          setError(
            'Your email is not verified yet. Please click the verification link in your inbox (check Spam or Promotions too) and try again.',
          );
        }
      } catch (err) {
        if (!silentIfUnverified) {
          setError(
            mapFirebaseAuthError(
              err,
              'Could not check verification status right now. Please try again.',
            ),
          );
        }
      } finally {
        if (!silentIfUnverified) {
          setCheckingVerification(false);
        }
      }
    },
    [pendingUser, portalRole, onAuthSuccess],
  );

  // Automatically re-check verification when returning from the email tab
  useEffect(() => {
    if (mode !== 'verify') return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusCheckRef.current < 4000) return;
      lastFocusCheckRef.current = now;
      void checkVerificationStatus(true);
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [mode, checkVerificationStatus]);

  const switchMode = (nextMode: PortalMode) => {
    setMode(nextMode);
    setError('');
    setSuccess('');
    setMismatchRole(null);
  };

  const selectPortal = (nextRole: UserRole) => {
    setPortalRole(nextRole);
    setError('');
    setSuccess('');
    setMismatchRole(null);
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(trimmedEmail) || !password) {
      setError('Email or password is incorrect.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');
    setMismatchRole(null);
    onPortalCheckChange?.(true);

    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await reload(cred.user);
      const refreshed = auth.currentUser ?? cred.user;

      if (!refreshed.emailVerified) {
        onPortalCheckChange?.(false);
        setPendingUser(refreshed);
        setPassword('');
        setMode('verify');
        setSuccess(
          `Your email (${refreshed.email ?? trimmedEmail}) is not verified yet. Open the verification link in your inbox, or click Resend Verification Email below.`,
        );
        return;
      }

      await refreshed.getIdToken(true).catch(() => {});

      // Verify that the account matches the selected portal (iSeek vs iHire)
      const existingProfile = await getUserProfileOnce(refreshed.uid).catch(() => null);
      if (existingProfile && existingProfile.role !== portalRole) {
        const registeredPortal = getPortalName(existingProfile.role);
        await signOut(auth).catch(() => {});
        onPortalCheckChange?.(false);
        onSignedOut?.();
        setMismatchRole(existingProfile.role);
        setError(
          `This email is registered under ${registeredPortal}. Please switch to the ${registeredPortal} portal to log in.`,
        );
        return;
      }

      const resolvedRole =
        existingProfile?.role ?? loadPendingPortalRole(refreshed.uid) ?? portalRole;
      setPassword('');
      onAuthSuccess(refreshed, resolvedRole);
    } catch (err) {
      onPortalCheckChange?.(false);
      setError(mapFirebaseAuthError(err, 'Email or password is incorrect.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');
    setMismatchRole(null);

    try {
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      savePendingPortalRole(cred.user.uid, portalRole);
      await updateProfile(cred.user, {displayName: trimmedName}).catch(() => {});
      setPendingUser(cred.user);
      setEmail(trimmedEmail);
      setPassword('');

      try {
        await sendEmailVerification(cred.user);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setSuccess(
          `We sent a verification link to ${trimmedEmail} for your ${portalName} account. Please click the link in your inbox (check Spam or Promotions too), then return here.`,
        );
      } catch (sendErr) {
        setError(
          mapFirebaseAuthError(
            sendErr,
            'Your account was created, but we could not send the verification email yet. Please click Resend Verification Email.',
          ),
        );
      }

      setMode('verify');
    } catch (err) {
      setError(
        mapFirebaseAuthError(err, 'Unable to create your account right now. Please try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    const targetUser = auth.currentUser ?? pendingUser;
    if (!targetUser || resendCooldown > 0 || resending) return;

    setResending(true);
    setError('');
    setSuccess('');

    try {
      await reload(targetUser);
      const refreshed = auth.currentUser ?? targetUser;
      if (refreshed.emailVerified) {
        await refreshed.getIdToken(true).catch(() => {});
        const savedRole = loadPendingPortalRole(refreshed.uid) ?? portalRole;
        onAuthSuccess(refreshed, savedRole);
        return;
      }

      await sendEmailVerification(refreshed);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setSuccess(
        `A fresh verification link was sent to ${refreshed.email ?? email}. Please check your inbox and Spam folder.`,
      );
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      if (code === 'auth/too-many-requests') {
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
      }
      setError(
        mapFirebaseAuthError(
          err,
          'Could not resend the verification email right now. Please try again shortly.',
        ),
      );
    } finally {
      setResending(false);
    }
  };

  const handleUseDifferentAccount = async () => {
    await signOut(auth).catch(() => {});
    setPendingUser(null);
    setPassword('');
    setResendCooldown(0);
    setError('');
    setSuccess('');
    setMode('login');
    onSignedOut?.();
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setSuccess(
        `If an account exists for ${trimmedEmail}, we sent a password reset link. Check your inbox and Spam or Promotions folder.`,
      );
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      // Avoid disclosing whether an email address is registered
      if (code === 'auth/user-not-found') {
        setSuccess(
          `If an account exists for ${trimmedEmail}, we sent a password reset link. Check your inbox and Spam or Promotions folder.`,
        );
      } else {
        setError(
          mapFirebaseAuthError(
            err,
            'Could not send a password reset link right now. Please try again.',
          ),
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeEmail = pendingUser?.email ?? email;

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <p className="text-sm font-medium text-[#2f3b56]">iSeek &amp; iHire Portals</p>
          <h1 className="mt-2 font-display text-4xl font-medium leading-tight tracking-tight text-[#1f2024] sm:text-5xl">
            Two focused portals, one trusted platform.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#5a5e68]">
            Choose <span className="font-medium text-[#1f2024]">iSeek</span> to search roles
            and share your resume with hiring teams, or{' '}
            <span className="font-medium text-[#1f2024]">iHire</span> to post jobs and review
            candidate resumes.
          </p>

          <div className="mt-8 space-y-5 rounded-3xl bg-[#e9eef7] p-7">
            <div className="flex items-start gap-3">
              <Search className="mt-0.5 h-5 w-5 shrink-0 text-[#2f3b56]" />
              <div>
                <h2 className="font-display text-lg font-medium text-[#1f2024]">
                  iSeek — For job seekers
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#464a54]">
                  Upload your resume once. Only you and verified iHire hiring teams can view
                  it when sharing is turned on.
                </p>
              </div>
            </div>
            <div className="border-t border-[#d4dceb] pt-5 flex items-start gap-3">
              <Briefcase className="mt-0.5 h-5 w-5 shrink-0 text-[#2f3b56]" />
              <div>
                <h2 className="font-display text-lg font-medium text-[#1f2024]">
                  iHire — For hiring teams
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#464a54]">
                  Publish open roles, rank incoming applicants, and browse shared resumes from
                  verified iSeek candidates.
                </p>
              </div>
            </div>
            <div className="border-t border-[#d4dceb] pt-5 flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2f3b56]" />
              <div>
                <h2 className="font-display text-lg font-medium text-[#1f2024]">
                  Verified email access
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[#464a54]">
                  Both portals require a verified email address and protect access with role
                  rules inside Firestore.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-[#e6e2dc] bg-white p-6 sm:p-9 lg:col-span-7">
          {(mode === 'login' || mode === 'signup') && (
            <div className="mb-6 space-y-5">
              <div>
                <span className="block text-xs font-medium text-[#5a5e68]">
                  Choose your portal
                </span>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Account portal">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={portalRole === 'seeker'}
                    onClick={() => selectPortal('seeker')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
                      portalRole === 'seeker'
                        ? 'border-[#2f3b56] bg-[#e9eef7]'
                        : 'border-[#e6e2dc] bg-[#fbf9f7] hover:border-[#cfd8ea]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        portalRole === 'seeker'
                          ? 'bg-[#2f3b56] text-[#fbf9f7]'
                          : 'bg-white text-[#2f3b56]'
                      }`}
                    >
                      <Search className="h-4 w-4" />
                    </span>
                    <div>
                      <span className="block text-sm font-semibold text-[#1f2024]">iSeek</span>
                      <span className="mt-0.5 block text-xs leading-snug text-[#5a5e68]">
                        Find jobs, upload resume &amp; apply
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={portalRole === 'employer'}
                    onClick={() => selectPortal('employer')}
                    className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
                      portalRole === 'employer'
                        ? 'border-[#2f3b56] bg-[#e6f0ec]'
                        : 'border-[#e6e2dc] bg-[#fbf9f7] hover:border-[#cfd8ea]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        portalRole === 'employer'
                          ? 'bg-[#27443c] text-[#fbf9f7]'
                          : 'bg-white text-[#27443c]'
                      }`}
                    >
                      <Briefcase className="h-4 w-4" />
                    </span>
                    <div>
                      <span className="block text-sm font-semibold text-[#1f2024]">iHire</span>
                      <span className="mt-0.5 block text-xs leading-snug text-[#5a5e68]">
                        Post roles &amp; view seeker resumes
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              <div className="inline-flex rounded-xl bg-[#f1ede7] p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-lg px-5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-[#1f2024] shadow-sm'
                      : 'text-[#5a5e68] hover:text-[#1f2024]'
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`rounded-lg px-5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-white text-[#1f2024] shadow-sm'
                      : 'text-[#5a5e68] hover:text-[#1f2024]'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </div>
          )}

          {/* -------------------- LOGIN FORM -------------------- */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} noValidate>
              <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                Log in to {portalName}
              </h2>
              <p className="mt-1.5 text-sm text-[#5a5e68]">
                {portalRole === 'employer'
                  ? 'Access your hiring dashboard, job posts, and shared candidate resumes.'
                  : 'Access your job applications, saved roles, and resume settings.'}
              </p>

              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-[#1f2024]">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-[#1f2024]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#2f3b56] underline-offset-4 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative mt-1.5">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] pl-3.5 pr-11 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#5a5e68] transition-colors hover:text-[#1f2024]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {success && (
                <p className="mt-5 flex items-start gap-2 rounded-xl bg-[#e6f0ec] px-4 py-3 text-xs font-medium text-[#27443c]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </p>
              )}

              {error && (
                <div
                  className="mt-5 rounded-xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
                  role="alert"
                >
                  <p>{error}</p>
                  {mismatchRole && (
                    <button
                      type="button"
                      onClick={() => {
                        setPortalRole(mismatchRole);
                        setMismatchRole(null);
                        setError('');
                      }}
                      className="mt-2 inline-flex items-center rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#2f3b56] hover:bg-[#fbf9f7]"
                    >
                      Switch to {getPortalName(mismatchRole)} portal
                    </button>
                  )}
                </div>
              )}

              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#2f3b56] px-8 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Signing in...' : `Log In to ${portalName}`}
                </button>

                <p className="text-sm text-[#5a5e68]">
                  New to HireAI?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-medium text-[#2f3b56] underline-offset-4 hover:underline"
                  >
                    Sign up
                  </button>
                </p>
              </div>
            </form>
          )}

          {/* -------------------- SIGNUP FORM -------------------- */}
          {mode === 'signup' && (
            <form onSubmit={handleSignupSubmit} noValidate>
              <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                Create your {portalName} account
              </h2>
              <p className="mt-1.5 text-sm text-[#5a5e68]">
                {portalRole === 'employer'
                  ? 'Register as an iHire employer to post roles and review shared iSeek resumes.'
                  : 'Register as an iSeek candidate to upload your resume and apply directly.'}
              </p>

              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="signup-name" className="block text-xs font-medium text-[#1f2024]">
                    Full name
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="signup-email" className="block text-xs font-medium text-[#1f2024]">
                    Email address
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-xs font-medium text-[#1f2024]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] pl-3.5 pr-11 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#5a5e68] transition-colors hover:text-[#1f2024]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <p
                  className="mt-5 rounded-xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#2f3b56] px-8 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Creating account...' : `Join ${portalName} & Verify`}
                </button>

                <p className="text-sm text-[#5a5e68]">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-medium text-[#2f3b56] underline-offset-4 hover:underline"
                  >
                    Log in
                  </button>
                </p>
              </div>
            </form>
          )}

          {/* -------------------- VERIFY EMAIL LINK VIEW -------------------- */}
          {mode === 'verify' && (
            <div>
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e9eef7] text-[#2f3b56]">
                  <MailCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                    Verify your email
                  </h2>
                  <p className="mt-1 text-sm text-[#5a5e68]">
                    We sent a verification link to{' '}
                    <span className="font-medium text-[#1f2024] break-all">{activeEmail}</span>.
                  </p>
                </div>
              </div>

              <ol className="mt-6 space-y-2.5 rounded-2xl bg-[#fbf9f7] p-5 text-sm text-[#464a54]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e9eef7] font-mono text-[11px] font-medium text-[#2f3b56]">
                    1
                  </span>
                  <span>Open your email inbox (check Spam or Promotions if you don’t see it).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e9eef7] font-mono text-[11px] font-medium text-[#2f3b56]">
                    2
                  </span>
                  <span>Click the verification link to confirm your address.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e9eef7] font-mono text-[11px] font-medium text-[#2f3b56]">
                    3
                  </span>
                  <span>Return here and press the button below to enter your dashboard.</span>
                </li>
              </ol>

              {success && (
                <p className="mt-5 flex items-start gap-2 rounded-xl bg-[#e6f0ec] px-4 py-3 text-xs font-medium text-[#27443c]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </p>
              )}

              {error && (
                <p
                  className="mt-5 rounded-xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => void checkVerificationStatus(false)}
                  disabled={checkingVerification}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#2f3b56] px-7 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60 whitespace-nowrap"
                >
                  {checkingVerification && <Loader2 className="h-4 w-4 animate-spin" />}
                  {checkingVerification ? 'Checking...' : "I've Verified My Email"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={resendCooldown > 0 || resending}
                  className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-[#e6e2dc] bg-white px-5 text-sm font-medium text-[#1f2024] transition-colors hover:bg-[#f4f1ec] disabled:opacity-55 whitespace-nowrap"
                >
                  {resending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : 'Resend Verification Email'}
                </button>
              </div>

              <div className="mt-5 border-t border-[#efeae3] pt-4 text-center sm:text-left">
                <button
                  type="button"
                  onClick={() => void handleUseDifferentAccount()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5a5e68] transition-colors hover:text-[#1f2024]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Use a different account
                </button>
              </div>
            </div>
          )}

          {/* -------------------- FORGOT PASSWORD VIEW -------------------- */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} noValidate>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5a5e68] hover:text-[#1f2024]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Log In
              </button>

              <div className="mt-5 flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#e9eef7] text-[#2f3b56]">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-medium text-[#1f2024]">
                    Forgot your password?
                  </h2>
                  <p className="mt-1 text-sm text-[#5a5e68]">
                    Enter your registered email and we’ll send a secure password reset link.
                  </p>
                </div>
              </div>

              <div className="mt-6">
                <label htmlFor="forgot-email" className="block text-xs font-medium text-[#1f2024]">
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#dfd9d0] bg-[#fbf9f7] px-3.5 text-sm text-[#1f2024] placeholder:text-[#989ca5]"
                  required
                />
              </div>

              {success && (
                <p className="mt-5 flex items-start gap-2 rounded-xl bg-[#e6f0ec] px-4 py-3 text-xs font-medium text-[#27443c]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{success}</span>
                </p>
              )}

              {error && (
                <p
                  className="mt-5 rounded-xl bg-[#f6e9e6] px-4 py-3 text-xs font-medium text-[#6e2f27]"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#2f3b56] px-8 text-sm font-medium text-[#fbf9f7] transition-colors hover:bg-[#222b40] disabled:opacity-60 sm:w-auto"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Sending link...' : 'Send Reset Link'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
