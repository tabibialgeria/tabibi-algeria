import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { collection, getDocs, updateDoc, deleteDoc, doc, query, orderBy, getDoc, serverTimestamp, writeBatch, addDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Doctor, formatDate } from '../types';
import { CheckCircle, XCircle, Clock, Search, MapPin, Phone, Users, UserCheck, UserPlus, PieChart as PieChartIcon, BarChart as BarChartIcon, LayoutDashboard, UserCircle, Save, LogOut, Shield, Stethoscope, AlertCircle, Trash2, Home, Bell, Megaphone } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  Legend
} from 'recharts';

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

export default function AdminDashboard() {
  const { t, i18n } = useTranslation();
  const [activeView, setActiveView] = useState<'doctors' | 'profile' | 'reports'>('doctors');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'pending' | 'active'>('all');
  const [adminData, setAdminData] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [autoDeactivatedCount, setAutoDeactivatedCount] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [broadcastMsg, setBroadcastMsg] = useState('');

  const broadcastMessage = async (message: string) => {
    if (!message.trim()) return;
    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      doctors.forEach(doctor => {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          recipientId: doctor.id,
          title: t('notif_platform_update_title'),
          message,
          type: 'platform_update',
          read: false,
          createdAt: serverTimestamp()
        });
      });
      await batch.commit();
      setBroadcastMsg('');
      setSuccessMsg(t('broadcast_sent_success'));
      setTimeout(() => setSuccessMsg(''), 3000);
      toast.success(t('broadcast_sent_success'));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'notifications');
    } finally {
      setIsSaving(false);
    }
  };

  const autoDeactivateExpiredAccounts = async (docsList: Doctor[]) => {
    const now = new Date();
    const expiredDoctors = docsList.filter(d => d.isActive && d.expiryDate && new Date(d.expiryDate) < now);
    
    if (expiredDoctors.length === 0) return;
    
    let count = 0;
    for (const d of expiredDoctors) {
      try {
        const docRef = doc(db, 'doctors', d.id);
        await updateDoc(docRef, {
          isActive: false,
          deactivationDate: now.toISOString(),
          updatedAt: serverTimestamp()
        });
        count++;
      } catch (err) {
        console.error("Auto-deactivation failed for:", d.id, err);
      }
    }
    
    if (count > 0) {
      setAutoDeactivatedCount(count);
      // Update local state without another fetch to avoid loops
      setDoctors(prev => prev.map(item => {
        const wasExpired = expiredDoctors.find(ed => ed.id === item.id);
        if (wasExpired) {
          return { ...item, isActive: false, deactivationDate: now.toISOString() };
        }
        return item;
      }));
    }
  };

  useEffect(() => {
    const fetchAdminData = async () => {
      if (!auth.currentUser) return;
      try {
        const docRef = doc(db, 'admins', auth.currentUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setAdminData(docSnap.data());
        } else {
          // If doc doesn't exist but user is admin (hardcoded email), 
          // preset data from auth
          setAdminData({
            displayName: auth.currentUser.displayName || 'Admin',
            email: auth.currentUser.email,
            createdAt: auth.currentUser.metadata.creationTime
          });
        }
      } catch (error) {
        console.error("Error fetching admin data:", error);
      }
    };
    fetchAdminData();
  }, []);

  const saveAdminProfile = async () => {
    if (!auth.currentUser || !adminData) return;
    setIsSaving(true);
    try {
      const docRef = doc(db, 'admins', auth.currentUser.uid);
      await updateDoc(docRef, {
        ...adminData,
        updatedAt: serverTimestamp()
      });
      setSuccessMsg(t('profile_updated_success'));
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'admins');
    } finally {
      setIsSaving(false);
    }
  };

  const fetchDoctors = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, 'doctors'), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as Doctor));
      setDoctors(data);
      await autoDeactivateExpiredAccounts(data);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'doctors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, []);

  const [searchQuery, setSearchQuery] = useState('');

  // Stats Data
  const statsData = useMemo(() => {
    const specialtyMap: Record<string, number> = {};
    const wilayaMap: Record<string, number> = {};
    
    doctors.forEach(doc => {
      specialtyMap[doc.specialty] = (specialtyMap[doc.specialty] || 0) + 1;
      wilayaMap[doc.state] = (wilayaMap[doc.state] || 0) + 1;
    });

    const specialtyData = Object.entries(specialtyMap).map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    const wilayaData = Object.entries(wilayaMap).map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    return { specialtyData, wilayaData };
  }, [doctors]);

  const toggleStatus = async (doctorId: string, currentStatus: boolean) => {
    try {
      const doctorRef = doc(db, 'doctors', doctorId);
      const updates: any = { isActive: !currentStatus };
      
      if (!currentStatus) { // Approving/Activating
        const now = new Date();
        const expiry = new Date();
        expiry.setFullYear(now.getFullYear() + 1);
        updates.activationDate = now.toISOString();
        updates.expiryDate = expiry.toISOString();
        updates.deactivationDate = null;
      } else { // Deactivating
        updates.deactivationDate = new Date().toISOString();
      }

      await updateDoc(doctorRef, updates);

      // Send status notification
      try {
        await addDoc(collection(db, 'notifications'), {
          recipientId: doctorId,
          title: !currentStatus ? t('account_approved_notif_title') : t('account_deactivated_notif_title'),
          message: !currentStatus ? t('account_approved_notif_body') : t('account_deactivated_notif_body'),
          type: 'info',
          read: false,
          createdAt: serverTimestamp()
        });
      } catch (notifErr) {
        console.error("Status notification failed:", notifErr);
      }

      fetchDoctors(); // Refresh list to see dates
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'doctors');
    }
  };

  const deleteDoctor = async (doctorId: string) => {
    // Avoid window.confirm in iframes as it may be blocked
    try {
      setLoading(true);
      await deleteDoc(doc(db, 'doctors', doctorId));
      toast.success(t('doctor_deleted_success'));
      fetchDoctors();
    } catch (error: any) {
      console.error("Delete failed:", error);
      toast.error(t('something_went_wrong'));
    } finally {
      setLoading(false);
    }
  };

  const filteredDoctors = doctors.filter(d => {
    const matchesFilter = filter === 'pending' ? !d.isActive : (filter === 'active' ? d.isActive : true);
    const matchesSearch = searchQuery === '' || 
      `${d.firstName} ${d.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.specialty.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.city.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:py-10 transition-colors">
      <AnimatePresence>
        {autoDeactivatedCount > 0 && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-6 overflow-hidden"
          >
            <div className="p-6 bg-amber-50 dark:bg-amber-900/20 border-2 border-amber-200 dark:border-amber-800 rounded-[2rem] flex items-center justify-between gap-6 shadow-xl shadow-amber-500/10">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-amber-500 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-amber-500/20">
                  <AlertCircle size={24} />
                </div>
                <div>
                   <h5 className="font-black text-slate-900 dark:text-white leading-tight">
                     {t('system_auto_update')}
                   </h5>
                   <p className="text-slate-500 dark:text-slate-400 font-bold text-sm">
                     {t('accounts_deactivated_msg', { count: autoDeactivatedCount })}
                   </p>
                </div>
              </div>
              <button 
                onClick={() => setAutoDeactivatedCount(0)}
                className="p-3 hover:bg-white dark:hover:bg-slate-800 rounded-xl transition-colors text-slate-400"
              >
                <XCircle size={20} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Navigation Tabs */}
      <div className="flex overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0 mb-8 lg:mb-10 lg:grid lg:grid-cols-4 gap-3 -mx-4 px-4 lg:mx-0 lg:px-0 scrollbar-hide">
        <button 
          onClick={() => setActiveView('doctors')}
          className={`flex-shrink-0 lg:flex-1 flex items-center justify-center gap-3 px-6 py-3 rounded-2xl font-black transition-all text-sm uppercase tracking-tight ${activeView === 'doctors' ? 'bg-brand-primary text-white shadow-xl shadow-brand-primary/20 scale-105 lg:scale-100' : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
        >
          <LayoutDashboard size={18} />
          <span className="whitespace-nowrap">{t('admin_dashboard_title')}</span>
        </button>
        <button 
          onClick={() => setActiveView('reports')}
          className={`flex-shrink-0 lg:flex-1 flex items-center justify-center gap-3 px-6 py-3 rounded-2xl font-black transition-all text-sm uppercase tracking-tight ${activeView === 'reports' ? 'bg-brand-primary text-white shadow-xl shadow-brand-primary/20 scale-105 lg:scale-100' : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
        >
          <BarChartIcon size={18} />
          <span className="whitespace-nowrap">{t('reports')}</span>
        </button>
        <button 
          onClick={() => setActiveView('profile')}
          className={`flex-shrink-0 lg:flex-1 flex items-center justify-center gap-3 px-6 py-3 rounded-2xl font-black transition-all text-sm uppercase tracking-tight ${activeView === 'profile' ? 'bg-brand-primary text-white shadow-xl shadow-brand-primary/20 scale-105 lg:scale-100' : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
        >
          <UserCircle size={18} />
          <span className="whitespace-nowrap">{t('profile_settings')}</span>
        </button>
        <Link 
          to="/" 
          className="flex-shrink-0 lg:flex-1 flex items-center justify-center gap-3 px-6 py-3 rounded-2xl font-black bg-white dark:bg-slate-900 text-slate-500 border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all text-sm uppercase tracking-tight"
        >
          <Home size={18} />
          <span className="whitespace-nowrap">{t('back_to_home')}</span>
        </Link>
      </div>

      <AnimatePresence mode="wait">
        {activeView === 'doctors' && (
          <motion.div 
            key="doctors"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 mb-8 sm:mb-10 text-right transition-colors relative overflow-hidden">
               <div className="absolute top-0 right-0 w-32 h-32 bg-brand-primary/5 rounded-full -mr-16 -mt-16 blur-3xl" />
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8 relative z-10">
            <div className="order-2 md:order-1">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white transition-colors">{t('admin_dashboard_title')}</h1>
              <p className="text-slate-500 dark:text-slate-400 font-bold transition-colors text-sm sm:text-base">{t('review_activate_msg')}</p>
            </div>
            <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl order-1 md:order-2 transition-colors w-full md:w-auto">
              <button 
                onClick={() => setFilter('all')}
                className={`flex-1 md:flex-none px-4 sm:px-6 py-2 rounded-xl font-black text-xs sm:text-sm transition-all ${filter === 'all' ? 'bg-white dark:bg-slate-700 text-brand-primary shadow-sm dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}
              >
                {t('all')}
              </button>
              <button 
                onClick={() => setFilter('pending')}
                className={`flex-1 md:flex-none px-4 sm:px-6 py-2 rounded-xl font-black text-xs sm:text-sm transition-all ${filter === 'pending' ? 'bg-white dark:bg-slate-700 text-brand-primary shadow-sm dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}
              >
                {t('pending')} ({doctors.filter(d => !d.isActive).length})
              </button>
              <button 
                onClick={() => setFilter('active')}
                className={`flex-1 md:flex-none px-4 sm:px-6 py-2 rounded-xl font-black text-xs sm:text-sm transition-all ${filter === 'active' ? 'bg-white dark:bg-slate-700 text-brand-primary shadow-sm dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}
              >
                {t('active')}
              </button>
            </div>
          </div>

          <div className="relative group z-10">
            <Search className="absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors" size={20} />
            <input 
              type="text" 
              placeholder={t('search_doctors_placeholder')}
              className="w-full pl-6 pr-12 sm:pr-16 py-4 sm:py-5 bg-slate-50 dark:bg-slate-800/80 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl sm:rounded-[2.5rem] font-black dark:text-white outline-none transition-all text-sm sm:text-lg"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {/* Broadcast Section */}
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[3rem] border-2 border-brand-primary/10 shadow-sm mb-10 transition-colors relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-brand-primary/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform duration-700" />
          <div className="flex flex-col md:flex-row items-center gap-6 relative z-10">
            <div className="w-14 h-14 bg-brand-primary/10 text-brand-primary rounded-2xl flex items-center justify-center shrink-0">
              <Bell size={28} />
            </div>
            <div className="flex-1 w-full">
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight mb-3">
                {t('broadcast_message')}
              </h3>
              <div className="flex flex-col sm:flex-row gap-3">
                <input 
                  type="text"
                  placeholder={t('broadcast_placeholder')}
                  className="flex-1 px-6 py-4 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/20 rounded-[2rem] font-bold dark:text-white outline-none transition-all"
                  value={broadcastMsg}
                  onChange={(e) => setBroadcastMsg(e.target.value)}
                />
                <button 
                  onClick={() => broadcastMessage(broadcastMsg)}
                  disabled={isSaving || !broadcastMsg.trim()}
                  className="px-8 py-4 bg-brand-primary text-white rounded-[2rem] font-black text-xs uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-brand-primary/20 disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Megaphone size={18} />
                  {t('send_broadcast')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Section */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-8 sm:mb-10">
          <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm flex items-center gap-5 sm:gap-6 transition-colors">
             <div className="w-12 h-12 sm:w-16 sm:h-16 bg-brand-primary/10 text-brand-primary rounded-2xl sm:rounded-3xl flex items-center justify-center shrink-0">
                <Users size={24} className="sm:w-8 sm:h-8" />
             </div>
             <div>
                <p className={`text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase mb-1 ${i18n.language !== 'ar' ? 'tracking-widest' : ''} transition-colors leading-none`}>{t('total_doctors')}</p>
                <h2 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white transition-colors leading-none">{doctors.length}</h2>
             </div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm flex items-center gap-5 sm:gap-6 transition-colors">
             <div className="w-12 h-12 sm:w-16 sm:h-16 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl sm:rounded-3xl flex items-center justify-center shrink-0 transition-colors">
                <UserCheck size={24} className="sm:w-8 sm:h-8" />
             </div>
             <div>
                <p className={`text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase mb-1 ${i18n.language !== 'ar' ? 'tracking-widest' : ''} transition-colors leading-none`}>{t('active_doctors')}</p>
                <h2 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white transition-colors leading-none">{doctors.filter(d => d.isActive).length}</h2>
             </div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[2rem] sm:rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm flex items-center gap-5 sm:gap-6 transition-colors">
             <div className="w-12 h-12 sm:w-16 sm:h-16 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-2xl sm:rounded-3xl flex items-center justify-center shrink-0 transition-colors">
                <UserPlus size={24} className="sm:w-8 sm:h-8" />
             </div>
             <div>
                <p className={`text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase mb-1 ${i18n.language !== 'ar' ? 'tracking-widest' : ''} transition-colors leading-none`}>{t('pending_approvals')}</p>
                <h2 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white transition-colors leading-none">{doctors.filter(d => !d.isActive).length}</h2>
             </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-8 mb-10">
           <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex items-center gap-3 mb-8">
                 <PieChartIcon className="text-brand-primary" />
                 <h3 className="text-xl font-black text-slate-800 dark:text-white transition-colors">{t('specialty_distribution')}</h3>
              </div>
              <div className="h-[300px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                       <Pie
                          data={statsData.specialtyData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={5}
                          dataKey="value"
                          stroke="transparent"
                       >
                          {statsData.specialtyData.map((entry, index) => (
                             <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                       </Pie>
                       <Tooltip 
                          contentStyle={{ 
                            borderRadius: '20px', 
                            border: 'none', 
                            boxShadow: '0 20px 40px -10px rgba(0,0,0,0.15)', 
                            fontWeight: 'bold',
                            backgroundColor: '#fff',
                            fontSize: '14px'
                          }}
                          itemStyle={{ color: '#1e293b' }}
                       />
                       <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px', fontWeight: 'bold' }}/>
                    </PieChart>
                 </ResponsiveContainer>
              </div>
           </div>

           <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex items-center gap-3 mb-8">
                 <BarChartIcon className="text-brand-primary" />
                 <h3 className="text-xl font-black text-slate-800 dark:text-white transition-colors">{t('wilaya_distribution')}</h3>
              </div>
              <div className="h-[300px]">
                 <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statsData.wilayaData.slice(0, 10)}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={document.documentElement.classList.contains('dark') ? '#1e293b' : '#f1f5f9'} />
                       <XAxis 
                          dataKey="name" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' }}
                       />
                       <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 'bold' }}
                       />
                       <Tooltip 
                          contentStyle={{ 
                            borderRadius: '20px', 
                            border: 'none', 
                            boxShadow: '0 20px 40px -10px rgba(0,0,0,0.15)', 
                            fontWeight: 'bold',
                            fontSize: '14px'
                          }}
                          cursor={{ fill: '#3b82f610' }}
                       />
                       <Bar 
                          dataKey="value" 
                          fill="#3b82f6" 
                          radius={[6, 6, 0, 0]} 
                          barSize={30}
                       />
                    </BarChart>
                 </ResponsiveContainer>
              </div>
           </div>
        </div>

        <div className="space-y-6">
          {loading ? (
            <div className="flex justify-center py-20 transition-colors"><div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin"></div></div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredDoctors.length > 0 ? (
                filteredDoctors.map((doctorItem, idx) => (
                  <motion.div 
                    key={doctorItem.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="group bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 hover:border-brand-primary/30 dark:hover:border-brand-primary/30 hover:shadow-[0_32px_64px_-16px_rgba(0,0,0,0.08)] transition-all duration-500 flex flex-col items-center text-center relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 w-full h-32 bg-brand-primary/5 -z-10 group-hover:bg-brand-primary/10 transition-colors duration-500" />
                    
                    {/* Doctor Avatar / Image at the top */}
                    <div className="relative mb-8 w-full flex justify-center">
                      <div className="w-24 h-24 bg-white dark:bg-slate-900 rounded-[2rem] shadow-xl flex items-center justify-center text-slate-400 group-hover:scale-105 group-hover:rotate-2 transition-all duration-500 border-4 border-slate-50 dark:border-slate-800 relative overflow-hidden">
                        {doctorItem.image ? (
                          <img src={doctorItem.image} alt={doctorItem.firstName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-full h-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center">
                            <Stethoscope size={40} className="text-brand-primary/40 group-hover:text-brand-primary transition-colors duration-300" />
                          </div>
                        )}
                      </div>
                      
                      {/* Status badges overlay */}
                      <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 flex flex-col gap-1 items-center w-max z-10">
                        {doctorItem.isActive && doctorItem.expiryDate ? (
                          <span 
                            className="px-3 py-1.5 bg-amber-50/90 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-200 rounded-xl text-[10px] font-black uppercase shadow-lg border backdrop-blur-md transition-all duration-300 tracking-widest"
                            title={t('account_expires_on', { date: formatDate(doctorItem.expiryDate, i18n.language) })}
                          >
                            <Clock size={12} className="inline-block me-1.5" />
                            {formatDate(doctorItem.expiryDate, i18n.language)}
                          </span>
                        ) : (
                          <span className={`px-3 py-1.5 ${doctorItem.isActive ? 'bg-emerald-50/90 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-200' : 'bg-slate-50/90 dark:bg-slate-800/80 text-slate-500 border-slate-200'} rounded-xl text-[10px] font-black uppercase shadow-lg border backdrop-blur-md transition-all duration-300 tracking-widest`}>
                            {doctorItem.isActive ? t('active') : t('pending')}
                          </span>
                        )}
                      </div>
                    </div>
 
                    <div className="w-full pt-4 mb-6">
                      <div className="flex items-center justify-center gap-2 mb-2">
                        <h3 className="text-2xl font-black text-slate-900 dark:text-white leading-tight group-hover:text-brand-primary transition-colors duration-300">
                          {t('dr_prefix')} {doctorItem.firstName} {doctorItem.lastName}
                        </h3>
                        {doctorItem.isPhoneVerified && (
                          <div className="w-5 h-5 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/20">
                            <CheckCircle size={12} />
                          </div>
                        )}
                      </div>
                      <p className={`text-brand-primary font-black text-xs uppercase ${i18n.language !== 'ar' ? 'tracking-[0.2em]' : ''}`}>{doctorItem.specialty}</p>
                    </div>
 
                    <div className="space-y-4 mb-10 w-full flex-grow">
                      <div className="flex items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
                        <div className="w-8 h-8 bg-slate-50 dark:bg-slate-900 rounded-lg flex items-center justify-center text-brand-primary/60 shrink-0">
                          <MapPin size={16} />
                        </div>
                        <span className="text-sm font-bold">{doctorItem.city}، {doctorItem.state}</span>
                      </div>
                      <div className="flex items-center justify-center gap-3 text-slate-600 dark:text-slate-400">
                        <div className="w-8 h-8 bg-slate-50 dark:bg-slate-900 rounded-lg flex items-center justify-center text-brand-primary/60 shrink-0">
                          <Phone size={16} />
                        </div>
                        <span className="text-sm font-bold">{doctorItem.clinicPhone}</span>
                      </div>
                    </div>
 
                    <div className="w-full space-y-3">
                      {doctorItem.isActive ? (
                        <button 
                          onClick={() => toggleStatus(doctorItem.id, true)}
                          className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-2xl font-black uppercase text-xs tracking-widest hover:bg-red-500 hover:text-white transition-all duration-300"
                        >
                          <XCircle size={18} />
                          {t('deactivate')}
                        </button>
                      ) : (
                        <button 
                          onClick={() => toggleStatus(doctorItem.id, false)}
                          className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-2xl font-black uppercase text-xs tracking-widest hover:bg-emerald-500 hover:text-white transition-all duration-300 shadow-xl shadow-emerald-500/10"
                        >
                          <CheckCircle size={18} />
                          {t('approve')}
                        </button>
                      )}
                      
                      <button 
                        onClick={() => {
                          if (confirmDeleteId === doctorItem.id) {
                            deleteDoctor(doctorItem.id);
                            setConfirmDeleteId(null);
                          } else {
                            setConfirmDeleteId(doctorItem.id);
                            setTimeout(() => setConfirmDeleteId(null), 3000);
                          }
                        }}
                        className={`w-full flex items-center justify-center gap-2 px-6 py-3 border-2 rounded-2xl font-black uppercase text-[10px] tracking-widest transition-all duration-300 ${confirmDeleteId === doctorItem.id ? 'bg-red-600 border-red-600 text-white' : 'border-red-100 dark:border-red-900/10 text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20'}`}
                      >
                        <Trash2 size={14} />
                        {confirmDeleteId === doctorItem.id ? t('confirm_delete') : t('delete_doctor_account')}
                      </button>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="text-center py-20 text-slate-400 dark:text-slate-500 transition-colors">{t('no_doctors_category')}</div>
              )}
            </div>
          )}
        </div>
          </motion.div>
        )}

        {activeView === 'reports' && (
          <motion.div 
            key="reports"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-10 pb-20"
          >
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-all group overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-brand-primary/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform duration-700" />
                <div className="relative z-10 space-y-4">
                  <div className="w-12 h-12 bg-brand-primary/10 text-brand-primary rounded-2xl flex items-center justify-center">
                    <Users size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{t('total_doctors_report')}</p>
                    <h2 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">{doctors.length}</h2>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-all group overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform duration-700" />
                <div className="relative z-10 space-y-4">
                  <div className="w-12 h-12 bg-emerald-500/10 text-emerald-500 rounded-2xl flex items-center justify-center">
                    <UserCheck size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{t('active')}</p>
                    <h2 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">{doctors.filter(d => d.isActive === true).length}</h2>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-all group overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform duration-700" />
                <div className="relative z-10 space-y-4">
                  <div className="w-12 h-12 bg-amber-500/10 text-amber-500 rounded-2xl flex items-center justify-center">
                    <Clock size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{t('pending')}</p>
                    <h2 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">{doctors.filter(d => d.isActive === false).length}</h2>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm transition-all group overflow-hidden relative">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform duration-700" />
                <div className="relative z-10 space-y-4">
                  <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center">
                    <Stethoscope size={24} />
                  </div>
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{t('specialty_reports')}</p>
                    <h2 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">{statsData.specialtyData.length}</h2>
                  </div>
                </div>
              </div>
            </div>

            {/* Main Charts */}
            <div className="grid lg:grid-cols-3 gap-8">
              {/* Detailed Specialty Table */}
              <div className="lg:col-span-1 bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">{t('doctors_by_specialty')}</h3>
                </div>
                <div className="flex-grow space-y-4 overflow-y-auto pr-2 custom-scrollbar max-h-[500px]">
                  {statsData.specialtyData.map((spec, idx) => (
                    <div key={`spec-report-${idx}`} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-transparent hover:border-brand-primary/10 transition-all">
                      <div className="flex items-center gap-4">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs text-white" style={{ backgroundColor: COLORS[idx % COLORS.length] }}>
                          {spec.value}
                        </div>
                        <span className="font-bold text-slate-700 dark:text-slate-300">{spec.name}</span>
                      </div>
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        {((spec.value / doctors.length) * 100).toFixed(0)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Graphical Presentation */}
              <div className="lg:col-span-2 space-y-8">
                 <div className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 shadow-sm h-[400px]">
                    <h3 className="text-xl font-black mb-10 text-slate-900 dark:text-white">{t('specialty_distribution')}</h3>
                    <ResponsiveContainer width="100%" height="70%">
                      <BarChart data={statsData.specialtyData.slice(0, 15)}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 'bold' }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 'bold' }} />
                        <Tooltip 
                            contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 20px 40px -10px rgba(0,0,0,0.1)' }}
                        />
                        <Bar 
                          dataKey="value" 
                          fill="#3b82f6" 
                          radius={[10, 10, 0, 0]}
                          barSize={20}
                        >
                          {statsData.specialtyData.map((entry, index) => (
                            <Cell key={`cell-report-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                 </div>

                 <div className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 shadow-sm">
                    <div className="flex items-center gap-4 mb-8">
                       <div className="w-10 h-10 bg-brand-primary/10 text-brand-primary rounded-xl flex items-center justify-center">
                          <PieChartIcon size={20} />
                       </div>
                       <h3 className="text-xl font-black text-slate-900 dark:text-white">{t('active_vs_inactive')}</h3>
                    </div>
                    <div className="flex flex-col md:flex-row items-center gap-12">
                       <div className="w-full md:w-1/2 h-[250px]">
                          <ResponsiveContainer width="100%" height="100%">
                             <PieChart>
                                <Pie
                                   data={[
                                      { name: t('active'), value: doctors.filter(d => d.isActive === true).length },
                                      { name: t('pending'), value: doctors.filter(d => d.isActive === false).length }
                                   ]}
                                   cx="50%"
                                   cy="50%"
                                   innerRadius={60}
                                   outerRadius={80}
                                   paddingAngle={10}
                                   dataKey="value"
                                   stroke="transparent"
                                >
                                   <Cell fill="#10b981" />
                                   <Cell fill="#cbd5e1" />
                                </Pie>
                                <Tooltip contentStyle={{ borderRadius: '20px', border: 'none' }} />
                             </PieChart>
                          </ResponsiveContainer>
                       </div>
                       <div className="w-full md:w-1/2 space-y-6">
                          <div className="flex items-center justify-between p-4 bg-emerald-50 dark:bg-emerald-500/5 rounded-2xl border border-emerald-100 dark:border-emerald-500/10">
                             <div className="flex items-center gap-3">
                                <div className="w-3 h-3 bg-emerald-500 rounded-full" />
                                <span className="font-bold text-emerald-700 dark:text-emerald-400">{t('active')}</span>
                             </div>
                             <span className="font-black text-emerald-700 dark:text-emerald-400">
                                {doctors.length > 0 ? ((doctors.filter(d => d.isActive === true).length / doctors.length) * 100).toFixed(0) : 0}%
                             </span>
                          </div>
                          <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-800">
                             <div className="flex items-center gap-3">
                                <div className="w-3 h-3 bg-slate-300 dark:bg-slate-600 rounded-full" />
                                <span className="font-bold text-slate-500 dark:text-slate-400">{t('pending')}</span>
                             </div>
                             <span className="font-black text-slate-500 dark:text-slate-400">
                                {doctors.length > 0 ? ((doctors.filter(d => d.isActive === false).length / doctors.length) * 100).toFixed(0) : 0}%
                             </span>
                          </div>
                       </div>
                    </div>
                 </div>

                 {/* Wilaya Distribution Chart */}
                 <div className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-100 dark:border-slate-800 shadow-sm h-[400px]">
                    <h3 className="text-xl font-black mb-10 text-slate-900 dark:text-white">{t('wilaya_distribution') || 'التوزيع حسب الولايات'}</h3>
                    <ResponsiveContainer width="100%" height="70%">
                      <BarChart data={statsData.wilayaData.slice(0, 10)}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 'bold' }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 'bold' }} />
                        <Tooltip contentStyle={{ borderRadius: '20px', border: 'none' }} />
                        <Bar 
                          dataKey="value" 
                          fill="#8b5cf6" 
                          radius={[10, 10, 0, 0]}
                          barSize={20}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                 </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeView === 'profile' && (
          <motion.div 
            key="profile"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="bg-white dark:bg-slate-900 p-6 sm:p-12 rounded-[2rem] sm:rounded-[3rem] shadow-sm border border-slate-100 dark:border-slate-800 transition-all"
          >
             <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 mb-10 pb-8 border-b border-slate-50 dark:border-slate-800">
               <div className="text-right">
                 <h4 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{t('admin_account_settings')}</h4>
                 <p className="text-slate-500 dark:text-slate-400 font-bold text-sm sm:text-base">{t('manage_your_data')}</p>
               </div>
               <div className="flex gap-3 w-full sm:w-auto">
                 <button 
                  onClick={saveAdminProfile}
                  disabled={isSaving || !adminData}
                  className="flex-1 sm:flex-none px-6 py-4 bg-brand-primary text-white rounded-2xl sm:rounded-[2rem] font-bold flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 shadow-lg shadow-brand-primary/20 text-sm sm:text-base"
                 >
                   <Save size={18} className="sm:w-5 sm:h-5" />
                   {isSaving ? t('saving') : t('save_changes')}
                 </button>
                 <button 
                  onClick={() => auth.signOut()}
                  className="p-4 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-xl sm:rounded-2xl hover:text-red-500 transition-all flex items-center justify-center"
                 >
                   <LogOut size={20} />
                 </button>
               </div>
             </div>

             {successMsg && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-8 p-4 bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/20 text-emerald-600 rounded-2xl flex items-center gap-3 font-bold shadow-sm justify-end text-sm"
                >
                  {successMsg}
                  <CheckCircle size={18} />
                </motion.div>
             )}

             {adminData ? (
               <div className="space-y-8 max-w-2xl mx-auto text-right">
                 <div className="grid md:grid-cols-2 gap-8">
                   <div className="space-y-4">
                     <label className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-widest block">{t('full_name')}</label>
                     <div className="relative group">
                       <UserCircle className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-brand-primary transition-colors" size={20} />
                       <input 
                         className="w-full pr-14 pl-6 py-4 bg-slate-50/50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/20 rounded-2xl font-black dark:text-white outline-none transition-all text-sm sm:text-base text-left rtl:text-right shadow-inner"
                         value={adminData.displayName || ''}
                         onChange={e => setAdminData({...adminData, displayName: e.target.value})}
                         placeholder={t('full_name')}
                       />
                     </div>
                   </div>
                   <div className="space-y-4">
                     <label className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-widest block">{t('email')}</label>
                     <div className="relative group">
                       <XCircle className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 transition-colors" size={20} />
                       <input 
                         className="w-full pr-14 pl-6 py-4 bg-slate-100/50 dark:bg-slate-900/50 border-2 border-slate-100/50 dark:border-slate-800 rounded-2xl font-black text-slate-400 outline-none transition-all text-sm sm:text-base text-left rtl:text-right cursor-not-allowed"
                         value={adminData.email || ''}
                         readOnly
                       />
                     </div>
                     <p className="text-[10px] font-bold text-slate-400 text-right pr-2 italic">{t('email_cannot_be_changed')}</p>
                   </div>
                 </div>

                 <div className="p-8 bg-blue-50/50 dark:bg-blue-900/10 rounded-[2rem] border border-blue-100/50 dark:border-blue-900/20">
                    <div className="flex items-center gap-4 mb-4">
                       <div className="w-10 h-10 bg-brand-primary text-white rounded-xl flex items-center justify-center">
                          <Shield size={20} />
                       </div>
                       <h5 className="font-black text-slate-900 dark:text-white uppercase text-xs tracking-widest">{t('admin_privileges')}</h5>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 font-bold text-sm leading-relaxed">
                       {t('admin_privileges_warning')}
                    </p>
                 </div>
               </div>
             ) : (
                <div className="flex justify-center py-20">
                  <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
             )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
