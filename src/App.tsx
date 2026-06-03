import React, { useEffect, useState, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Toaster } from 'react-hot-toast';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { LogIn, LogOut, User as UserIcon, Shield, Menu, X, ChevronRight, Sun, Moon, Globe, MapPin, Phone } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import TabibiLogo from './components/TabibiLogo';
import PageLoader from './components/PageLoader';

// Lazy load pages
const HomePage = lazy(() => import('./pages/HomePage'));
const DoctorDetailsPage = lazy(() => import('./pages/DoctorDetailsPage'));
const RegisterDoctorPage = lazy(() => import('./pages/RegisterDoctorPage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const DoctorDashboard = lazy(() => import('./pages/DoctorDashboard'));
const AuthPage = lazy(() => import('./pages/AuthPage'));
const ActivationPage = lazy(() => import('./pages/ActivationPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const ScrollToTop = () => {
  const { pathname, hash } = useLocation();
  
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    } else {
      const id = hash.replace('#', '');
      const element = document.getElementById(id);
      if (element) {
        // Use a small timeout to ensure the element is rendered and not covered by any layout shifts
        const timer = setTimeout(() => {
          const headerOffset = 80;
          const elementPosition = element.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
          });
        }, 100);
        return () => clearTimeout(timer);
      }
    }
  }, [pathname, hash]);
  return null;
};

