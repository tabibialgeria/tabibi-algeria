import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import PageLoader from '../components/PageLoader';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, auth } from '../lib/firebase';
import { Doctor, formatDate, DAYS_OF_WEEK, isClinicOpen, isDoctorOnVacation, getLocalDateString, isDoctorAbsentToday, getDoctorAbsenceToday } from '../types';
import { 
  MapPin, 
  Phone, 
  Clock, 
  Calendar, 
  ExternalLink, 
  ChevronLeft, 
  Stethoscope, 
  Mail, 
  AlertCircle, 
  DollarSign, 
  Award, 
  Siren, 
  MessageCircle,
  ShieldCheck,
  ThumbsUp,
  Share2,
  UserPlus
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

const AppointmentBookingForm = React.lazy(() => import('../components/AppointmentBookingForm'));

export default function DoctorDetailsPage() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showShareSuccess, setShowShareSuccess] = useState(false);

  useEffect(() => {
    const fetchDoctor = async () => {
      if (!id) return;
      try {
        const doctorRef = doc(db, 'doctors', id);
        const docSnap = await getDoc(doctorRef);
        if (docSnap.exists()) {
          const data = { id: docSnap.id, ...docSnap.data() } as Doctor;
          
          // Check for expiry
          if (data.isActive && data.expiryDate) {
            const now = new Date();
            const expiry = new Date(data.expiryDate);
            if (now > expiry) {
              await updateDoc(doctorRef, { isActive: false });
              data.isActive = false;
            }
          }
          
          setDoctor(data);

          // Check if current user is admin
          const currentUser = auth.currentUser;
          if (currentUser) {
            if (currentUser.email === 'khelifa.learning@gmail.com') {
              setIsAdmin(true);
            } else {
              const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
              if (adminSnap.exists()) {
                setIsAdmin(true);
              }
            }
          }

          // Increment profile views
          try {
            await updateDoc(doctorRef, { 
              profileViews: (data.profileViews || 0) + 1 
            });
          } catch (e) {
            console.error("Failed to increment views:", e);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `doctors/${id}`);
      } finally {
        setLoading(false);
      }
    };
    fetchDoctor();
  }, [id]);

  const trackClick = async (field: 'callClicks' | 'mapClicks' | 'whatsappClicks') => {
    if (!doctor || !id) return;
    try {
      const doctorRef = doc(db, 'doctors', id);
      await updateDoc(doctorRef, { 
        [field]: (doctor[field] || 0) + 1 
      });
    } catch (e) {
      console.error(`Failed to increment ${field}:`, e);
    }
  };

  const handleRecommend = async () => {
    if (!doctor) return;
    try {
      const doctorRef = doc(db, 'doctors', doctor.id);
      const newCount = (doctor.recommendations || 0) + 1;
      await updateDoc(doctorRef, { recommendations: newCount });
      setDoctor({ ...doctor, recommendations: newCount });
      // Store in local storage to prevent multiple recommendations from same browser
      localStorage.setItem(`recommended_${doctor.id}`, 'true');
    } catch (error) {
      console.error("Failed to recommend doctor:", error);
    }
  };

  const hasRecommended = id ? localStorage.getItem(`recommended_${id}`) === 'true' : false;

  if (loading) {
    return <PageLoader />;
  }

  if (!doctor || (!doctor.isActive && !loading && !isAdmin && doctor.ownerId !== auth.currentUser?.uid)) {
    return (
      <div className="max-w-xl mx-auto py-20 px-4 text-center">
        <div className="w-20 h-20 bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner transition-colors">
          <AlertCircle size={40} />
        </div>
        <h2 className="text-3xl font-black mb-4 text-slate-900 dark:text-white transition-colors">{t('account_inactive_title')}</h2>
        <p className="text-lg text-slate-500 dark:text-slate-400 mb-10 leading-relaxed transition-colors">{t('account_inactive_msg')}</p>
        <Link to="/" className="text-brand-primary font-black underline underline-offset-8">
          {t('back_to_home')}
        </Link>
      </div>
    );
  }

  const isCurrentlyOnVacation = doctor ? isDoctorOnVacation(doctor) : false;
  const isCurrentlyAbsent = doctor ? isDoctorAbsentToday(doctor) : false;
  const currentAbsence = doctor ? getDoctorAbsenceToday(doctor) : null;

  const isOpen = doctor ? isClinicOpen(doctor) : false;
  const canViewSensitiveDates = isAdmin || (auth.currentUser && doctor?.ownerId === auth.currentUser.uid);

  const todayStr = getLocalDateString();
  const isLocumActive = doctor?.replacementDoctor && 
    todayStr >= doctor.replacementDoctor.startDate && 
    (!doctor.replacementDoctor.endDate || todayStr <= doctor.replacementDoctor.endDate);

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          <Link to="/#search" className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-brand-primary transition-colors">
            <ChevronLeft size={20} className="rtl:-rotate-180" />
            {t('back_to_search')}
          </Link>
          
          <button 
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              setShowShareSuccess(true);
              setTimeout(() => setShowShareSuccess(false), 3000);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-brand-primary/10 hover:text-brand-primary transition-all text-xs font-black uppercase relative"
          >
            <Share2 size={16} />
            {t('share_qr')}
            {showShareSuccess && (
              <motion.span 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute -top-10 left-1/2 -translate-x-1/2 px-3 py-1 bg-emerald-500 text-white text-[10px] rounded-lg shadow-lg whitespace-nowrap"
              >
                {t('link_copied_success')}
              </motion.span>
            )}
          </button>
        </div>
        
        {doctor && (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {isLocumActive && (
              <div className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-brand-primary text-white rounded-xl sm:rounded-2xl font-black text-[9px] sm:text-[10px] uppercase shadow-lg shadow-brand-primary/20 border border-brand-primary/30 group">
                <UserPlus size={14} className="animate-pulse group-hover:scale-110 transition-transform" />
                {t('locum_badge')}
              </div>
            )}
            
            <div className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl font-black text-[9px] sm:text-[10px] uppercase transition-all shadow-md backdrop-blur-md border ${isOpen ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/20' : 'bg-rose-500 text-white border-rose-400 shadow-rose-500/20'}`}>
              <div className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-white ${isOpen ? 'animate-pulse shadow-[0_0_8px_rgba(255,255,255,0.8)]' : ''}`} />
              {isOpen ? t('clinic_open_now') : (isCurrentlyOnVacation ? t('currently_on_vacation') : (isCurrentlyAbsent ? t('doctor_absent') : (doctor.restDays?.includes(['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date().getDay()]) ? t('rest_days') : t('clinic_closed_now'))))}
            </div>

            {doctor.isEmergencyAvailable && (
              <div className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-amber-500 text-white rounded-xl sm:rounded-2xl font-black text-[9px] sm:text-[10px] uppercase shadow-lg shadow-amber-500/20 border border-amber-400">
                <Siren size={14} className="animate-bounce" />
                {t('emergency_status')}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        {/* Profile Card */}
        <div className="md:col-span-2 space-y-8">
          {isLocumActive && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-8 bg-brand-primary border-2 border-brand-primary/20 rounded-[2.5rem] relative overflow-hidden text-white shadow-xl shadow-brand-primary/20"
            >
               <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
               <div className="flex flex-col md:flex-row items-center md:items-start gap-8 relative z-10">
                  <div className="w-24 h-24 bg-white/20 rounded-3xl flex items-center justify-center backdrop-blur-md shrink-0 border border-white/30 overflow-hidden shadow-2xl">
                    {doctor.replacementDoctor?.image ? (
                      <img src={doctor.replacementDoctor.image} alt="Replacement" className="w-full h-full object-cover" />
                    ) : (
                      <UserPlus size={40} className="text-white/40" />
                    )}
                  </div>
                  <div className="flex-1 text-center md:text-start">
                    <h4 className="text-2xl font-black mb-2">
                      {t('locum_alert_title')}
                    </h4>
                    <p className="text-white/90 font-bold mb-6 text-lg leading-relaxed">
                      {t('locum_alert_body', { 
                        name: doctor.replacementDoctor!.name,
                        start: formatDate(doctor.replacementDoctor!.startDate, i18n.language),
                        endMsg: doctor.replacementDoctor!.endDate 
                          ? t('locum_until_specified', { date: formatDate(doctor.replacementDoctor!.endDate, i18n.language) })
                          : t('locum_until_unknown')
                      })}
                    </p>
                  </div>
               </div>
            </motion.div>
          )}

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 transition-all duration-300"
          >
            <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center mb-8">
              <div className="w-24 h-24 bg-brand-primary/10 text-brand-primary rounded-3xl flex items-center justify-center shrink-0 overflow-hidden border border-slate-100 dark:border-slate-800 transition-colors">
                {doctor.image ? (
                  <img src={doctor.image} alt={doctor.lastName} className="w-full h-full object-cover" />
                ) : (
                  <Stethoscope size={48} />
                )}
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-3 mb-1">
                  <h1 className="text-3xl font-bold text-slate-800 dark:text-white transition-colors">{t('dr_prefix')} {doctor.firstName} {doctor.lastName}</h1>
                  {isCurrentlyOnVacation && (
                    <span className="px-3 py-1 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-full text-xs font-bold uppercase transition-all shadow-sm">
                      {t('currently_on_vacation')}
                    </span>
                  )}
                  {!doctor.isActive && (
                    <span className="px-3 py-1 bg-amber-100 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-full text-xs font-bold uppercase transition-all shadow-sm">
                      {t('inactive')}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4 mt-4">
                   {doctor.yearsExperience && doctor.yearsExperience > 0 && (
                     <div className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 transition-colors shadow-sm">
                        <Award size={16} className="text-brand-primary" />
                        <span className={`text-xs font-black uppercase ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}>{doctor.yearsExperience} {t('years_experience')}</span>
                     </div>
                   )}
                   <div className="flex items-center gap-2 px-4 py-2 bg-brand-primary/5 dark:bg-brand-primary/10 border border-brand-primary/20 rounded-xl text-brand-primary transition-colors shadow-sm">
                      <ThumbsUp size={16} />
                      <span className={`text-xs font-black uppercase ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}>{doctor.recommendations || 0} {t('recommendations')}</span>
                   </div>
                   
                   {canViewSensitiveDates && (
                     <div className="flex flex-wrap gap-2 w-full mt-2">
                        {doctor.activationDate && (
                          <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800 rounded-lg text-blue-600 dark:text-blue-400 transition-colors">
                            <Calendar size={14} />
                            <span className="text-[10px] font-black uppercase">{t('activation_date')}: {formatDate(doctor.activationDate, i18n.language)}</span>
                          </div>
                        )}
                        {doctor.expiryDate && (
                          <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-800 rounded-lg text-amber-600 dark:text-amber-400 transition-colors">
                            <Clock size={14} />
                            <span className="text-[10px] font-black uppercase">{t('expiry_date')}: {formatDate(doctor.expiryDate, i18n.language)}</span>
                          </div>
                        )}
                     </div>
                   )}

                   <button 
                     onClick={handleRecommend}
                     disabled={hasRecommended}
                     className={`flex items-center justify-center gap-2 px-6 py-2 rounded-xl font-black text-xs uppercase transition-all shadow-lg mt-2 ${hasRecommended ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-brand-primary text-white hover:bg-brand-primary/90 active:scale-95 shadow-brand-primary/20'}`}
                   >
                     <ThumbsUp size={16} />
                     {hasRecommended ? t('recommended') : t('recommend_doctor')}
                   </button>
                </div>
              </div>
            </div>

            {doctor.qualifications && doctor.qualifications.length > 0 && (
              <div className="mb-8 p-6 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors">
                <h3 className={`text-sm font-black text-slate-400 dark:text-slate-500 uppercase mb-4 flex items-center gap-2 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>
                  <ShieldCheck size={16} className="text-brand-primary" />
                  {t('qualifications')}
                </h3>
                <ul className="space-y-2">
                  {doctor.qualifications.map((q, idx) => (
                    <li key={`detail-qual-${idx}`} className="flex items-center gap-3 text-slate-700 dark:text-slate-300 font-bold transition-colors text-sm">
                      <div className="w-1.5 h-1.5 bg-brand-primary rounded-full shrink-0" />
                      {q}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {doctor.expertises && doctor.expertises.length > 0 && (
              <div className="mb-8 p-6 bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl border border-slate-100 dark:border-slate-800 transition-all">
                <h3 className={`text-sm font-black text-slate-400 dark:text-slate-500 uppercase mb-4 flex items-center gap-2 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>
                  <Stethoscope size={16} className="text-brand-primary" />
                  {t('expertises')}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {doctor.expertises.map((ex, idx) => (
                    <span key={`detail-expertise-${idx}`} className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 text-sm font-bold shadow-sm transition-all hover:border-brand-primary cursor-default">
                      {ex}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-8 py-8 border-t border-slate-100 dark:border-slate-800 transition-colors">
              <div>
                <h3 className={`text-sm font-bold text-slate-400 dark:text-slate-500 uppercase mb-4 ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}>{t('clinic_info')}</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="text-brand-primary shrink-0" size={20} />
                    <div>
                      <p className="font-bold text-slate-800 dark:text-white transition-colors">{doctor.city}, {doctor.state}</p>
                      <p className="text-slate-500 dark:text-slate-400 text-sm transition-colors">{doctor.address}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="text-brand-primary shrink-0" size={20} />
                    <div className="flex flex-col">
                      <div className="flex items-center gap-3">
                        <p className="font-bold text-slate-800 dark:text-white transition-colors">{doctor.clinicPhone}</p>
                      </div>
                      {doctor.clinicPhone2 && (
                        <p className="font-bold text-slate-800 dark:text-white transition-colors mt-1">{doctor.clinicPhone2}</p>
                      )}
                    </div>
                  </div>
                  {doctor.googleMapsUrl && (
                    <a 
                      href={doctor.googleMapsUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      onClick={() => trackClick('mapClicks')}
                      className="flex items-center gap-2 text-brand-secondary font-bold hover:underline"
                    >
                      <ExternalLink size={18} />
                      {t('view_on_map')}
                    </a>
                  )}
                </div>
              </div>

              <div>
                <h3 className={`text-sm font-bold text-slate-400 dark:text-slate-500 uppercase mb-4 ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}>{t('work_schedule_title')}</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <Clock className="text-brand-primary shrink-0" size={20} />
                    <div className="flex-1">
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">{t('working_hours')}</p>
                      {typeof doctor.workingHours === 'object' ? (
                        <div className="space-y-3 mt-4">
                          {DAYS_OF_WEEK.map(day => {
                            const dayHours = doctor.workingHours[day.id as keyof typeof doctor.workingHours];
                            const isRestDay = doctor.restDays?.includes(day.id);
                            
                            if (isRestDay) {
                               return (
                                 <div key={day.id} className="text-sm p-3 bg-red-50/50 dark:bg-red-900/10 rounded-xl border border-red-100 dark:border-red-900/20">
                                   <div className="flex justify-between items-center">
                                      <span className="font-black text-slate-800 dark:text-white">{i18n.language === 'ar' ? day.ar : day.fr}</span>
                                      <span className="text-[10px] font-black text-red-500 uppercase tracking-widest bg-red-100 dark:bg-red-900/30 px-2 py-0.5 rounded-lg">{t('rest_days')}</span>
                                   </div>
                                 </div>
                               );
                            }

                            if (!dayHours) return null;
                            
                            // If it's a slots array structure
                            if (typeof dayHours === 'object' && Array.isArray((dayHours as any).slots)) {
                              const validSlots = (dayHours as any).slots.filter((s: any) => s.from && s.to);
                              if (validSlots.length === 0) return null;

                              return (
                                <div key={day.id} className="text-sm p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800/50">
                                  <span className="font-black text-slate-800 dark:text-white block mb-2">{i18n.language === 'ar' ? day.ar : day.fr}:</span>
                                  <div className="flex flex-col gap-2">
                                    {validSlots.map((slot: any, idx: number) => (
                                      <div key={`detail-slot-${day.id}-${idx}`} className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                          <div className={`w-1.5 h-1.5 rounded-full ${slot.type === 'continuous' ? 'bg-blue-500' : slot.type === 'afternoon' ? 'bg-brand-secondary' : slot.type === 'evening' ? 'bg-indigo-500' : 'bg-brand-primary'}`} />
                                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{slot.type ? t(`${slot.type}_session`) : (dayHours as any).isContinuous ? t('continuous_session') : `${t('working_session')} ${validSlots.length > 1 ? `#${idx + 1}` : ''}`}:</span>
                                        </div>
                                        <span className="text-slate-600 dark:text-slate-400 font-bold transition-colors">{slot.from} - {slot.to}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            }

                            // If it's a legacy session object (morning/afternoon)
                            if (typeof dayHours === 'object' && !Array.isArray(dayHours)) {
                              const hasMorning = dayHours.morning?.from && dayHours.morning?.to;
                              const hasAfternoon = dayHours.afternoon?.from && dayHours.afternoon?.to;
                              const isContinuous = dayHours.isContinuous;
                              
                              if (!hasMorning && !hasAfternoon && !isContinuous) return null;

                              return (
                                <div key={day.id} className="text-sm p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800/50">
                                  <span className="font-black text-slate-800 dark:text-white block mb-2">{i18n.language === 'ar' ? day.ar : day.fr}:</span>
                                  <div className="flex flex-col gap-2">
                                    {(dayHours.isContinuous || (dayHours as any).continuous?.from) ? (
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                          <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
                                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('continuous_session')}:</span>
                                        </div>
                                        <span className="text-slate-600 dark:text-slate-400 font-bold transition-colors">{(dayHours as any).continuous?.from || (dayHours as any).morning?.from} - {(dayHours as any).continuous?.to || (dayHours as any).morning?.to}</span>
                                      </div>
                                    ) : (
                                      <>
                                        {hasMorning && (
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              <div className="w-1.5 h-1.5 bg-brand-primary rounded-full" />
                                              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('morning_session')}:</span>
                                            </div>
                                            <span className="text-slate-600 dark:text-slate-400 font-bold transition-colors">{dayHours.morning.from} - {dayHours.morning.to}</span>
                                          </div>
                                        )}
                                        {hasAfternoon && (
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              <div className="w-1.5 h-1.5 bg-brand-secondary rounded-full" />
                                              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('afternoon_session')}:</span>
                                            </div>
                                            <span className="text-slate-600 dark:text-slate-400 font-bold transition-colors">{dayHours.afternoon.from} - {dayHours.afternoon.to}</span>
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            }
                            
                            // If it's a legacy string
                            if (typeof dayHours === 'string' && dayHours.trim() !== '') {
                               return (
                                 <div key={day.id} className="text-sm p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800/50">
                                   <span className="font-black text-slate-800 dark:text-white min-w-[70px] inline-block">{i18n.language === 'ar' ? day.ar : day.fr}:</span>
                                   <span className="text-slate-600 dark:text-slate-400 font-bold"> {dayHours}</span>
                                 </div>
                               );
                            }
                            
                            return null;
                          })}
                        </div>
                      ) : (
                        <p className="text-slate-700 dark:text-slate-200 font-bold whitespace-pre-wrap transition-colors mt-2 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800/50">{doctor.workingHours}</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Pricing Info */}
            {(doctor.consultationFee || (doctor.additionalServices && doctor.additionalServices.length > 0)) && (
              <div className="pt-8 border-t border-slate-100 dark:border-slate-800 transition-colors">
                <h3 className={`text-sm font-bold text-slate-400 dark:text-slate-500 uppercase mb-4 ${i18n.language !== 'ar' ? 'tracking-wider' : ''}`}>{t('pricing_title')}</h3>
                <div className="grid sm:grid-cols-2 gap-8">
                  {doctor.consultationFee && (
                    <div className="flex items-start gap-4 p-4 bg-emerald-50/30 dark:bg-emerald-900/10 rounded-2xl border border-emerald-50 dark:border-emerald-900/20">
                      <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center text-emerald-500 dark:text-emerald-400 shadow-sm transition-colors">
                        <DollarSign size={20} />
                      </div>
                      <div>
                        <p className={`text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-1 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('consultation_fee')}</p>
                        <p className="font-black text-emerald-600 dark:text-emerald-400 text-2xl">{doctor.consultationFee} <span className="text-sm">{t('dzd')}</span></p>
                      </div>
                    </div>
                  )}
                  {doctor.additionalServices && doctor.additionalServices.length > 0 && (
                    <div className="space-y-4">
                       <p className={`text-xs font-black text-slate-400 dark:text-slate-500 uppercase mb-1 ${i18n.language !== 'ar' ? 'tracking-widest' : ''}`}>{t('additional_services')}</p>
                       <div className="space-y-2">
                          {doctor.additionalServices.map((service, idx) => (
                            <div key={`detail-service-${service.name}-${idx}`} className="flex justify-between items-center p-3 px-4 bg-slate-50 dark:bg-slate-800 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                              <span className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                                {i18n.language === 'ar' ? (service.nameAr || service.name) : (service.nameFr || service.name)}
                              </span>
                              <span className="font-black text-brand-primary text-sm">{service.price} {t('dzd')}</span>
                            </div>
                          ))}
                       </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </motion.div>

          {/* Vacations */}
          {doctor.vacations && doctor.vacations.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 transition-all duration-300"
            >
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2 dark:text-white">
                <Calendar className="text-brand-primary" />
                {t('vacation_schedule_title')}
              </h2>
              <div className="space-y-4">
                {doctor.vacations.map((v, i) => (
                  <div key={`detail-vacation-${v.startDate}-${i}`} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700">
                    <div className="flex items-center gap-4">
                      <div className="flex flex-col">
                         <span className="text-xs text-slate-400 dark:text-slate-500 font-bold uppercase">{t('period_label')}</span>
                         <span className="font-bold text-slate-800 dark:text-slate-200">
                           {v.endDate 
                             ? t('from_date_to_date', { start: formatDate(v.startDate, i18n.language), end: formatDate(v.endDate, i18n.language) })
                             : `${t('from')} ${formatDate(v.startDate, i18n.language)} (${t('on_vacation_indefinite')})`
                           }
                         </span>
                      </div>
                    </div>
                    {(() => {
                      const today = new Date().toISOString().split('T')[0];
                      const isActive = today >= v.startDate && (!v.endDate || today <= v.endDate);
                      if (isActive) {
                        return (
                          <span className="px-3 py-1 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-full text-xs font-bold uppercase shrink-0">
                            {t('clinic_of_doctor_is_closed')}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Absences */}
          {doctor.absences && doctor.absences.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 }}
              className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 transition-all duration-300"
            >
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2 dark:text-white">
                <Calendar className="text-rose-500" />
                {t('registered_absences')}
              </h2>
              <div className="space-y-4">
                {doctor.absences.map((a: any, i: number) => (
                  <div 
                    key={`detail-absence-${a.date}-${i}`} 
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-rose-500/10 transition-all duration-300"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 flex-1">
                      <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/20 rounded-xl flex items-center justify-center text-rose-500 shrink-0">
                        <Calendar size={22} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8 flex-1">
                        <div>
                          <span className="block text-[10px] text-rose-500 font-bold uppercase tracking-wider">{t('absence_date')}</span>
                          <span className="font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-200">
                            {formatDate(a.date, i18n.language)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">{t('absence_time')}</span>
                          <span className="font-bold text-sm sm:text-base text-slate-700 dark:text-slate-300">
                            {a.isFullDay ? t('all_day') : `${a.startTime} - ${a.endTime}`}
                          </span>
                        </div>
                        {a.reason && (
                          <div>
                            <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">{t('absence_reason')}</span>
                            <span className="inline-block font-medium text-xs sm:text-sm text-rose-600 dark:text-rose-400/90 bg-rose-50/50 dark:bg-rose-950/10 px-2.5 py-1 rounded-lg">
                              {a.reason}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                    {(() => {
                      const todayStr = getLocalDateString();
                      const isToday = a.date === todayStr;
                      if (isToday) {
                        return (
                          <span className="px-3 py-1.5 bg-rose-500 text-white rounded-xl text-[10px] font-black uppercase shrink-0 self-start sm:self-auto shadow-md shadow-rose-500/20 animate-pulse">
                            {t('doctor_absent')}
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>

        {/* Action Sidebar */}
        <div className="space-y-6">
          {doctor.appointmentsEnabled && (
            <React.Suspense fallback={<div className="h-40 bg-slate-100 animate-pulse rounded-3xl" />}>
              <AppointmentBookingForm doctor={doctor} />
            </React.Suspense>
          )}

          <div className="bg-brand-primary p-8 rounded-3xl text-white shadow-xl shadow-brand-primary/20 sticky top-24">
            <h3 className="text-xl font-bold mb-4">{t('book_appointment_now')}</h3>
            <p className="mb-8 text-white/80">{t('contact_clinic_to_confirm')}</p>
            
            <a 
              href={`tel:${doctor.clinicPhone}`}
              onClick={() => trackClick('callClicks')}
              className="w-full bg-white text-brand-primary py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-slate-50 transition-all mb-4 shadow-lg"
            >
              <Phone size={24} />
              {t('call_clinic')}
            </a>

            {doctor.clinicPhone2 && (
              <a 
                href={`tel:${doctor.clinicPhone2}`}
                onClick={() => trackClick('callClicks')}
                className="w-full bg-white text-brand-primary py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-slate-50 transition-all mb-4 shadow-lg"
              >
                <Phone size={24} />
                {t('clinic_phone_2')}
              </a>
            )}

            {(() => {
              const isMobile = (num: string) => {
                const clean = num?.replace(/[\s\-\(\)]/g, '');
                return clean?.startsWith('05') || clean?.startsWith('06') || clean?.startsWith('07') || clean?.startsWith('+2135') || clean?.startsWith('+2136') || clean?.startsWith('+2137') || clean?.startsWith('2135') || clean?.startsWith('2136') || clean?.startsWith('2137');
              };

              const whatsappNumber = isMobile(doctor.clinicPhone)
                ? doctor.clinicPhone
                : (doctor.clinicPhone2 && isMobile(doctor.clinicPhone2) ? doctor.clinicPhone2 : null);

              if (whatsappNumber) {
                const formattedNum = whatsappNumber.replace(/[\s\-\(\)\+]/g, '');
                const finalNum = formattedNum.startsWith('0') ? '213' + formattedNum.substring(1) : (formattedNum.startsWith('213') ? formattedNum : '213' + formattedNum);
                
                return (
                  <a 
                    href={`https://wa.me/${finalNum}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackClick('whatsappClicks')}
                    className="w-full bg-emerald-500 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-emerald-600 transition-all mb-4 shadow-lg shadow-emerald-500/20"
                  >
                    <MessageCircle size={24} />
                    {t('send_message')}
                  </a>
                );
              }
              
              return (
                <button 
                  onClick={() => {
                    trackClick('whatsappClicks'); // Treat as general interest
                    if (doctor.email) {
                      window.location.href = `mailto:${doctor.email}?subject=${encodeURIComponent(t('contact_via_tabibi'))}`;
                    } else {
                      const subject = encodeURIComponent(t('contact_via_tabibi'));
                      const body = encodeURIComponent(`${t('doctor_id_label')}: ${doctor.id}`);
                      window.location.href = `mailto:admin@tabibi.dz?subject=${subject}&body=${body}`;
                    }
                  }}
                  className="w-full bg-brand-secondary text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:opacity-90 transition-all shadow-lg border border-white/10 mb-4"
                >
                  <Mail size={24} />
                  {t('send_message')}
                </button>
              );
            })()}
            
            <p className="mt-8 text-xs text-center text-white/60">
              {t('found_on_tabibi')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
