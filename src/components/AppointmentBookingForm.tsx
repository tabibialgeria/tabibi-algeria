import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Calendar as CalendarIcon, 
  Clock, 
  User, 
  Phone, 
  CheckCircle,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, limit } from 'firebase/firestore';
import { Doctor } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { handleFirestoreError, OperationType } from '../lib/firebase';
import { useEffect } from 'react';
import toast from 'react-hot-toast';

interface Props {
  doctor: Doctor;
}

export default function AppointmentBookingForm({ doctor }: Props) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error' | 'limit_reached' | 'closed' | 'rest_day' | 'vacation' | 'absent'>('idle');
  const [absenceDetails, setAbsenceDetails] = useState<any | null>(null);
  const getLocalDateString = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [formData, setFormData] = useState({
    patientName: '',
    patientPhone: '',
    date: getLocalDateString()
  });

  const checkAvailability = async (selectedDate: string) => {
    const dateObj = new Date(selectedDate);
    const dayIds = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
    const dayId = dayIds[dateObj.getDay()];

    // 0. Check vacations
    const onVacation = doctor.vacations && Array.isArray(doctor.vacations) && doctor.vacations.some(v => {
      if (v.endDate) {
        return selectedDate >= v.startDate && selectedDate <= v.endDate;
      }
      return selectedDate >= v.startDate;
    });

    if (onVacation) {
        setStatus('vacation');
        return false;
    }

    // 0.1 Check absences
    const activeAbsences = (doctor as any).absences || [];
    const matchedAbsence = activeAbsences.find((a: any) => a.date === selectedDate);
    if (matchedAbsence) {
      setAbsenceDetails(matchedAbsence);
      if (matchedAbsence.isFullDay) {
        setStatus('absent');
        return false;
      }
    } else {
      setAbsenceDetails(null);
    }

    // 1. Check if it's a rest day or has no working hours
    const hours = (doctor.workingHours as any)?.[dayId];
    if (!hours || doctor.restDays?.includes(dayId)) {
        setStatus('rest_day');
        return false;
    }

    const getMinutes = (timeStr: string | undefined) => {
      if (!timeStr) return -1;
      const [h, m] = timeStr.split(':').map(Number);
      return h * 60 + m;
    };

    let hasWorkingHours = false;
    let lastTo = -1;

    if (Array.isArray(hours.slots)) {
      hasWorkingHours = hours.slots.some((s: any) => s.from && s.to);
      hours.slots.forEach((s: any) => {
        const t = getMinutes(s.to);
        if (t > lastTo) lastTo = t;
      });
    } else {
      // Legacy support
      const isContinuous = hours?.isContinuous;
      if (isContinuous) {
        const cTo = getMinutes(hours?.continuous?.to || hours?.morning?.to);
        hasWorkingHours = getMinutes(hours?.continuous?.from || hours?.morning?.from) !== -1 && cTo !== -1;
        lastTo = cTo;
      } else {
        const mTo = getMinutes(hours?.morning?.to);
        const aTo = getMinutes(hours?.afternoon?.to);
        hasWorkingHours = (getMinutes(hours?.morning?.from) !== -1 && mTo !== -1) || 
                         (getMinutes(hours?.afternoon?.from) !== -1 && aTo !== -1);
        lastTo = Math.max(mTo, aTo);
      }
    }

    if (!hasWorkingHours) {
        setStatus('rest_day');
        return false;
    }

    // 2. If selecting today, check if it's already past the last working hour of the day
    const todayStr = getLocalDateString();
    if (selectedDate === todayStr) {
       const now = new Date();
       const currentTime = now.getHours() * 60 + now.getMinutes();
       
       if (lastTo !== -1 && currentTime >= lastTo) {
          setStatus('closed');
          return false;
       }
    }

    // 2. Check daily limit
    if (doctor.dailyAppointmentLimit && doctor.dailyAppointmentLimit > 0) {
        try {
            const q = query(
                collection(db, 'appointments'),
                where('doctorId', '==', doctor.id),
                where('date', '==', selectedDate),
                where('status', 'in', ['pending', 'confirmed']),
                limit(100)
            );
            const snap = await getDocs(q);
            if (snap.size >= doctor.dailyAppointmentLimit) {
                setStatus('limit_reached');
                return false;
            }
        } catch (e) {
            handleFirestoreError(e, OperationType.LIST, 'appointments');
        }
    }

    setStatus('idle');
    return true;
  };

  useEffect(() => {
    if (formData.date) {
        checkAvailability(formData.date);
    }
  }, [formData.date, doctor.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.patientName || !formData.patientPhone || !formData.date) return;

    const isAvailable = await checkAvailability(formData.date);
    if (!isAvailable) return;

    // Basic phone validation (Algerian formats: 05, 06, 07 followed by 8 digits)
    const phoneRegex = /^(05|06|07)\d{8}$/;
    if (!phoneRegex.test(formData.patientPhone)) {
      toast.error(t('invalid_phone_format'));
      return;
    }

    setStatus('loading');
    try {
      const isAutoConfirm = doctor.appointmentsEnabled;
      const appointmentRef = await addDoc(collection(db, 'appointments'), {
        doctorId: doctor.id,
        ...formData,
        time: '', // Added empty time for indexing/sorting consistency
        status: isAutoConfirm ? 'confirmed' : 'pending',
        createdAt: serverTimestamp()
      });

      // Send notification to doctor
      try {
        await addDoc(collection(db, 'notifications'), {
          recipientId: doctor.id,
          title: isAutoConfirm ? t('new_confirmed_appointment_notif_title') : t('new_appointment_notif_title'),
          message: isAutoConfirm 
            ? t('new_confirmed_appointment_notif_body', { name: formData.patientName })
            : t('new_appointment_notif_body', { name: formData.patientName }),
          type: isAutoConfirm ? 'appointment_confirmed' : 'appointment_new',
          read: false,
          createdAt: serverTimestamp(),
          link: `/dashboard?tab=appointments&id=${appointmentRef.id}`
        });
      } catch (notifError) {
        console.error("Failed to send notification:", notifError);
        // Don't fail the whole booking if notification fails
      }

      setStatus('success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appointments');
      setStatus('error');
    }
  };

  const getGoogleCalendarUrl = () => {
    try {
      if (!formData.date) return '#';
      const dateStr = formData.date.replace(/-/g, '');
      const nextDate = new Date(formData.date);
      nextDate.setDate(nextDate.getDate() + 1);
      const nextDateStr = nextDate.toISOString().split('T')[0].replace(/-/g, '');
      
      const docFullName = `${doctor.firstName} ${doctor.lastName}`;
      const title = encodeURIComponent(
        i18n.language === 'ar' 
          ? `موعد طبي: د. ${docFullName}` 
          : `Rendez-vous médical: Dr. ${docFullName}`
      );
      
      const details = encodeURIComponent(
        i18n.language === 'ar'
          ? `موعد طبي محجوز لدى عيادة دكتور ${docFullName} (${t(doctor.specialty)}).\nاسم المريض: ${formData.patientName}\nرقم الهاتف: ${formData.patientPhone}\n\nتم الحجز عبر منصة طبيبي الجزائر.`
          : `Rendez-vous médical chez Dr. ${docFullName} (${t(doctor.specialty)}).\nPatient: ${formData.patientName}\nTel: ${formData.patientPhone}\n\nRéservé via la plateforme Tabibi Algérie.`
      );
      
      const location = encodeURIComponent(`${doctor.address || ''}, ${t(doctor.city || '')}`);
      
      return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${dateStr}/${nextDateStr}&details=${details}&location=${location}`;
    } catch (e) {
      console.error(e);
      return '#';
    }
  };

  if (status === 'success') {
    const isAutoConfirm = doctor.appointmentsEnabled;
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-emerald-50 dark:bg-emerald-900/10 p-8 rounded-3xl border border-emerald-100 dark:border-emerald-800 text-center space-y-5"
      >
        <div className="w-16 h-16 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
          <CheckCircle size={32} />
        </div>
        <div className="space-y-1">
          <h4 className="text-emerald-700 dark:text-emerald-400 font-black text-xl">
            {isAutoConfirm ? t('appointment_confirmed_auto') : t('appointment_sent')}
          </h4>
          <p className="text-emerald-600/70 dark:text-emerald-400/60 font-medium text-sm">
            {isAutoConfirm ? t('appointment_confirmed_auto_desc') : t('doctor_will_contact_you')}
          </p>
        </div>

        <div className="pt-2">
          <a
            href={getGoogleCalendarUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 bg-brand-primary text-white font-black text-sm rounded-2xl shadow-lg shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            <CalendarIcon size={18} />
            <span>{t('add_to_google_calendar')}</span>
          </a>
        </div>

        <div className="pt-1">
          <button 
            onClick={() => setStatus('idle')}
            className="text-emerald-600 dark:text-emerald-400 font-black text-xs uppercase tracking-widest hover:underline"
          >
            {t('book_another')}
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-brand-primary/10 shadow-sm transition-all duration-300">
      <h3 className="text-xl font-black text-slate-800 dark:text-white mb-6 flex items-center gap-3">
        <CalendarIcon className="text-brand-primary" size={24} />
        {t('book_appointment')}
      </h3>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <label className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== 'ar' ? 'tracking-widest' : ''} ml-1`}>{t('patient_name_and_surname')}</label>
          <div className="relative group">
            <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors" size={18} />
            <input 
              required
              onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
              onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
              className="w-full pl-12 pr-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl font-bold dark:text-white outline-none transition-all text-sm"
              placeholder={t('patient_name_and_surname')}
              value={formData.patientName}
              onChange={e => setFormData({...formData, patientName: e.target.value})}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== 'ar' ? 'tracking-widest' : ''} ml-1`}>{t('phone')}</label>
          <div className="relative group">
            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors" size={18} />
            <input 
              required
              onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
              onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
              type="tel"
              className="w-full pl-12 pr-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl font-bold dark:text-white outline-none transition-all text-sm"
              placeholder="0XXXXXXXXX"
              value={formData.patientPhone}
              onChange={e => setFormData({...formData, patientPhone: e.target.value})}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className={`text-[10px] font-black text-slate-400 uppercase ${i18n.language !== 'ar' ? 'tracking-widest' : ''} ml-1`}>{t('appointment_date')} ({t('date_format_hint')})</label>
          <div className="relative group">
            <CalendarIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors" size={18} />
            <input 
              required
              onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
              onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
              type="date"
              min={getLocalDateString()}
              className="w-full pl-12 pr-4 py-4 bg-slate-50 dark:bg-slate-800/50 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl font-bold dark:text-white outline-none transition-all text-sm"
              value={formData.date}
              onChange={e => setFormData({...formData, date: e.target.value})}
            />
          </div>
          {absenceDetails && !absenceDetails.isFullDay && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 rounded-2xl text-amber-600 dark:text-amber-400 text-xs font-bold transition-colors">
              {absenceDetails.reason 
                ? t('doctor_absent_hours_reason', { start: absenceDetails.startTime, end: absenceDetails.endTime, reason: absenceDetails.reason })
                : t('doctor_absent_hours', { start: absenceDetails.startTime, end: absenceDetails.endTime })}
            </div>
          )}
        </div>

        <button 
          disabled={status === 'loading' || status === 'limit_reached' || status === 'closed'}
          className="w-full py-4 bg-brand-primary text-white rounded-2xl font-black shadow-lg shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:scale-100"
        >
          {status === 'loading' ? <Loader2 className="animate-spin" /> : t('book_appointment')}
        </button>

        {status === 'limit_reached' && (
          <div className="p-4 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 rounded-2xl flex items-center gap-3 text-amber-600 dark:text-amber-400 text-xs font-bold transition-colors">
            <AlertCircle size={18} className="shrink-0" />
            {t('limit_reached')}
          </div>
        )}

        {status === 'closed' && (
          <div className="p-4 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 rounded-2xl flex flex-col gap-2 text-red-600 dark:text-red-400 text-xs font-bold transition-colors">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="shrink-0" />
              <span>{t('clinic_currently_closed')}</span>
            </div>
            <p className="opacity-80 font-medium">{t('clinic_closed_or_rest_day')}</p>
          </div>
        )}

        {status === 'rest_day' && (
          <div className="p-4 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/20 rounded-2xl flex flex-col gap-2 text-amber-600 dark:text-amber-400 text-xs font-bold transition-colors">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="shrink-0" />
              <span>{t('rest_days_label')}</span>
            </div>
            <p className="opacity-80 font-medium">{t('clinic_closed_or_rest_day')}</p>
          </div>
        )}

        {status === 'vacation' && (
          <div className="p-4 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 rounded-2xl flex flex-col gap-2 text-red-600 dark:text-red-400 text-xs font-bold transition-colors">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="shrink-0" />
              <span>{t('on_vacation')}</span>
            </div>
            <p className="opacity-80 font-medium">{t('clinic_closed_or_rest_day')}</p>
          </div>
        )}

        {status === 'absent' && (
          <div className="p-4 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 rounded-2xl flex flex-col gap-2 text-red-600 dark:text-red-400 text-xs font-bold transition-colors">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="shrink-0" />
              <span>{t('doctor_absent')}</span>
            </div>
            <p className="opacity-80 font-medium">
              {absenceDetails?.reason 
                ? t('doctor_absent_day_reason', { reason: absenceDetails.reason })
                : t('doctor_absent_desc')}
            </p>
          </div>
        )}

        {status === 'error' && (
          <div className="flex items-center gap-2 text-red-500 text-xs font-bold justify-center">
            <AlertCircle size={14} />
            {t('something_went_wrong')}
          </div>
        )}
      </form>
    </div>
  );
}