const Navbar = ({ user, isAdmin, onLogout, darkMode, onToggleTheme }: { 
  user: User | null, 
  isAdmin: boolean, 
  onLogout: () => void,
  darkMode: boolean,
  onToggleTheme: () => void
}) => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleLanguage = () => {
    const nextLang = i18n.language === 'ar' ? 'fr' : 'ar';
    i18n.changeLanguage(nextLang);
    document.documentElement.dir = nextLang === 'ar' ? 'rtl' : 'ltr';
  };

  const navLinks = [
    { name: t('home'), path: '/' },
    { name: t('our_specialists'), path: '/#doctors' },
    { name: t('services'), path: '/#services' },
    { name: t('about_platform'), path: '/#about' },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/' && (!location.hash || location.hash === '');
    if (path.startsWith('/#')) return location.hash === path.substring(1);
    return location.pathname === path;
  };

  return (
    <>
      <nav className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-100 dark:border-slate-800 px-4 sm:px-8 py-3 sticky top-0 z-50 transition-colors duration-300 print-hidden">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4 lg:gap-12">
            <button 
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Menu size={24} />
            </button>
            <Link to="/" className="flex items-center gap-2">
              <TabibiLogo size="sm" />
            </Link>
            <div className={`hidden lg:flex gap-8 text-slate-500 dark:text-slate-400 font-bold text-sm uppercase ${i18n.language !== 'ar' ? 'tracking-wide' : ''}`}>
              {navLinks.map((link) => (
                <Link 
                  key={link.path}
                  to={link.path} 
                  className={isActive(link.path) 
                    ? 'text-brand-primary relative after:content-[""] after:absolute after:-bottom-2 after:left-0 after:w-full after:h-1 after:bg-brand-primary after:rounded-full' 
                    : 'hover:text-brand-primary transition-colors'}
                >
                  {link.name}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-3">
            <button 
              onClick={onToggleTheme}
              className="w-10 h-10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-all border border-transparent hover:border-slate-100 dark:hover:border-slate-700"
              title={darkMode ? t('light_mode') : t('dark_mode')}
            >
              {darkMode ? <Sun size={20} /> : <Moon size={20} />}
            </button>

            <button 
              onClick={toggleLanguage}
              className="w-10 h-10 flex items-center justify-center text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-all border border-transparent hover:border-slate-100 dark:hover:border-slate-700"
            >
              {i18n.language === 'ar' ? 'FR' : 'ع'}
            </button>

            {isAdmin && (
              <Link 
                key="admin-link-desktop"
                to="/admin" 
                className="hidden lg:flex items-center gap-2 px-4 py-2 bg-brand-secondary/10 text-brand-secondary rounded-xl hover:bg-brand-secondary/20 transition-all border border-brand-secondary/20 font-black text-xs uppercase"
              >
                <Shield size={16} />
                <span>{t('admin_panel')}</span>
              </Link>
            )}

            {isAdmin && (
              <Link key="admin-link-mobile" to="/admin" className="lg:hidden w-10 h-10 flex items-center justify-center bg-slate-50 dark:bg-slate-800 text-brand-secondary rounded-xl hover:bg-brand-secondary/10 transition-all border border-slate-100 dark:border-slate-700" title={t('admin_panel')}>
                <Shield size={20} />
              </Link>
            )}

            {!isAdmin && !user && (
              <div className="flex items-center gap-2">
                <Link 
                  to="/signup?redirect=/register"
                  className="hidden md:flex px-4 py-2 bg-brand-secondary/10 text-brand-secondary border border-brand-secondary/20 rounded-xl font-black text-xs uppercase hover:bg-brand-secondary/20 transition-all"
                >
                  {t('register_doctor')}
                </Link>
                <Link 
                  to="/login"
                  className="px-4 sm:px-6 py-2 sm:py-2.5 bg-brand-primary text-white rounded-xl sm:rounded-2xl font-black text-xs sm:text-sm shadow-xl shadow-brand-primary/20 hover:shadow-2xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2"
                >
                  <LogIn size={18} className="hidden sm:block" />
                  <span>{t('login')}</span>
                </Link>
              </div>
            )}

            {!isAdmin && user && (
              <div className="flex items-center gap-1 sm:gap-2">
                 <Link to="/dashboard" className="w-10 h-10 flex items-center justify-center bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-all border border-slate-100 dark:border-slate-700">
                   <UserIcon size={20} />
                 </Link>
                <button onClick={onLogout} className="w-10 h-10 flex items-center justify-center bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/40 transition-all border border-red-100/50 dark:border-red-900/30">
                  <LogOut size={20} />
                </button>
              </div>
            )}

            {isAdmin && user && (
               <div className="flex items-center gap-1 sm:gap-2">
                <button onClick={onLogout} className="w-10 h-10 flex items-center justify-center bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/40 transition-all border border-red-100/50 dark:border-red-900/30">
                  <LogOut size={20} />
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile Menu Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60]"
            />
            <motion.div 
              initial={{ x: i18n.language === 'ar' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: i18n.language === 'ar' ? '100%' : '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 bottom-0 left-0 right-0 sm:left-auto sm:right-auto sm:w-80 bg-white dark:bg-slate-900 z-[70] shadow-2xl p-8 flex flex-col"
              dir={i18n.language === 'ar' ? 'rtl' : 'ltr'}
            >
              <div className="flex items-center justify-between mb-12">
                <TabibiLogo size="sm" />
                <div className="flex items-center gap-2">
                  <button 
                    onClick={onToggleTheme}
                    className="w-10 h-10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all border border-slate-100 dark:border-slate-800"
                  >
                    {darkMode ? <Sun size={20} /> : <Moon size={20} />}
                  </button>
                  <button 
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                  >
                    <X size={24} />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                {navLinks.map((link) => (
                  <Link 
                    key={link.path}
                    to={link.path} 
                    onClick={() => setMobileMenuOpen(false)}
                    className={`px-6 py-4 rounded-2xl font-bold text-lg transition-all flex items-center justify-between group ${
                      isActive(link.path) 
                        ? 'bg-brand-primary text-white shadow-lg shadow-brand-primary/20' 
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-brand-primary hover:text-white'
                    }`}
                  >
                    <span>{link.name}</span>
                    <ChevronRight size={20} className={`${isActive(link.path) ? 'opacity-100' : 'opacity-0'} group-hover:opacity-100 transition-all rtl:rotate-180`} />
                  </Link>
                ))}
              </div>

              <div className="mt-auto pt-8 border-t border-slate-100 dark:border-slate-800">
                {!user ? (
                   <div className="flex flex-col gap-3">
                     <Link 
                      to={user ? "/register" : "/signup?redirect=/register"}
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full py-4 bg-brand-secondary/10 text-brand-secondary border border-brand-secondary/20 rounded-2xl font-black flex items-center justify-center gap-3 transition-all"
                    >
                      <UserIcon size={20} />
                      {t('register_doctor')}
                    </Link>
                    <Link 
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="w-full py-4 bg-brand-primary text-white rounded-2xl font-black flex items-center justify-center gap-3 shadow-xl shadow-brand-primary/20"
                    >
                      <LogIn size={20} />
                      {t('login')}
                    </Link>
                   </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {!isAdmin && (
                      <Link 
                        to="/dashboard" 
                        onClick={() => setMobileMenuOpen(false)}
                        className="w-full py-4 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-2xl font-bold flex items-center justify-center gap-3"
                      >
                        <UserIcon size={20} />
                        {t('dashboard')}
                      </Link>
                    )}
                    <button 
                      onClick={() => { onLogout(); setMobileMenuOpen(false); }}
                      className="w-full py-4 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-2xl font-bold flex items-center justify-center gap-3"
                    >
                      <LogOut size={20} />
                      {t('logout')}
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default function App() {
  const { t, i18n } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('darkMode');
      return saved ? JSON.parse(saved) : window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
  });

  useEffect(() => {
    document.documentElement.dir = i18n.language === 'ar' ? 'rtl' : 'ltr';
  }, [i18n.language]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
    try {
      localStorage.setItem('darkMode', JSON.stringify(darkMode));
    } catch (e) {
      // Ignore localStorage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      try {
        setUser(u);
        if (u) {
          // Check if user is admin
          const adminPath = `admins/${u.uid}`;
          try {
            const adminDoc = await getDoc(doc(db, 'admins', u.uid));
            if (adminDoc.exists() || u.email === 'khelifa.learning@gmail.com') {
              setIsAdmin(true);
            } else {
              setIsAdmin(false);
            }
          } catch (error: any) {
            // Silently fallback for known admin email if offline
            if (u.email === 'khelifa.learning@gmail.com') {
              setIsAdmin(true);
            } else if (error?.code === 'unavailable' || error?.message?.includes('offline')) {
              console.warn("Firestore unavailable, using cached/fallback auth state");
              setIsAdmin(false);
            } else {
              handleFirestoreError(error, OperationType.GET, adminPath);
            }
          }
        } else {
          setIsAdmin(false);
        }
      } catch (error) {
        console.error("Auth initialization error:", error);
        setUser(null);
        setIsAdmin(false);
      } finally {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []); // Only run on mount

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  if (loading) {
    return <PageLoader fullScreen={true} />;
  }

  return (
    <BrowserRouter>
      <ScrollToTop />
      <Toaster position="top-center" reverseOrder={false} />
      <div className="min-h-screen flex flex-col bg-brand-surface dark:bg-brand-surface-dark font-sans selection:bg-brand-primary/10 selection:text-brand-primary transition-colors duration-300">
        <Navbar 
          user={user} 
          isAdmin={isAdmin} 
          onLogout={handleLogout} 
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode(prev => !prev)}
        />
        <main className="flex-grow">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<HomePage user={user} isAdmin={isAdmin} />} />
              <Route path="/login" element={<AuthPage initialMode="login" />} />
              <Route path="/signup" element={<AuthPage initialMode="signup" />} />
              <Route path="/doctor/:id" element={<DoctorDetailsPage />} />
              <Route path="/register" element={<RegisterDoctorPage user={user} isAdmin={isAdmin} />} />
              <Route path="/admin" element={isAdmin ? <AdminDashboard /> : <HomePage user={user} isAdmin={isAdmin} />} />
              <Route path="/dashboard" element={user ? <DoctorDashboard isAdmin={isAdmin} /> : <AuthPage />} />
              <Route path="/activate" element={<ActivationPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        <footer className="bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 py-16 transition-colors duration-300 print-hidden">
          <div className="max-w-7xl mx-auto px-4 grid md:grid-cols-4 gap-12">
            <div className="md:col-span-2">
              <Link to="/" className="flex items-center gap-3 mb-6">
                <TabibiLogo size="md" />
              </Link>
              <p className="text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed text-sm font-medium">
                {t('footer_about')}
              </p>
            </div>
            <div>
              <h4 className={`font-black text-slate-900 dark:text-white mb-6 uppercase text-xs ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('footer_links')}</h4>
              <ul className="space-y-4 text-slate-500 dark:text-slate-400 font-bold text-sm">
                <li><Link to="/" className="hover:text-brand-primary transition-colors flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full" />
                  {t('home')}
                </Link></li>
                <li><Link to="/#doctors" className="hover:text-brand-primary transition-colors flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full" />
                  {t('latest_doctors')}
                </Link></li>
                <li><Link to="/#about" className="hover:text-brand-primary transition-colors flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full" />
                  {t('about_platform')}
                </Link></li>
                <li><Link to="/#services" className="hover:text-brand-primary transition-colors flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full" />
                  {t('services')}
                </Link></li>
              </ul>
            </div>
            <div>
              <h4 className={`font-black text-slate-900 dark:text-white mb-6 uppercase text-xs ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('footer_contact')}</h4>
              <ul className="space-y-4 text-slate-500 dark:text-slate-400 font-bold text-sm">
                <li className="flex items-center gap-3">
                   <div className="w-8 h-8 bg-slate-50 dark:bg-slate-800 rounded-lg flex items-center justify-center text-brand-primary">
                     <Globe size={16} />
                   </div>
                   tabibi.algeria@gmail.com
                </li>
                <li className="flex items-center gap-3">
                   <div className="w-8 h-8 bg-slate-50 dark:bg-slate-800 rounded-lg flex items-center justify-center text-brand-primary">
                     <Phone size={16} />
                   </div>
                   <span dir="ltr">0696806032</span>
                </li>
                <li className="flex items-center gap-3">
                   <div className="w-8 h-8 bg-slate-50 dark:bg-slate-800 rounded-lg flex items-center justify-center text-brand-primary">
                     <MapPin size={16} />
                   </div>
                   {t('alger_algeria')}
                </li>
              </ul>
            </div>
          </div>
          <div className="max-w-7xl mx-auto px-4 mt-16 pt-8 border-t border-slate-50 dark:border-slate-800 text-center transition-colors duration-300">
            <p className={`text-slate-400 dark:text-slate-500 text-xs font-black uppercase ${i18n.language !== 'ar' ? 'tracking-[0.3em]' : ''}`}>{t('footer_rights')}</p>
          </div>
        </footer>
      </div>
      <div id="recaptcha-container" style={{ position: 'fixed', bottom: 0, right: 0, opacity: 0, pointerEvents: 'none', zIndex: -1 }}></div>
      <div id="recaptcha-inline-container" style={{ position: 'fixed', bottom: 0, right: 0, opacity: 0, pointerEvents: 'none', zIndex: -1 }}></div>
    </BrowserRouter>
  );
}
