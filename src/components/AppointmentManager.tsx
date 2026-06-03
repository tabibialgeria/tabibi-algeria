import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  User, 
  Phone, 
  Calendar as CalendarIcon,
  ToggleLeft as Toggle,
  ToggleRight,
  AlertCircle,
  Trash2,
  RefreshCw,
  Plus,
  Printer
} from 'lucide-react';
import { db } from '../lib/firebase';
import { collection, query, where, updateDoc, doc, getDoc, orderBy, onSnapshot, writeBatch, deleteDoc, getDocs, addDoc, serverTimestamp, limit } from 'firebase/firestore';
import { Appointment, Doctor, formatDate } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import TabibiLogo from './TabibiLogo';
import { handleFirestoreError, OperationType } from '../lib/firebase';

interface Props {
  doctor: Doctor;
  onUpdate: (data: Partial<Doctor>) => void;
  onShowSuccess?: (msg: string) => void;
  highlightAppointmentId?: string;
}

const getLocalDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function AppointmentManager({ doctor, onUpdate, onShowSuccess, highlightAppointmentId }: Props) {
  const { t, i18n } = useTranslation();
  const [selectedDate, setSelectedDate] = useState(getLocalDateString());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [postponingId, setPostponingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);
  const [postponeDate, setPostponeDate] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');
  
  // New state for manual adding
  const [isAddingPatient, setIsAddingPatient] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newPatient, setNewPatient] = useState({
    name: '',
    phone: '',
    dob: '',
    date: getLocalDateString()
  });

  // Handle highlighting/scrolling to specific appointment
  useEffect(() => {
    const handleInitialAnchor = async () => {
      if (highlightAppointmentId) {
        setLoading(true);
        try {
          const appDoc = await getDoc(doc(db, 'appointments', highlightAppointmentId));
          if (appDoc.exists()) {
            const data = appDoc.data();
            if (data.date !== selectedDate) {
              setSelectedDate(data.date);
            }
          }
        } catch (e) {
          console.error("Failed to fetch anchor appointment:", e);
        }
      }
    };
    handleInitialAnchor();
  }, [highlightAppointmentId]);

  useEffect(() => {
    if (highlightAppointmentId && !loading && appointments.length > 0) {
      const element = document.getElementById(`appointment-${highlightAppointmentId}`);
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          // Temporarily highlight the element
          element.classList.add('ring-4', 'ring-brand-primary', 'ring-offset-8', 'dark:ring-offset-slate-900', 'z-50');
          setTimeout(() => {
            element.classList.remove('ring-4', 'ring-brand-primary', 'ring-offset-8', 'dark:ring-offset-slate-900', 'z-50');
          }, 4000);
        }, 800);
      }
    }
  }, [highlightAppointmentId, loading, appointments]);

  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(db, 'appointments'),
      where('doctorId', '==', doctor.id),
      where('date', '==', selectedDate),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Appointment));
      setAppointments(docs);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'appointments');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [doctor.id, selectedDate]);

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatient.name || !newPatient.phone) return;

    // Basic phone validation (Algerian formats: 05, 06, 07 followed by 8 digits)
    const phoneRegex = /^(05|06|07)\d{8}$/;
    if (!phoneRegex.test(newPatient.phone)) {
      setActionError(t('invalid_phone_format'));
      setTimeout(() => setActionError(''), 3000);
      return;
    }

    setIsSubmitting(true);
    try {
      const appData: any = {
        doctorId: doctor.id,
        patientName: newPatient.name,
        patientPhone: newPatient.phone,
        patientDob: newPatient.dob,
        date: newPatient.date,
        time: '', // No longer using specific time
        status: 'confirmed', // Automatically confirm manual adds
        createdAt: serverTimestamp()
      };
      
      await addDoc(collection(db, 'appointments'), appData);
      
      setActionSuccess(t('add_appointment_success'));
      setNewPatient({ name: '', phone: '', dob: '', date: getLocalDateString() });
      setIsAddingPatient(false);
      setTimeout(() => setActionSuccess(''), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'appointments');
      setActionError(t('something_went_wrong'));
      setTimeout(() => setActionError(''), 3000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    try {
      window.focus();
      setTimeout(() => {
        window.print();
      }, 100);
    } catch (error) {
      console.error("Print Error:", error);
    }
  };

  const updateStatus = async (appointmentId: string, status: 'confirmed' | 'cancelled' | 'postponed', newDate?: string) => {
    try {
      const updates: any = { status };
      if (newDate) {
        updates.date = newDate;
        const currentApp = appointments.find(a => a.id === appointmentId);
        if (status === 'postponed' && currentApp && !currentApp.originalDate) {
          updates.originalDate = currentApp.date;
        }
      }
      await updateDoc(doc(db, 'appointments', appointmentId), updates);
      if (status === 'confirmed') {
        const msg = t('appointment_confirmed_notify_patient');
        if (onShowSuccess) {
          onShowSuccess(msg);
        } else {
          setActionSuccess(msg);
          setTimeout(() => setActionSuccess(''), 5000);
        }
      }
      setPostponingId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
    }
  };

  const deleteAppointment = async (appointmentId: string) => {
    try {
      await deleteDoc(doc(db, 'appointments', appointmentId));
      setActionSuccess(t('appointment_deleted_success'));
      setTimeout(() => setActionSuccess(''), 3000);
      setDeletingId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `appointments/${appointmentId}`);
      setActionError(t('appointment_delete_failed'));
      setTimeout(() => setActionError(''), 3000);
    }
  };

  const clearPastAppointments = async () => {
    setClearing(true);
    setActionError('');
    try {
      const today = getLocalDateString();
      const q = query(
        collection(db, 'appointments'),
        where('doctorId', '==', doctor.id),
        where('date', '<', today),
        limit(500)
      );
      
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        setActionSuccess(t('no_past_appointments'));
        setTimeout(() => setActionSuccess(''), 3000);
        setIsConfirmingClear(false);
        return;
      }

      const batch = writeBatch(db);
      snapshot.docs.forEach(docSnap => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
      
      const count = snapshot.size;
      setActionSuccess(t('appointments_deleted_count', { count }));
      setTimeout(() => setActionSuccess(''), 3000);
      setIsConfirmingClear(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'appointments');
      setActionError(t('past_appointments_delete_failed'));
      setTimeout(() => setActionError(''), 3000);
    } finally {
      setClearing(false);
    }
  };

  const markAsExamined = async (appointmentId: string) => {
    try {
      await updateDoc(doc(db, 'appointments', appointmentId), { isExamined: true });
      if (onShowSuccess) {
        onShowSuccess(t('examined'));
      } else {
        setActionSuccess(t('examined'));
        setTimeout(() => setActionSuccess(''), 3000);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `appointments/${appointmentId}`);
    }
  };

  const toggleAppointments = async () => {
    onUpdate({ appointmentsEnabled: !doctor.appointmentsEnabled });
  };

  const updateLimit = (val: string) => {
    const limit = parseInt(val) || 0;
    onUpdate({ dailyAppointmentLimit: limit });
  };

  return (
    <>
    <div className="space-y-8 no-print print:hidden">
      {/* Feedback Messages */}
      <AnimatePresence>
        {!onShowSuccess && actionSuccess && (
          <motion.div 
            key="action-success"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="p-4 bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center gap-3 font-bold shadow-sm"
          >
            <CheckCircle size={18} />
            {actionSuccess}
          </motion.div>
        )}
        {actionError && (
          <motion.div 
            key="action-error"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="p-4 bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 text-red-600 dark:text-red-400 rounded-2xl flex items-center gap-3 font-bold shadow-sm"
          >
            <AlertCircle size={18} />
            {actionError}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Card */}
      <div className={`p-8 rounded-[2.5rem] border transition-all ${doctor.appointmentsEnabled ? 'bg-emerald-50/50 border-emerald-100 dark:bg-emerald-900/10 dark:border-emerald-900/20' : 'bg-slate-50 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800'}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
          <div className="space-y-2">
            <h4 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-3 transition-colors">
              <CalendarIcon className={doctor.appointmentsEnabled ? 'text-emerald-500' : 'text-slate-400'} size={24} />
              {t('automated_appointment_system')}
            </h4>
            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium transition-colors">
              {doctor.appointmentsEnabled ? t('appointment_system_active_desc') : t('appointment_system_inactive_desc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {doctor.appointmentsEnabled && (
                <div className="flex items-center gap-3 bg-white dark:bg-slate-800 p-2.5 px-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/30 transition-colors">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('daily_appointment_limit')}:</span>
                    <input 
                        type="number"
                        min="0"
                        className="w-16 bg-slate-50 dark:bg-slate-900 border-none rounded-lg text-center font-black text-emerald-600 outline-none"
                        value={doctor.dailyAppointmentLimit || 0}
                        onChange={(e) => updateLimit(e.target.value)}
                    />
                </div>
            )}
            <button 
                onClick={toggleAppointments}
                className={`flex items-center gap-3 px-8 py-4 rounded-2xl font-black transition-all shadow-lg ${doctor.appointmentsEnabled ? 'bg-emerald-500 text-white shadow-emerald-500/20' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shadow-slate-200/20'}`}
            >
                {doctor.appointmentsEnabled ? <ToggleRight size={24} /> : <Toggle size={24} />}
                {doctor.appointmentsEnabled ? t('status_active') : t('status_inactive')}
            </button>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsAddingPatient(!isAddingPatient)}
            className={`flex items-center gap-2 px-6 py-4 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-sm active:scale-95 ${isAddingPatient ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-white' : 'bg-brand-primary text-white shadow-brand-primary/20 hover:scale-105'}`}
          >
            {isAddingPatient ? <XCircle size={18} /> : <Plus size={18} />}
            {isAddingPatient ? t('cancel') : t('add_patient')}
          </button>
          <button 
            onClick={handlePrint}
            disabled={appointments.length === 0}
            className="flex items-center gap-2 px-6 py-4 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-sm active:scale-95 disabled:opacity-50"
          >
            <Printer size={18} />
            {t('print_list')}
          </button>
        </div>

        <div className="flex-1 shrink-0 flex justify-end">
          <AnimatePresence mode="wait">
            {!isConfirmingClear ? (
              <motion.button 
                key="clear-btn"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={() => setIsConfirmingClear(true)}
                className="flex items-center gap-2 px-6 py-4 bg-red-50 dark:bg-red-900/10 text-red-500 hover:bg-red-100 rounded-2xl font-black text-xs uppercase tracking-wider transition-all shadow-sm active:scale-95 min-w-[200px] justify-center"
              >
                <Trash2 size={18} />
                {t('clear_past_appointments')}
              </motion.button>
            ) : (
              <motion.div 
                key="clear-confirm"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="bg-red-500 text-white p-2 rounded-[1.5rem] flex items-center gap-2 shadow-lg shadow-red-500/20"
              >
                <span className="px-4 text-[10px] font-black uppercase whitespace-nowrap">
                  {t('are_you_sure')}
                </span>
                <button 
                  onClick={clearPastAppointments}
                  disabled={clearing}
                  className="bg-white text-red-500 px-6 py-3 rounded-xl font-black text-[10px] uppercase hover:bg-red-50 transition-all flex items-center gap-2 min-w-[120px] justify-center"
                >
                  {clearing ? <RefreshCw className="animate-spin" size={14} /> : <CheckCircle size={14} />}
                  {t('confirm_delete')}
                </button>
                <button 
                  onClick={() => setIsConfirmingClear(false)}
                  className="bg-red-600 text-white px-4 py-3 rounded-xl font-black text-[10px] uppercase hover:bg-red-700 transition-all"
                >
                  {t('cancel')}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Manual Add Form */}
      <AnimatePresence>
        {isAddingPatient && (
          <motion.div 
            key="add-patient-form"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="print:hidden z-30 relative"
          >
            <form onSubmit={handleManualAdd} className="bg-slate-50 dark:bg-slate-800/30 p-8 rounded-[2.5rem] border-2 border-brand-primary/10 dark:border-slate-800 space-y-6 shadow-xl shadow-brand-primary/5">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-widest">{t('add_appointment')}</h4>
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block ml-4">{t('patient_name')}</label>
                  <div className="relative">
                    <User className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                    <input 
                      required
                      onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                      onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                      className="w-full pl-14 pr-8 py-4 bg-white dark:bg-slate-900 rounded-2xl font-bold dark:text-white outline-none border-2 border-transparent focus:border-brand-primary/20 transition-all"
                      value={newPatient.name}
                      onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                      placeholder={t('patient_name_placeholder')}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block ml-4">{t('phone_number')}</label>
                  <div className="relative">
                    <Phone className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                    <input 
                      required
                      onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                      onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                      className="w-full pl-14 pr-8 py-4 bg-white dark:bg-slate-900 rounded-2xl font-bold dark:text-white outline-none border-2 border-transparent focus:border-brand-primary/20 transition-all"
                      value={newPatient.phone}
                      onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                      placeholder={t('phone_placeholder')}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block ml-4">{t('patient_dob')}</label>
                  <div className="relative">
                    <CalendarIcon className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                    <input 
                      type="date"
                      max={getLocalDateString()}
                      className="w-full pl-14 pr-8 py-4 bg-white dark:bg-slate-900 rounded-2xl font-bold dark:text-white outline-none border-2 border-transparent focus:border-brand-primary/20 transition-all"
                      value={newPatient.dob}
                      onChange={(e) => setNewPatient({ ...newPatient, dob: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block ml-4">{t('appointment_day')}</label>
                  <div className="relative">
                    <CalendarIcon className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                    <input 
                      required
                      onInvalid={(e) => (e.target as HTMLInputElement).setCustomValidity(t('please_fill_field'))}
                      onInput={(e) => (e.target as HTMLInputElement).setCustomValidity('')}
                      type="date"
                      className="w-full pl-14 pr-8 py-4 bg-white dark:bg-slate-900 rounded-2xl font-bold dark:text-white outline-none border-2 border-transparent focus:border-brand-primary/20 transition-all"
                      value={newPatient.date}
                      onChange={(e) => setNewPatient({ ...newPatient, date: e.target.value })}
                    />
                  </div>
                </div>

              </div>
              {doctor.dailyAppointmentLimit > 0 && appointments.length >= doctor.dailyAppointmentLimit && (
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase tracking-widest bg-amber-50 dark:bg-amber-900/10 p-4 rounded-2xl border border-amber-100 dark:border-amber-900/20">
                  <AlertCircle size={16} />
                  {t('limit_reached_manual_warning')}
                </div>
              )}
              <div className="flex justify-end pt-2">
                <button 
                  type="submit"
                  disabled={isSubmitting}
                  className="px-10 py-5 bg-brand-primary text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-lg shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  {isSubmitting ? <RefreshCw className="animate-spin mx-auto" size={18} /> : t('confirm')}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Appointments List */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h5 className="font-black text-xl text-slate-900 dark:text-white flex items-center gap-3 transition-colors">
            <Clock size={22} className="text-brand-primary" />
            {selectedDate === getLocalDateString() ? t('today_appointments') : `${t('appointments')}: ${selectedDate}`}
          </h5>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setSelectedDate(getLocalDateString())}
              disabled={selectedDate === getLocalDateString()}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-white hover:bg-brand-primary hover:text-white rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm active:scale-95 disabled:hidden"
            >
              {t('today')}
            </button>
            <div className="flex items-center gap-3 bg-white dark:bg-slate-800/50 p-2 px-4 rounded-2xl border border-slate-100 dark:border-slate-800 transition-colors">
              <CalendarIcon size={18} className="text-brand-primary" />
              <input 
                type="date"
                className="bg-transparent border-none text-xs font-black text-slate-600 dark:text-slate-300 outline-none"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4">
          {loading ? (
            <div className="p-12 text-center bg-white dark:bg-slate-800/50 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 animate-pulse">
              <Clock className="mx-auto mb-4 text-slate-200" size={40} />
              <div className="h-4 w-32 bg-slate-100 dark:bg-slate-700/50 mx-auto rounded-full" />
            </div>
          ) : appointments.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-800/50 rounded-[2.5rem] border border-slate-100 dark:border-slate-800">
              <CalendarIcon className="mx-auto mb-4 text-slate-200" size={40} />
              <p className="font-bold text-slate-400">{t('no_appointments_yet')}</p>
            </div>
          ) : (
            appointments.map((appointment) => {
              const isToday = appointment.date === getLocalDateString();
              const isPast = appointment.date < getLocalDateString();
              
              return (
                <motion.div 
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={appointment.id}
                  id={`appointment-${appointment.id}`}
                  className="bg-white dark:bg-slate-800/50 p-4 sm:p-6 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all hover:shadow-md"
                >
                <div className="flex items-start gap-3 sm:gap-4">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 bg-slate-50 dark:bg-slate-700 rounded-xl flex items-center justify-center text-slate-400 shrink-0">
                    <User size={20} className="sm:w-6 sm:h-6" />
                  </div>
                  <div className="space-y-1 text-start">
                    <h6 className="font-black text-slate-900 dark:text-white uppercase text-sm tracking-tight leading-none mb-1">{appointment.patientName}</h6>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] sm:text-xs font-bold text-slate-500">
                      <span className="flex items-center gap-1.5"><Phone size={12} /> {appointment.patientPhone}</span>
                      {appointment.patientDob && (
                        <span className="flex items-center gap-1.5"><CalendarIcon size={12} /> {appointment.patientDob}</span>
                      )}
                      <div className="flex items-center gap-3">
                         {appointment.originalDate ? (
                            <>
                               <span className="flex items-center gap-1.5 text-slate-400 line-through decoration-red-400/50">
                                  <CalendarIcon size={12} /> {appointment.originalDate}
                               </span>
                               <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-black">
                                  <RefreshCw size={10} /> {appointment.date}
                               </span>
                            </>
                         ) : (
                            <span className="flex items-center gap-1.5">
                               <CalendarIcon size={12} /> {appointment.date}
                            </span>
                         )}
                      </div>

                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-3 sm:gap-4 pt-4 md:pt-0 border-t md:border-t-0 border-slate-50 dark:border-slate-800">
                  <div className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-widest ${
                    appointment.status === 'confirmed' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' :
                    appointment.status === 'cancelled' ? 'bg-red-50 text-red-600 border border-red-100' :
                    appointment.status === 'postponed' ? 'bg-blue-50 text-blue-600 border border-blue-100' :
                    'bg-amber-50 text-amber-600 border border-amber-100'
                  }`}>
                    {t(`status_${appointment.status}`)}
                  </div>
                   
                    <div className="flex items-center gap-1 sm:gap-2 relative">
                      {/* Examined Status/Button */}
                      {(() => {
                        if (appointment.status === 'cancelled') return null;

                        if (appointment.isExamined) {
                          return (
                            <div className="flex items-center gap-2 px-4 py-2 text-emerald-600 dark:text-emerald-400 font-black uppercase text-[10px] tracking-widest bg-emerald-50/50 dark:bg-emerald-900/10 rounded-xl border border-emerald-100/50 dark:border-emerald-900/20">
                              <CheckCircle size={14} />
                              {t('examined')}
                            </div>
                          );
                        } else if (isPast) {
                          return (
                            <div className="flex items-center gap-2 px-4 py-2 text-red-600 dark:text-red-400 font-black uppercase text-[10px] tracking-widest bg-red-50/50 dark:bg-red-900/10 rounded-xl border border-red-100/50 dark:border-red-900/20">
                              <XCircle size={14} />
                              {t('not_examined')}
                            </div>
                          );
                        } else if (isToday) {
                          return (
                            <button 
                              onClick={() => markAsExamined(appointment.id)}
                              className="flex items-center gap-2 px-5 py-3 bg-emerald-500 text-white hover:bg-emerald-600 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all shadow-lg shadow-emerald-500/20 active:scale-95 sm:min-w-[140px] justify-center"
                            >
                              <CheckCircle size={16} />
                              {t('mark_as_examined')}
                            </button>
                          );
                        }
                        return null;
                      })()}

                      <AnimatePresence>
                      {deletingId === appointment.id && (
                        <motion.div 
                          key={`delete-confirm-${appointment.id}`}
                          initial={{ opacity: 0, scale: 0.8, y: 10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.8, y: 10 }}
                          className="absolute right-0 bottom-full mb-3 bg-white dark:bg-slate-800 p-4 rounded-3xl shadow-2xl border border-red-100 dark:border-red-900/30 flex flex-col gap-3 min-w-[220px] z-[100]"
                        >
                          <p className="text-[10px] font-black text-slate-800 dark:text-white uppercase text-center mb-1">{t('are_you_sure')}</p>
                          <div className="flex gap-2">
                             <button 
                               onClick={() => deleteAppointment(appointment.id)}
                               className="flex-1 py-3 bg-red-500 text-white rounded-xl text-[10px] font-black uppercase hover:bg-red-600 transition-all shadow-md shadow-red-500/20"
                             >
                               {t('confirm')}
                             </button>
                             <button 
                               onClick={() => setDeletingId(null)}
                               className="flex-1 py-3 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-[10px] font-black uppercase hover:bg-slate-200"
                             >
                               {t('cancel')}
                             </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {appointment.status === 'pending' && !appointment.isExamined && !isPast && (
                      <button 
                        onClick={() => updateStatus(appointment.id, 'confirmed')}
                        className="p-3 sm:p-4 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/10 rounded-2xl transition-all active:scale-90"
                        title={t('confirm')}
                      >
                        <CheckCircle size={28} />
                      </button>
                    )}
                    
                    {(appointment.status === 'pending' || appointment.status === 'confirmed') && !appointment.isExamined && !isPast && (
                      <div className="flex items-center">
                         {postponingId === appointment.id ? (
                            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-4 transition-all bg-slate-50 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm">
                               <input 
                                  type="date"
                                  min={(() => {
                                    const tomorrow = new Date();
                                    tomorrow.setDate(tomorrow.getDate() + 1);
                                    const year = tomorrow.getFullYear();
                                    const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
                                    const day = String(tomorrow.getDate()).padStart(2, '0');
                                    return `${year}-${month}-${day}`;
                                  })()}
                                  className="bg-white dark:bg-slate-900 border-none rounded-xl text-[10px] font-bold p-2 outline-none text-blue-600"
                                  value={postponeDate}
                                  onChange={(e) => setPostponeDate(e.target.value)}
                               />
                               <button 
                                  onClick={() => updateStatus(appointment.id, 'postponed', postponeDate)}
                                  className="p-2.5 bg-blue-500 text-white rounded-xl hover:bg-blue-600 transition-colors"
                               >
                                  <CheckCircle size={18} />
                               </button>
                               <button 
                                  onClick={() => setPostponingId(null)}
                                  className="p-2.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
                               >
                                  <XCircle size={18} />
                               </button>
                            </div>
                         ) : (
                            <button 
                              onClick={() => {
                                  const tomorrow = new Date();
                                  tomorrow.setDate(tomorrow.getDate() + 1);
                                  const year = tomorrow.getFullYear();
                                  const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
                                  const day = String(tomorrow.getDate()).padStart(2, '0');
                                  
                                  setPostponingId(appointment.id);
                                  setPostponeDate(`${year}-${month}-${day}`);
                              }}
                              className="p-3 sm:p-4 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/10 rounded-2xl transition-all active:scale-90"
                              title={t('postpone')}
                            >
                               <RefreshCw size={28} />
                            </button>
                         )}
                      </div>
                    )}

                    {!appointment.isExamined && !isPast && (
                      <button 
                        onClick={() => setDeletingId(appointment.id)}
                        className="p-3 sm:p-4 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-2xl transition-all active:scale-90"
                        title={t('delete')}
                      >
                        <Trash2 size={28} />
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })
          )}
        </div>
      </div>
    </div>
      
      <AnimatePresence>
      </AnimatePresence>

      {/* Printable Appointments List */}
      {createPortal(
        <div className="hidden print:block print-only-section bg-white font-sans text-slate-900 w-full p-4" dir={i18n.language === 'ar' ? 'rtl' : 'ltr'}>
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              @page {
                size: A4 portrait;
                margin: 20mm 15mm 20mm 15mm;
              }
              body {
                background: white !important;
                color: #0f172a !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}} />

          {/* Header Bar: Clinic Info + Tabibi Platform Branding */}
          <div className="flex justify-between items-center border-b-2 border-slate-300 pb-6 mb-8 gap-6">
            {/* Right block: Clinic of and specialty info */}
            <div className="text-start">
              <h1 className="text-2xl font-black text-slate-900 mb-1.5 leading-tight">
                {t('clinic_of')} {doctor.firstName} {doctor.lastName}
              </h1>
              {doctor.specialty && (
                <p className="text-xs font-black uppercase tracking-widest text-brand-primary mb-2">
                  {doctor.specialty}
                </p>
              )}
              <div className="text-[11px] text-slate-500 font-medium space-y-0.5">
                {doctor.clinicPhone && (
                  <p className="flex items-center gap-1.5">
                    <span className="font-bold">{t('phone_number_header')}:</span> {doctor.clinicPhone}
                    {doctor.clinicPhone2 && <span> / {doctor.clinicPhone2}</span>}
                  </p>
                )}
                {doctor.address && (
                  <p className="flex items-center gap-1.5">
                    <span className="font-bold">{t('location')}:</span> {doctor.address}
                  </p>
                )}
              </div>
            </div>

            {/* Left block: Brand Logotype explicitly sized */}
            <div className="flex flex-col items-end text-end shrink-0">
              <TabibiLogo size="sm" showText={true} />
              <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-wider">
                tabibi-algeria.com
              </p>
            </div>
          </div>

          {/* Title Banner of the appointments paper */}
          <div className="bg-slate-50 border-r-4 border-l-4 border-brand-primary py-4 px-6 rounded-2xl mb-8 flex justify-between items-center">
            <h2 className="text-base font-black text-slate-800 uppercase tracking-wide">
              {selectedDate === getLocalDateString() 
                 ? t('patients_list_today') 
                 : t('patients_list_for', { date: formatDate(selectedDate, i18n.language) })}
            </h2>
            <div className="text-xs font-black text-slate-500 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-sm">
              {appointments.length} {i18n.language === 'ar' ? 'مرضى مسجلين' : 'patients enregistrés'}
            </div>
          </div>

          {/* Table Element styled elegantly with thin solid borders */}
          <table className="w-full border-collapse border border-slate-300 rounded-xl overflow-hidden shadow-sm">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300">
                <th className="py-3 px-3 text-center font-black text-xs text-slate-700 uppercase tracking-tight border-b border-slate-300 w-12 border-l border-slate-200">#</th>
                <th className="py-3 px-4 text-start font-black text-xs text-slate-700 uppercase tracking-tight border-b border-slate-300 border-l border-slate-200">{t('patient_name_header')}</th>
                <th className="py-3 px-4 text-start font-black text-xs text-slate-700 uppercase tracking-tight border-b border-slate-300 border-l border-slate-200">{t('phone_number_header')}</th>
                <th className="py-3 px-4 text-center font-black text-xs text-slate-700 uppercase tracking-tight border-b border-slate-300 border-l border-slate-200">{i18n.language === 'ar' ? 'التوقيت' : 'Horaire'}</th>
                <th className="py-3 px-4 text-center font-black text-xs text-slate-700 uppercase tracking-tight border-b border-slate-300 border-l border-slate-200">{t('status_header')}</th>
                <th className="py-3 px-4 text-center font-black text-xs text-slate-700 uppercase tracking-tight border-b border-slate-300 w-44">{i18n.language === 'ar' ? 'ملاحظات الطبيب / الفحص' : 'Observations / Examen'}</th>
              </tr>
            </thead>
            <tbody>
              {appointments.map((app, index) => (
                <tr key={app.id} className="border-b border-slate-200 even:bg-slate-50/40 break-inside-avoid">
                  <td className="py-4 px-3 text-center font-bold text-xs text-slate-500 border-l border-slate-200">{index + 1}</td>
                  <td className="py-4 px-4 font-black text-sm text-slate-900 border-l border-slate-200">{app.patientName}</td>
                  <td className="py-4 px-4 font-black font-mono text-sm text-slate-700 border-l border-slate-200">{app.patientPhone}</td>
                  <td className="py-4 px-4 font-black font-mono text-center text-sm text-brand-primary border-l border-slate-200">{app.time || '--:--'}</td>
                  <td className="py-4 px-4 text-center border-l border-slate-200">
                    <span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-black ${
                      app.status === 'confirmed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                      app.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                      app.status === 'postponed' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                      'bg-slate-100 text-slate-600'
                    }`}>
                      {t(`status_${app.status}`)}
                    </span>
                  </td>
                  {/* Notes space column for paper feedback / tracking */}
                  <td className="py-4 px-4 text-slate-300 italic text-[11px] font-medium min-w-[150px]">
                    <div className="w-full h-5 border-b border-dashed border-slate-200 mt-1" />
                  </td>
                </tr>
              ))}
              {appointments.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-24 text-center text-slate-300 font-black uppercase tracking-widest text-sm bg-slate-50/50">
                    {t('no_appointments')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Signature and Stamp Zone with Printed Date */}
          <div className="mt-12 flex justify-between items-start gap-8 break-inside-avoid">
            {/* Timestamp Information */}
            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider space-y-1">
              <div>
                {t('printed_on')}: {new Date().toLocaleString(i18n.language === 'ar' ? 'ar-DZ' : 'fr-FR', { dateStyle: 'long', timeStyle: 'short' })}
              </div>
              <div className="flex items-center gap-1">
                <span>{i18n.language === 'ar' ? 'تم التوليد بواسطة' : 'Généré via'}</span>
                <span className="font-extrabold text-brand-primary">tabibi-algeria.com</span>
              </div>
            </div>

            {/* Clinic Signature Area */}
            <div className="border border-dashed border-slate-300 rounded-2xl p-6 text-center min-w-[240px]">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-10">{t('doctor_signature_stamp')}</p>
              <div className="h-px w-28 bg-slate-200 mx-auto" />
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
