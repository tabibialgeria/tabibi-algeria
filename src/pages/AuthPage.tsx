import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  sendPasswordResetEmail
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import { LogIn, User as UserIcon, Briefcase, ChevronRight, AlertCircle, Mail, Lock, Eye, EyeOff, ArrowRight, ArrowLeft, CheckCircle, Phone, Home } from 'lucide-react';
import TabibiLogo from '../components/TabibiLogo';
import toast from 'react-hot-toast';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import firebaseConfig from '../../firebase-applet-config.json';

export default function AuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'signup' }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/dashboard';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => setResendTimer(prev => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  // Redirect if already logged in
  useEffect(() => {
    if (auth.currentUser) {
      navigate(redirectPath);
    }
  }, [navigate, redirectPath]);

  // Sync authMode state when initialMode prop changes
  useEffect(() => {
    setAuthMode(initialMode);
    setError(null);
  }, [initialMode]);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    const provider = new GoogleAuthProvider();
    
    try {
      const result = await signInWithPopup(auth, provider);
      if (result.user) {
        toast.success(t('login_success'));
        navigate(redirectPath);
      }
    } catch (err: any) {
      // Don't log or show error if user just closed the popup
      if (err.code === 'auth/popup-closed-by-user') {
        return;
      }

      console.error("Auth error:", err);
      let msg = t('auth_error');
      if (err.code === 'auth/popup-blocked') {
        msg = t('popup_blocked');
      } else {
        msg = `${t('auth_error')} (${err.code})`;
      }
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedPassword) {
      setError(t('fill_all_fields'));
      return;
    }

    if (trimmedPassword.length < 6) {
      setError(t('password_min_length'));
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, trimmedEmail, trimmedPassword);
        toast.success(t('login_success'));
      } else {
        const { user } = await createUserWithEmailAndPassword(auth, trimmedEmail, trimmedPassword);
        // Step: Confirmation (Email Verification)
        try {
          const { sendEmailVerification } = await import('firebase/auth');
          await sendEmailVerification(user);
          toast.success(t('verification_email_sent'));
        } catch (vErr) {
          console.error("Verification email failed:", vErr);
        }
        toast.success(t('signup_success'));
      }
      navigate(redirectPath);
    } catch (err: any) {
      console.error("Email auth error:", err);
      const errorCode = err.code || (err.message?.includes('(') ? err.message.split('(')[1].split(')')[0] : '');
      let msg = t('auth_error');
      
      if (errorCode === 'auth/user-not-found' || 
          errorCode === 'auth/wrong-password' || 
          errorCode === 'auth/invalid-credential' ||
          errorCode === 'invalid-credential') {
        msg = t('invalid_credentials');
      } else if (errorCode === 'auth/email-already-in-use') {
        msg = t('email_already_in_use');
      } else if (errorCode === 'auth/invalid-email') {
        msg = t('invalid_email');
      } else if (errorCode === 'auth/operation-not-allowed') {
        msg = t('email_auth_not_enabled');
      } else if (errorCode === 'auth/too-many-requests') {
        msg = t('too_many_requests');
      } else {
        msg = `${t('auth_error')} (${errorCode || err.message})`;
      }
      
      // If it's a configuration error, we provide extra info
      if (errorCode === 'auth/operation-not-allowed' || errorCode === 'auth/invalid-credential' || errorCode === 'invalid-credential') {
        console.warn("If you are the developer, make sure to enable 'Email/Password' in the Firebase Console: https://console.firebase.google.com/project/" + firebaseConfig.projectId + "/authentication/providers");
        if (process.env.NODE_ENV !== 'production') {
          msg += " (Developer: Check Firebase Console)";
        }
      }
      
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError(t('enter_email_first'));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
      toast.success(t('reset_link_sent'));
    } catch (err: any) {
      console.error("Reset error:", err);
      let msg = t('reset_link_failed');
      if (err.code === 'auth/user-not-found') {
        msg = t('email_not_registered');
      } else if (err.code === 'auth/invalid-email') {
        msg = t('invalid_email');
      }
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[90vh] flex items-center justify-center p-4">
      <div className="max-w-5xl w-full grid lg:grid-cols-2 bg-white dark:bg-slate-900 rounded-[3rem] shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 transition-all">
        {/* Left Side: Branding */}
        <div className="bg-brand-primary p-12 text-white flex flex-col justify-between relative overflow-hidden hidden lg:flex">
          <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-brand-secondary/20 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2" />
          
          <div className="relative z-10">
            <TabibiLogo size="md" variant="white" />
            <h1 className="text-5xl font-black mt-10 mb-6 leading-tight">
              {t('auth_title')}
            </h1>
            <p className="text-white/80 font-bold text-xl leading-relaxed max-w-sm">
              {t('auth_subtitle')}
            </p>
          </div>

          <div className="relative z-10 space-y-4">
             <div className="flex items-center gap-4 p-5 bg-white/10 rounded-[2rem] backdrop-blur-md border border-white/5">
                <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center font-black">1</div>
                <p className="font-bold text-lg">{t('verified_numbers')}</p>
             </div>
             <div className="flex items-center gap-4 p-5 bg-white/10 rounded-[2rem] backdrop-blur-md border border-white/5">
                <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center font-black">2</div>
                <p className="font-bold text-lg">{t('accurate_location')}</p>
             </div>
          </div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="p-8 md:p-16 flex flex-col justify-center">
          <div className="mb-10 text-center">
            <div className="w-20 h-20 bg-brand-primary/10 rounded-3xl flex items-center justify-center text-brand-primary mx-auto mb-6">
              <LogIn size={40} />
            </div>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-3">
              {authMode === 'login' ? t('login') : t('signup_with_email')}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 font-bold mb-8">
              {t('tabibi_tagline')}
            </p>
          </div>

          <motion.div
            key="email-auth"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <form onSubmit={handleEmailAuth} className="space-y-4">
              {error && (
                <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-2xl border border-red-100 dark:border-red-900/30 flex items-center gap-3 font-bold text-sm text-center justify-center">
                  <AlertCircle size={20} className="shrink-0" />
                  {error}
                </div>
              )}

              {resetSent && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl border border-emerald-100 dark:border-emerald-900/30 flex items-center gap-3 font-bold text-sm text-center justify-center">
                  <CheckCircle size={20} className="shrink-0" />
                  {t('reset_sent_msg')}
                </div>
              )}

              <div className="space-y-4">
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-brand-primary transition-colors">
                    <Mail size={20} />
                  </div>
                  <input
                    type="email"
                    required
                    onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                    onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                    placeholder={t('email_placeholder')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-14 pr-6 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/30 focus:bg-white dark:focus:bg-slate-800 outline-none rounded-[2rem] font-bold transition-all text-slate-900 dark:text-white"
                  />
                </div>

                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-brand-primary transition-colors">
                    <Lock size={20} />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                    onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                    placeholder={t('password')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-14 pr-14 py-5 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/30 focus:bg-white dark:focus:bg-slate-800 outline-none rounded-[2rem] font-bold transition-all text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-5 flex items-center text-slate-400 hover:text-brand-primary transition-colors"
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
                
                {authMode === 'login' && (
                  <div className="flex justify-end px-2">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-xs font-black text-slate-400 hover:text-brand-primary transition-colors uppercase tracking-widest"
                    >
                      {t('forgot_password')}
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-5 bg-brand-primary text-white rounded-[2rem] font-black text-lg relative flex items-center justify-center hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-brand-primary/20 disabled:opacity-50"
              >
                {loading ? (
                  <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>{authMode === 'login' ? t('login') : t('signup_with_email')}</span>
                    <div className={`absolute ${i18n.language === 'ar' ? 'left-8' : 'right-8'} top-1/2 -translate-y-1/2`}>
                      <ArrowLeft size={20} className="rtl:rotate-180" />
                    </div>
                  </>
                )}
              </button>
            </form>
          </motion.div>

          <div className="my-8 flex items-center gap-4">
            <div className="flex-grow h-px bg-slate-100 dark:bg-slate-800" />
            <span className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('or')}</span>
            <div className="flex-grow h-px bg-slate-100 dark:bg-slate-800" />
          </div>

          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-5 bg-white dark:bg-slate-900 border-2 border-slate-100 dark:border-slate-800 rounded-[2rem] font-black text-slate-700 dark:text-slate-300 flex items-center justify-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {t('login_with_google')}
          </button>

          <div className="mt-10 text-center space-y-4">
            <button
              onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
              className="text-sm font-black text-brand-primary hover:underline hover:underline-offset-4 block w-full"
            >
              {authMode === 'login' ? t('no_account') : t('have_account')}{' '}
              {authMode === 'login' ? t('signup_with_email') : t('login_with_email')}
            </button>
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-4 items-center">
               <Link 
                 to="/register" 
                 className="text-xs font-black text-slate-400 hover:text-brand-secondary transition-colors inline-flex items-center gap-2 uppercase tracking-widest"
               >
                 <Briefcase size={14} />
                 {t('register_clinic_cta')}
               </Link>
               <Link 
                 to="/" 
                 className="text-xs font-black text-brand-primary hover:text-brand-primary/80 transition-all inline-flex items-center gap-2 uppercase tracking-widest"
               >
                 <Home size={14} />
                 {t('back_to_home')}
               </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
