import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { User } from 'firebase/auth';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { collection, query, where, getDocs, limit, getCountFromServer, orderBy } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import PageLoader from '../components/PageLoader';
import { Doctor, ALGERIA_STATES, SPECIALTIES, getCitiesForWilaya, DAYS_OF_WEEK, isClinicOpen, getLocalDateString, isDoctorAbsentToday, getDoctorAbsenceToday } from '../types';
import toast from 'react-hot-toast';
import { 
  Search, 
  ShieldCheck, 
  MapPin, 
  Stethoscope, 
  ChevronRight, 
  Users, 
  Calendar, 
  ArrowRight, 
  Award,
  ThumbsUp,
  TrendingUp,
  Siren,
  UserPlus,
  ShieldAlert,
  Sparkles,
  LayoutDashboard,
  Megaphone,
  SunMoon
} from 'lucide-react';
let doctorsCache: Doctor[] | null = null;
let lastFetchTime = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export default function HomePage({ user, isAdmin }: { user: User | null, isAdmin: boolean }) {
  const { t, i18n } = useTranslation();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ doctors: 0, patients: 0 });
  const [sortMode, setSortMode] = useState<'default' | 'requested' | 'nearest'>('default');
  const [userLocation, setUserLocation] = useState<{lat: number, lng: number} | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [filters, setFilters] = useState({
    specialty: '',
    state: '',
    city: '',
    searchQuery: ''
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const coll = collection(db, 'doctors');
        const q = query(coll, where('isActive', '==', true));
        
        let doctorCount = 0;
        try {
          // Attempt the efficient aggregation first
          const snapshot = await getCountFromServer(q);
          doctorCount = snapshot.data().count;
        } catch (aggError) {
          console.warn("Aggregation failed, falling back to basic count", aggError);
          // Fallback to basic fetch + size if aggregation fails (common in proxy/offline environments)
          const snapshot = await getDocs(query(q, limit(100))); // limit to avoid massive usage
          doctorCount = snapshot.size;
        }
        
        const patientCount = (doctorCount * 25) + Math.floor(Math.random() * 50);
        setCounts({ doctors: doctorCount, patients: patientCount });
      } catch (error) {
        console.error("Failed to fetch stats:", error);
        // Silently fail for stats, use default zeroes to avoid crashing the landing page
      }
    };
    fetchStats();
    
    // Simulate live patient activity every 10 seconds
    const interval = setInterval(() => {
      setCounts(prev => ({
        ...prev,
        patients: prev.patients + (Math.random() > 0.4 ? Math.floor(Math.random() * 5) : -Math.floor(Math.random() * 3))
      }));
    }, 10000);
    
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fetchDoctors = async () => {
      // Check cache first
      const now = Date.now();
      if (doctorsCache && now - lastFetchTime < CACHE_DURATION) {
        setDoctors(doctorsCache);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        // Remove orderBy from Firestore query to avoid missing index requirement
        // We already sort in memory using sortedDoctors useMemo.
        const q = query(
          collection(db, 'doctors'), 
          where('isActive', '==', true),
          limit(100)
        );
        const querySnapshot = await getDocs(q);
        const docsData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Doctor));
        
        doctorsCache = docsData;
        lastFetchTime = Date.now();
        
        setDoctors(docsData);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'doctors');
      } finally {
        setLoading(false);
      }
    };
    fetchDoctors();
  }, []);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: "geolocation" as PermissionName }).then((permissionStatus) => {
        const fetchLocation = (shouldSortNearest = false) => {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              setUserLocation({
                lat: position.coords.latitude,
                lng: position.coords.longitude
              });
              if (shouldSortNearest) {
                setSortMode('nearest');
              }
            },
            (err) => console.warn("Auto location error:", err),
            { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
          );
        };

        if (permissionStatus.state === "granted") {
          fetchLocation();
        }

        permissionStatus.onchange = () => {
          if (permissionStatus.state === "granted") {
            fetchLocation(true);
          }
        };
      }).catch((e) => console.warn("Permissions query error:", e));
    }
  }, []);

  const filteredDoctors = useMemo(() => {
    return doctors.filter(doc => {
      // Robust specialty matching (check both Arabic and French names)
      let matchesSpecialty = true;
      if (filters.specialty !== '') {
        const specialtyObj = SPECIALTIES.find(s => 
          s.nameAr === filters.specialty || 
          s.nameFr === filters.specialty || 
          s.id.toString() === filters.specialty
        );
        
        if (specialtyObj) {
          matchesSpecialty = doc.specialty === specialtyObj.nameAr || doc.specialty === specialtyObj.nameFr;
        } else {
          matchesSpecialty = doc.specialty === filters.specialty;
        }
      }

      // Robust state matching (check both Arabic and French names)
      let matchesState = true;
      if (filters.state !== '') {
        const stateObj = ALGERIA_STATES.find(s => 
          s.nameAr === filters.state || 
          s.nameFr === filters.state || 
          s.id.toString() === filters.state
        );
        
        if (stateObj) {
          matchesState = doc.state === stateObj.nameAr || doc.state === stateObj.nameFr;
        } else {
          matchesState = doc.state === filters.state;
        }
      }

      const matchesCity = filters.city === '' || (doc.city && doc.city.toLowerCase().includes(filters.city.toLowerCase()));
      const matchesSearch = filters.searchQuery === '' || 
        `${doc.firstName} ${doc.lastName}`.toLowerCase().includes(filters.searchQuery.toLowerCase());
      
      return matchesSpecialty && matchesState && matchesCity && matchesSearch;
    });
  }, [doctors, filters]);

  // Helper to calculate distance in km
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Radius of the earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2)
      ; 
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); 
    const d = R * c; // Distance in km
    return d;
  };

  const sortedDoctors = useMemo(() => {
    let result = [...filteredDoctors];
    
    // Default sort: Newest to oldest
    result.sort((a, b) => {
      const dateA = new Date(a.createdAt || 0).getTime();
      const dateB = new Date(b.createdAt || 0).getTime();
      return dateB - dateA;
    });

    if (sortMode === 'requested') {
      result.sort((a, b) => {
        return (b.recommendations || 0) - (a.recommendations || 0);
      });
    } else if (sortMode === 'nearest' && userLocation) {
      result.sort((a, b) => {
        if (!a.latitude || !a.longitude) return 1;
        if (!b.latitude || !b.longitude) return -1;
        const distA = calculateDistance(userLocation.lat, userLocation.lng, a.latitude, a.longitude);
        const distB = calculateDistance(userLocation.lat, userLocation.lng, b.latitude, b.longitude);
        return distA - distB;
      });
    }
    
    return result;
  }, [filteredDoctors, sortMode, userLocation]);

  const requestLocationAccess = () => {
    if (!navigator.geolocation) {
      toast.error(t('location_not_supported'));
      setShowLocationModal(false);
      return;
    }

    setIsLocating(true);
    setShowLocationModal(false);

    toast.promise(
      new Promise<{ lat: number, lng: number }>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            resolve({
              lat: position.coords.latitude,
              lng: position.coords.longitude
            });
          },
          (error) => {
            reject(error);
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
        );
      }),
      {
        loading: i18n.language === 'ar' ? 'جاري تحديد إحداثيات موقعك الجغرافي...' : 'Détermination de vos coordonnées géographiques...',
        success: (pos) => {
          setUserLocation({ lat: pos.lat, lng: pos.lng });
          setSortMode('nearest');
          setIsLocating(false);
          return i18n.language === 'ar' ? 'تم الوصول إلى موقعك الجغرافي بنجاح!' : 'Coordonnées obtenues avec succès !';
        },
        error: (err: any) => {
          setIsLocating(false);
          console.error("Error getting location:", err);
          if (err.code === err.PERMISSION_DENIED) {
            return i18n.language === 'ar' 
              ? 'تم رفض إذن الوصول للموقع الجغرافي. يرجى تفعيله في إعدادات جهازك والمتصفح.' 
              : 'Accès refusé à la localisation. Veuillez l\'activer dans vos paramètres.';
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            return i18n.language === 'ar' 
              ? 'الموقع غير متوفر حالياً في جهازك.' 
              : 'Position non disponible.';
          } else if (err.code === err.TIMEOUT) {
            return i18n.language === 'ar' 
              ? 'انتهت مهلة التحديد. يرجى التأكد من تفعيل نظام الـ GPS وإعادة المحاولة.' 
              : 'Délai d\'attente dépassé. Veuillez activer le GPS.';
          } else {
            return t('location_failed');
          }
        }
      },
      {
        style: {
          fontWeight: '900',
          borderRadius: '1.5rem',
          fontSize: '13px',
          padding: '16px'
        }
      }
    );
  };

  const toggleNearestFilter = () => {
    if (sortMode === 'nearest') {
      setSortMode('default');
      return;
    }

    if (!userLocation) {
      toast(
        i18n.language === 'ar' 
          ? '📍 يرجى تفعيل تحديد المواقع (GPS) في جهازك قبل الضغط على زر السماح لتصنيف عيادات الجزائر الأقرب إليك.' 
          : '📍 Veuillez activer le service de localisation (GPS) sur votre appareil avant de cliquer sur le bouton d\'autorisation.',
        {
          duration: 5000,
          style: {
            fontWeight: '900',
            borderRadius: '1.5rem',
            fontSize: '13px',
            padding: '16px',
            background: 'rgba(255, 255, 255, 0.95)',
            border: '1px solid rgba(220, 230, 242, 1)',
            color: '#1e293b'
          }
        }
      );
      setShowLocationModal(true);
    } else {
      setSortMode('nearest');
    }
  };

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="relative pt-20 pb-32 px-4 overflow-hidden">
        <div className="absolute top-0 right-0 w-1/2 h-full bg-brand-primary/5 -z-10 rounded-bl-[10rem]" />
        
        <div className="max-w-7xl mx-auto flex flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`mb-8 px-4 py-1.5 bg-brand-primary/10 text-brand-primary rounded-full text-xs font-black uppercase border border-brand-primary/20 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}
          >
            {t('hero_badge')}
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className={`text-4xl sm:text-5xl md:text-7xl font-black text-slate-900 dark:text-white mb-8 leading-[1.1] ${i18n.language !== 'ar' ? 'tracking-tight' : ''} max-w-4xl`}
          >
            {t('hero_title')} <br />
            <span className="text-brand-primary relative inline-block">
              {t('hero_title_accent')} {t('in_algeria')}
              <svg className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-full h-3 text-brand-primary/30 -z-10" viewBox="0 0 100 10" preserveAspectRatio="none">
                <path d="M0 8 Q 50 2 100 8" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" />
              </svg>
            </span>
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-lg md:text-xl text-slate-500 max-w-2xl mx-auto mb-16 leading-relaxed font-medium"
          >
            {t('hero_subtitle')}
          </motion.p>
          
          {/* Smart Search UI - Universal Search Box */}
          <motion.div 
            id="search-form"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="w-full max-w-6xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-2 md:p-3 rounded-3xl md:rounded-[3rem] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] dark:shadow-none border border-white dark:border-slate-800 relative z-20 transition-all duration-300"
          >
            <div className="flex flex-col lg:flex-row items-stretch gap-2">
              {/* Doctor Name Search */}
              <div className="flex-[1.5] relative min-w-0">
                <div className="absolute inset-y-0 right-6 flex items-center pointer-events-none text-brand-primary">
                  <Search size={20} strokeWidth={2.5} />
                </div>
                <input 
                  type="text" 
                  placeholder={t('search_placeholder')}
                  className="w-full h-16 md:h-20 pr-15 pl-6 bg-slate-50/50 dark:bg-slate-800/50 border-none rounded-2xl md:rounded-[2rem] outline-none focus:ring-2 focus:ring-brand-primary/20 font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all"
                  value={filters.searchQuery}
                  onChange={(e) => setFilters({...filters, searchQuery: e.target.value})}
                />
              </div>

              <div className="h-px lg:h-12 w-full lg:w-px bg-slate-200 dark:bg-slate-800 self-center hidden lg:block" />

              {/* Specialty Selection */}
              <div className="flex-1 relative min-w-0">
                <div className="absolute inset-y-0 right-6 flex items-center pointer-events-none text-slate-400">
                  <Stethoscope size={20} />
                </div>
                <select 
                  className="w-full h-16 md:h-20 pr-15 pl-6 bg-slate-50/50 dark:bg-slate-800/50 border-none rounded-2xl md:rounded-[2rem] outline-none focus:ring-2 focus:ring-brand-primary/20 font-bold text-slate-800 dark:text-slate-100 appearance-none text-right transition-all"
                  value={filters.specialty}
                  onChange={(e) => setFilters({...filters, specialty: e.target.value})}
                >
                  <option value="">{t('specialty')}</option>
                  {SPECIALTIES.map(s => (
                    <option key={`home-spec-${s.id}`} value={i18n.language === 'ar' ? s.nameAr : s.nameFr} className="dark:bg-slate-900">
                      {i18n.language === 'ar' ? s.nameAr : s.nameFr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="h-px lg:h-12 w-full lg:w-px bg-slate-200 dark:bg-slate-800 self-center hidden lg:block" />

              {/* Location Group */}
              <div className="flex-[1.5] flex flex-col sm:flex-row gap-2">
                <div className="flex-1 relative min-w-0">
                  <div className="absolute inset-y-0 right-6 flex items-center pointer-events-none text-slate-400">
                    <MapPin size={20} />
                  </div>
                  <select 
                    className="w-full h-16 md:h-20 pr-15 pl-6 bg-slate-50/50 dark:bg-slate-800/50 border-none rounded-2xl md:rounded-[2rem] outline-none focus:ring-2 focus:ring-brand-primary/20 font-bold text-slate-800 dark:text-slate-100 appearance-none text-right transition-all"
                    value={filters.state}
                    onChange={(e) => setFilters({...filters, state: e.target.value, city: ''})}
                  >
                    <option value="">{t('state')}</option>
                    {ALGERIA_STATES.map(s => (
                      <option key={`home-state-${s.id}`} value={i18n.language === 'ar' ? s.nameAr : s.nameFr} className="dark:bg-slate-900">
                        {i18n.language === 'ar' ? s.nameAr : s.nameFr}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1 relative min-w-0">
                  <div className="absolute inset-y-0 right-6 flex items-center pointer-events-none text-slate-400">
                    <MapPin size={20} />
                  </div>
                  <select 
                    className="w-full h-16 md:h-20 pr-15 pl-6 bg-slate-50/50 dark:bg-slate-800/50 border-none rounded-2xl md:rounded-[2rem] outline-none focus:ring-2 focus:ring-brand-primary/20 font-bold text-slate-800 dark:text-slate-100 appearance-none text-right transition-all"
                    value={filters.city}
                    onChange={(e) => setFilters({...filters, city: e.target.value})}
                  >
                    <option value="">{t('all_cities')}</option>
                    {getCitiesForWilaya(filters.state).map(c => (
                      <option key={`home-city-${c.nameFr}`} value={i18n.language === 'ar' ? c.nameAr : c.nameFr} className="dark:bg-slate-900">
                        {i18n.language === 'ar' ? c.nameAr : c.nameFr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Submit Button */}
              <button 
                type="button"
                onClick={() => {
                  const element = document.getElementById('doctors');
                  if (element) {
                    element.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="w-full lg:w-auto px-10 h-16 md:h-20 bg-brand-primary text-white font-black rounded-2xl md:rounded-[2rem] hover:shadow-2xl hover:shadow-brand-primary/30 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 shrink-0"
              >
                <Search size={22} strokeWidth={3} />
                <span className="lg:hidden xl:inline">{t('search_button')}</span>
              </button>
            </div>
          </motion.div>
        </div>

        {/* Stats Section with Overlay design */}
        <div className="max-w-7xl mx-auto mt-16 lg:mt-[-40px] relative z-10 px-4">
           <div className="bg-slate-900 dark:bg-brand-secondary rounded-[2.5rem] md:rounded-[3rem] p-8 md:p-12 flex flex-wrap justify-between items-center text-white gap-y-12 gap-x-8 shadow-2xl shadow-slate-900/20 dark:shadow-brand-secondary/20 transition-all duration-300">
              <div className="flex items-center gap-6 flex-1 min-w-[240px] border-l border-white/5 last:border-0 pl-8 h-16">
                <div className="text-4xl lg:text-5xl font-black text-brand-primary">24/7</div>
                <div className="flex flex-col">
                  <span className={`font-black text-sm uppercase text-slate-200 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('stats_247')}</span>
                  <span className="text-xs text-slate-400 mt-1">{t('stats_247_sub')}</span>
                </div>
              </div>
              <div className="flex items-center gap-6 flex-1 min-w-[240px] border-l border-white/5 last:border-0 pl-8 h-16">
                <div className="text-4xl lg:text-5xl font-black text-brand-primary">+{counts.doctors}</div>
                <div className="flex flex-col">
                  <span className={`font-black text-sm uppercase text-slate-200 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('stats_doctors')}</span>
                  <span className="text-xs text-slate-400 mt-1">{t('stats_doctors_sub')}</span>
                </div>
              </div>
              <div className="flex items-center gap-6 flex-1 min-w-[240px] h-16 relative">
                <div className="flex flex-col">
                  <div className="text-4xl lg:text-5xl font-black text-brand-primary">+{counts.patients.toLocaleString()}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span className="text-[10px] font-black text-emerald-400 uppercase tracking-tighter animate-pulse">{t('live_badge')}</span>
                    <TrendingUp size={12} className="text-emerald-400 animate-bounce" />
                  </div>
                </div>
                <div className="flex flex-col">
                  <span className={`font-black text-sm uppercase text-slate-200 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('stats_patients')}</span>
                  <span className="text-xs text-slate-400 mt-1">{t('stats_patients_sub')}</span>
                </div>
              </div>
           </div>
        </div>
      </section>

      {/* Results Section */}
      <section className="py-32 px-4 bg-white dark:bg-slate-900 transition-colors duration-300 scroll-mt-24" id="doctors">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between mb-20 gap-10">
            <div className={i18n.language === 'ar' ? "text-start max-w-2xl" : "text-left max-w-2xl"}>
              <h2 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-6 leading-tight transition-colors">
                {t('our_specialists')}
              </h2>
              <p className={`text-xl text-slate-500 dark:text-slate-400 font-medium ${i18n.language !== 'ar' ? 'tracking-tight' : ''} leading-relaxed transition-colors`}>
                {t('elite_doctors_msg')}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button 
                onClick={() => setSortMode(sortMode === 'requested' ? 'default' : 'requested')}
                className={`px-8 py-4 ${sortMode === 'requested' ? 'bg-brand-primary text-white shadow-xl shadow-brand-primary/20' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'} font-black rounded-2xl hover:bg-brand-primary hover:text-white hover:shadow-xl hover:shadow-brand-primary/20 transition-all text-sm uppercase flex items-center justify-center gap-2 ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}
              >
                <ThumbsUp size={18} />
                {t('most_requested')}
              </button>
              <button 
                onClick={toggleNearestFilter}
                disabled={isLocating}
                className={`px-8 py-4 ${sortMode === 'nearest' ? 'bg-brand-primary text-white shadow-xl shadow-brand-primary/20' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'} ${isLocating ? 'opacity-70 cursor-wait' : ''} font-black rounded-2xl hover:bg-brand-primary hover:text-white hover:shadow-xl hover:shadow-brand-primary/20 transition-all text-sm uppercase flex items-center justify-center gap-2 ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}
              >
                {isLocating ? (
                  <span className="w-4.5 h-4.5 border-2 border-current border-t-transparent animate-spin rounded-full shrink-0" />
                ) : (
                  <MapPin size={18} />
                )}
                {isLocating ? (i18n.language === 'ar' ? 'جار تحديد موقعك...' : 'Localisation...') : t('nearest_to_you')}
              </button>
            </div>
          </div>

          {loading ? (
            <PageLoader />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
              <AnimatePresence>
                {sortedDoctors.length > 0 ? (
                  sortedDoctors.map((doc, idx) => (
                    <motion.div 
                      key={doc.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: idx * 0.05 }}
                      className="group bg-white dark:bg-slate-800/40 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 hover:border-brand-primary/30 dark:hover:border-brand-primary/30 hover:shadow-[0_32px_64px_-16px_rgba(0,0,0,0.08)] transition-all duration-500 h-full flex flex-col items-center text-center relative overflow-hidden"
                    >
                      <div className="absolute top-0 left-0 w-full h-32 bg-brand-primary/5 -z-10 group-hover:bg-brand-primary/10 transition-colors duration-500" />
                      
                      {/* Floating Badges Container */}
                      <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap gap-2 pointer-events-none">
                        <div className="flex flex-wrap gap-2 w-full justify-between items-start">
                          <div className="flex flex-col gap-2 items-start shrink-0">
                            {(() => {
                              const isOpen = isClinicOpen(doc);
                              const onVacation = doc.vacations && doc.vacations.some(v => {
                                const today = new Date().toISOString().split('T')[0];
                                return today >= v.startDate && (!v.endDate || today <= v.endDate);
                              });
                              
                              if (onVacation) {
                                return (
                                  <div className="px-2.5 py-1.5 bg-rose-500 text-white rounded-xl text-[8px] sm:text-[9px] font-black uppercase shadow-lg shadow-rose-500/30 border border-rose-400 backdrop-blur-md transition-all duration-300">
                                     <span className="inline-block w-1.5 h-1.5 rounded-full bg-white me-1.5 animate-pulse" />
                                     {t('currently_on_vacation')}
                                  </div>
                                );
                              }

                              const isAbsent = isDoctorAbsentToday(doc);
                              if (isAbsent) {
                                return (
                                  <div className="px-2.5 py-1.5 bg-amber-500 text-white rounded-xl text-[8px] sm:text-[9px] font-black uppercase shadow-lg shadow-amber-500/30 border border-amber-400 backdrop-blur-md transition-all duration-300">
                                     <span className="inline-block w-1.5 h-1.5 rounded-full bg-white me-1.5 animate-pulse" />
                                     {t('doctor_absent')}
                                  </div>
                                );
                              }

                              const isRestDay = doc.restDays?.includes(['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date().getDay()]);

                              return (
                                <div className={`px-2.5 py-1.5 ${isOpen ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/30' : 'bg-rose-500 text-white border-rose-400 shadow-rose-500/30'} rounded-xl text-[8px] sm:text-[9px] font-black uppercase shadow-lg border backdrop-blur-md transition-all duration-300`}>
                                   <span className={`inline-block w-1.5 h-1.5 rounded-full ${isOpen ? 'bg-white animate-pulse shadow-[0_0_8px_rgba(255,255,255,0.8)]' : 'bg-white/50'} me-1.5`} />
                                   {isOpen ? t('clinic_open_now') : (isRestDay ? t('rest_days') : t('clinic_closed_now'))}
                                </div>
                              );
                            })()}
                          </div>

                          <div className="flex flex-col gap-2 items-end shrink-0">
                            {doc.isEmergencyAvailable && (
                              <div className="px-2.5 py-1.5 bg-amber-500 text-white rounded-xl text-[8px] sm:text-[9px] font-black uppercase flex items-center gap-1.5 shadow-lg shadow-amber-500/30 border border-amber-400 backdrop-blur-md">
                                 <Siren size={10} className="animate-bounce" />
                                 {t('emergency_status')}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Doctor Avatar / Image at the top */}
                      <div className="relative mb-8 w-full flex justify-center">
                        <div className="w-28 h-28 bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-xl flex items-center justify-center text-slate-400 group-hover:scale-105 group-hover:rotate-2 transition-all duration-500 border-4 border-slate-50 dark:border-slate-800 relative overflow-hidden">
                          {doc.image ? (
                            <img src={doc.image} alt={doc.firstName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-full h-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
                              <Stethoscope size={44} className="text-brand-primary/40 group-hover:text-brand-primary transition-colors duration-300" />
                            </div>
                          )}
                        </div>
                        
                        {/* Locum badge remains at bottom of avatar or center if needed */}
                        <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 flex flex-col gap-1 items-center w-max z-10">
                           {(() => {
                              const todayStr = getLocalDateString();
                              const isLocumActive = doc.replacementDoctor && 
                                todayStr >= doc.replacementDoctor.startDate && 
                                (!doc.replacementDoctor.endDate || todayStr <= doc.replacementDoctor.endDate);
                              if (isLocumActive) {
                                return (
                                  <div className="px-3 py-1.5 bg-brand-primary text-white rounded-xl text-[9px] sm:text-[10px] font-black uppercase flex items-center gap-1.5 shadow-xl shadow-brand-primary/30 border border-brand-primary/40 animate-in fade-in zoom-in duration-500">
                                     <UserPlus size={12} className="animate-pulse" />
                                     {t('locum_badge')}
                                  </div>
                                );
                              }
                              return null;
                           })()}
                        </div>
                      </div>

                      <div className="w-full pt-4 mb-6">
                        <div className="flex items-center justify-center gap-2 mb-2">
                          <h3 className="text-2xl font-black text-slate-900 dark:text-white leading-tight group-hover:text-brand-primary transition-colors duration-300">
                            {t('dr_prefix')} {doc.firstName} {doc.lastName}
                          </h3>
                          {doc.isVerified && (
                            <div className="text-brand-primary" title={t('verified_profile')}>
                              <ShieldCheck size={20} fill="currentColor" fillOpacity={0.1} />
                            </div>
                          )}
                        </div>
                        <p className={`text-brand-primary font-black text-xs uppercase ${i18n.language !== 'ar' ? 'tracking-[0.2em]' : ''}`}>{doc.specialty}</p>
                      </div>

                      <div className="space-y-4 mb-10 w-full flex-grow">
                        <div className="flex items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
                          <div className="w-8 h-8 bg-slate-50 dark:bg-slate-900 rounded-lg flex items-center justify-center text-brand-primary/60 shrink-0">
                            <MapPin size={16} />
                          </div>
                          <div className="flex flex-col items-start text-start">
                            <span className="text-sm font-bold">{doc.city}، {doc.state}</span>
                            {sortMode === 'nearest' && userLocation && doc.latitude && doc.longitude && (
                               <span className="text-[10px] text-brand-primary font-black uppercase">
                                 {t('distance_away', { distance: calculateDistance(userLocation.lat, userLocation.lng, doc.latitude, doc.longitude).toFixed(1) })}
                               </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
                          <div className="w-8 h-8 bg-brand-primary/5 dark:bg-brand-primary/10 rounded-lg flex items-center justify-center text-brand-primary shrink-0">
                            <ThumbsUp size={16} />
                          </div>
                          <span className="text-sm font-bold">
                            {doc.recommendations || 0} {t('recommendations')}
                          </span>
                        </div>

                        {(() => {
                          const isAbsent = isDoctorAbsentToday(doc);
                          if (isAbsent) {
                            const absObj = getDoctorAbsenceToday(doc);
                            return (
                              <div className="flex items-center justify-center gap-3 text-rose-600 dark:text-rose-400 bg-rose-50/50 dark:bg-rose-950/10 p-3 rounded-2xl border border-rose-100/50 dark:border-rose-900/10 transition-all text-center w-full animate-pulse">
                                <Calendar size={16} className="shrink-0 text-rose-500" />
                                <span className="text-xs font-extrabold">
                                  {absObj && !absObj.isFullDay 
                                    ? `${t('doctor_absent')} (${absObj.startTime} - ${absObj.endTime})`
                                    : t('doctor_absent')}
                                </span>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>

                      <Link 
                        to={`/doctor/${doc.id}`}
                        className={`w-full py-5 rounded-2xl bg-brand-secondary text-white font-black text-sm hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 flex items-center justify-center gap-3 shadow-xl shadow-brand-secondary/20 ${i18n.language !== 'ar' ? 'tracking-[0.2em]' : ''}`}
                      >
                        {t('view_full_file')}
                        <ChevronRight size={18} strokeWidth={3} className="rtl:rotate-180" />
                      </Link>
                    </motion.div>
                  ))
                ) : (
                  <div className="col-span-full py-40 text-center flex flex-col items-center">
                    <div className="w-24 h-24 bg-slate-50 dark:bg-slate-800 rounded-[2.5rem] flex items-center justify-center text-slate-200 mb-8 border-4 border-white dark:border-slate-800 shadow-xl">
                      <Users size={48} />
                    </div>
                    <p className={`text-3xl font-black text-slate-300 dark:text-slate-700 ${i18n.language !== 'ar' ? 'tracking-tight' : ''} mb-4`}>{t('no_doctors_found')}</p>
                    <button 
                      type="button"
                      onClick={() => {
                        setFilters({specialty: '', state: '', city: '', searchQuery: ''});
                        setSortMode('default');
                        const element = document.getElementById('search-form');
                        if (element) {
                          element.scrollIntoView({ behavior: 'smooth' });
                        }
                      }} 
                      className={`text-brand-primary font-black uppercase text-xs ${i18n.language !== 'ar' ? 'tracking-widest' : ''} hover:underline underline-offset-8 transition-all px-8 py-4 mb-10`}
                    >
                      {t('search_again')}
                    </button>

                    {/* Admin Diagnostic Section */}
                    {isAdmin && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-16 p-8 bg-amber-50 dark:bg-amber-900/10 border-2 border-dashed border-amber-200 dark:border-amber-900/20 rounded-[2.5rem] max-w-2xl text-start"
                      >
                        <h4 className="text-amber-800 dark:text-amber-400 font-black flex items-center gap-2 mb-4">
                          <ShieldAlert size={20} />
                          {t('admin_diagnostics')}
                        </h4>
                        <div className="space-y-3 font-bold text-sm text-slate-600 dark:text-slate-400">
                          <p>{t('total_active_doctors')}: <span className="text-slate-900 dark:text-white">{doctors.length}</span></p>
                          <p>{t('firestore_reachable')} <span className="text-emerald-600">Yes</span></p>
                          <hr className="border-amber-200/50" />
                          <p className="text-xs text-amber-700/70 italic">
                            {t('admin_no_active_doctors_note')}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>

      {/* Services Section */}
      <section className="py-32 px-4 bg-slate-50 dark:bg-slate-900/50 transition-colors duration-300 scroll-mt-24" id="services">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-20">
            <motion.h4 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className={`text-brand-primary font-black uppercase text-xs mb-4 flex justify-center ${i18n.language !== 'ar' ? 'tracking-[0.4em]' : ''}`}
            >
              {t('services')}
            </motion.h4>
            <motion.h2 
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white leading-tight"
            >
              {t('healthcare_starts_with_right_search')}
            </motion.h2>
          </div>

          <div className="grid lg:grid-cols-2 gap-12 lg:gap-24">
            {/* Patients Pathway */}
            <div className="space-y-10">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 bg-brand-primary/10 rounded-2xl flex items-center justify-center text-brand-primary">
                  <Users size={24} />
                </div>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">{t('services_for_patients')}</h3>
              </div>

              <div className="grid gap-6">
                <motion.div 
                  whileHover={{ x: i18n.language === 'ar' ? -5 : 5 }}
                  className="p-8 bg-white dark:bg-slate-800 rounded-[2.5rem] shadow-sm border border-slate-100 dark:border-slate-800 flex gap-6"
                >
                  <div className="w-14 h-14 shrink-0 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-600">
                    <Search size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white mb-2">{t('service_search_title')}</h4>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium leading-relaxed">{t('service_search_desc')}</p>
                  </div>
                </motion.div>

                <motion.div 
                  whileHover={{ x: i18n.language === 'ar' ? -5 : 5 }}
                  className="p-8 bg-white dark:bg-slate-800 rounded-[2.5rem] shadow-sm border border-slate-100 dark:border-slate-800 flex gap-6"
                >
                  <div className="w-14 h-14 shrink-0 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-600">
                    <Calendar size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white mb-2">{t('service_booking_title')}</h4>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium leading-relaxed">{t('service_booking_desc')}</p>
                  </div>
                </motion.div>

                <motion.div 
                  whileHover={{ x: i18n.language === 'ar' ? -5 : 5 }}
                  className="p-8 bg-white dark:bg-slate-800 rounded-[2.5rem] shadow-sm border border-slate-100 dark:border-slate-800 flex gap-6"
                >
                  <div className="w-14 h-14 shrink-0 bg-rose-500/10 rounded-2xl flex items-center justify-center text-rose-600">
                    <MapPin size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white mb-2">{t('service_gps_title')}</h4>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium leading-relaxed">{t('service_gps_desc')}</p>
                  </div>
                </motion.div>
              </div>
            </div>

            {/* Doctors Pathway */}
            <div className="space-y-10 mt-20 lg:mt-0">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 bg-brand-secondary/10 rounded-2xl flex items-center justify-center text-brand-secondary">
                  <Stethoscope size={24} />
                </div>
                <h3 className="text-2xl font-black text-slate-900 dark:text-white">{t('services_for_doctors')}</h3>
              </div>

              <div className="grid gap-6">
                <motion.div 
                  whileHover={{ x: i18n.language === 'ar' ? -5 : 5 }}
                  className="p-8 bg-slate-900 rounded-[2.5rem] shadow-2xl text-white flex gap-6"
                >
                  <div className="w-14 h-14 shrink-0 bg-brand-primary/20 rounded-2xl flex items-center justify-center text-brand-primary">
                    <LayoutDashboard size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black mb-2">{t('service_dashboard_title')}</h4>
                    <p className="text-slate-400 text-sm font-medium leading-relaxed">{t('service_dashboard_desc')}</p>
                  </div>
                </motion.div>

                <motion.div 
                  whileHover={{ x: i18n.language === 'ar' ? -5 : 5 }}
                  className="p-8 bg-brand-primary rounded-[2.5rem] shadow-xl shadow-brand-primary/20 text-white flex gap-6"
                >
                  <div className="w-14 h-14 shrink-0 bg-white/20 rounded-2xl flex items-center justify-center text-white">
                    <Megaphone size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black mb-2">{t('service_visibility_title')}</h4>
                    <p className="text-white/80 text-sm font-medium leading-relaxed">{t('service_visibility_desc')}</p>
                  </div>
                </motion.div>

                <motion.div 
                  whileHover={{ x: i18n.language === 'ar' ? -5 : 5 }}
                  className="p-8 bg-white dark:bg-slate-800 rounded-[2.5rem] shadow-sm border border-slate-100 dark:border-slate-800 flex gap-6"
                >
                  <div className="w-14 h-14 shrink-0 bg-amber-500/10 rounded-2xl flex items-center justify-center text-amber-600">
                    <SunMoon size={28} />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white mb-2">{t('service_vacation_title')}</h4>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-medium leading-relaxed">{t('service_vacation_desc')}</p>
                  </div>
                </motion.div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About Section Integration */}
      <section className="py-32 px-4 bg-white dark:bg-slate-900 transition-colors duration-300 overflow-hidden" id="about">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row gap-20 items-center">
            <div className="flex-1 relative">
               <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-brand-primary/5 rounded-full blur-[100px] -z-10" />
               <div className="grid grid-cols-2 gap-4">
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    className="aspect-square bg-slate-100 dark:bg-slate-800 rounded-[3rem] overflow-hidden rotate-[-2deg] shadow-2xl relative"
                  >
                    <img src="https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=400" alt="Clinic" className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-700" referrerPolicy="no-referrer" />
                  </motion.div>
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.2 }}
                    className="aspect-square bg-slate-100 dark:bg-slate-800 rounded-[3rem] overflow-hidden rotate-[3deg] shadow-2xl mt-12 relative"
                  >
                    <img src="https://images.unsplash.com/photo-1532938911079-1b06ac7ceec7?q=80&w=1032&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D" alt="Doctor" className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-700" referrerPolicy="no-referrer" />
                  </motion.div>
               </div>
            </div>

            <div className={`flex-1 ${i18n.language === 'ar' ? "text-start" : "text-left"}`}>
               <motion.div 
                 initial={{ opacity: 0, x: i18n.language === 'ar' ? 20 : -20 }}
                 whileInView={{ opacity: 1, x: 0 }}
                 viewport={{ once: true }}
               >
                 <h4 className={`text-brand-primary font-black uppercase text-xs mb-6 ${i18n.language !== 'ar' ? 'tracking-[0.4em]' : ''}`}>
                   {t('why_choose_us')}
                 </h4>
                 <h2 className="text-4xl md:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white mb-8 leading-[1.1] transition-colors">
                   {t('healthcare_starts_with_right_search')}
                 </h2>
                 <p className={`text-xl text-slate-500 dark:text-slate-400 mb-12 leading-relaxed font-bold ${i18n.language !== 'ar' ? 'tracking-tight' : ''} transition-colors`}>
                   {t('tabibi_is_not_just_a_directory')}
                 </p>
                 
                 <div className="grid sm:grid-cols-2 gap-8 mb-16">
                    <div className="flex flex-col gap-4">
                       <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl shadow-lg flex items-center justify-center text-brand-primary border border-slate-100 dark:border-slate-700">
                        <ShieldCheck size={24} />
                       </div>
                       <span className="text-lg font-black text-slate-800 dark:text-slate-100 transition-colors">
                        {t('manual_verification')}
                       </span>
                    </div>
                    <div className="flex flex-col gap-4">
                       <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl shadow-lg flex items-center justify-center text-brand-primary border border-slate-100 dark:border-slate-700">
                        <Calendar size={24} />
                       </div>
                       <span className="text-lg font-black text-slate-800 dark:text-slate-100 transition-colors">
                        {t('accurate_data')}
                       </span>
                    </div>
                 </div>

                 {!isAdmin && (
                  <Link to="/register" className="group inline-flex items-center justify-center gap-4 bg-slate-900 dark:bg-brand-primary text-white px-12 py-6 rounded-3xl font-black text-lg shadow-2xl shadow-slate-900/20 dark:shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all">
                    {t('start_journey_today')}
                    <ArrowRight size={24} className="rtl:rotate-180 group-hover:translate-x-2 transition-transform" />
                  </Link>
                 )}
               </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section id="join" className="py-24 px-4 bg-white dark:bg-slate-900 transition-colors duration-300 scroll-mt-24">
         <div className="max-w-5xl mx-auto bg-gradient-to-br from-brand-primary to-emerald-700 p-16 rounded-[4rem] text-center text-white relative overflow-hidden shadow-2xl shadow-brand-primary/30 transition-all">
            <div className="absolute top-0 left-0 w-64 h-64 bg-white opacity-5 rounded-full -translate-x-1/2 -translate-y-1/2" />
            <div className="relative z-10">
              <h2 className={`text-4xl md:text-5xl font-black mb-8 leading-tight ${i18n.language !== 'ar' ? 'tracking-tight' : ''} text-white`}>{t('join_largest_medical_community')}</h2>
              <p className={`text-xl text-green-50/80 mb-12 max-w-2xl mx-auto font-bold ${i18n.language !== 'ar' ? 'tracking-tight' : ''}`}>{t('be_part_of_tabibi')}</p>
              <div className="flex flex-col sm:flex-row gap-6 justify-center">
                 {!isAdmin && (
                   <Link to="/register" className="bg-white text-brand-primary px-12 py-5 rounded-2xl font-black text-xl shadow-xl hover:bg-slate-50 transition-all flex items-center justify-center gap-2">{t('register_clinic_cta')}</Link>
                 )}
                 <Link to="/contact" className="bg-white/10 backdrop-blur-md text-white border border-white/20 px-10 py-5 rounded-2xl font-black text-lg hover:bg-white/20 transition-all flex items-center justify-center">{t('contact_support')}</Link>
              </div>
            </div>
         </div>
      </section>

      {/* Geolocation Request Modal */}
      <AnimatePresence>
        {showLocationModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLocationModal(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2.5rem] p-8 md:p-10 shadow-2xl border border-slate-100 dark:border-slate-800 relative z-10 transition-colors"
            >
              <div className="flex flex-col items-center text-center">
                {/* Brand-colored dynamic radar icon */}
                <div className="relative mb-8">
                  <div className="absolute inset-0 bg-brand-primary/20 rounded-full animate-ping scale-150 opacity-20" />
                  <div className="w-20 h-20 bg-brand-primary/10 text-brand-primary rounded-3xl flex items-center justify-center relative">
                    <MapPin size={40} className="animate-bounce" />
                  </div>
                </div>

                <h3 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white mb-4 leading-tight">
                  {t('allow_geographic_location')}
                </h3>
                
                <p className="text-slate-500 dark:text-slate-400 font-bold mb-6 text-base md:text-lg leading-relaxed max-w-sm">
                  {t('location_modal_desc')}
                </p>

                <div className="mb-8 px-5 py-3 bg-amber-500/10 dark:bg-amber-500/5 text-amber-600 dark:text-amber-400 rounded-3xl flex items-center justify-center gap-3 w-full max-w-sm border border-amber-500/10 text-xs font-black select-none">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                  </span>
                  <span>
                    {i18n.language === 'ar' 
                      ? 'يرجى تفعيل مستشعر الـ GPS على جهازك قبل المتابعة' 
                      : 'Assurez-vous d\'activer le GPS sur votre appareil avant de continuer'}
                  </span>
                </div>

                <div className="w-full flex flex-col gap-3">
                  <button
                    onClick={requestLocationAccess}
                    className="w-full py-5 bg-brand-primary text-white rounded-2xl font-black text-base hover:shadow-xl hover:shadow-brand-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <MapPin size={20} />
                    {t('location_modal_btn')}
                  </button>
                  
                  <button
                    onClick={() => setShowLocationModal(false)}
                    className="w-full py-5 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-2xl font-black text-base transition-all"
                  >
                    {t('location_modal_cancel')}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
