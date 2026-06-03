import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Bell, 
  CheckCircle2, 
  XCircle, 
  Info, 
  Check,
  Trash2,
  Calendar,
  Filter,
  Trash,
  Clock,
  ArrowRight,
  UserCircle,
  DollarSign,
  X
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  doc, 
  updateDoc, 
  deleteDoc,
  writeBatch
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import toast from 'react-hot-toast';

interface NotificationItem {
  id: string;
  recipientId: string;
  title: string;
  message: string;
  type: 'appointment_new' | 'appointment_cancelled' | 'platform_update' | 'info' | 'profile' | 'pricing' | 'availability';
  read: boolean;
  createdAt: any;
  link?: string;
}

export default function NotificationCenter() {
  const { t, i18n } = useTranslation();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', auth.currentUser.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const notifs: NotificationItem[] = [];
      
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const data = change.doc.data();
          const createdAt = data.createdAt?.toDate();
          // Only show toast for very new notifications
          if (createdAt && (new Date().getTime() - createdAt.getTime() < 10000)) {
            showNotificationToast(data as NotificationItem);
            // Optional: Play a subtle notification sound
            try {
              const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
              audio.volume = 0.2;
              audio.play().catch(() => {}); // Browser might block autoplay
            } catch (e) {}
          }
        }
      });

      snapshot.forEach((doc) => {
        notifs.push({ id: doc.id, ...doc.data() } as NotificationItem);
      });

      setNotifications(notifs);
    });

    return () => unsubscribe();
  }, [auth.currentUser]);

  const unreadCount = useMemo(() => 
    notifications.filter(n => !n.read).length
  , [notifications]);

  const filteredNotifications = useMemo(() => {
    if (filter === 'unread') return notifications.filter(n => !n.read);
    return notifications;
  }, [notifications, filter]);

  const groupedNotifications = useMemo(() => {
    const groups: { [key: string]: NotificationItem[] } = {
      today: [],
      yesterday: [],
      earlier: []
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    filteredNotifications.forEach(notif => {
      const date = notif.createdAt?.toDate() || new Date();
      date.setHours(0, 0, 0, 0);

      if (date.getTime() === today.getTime()) {
        groups.today.push(notif);
      } else if (date.getTime() === yesterday.getTime()) {
        groups.yesterday.push(notif);
      } else {
        groups.earlier.push(notif);
      }
    });

    return groups;
  }, [filteredNotifications]);

  const showNotificationToast = (notif: NotificationItem) => {
    toast.custom((t_toast) => (
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="max-w-md w-full bg-white dark:bg-slate-900 shadow-[0_20px_50px_rgba(0,0,0,0.2)] rounded-[2.5rem] pointer-events-auto flex ring-1 ring-black ring-opacity-5 p-3 sm:p-5 border-2 border-brand-primary/10 overflow-hidden"
      >
        <div className="flex-1 w-0">
          <div className="flex items-start">
            <div className="flex-shrink-0 pt-0.5">
              <div className={`p-2 sm:p-3 rounded-2xl ${getIconBg(notif.type)}`}>
                {getIcon(notif.type, 20)}
              </div>
            </div>
            <div className="ms-3 sm:ms-4 flex-1">
              <p className="text-[10px] sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
                {notif.type === 'appointment_new' ? t('new_appointment_notif_title') :
                 notif.type === 'appointment_cancelled' ? t('cancelled_appointment_notif_title') :
                 t(`notif_${notif.type}_title`, { defaultValue: notif.title })}
              </p>
              <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
                {notif.type === 'appointment_new' ? t('new_appointment_notif_body', { name: notif.message.replace(t('new_appointment_notif_body', { name: '' }).trim(), '').trim() || t('patient') }) :
                 notif.type === 'appointment_cancelled' ? t('cancelled_appointment_notif_body', { name: notif.message.replace(t('cancelled_appointment_notif_body', { name: '' }).trim(), '').trim() || t('patient') }) :
                 t(notif.message, { defaultValue: notif.message })}
              </p>
            </div>
          </div>
        </div>
        <div className="flex border-s-2 border-slate-100 dark:border-slate-800 ms-4 ps-4">
          <button
            onClick={() => toast.dismiss(t_toast.id)}
            className="w-full h-full flex items-center justify-center text-xs font-black text-brand-primary hover:text-brand-primary/80 transition-colors uppercase tracking-widest whitespace-nowrap"
          >
            {t('close')}
          </button>
        </div>
      </motion.div>
    ), { duration: 6000, position: 'top-center' });
  };

  const getIcon = (type: string, size = 18) => {
    switch (type) {
      case 'appointment_new': return <Calendar size={size} className="text-emerald-500" />;
      case 'appointment_cancelled': return <XCircle size={size} className="text-rose-500" />;
      case 'platform_update': return <Bell size={size} className="text-brand-primary" />;
      case 'profile': return <UserCircle size={size} className="text-blue-500" />;
      case 'pricing': return <DollarSign size={size} className="text-amber-500" />;
      case 'availability': return <Clock size={size} className="text-indigo-500" />;
      default: return <Info size={size} className="text-slate-500" />;
    }
  };

  const getIconBg = (type: string) => {
    switch (type) {
      case 'appointment_new': return 'bg-emerald-50 dark:bg-emerald-500/10';
      case 'appointment_cancelled': return 'bg-rose-50 dark:bg-rose-500/10';
      case 'platform_update': return 'bg-brand-primary/10';
      case 'profile': return 'bg-blue-50 dark:bg-blue-500/10';
      case 'pricing': return 'bg-amber-50 dark:bg-amber-500/10';
      case 'availability': return 'bg-indigo-50 dark:bg-indigo-500/10';
      default: return 'bg-slate-50 dark:bg-slate-800/50';
    }
  };

  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const markAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (error) {
      console.error("Mark as read error:", error);
    }
  };

  const markAllAsRead = async () => {
    if (!auth.currentUser) return;
    try {
      const batch = writeBatch(db);
      notifications.filter(n => !n.read).forEach(n => {
        batch.update(doc(db, 'notifications', n.id), { read: true });
      });
      await batch.commit();
      toast.success(t('all_marked_read'));
    } catch (error) {
      console.error("Mark all read error:", error);
    }
  };

  const clearAll = async () => {
    if (!auth.currentUser) return;
    
    try {
      const batch = writeBatch(db);
      notifications.forEach(n => {
        batch.delete(doc(db, 'notifications', n.id));
      });
      await batch.commit();
      setShowClearConfirm(false);
      toast.success(t('notifications_cleared'));
    } catch (error) {
      console.error("Clear notifications error:", error);
      toast.error(t('error_occurred'));
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', id));
    } catch (error) {
      console.error("Delete notification error:", error);
    }
  };

  return (
    <div className="relative">
      <button
        id="notification-trigger"
        onClick={() => setIsOpen(!isOpen)}
        className={`relative p-3 rounded-2xl transition-all group ${isOpen ? 'bg-brand-primary text-white scale-110 shadow-lg shadow-brand-primary/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
      >
        <Bell size={20} className={`${isOpen ? 'animate-none' : 'group-hover:scale-110 transition-transform'}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 animate-bounce duration-1000">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-slate-900/10 backdrop-blur-[2px]" 
              onClick={() => setIsOpen(false)} 
            />
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.95, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: 15, scale: 0.95, filter: 'blur(10px)' }}
              transition={{ type: 'spring', damping: 20, stiffness: 300 }}
              className={`absolute top-full mt-4 ${i18n.language === 'ar' ? 'left-0' : 'right-0'} w-[calc(100vw-2rem)] sm:w-[420px] bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-[0_30px_70px_rgba(0,0,0,0.3)] border-2 border-slate-100 dark:border-slate-800 z-50 overflow-hidden max-h-[85vh] flex flex-col`}
            >
              {/* Header */}
              <div className="p-5 sm:p-8 border-b-2 border-slate-50 dark:border-slate-800 sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl z-20">
                <div className="flex items-center justify-between mb-4 sm:mb-6">
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2 sm:gap-3">
                      {t('notifications')}
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 sm:px-3 sm:py-1 bg-rose-500 text-white text-[8px] sm:text-[10px] font-black rounded-full uppercase tracking-widest">
                          {unreadCount}
                        </span>
                      )}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 relative">
                    <button 
                      onClick={markAllAsRead}
                      disabled={unreadCount === 0}
                      className="p-2.5 text-slate-400 hover:text-brand-primary dark:hover:text-brand-primary transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl disabled:opacity-30 tooltip"
                      title={t('mark_all_read')}
                    >
                      <CheckCircle2 size={20} />
                    </button>
                    <div className="relative">
                      <button 
                        onClick={() => setShowClearConfirm(true)}
                        disabled={notifications.length === 0}
                        className={`p-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl disabled:opacity-30 ${showClearConfirm ? 'text-rose-500 bg-rose-50 dark:bg-rose-900/20' : 'text-slate-400 hover:text-rose-500'}`}
                        title={t('clear_all')}
                      >
                        <Trash size={20} />
                      </button>

                      <AnimatePresence>
                        {showClearConfirm && (
                          <motion.div 
                            initial={{ opacity: 0, scale: 0.9, y: 10, x: i18n.language === 'ar' ? 20 : -20 }}
                            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 10, x: i18n.language === 'ar' ? 20 : -20 }}
                            className={`absolute top-full mt-2 ${i18n.language === 'ar' ? 'left-0' : 'right-0'} bg-white dark:bg-slate-800 p-4 rounded-3xl shadow-2xl border border-red-100 dark:border-red-900/30 flex flex-col gap-3 min-w-[200px] z-[60]`}
                          >
                            <p className="text-[10px] font-black text-slate-800 dark:text-white uppercase text-center leading-tight">
                              {t('confirm_clear_notifs_desc')}
                            </p>
                            <div className="flex gap-2">
                              <button 
                                onClick={clearAll}
                                className="flex-1 py-2 bg-rose-500 text-white rounded-xl text-[10px] font-black uppercase hover:bg-rose-600 transition-all shadow-md shadow-rose-500/20"
                              >
                                {t('confirm')}
                              </button>
                              <button 
                                onClick={() => setShowClearConfirm(false)}
                                className="flex-1 py-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-[10px] font-black uppercase hover:bg-slate-200"
                              >
                                {t('cancel')}
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Close Button */}
                    <button 
                      onClick={() => setIsOpen(false)}
                      className="p-2.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/10 rounded-xl transition-colors shrink-0 tooltip"
                      title={t('close')}
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex p-1.5 bg-slate-50 dark:bg-slate-800 rounded-[1.5rem]">
                  <button 
                    onClick={() => setFilter('all')}
                    className={`flex-1 py-2.5 px-4 rounded-[1.2rem] text-[10px] font-black uppercase tracking-widest transition-all ${filter === 'all' ? 'bg-white dark:bg-slate-700 text-brand-primary shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
                  >
                    {t('all_notifs')}
                  </button>
                  <button 
                    onClick={() => setFilter('unread')}
                    className={`flex-1 py-2.5 px-4 rounded-[1.2rem] text-[10px] font-black uppercase tracking-widest transition-all ${filter === 'unread' ? 'bg-white dark:bg-slate-700 text-brand-primary shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}
                  >
                    {t('unread')}
                  </button>
                </div>
              </div>

              {/* List */}
              <div className="overflow-y-auto flex-1 custom-scrollbar pb-8">
                {notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 px-8 text-center animate-in fade-in zoom-in duration-500">
                    <div className="relative mb-8">
                      <div className="w-24 h-24 bg-slate-50 dark:bg-slate-800 rounded-[2rem] flex items-center justify-center text-slate-200 dark:text-slate-700">
                        <Bell size={48} />
                      </div>
                      <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-emerald-500 text-white rounded-full flex items-center justify-center shadow-lg">
                        <Check size={20} />
                      </div>
                    </div>
                    <p className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-tight">
                      {t('all_clear')}
                    </p>
                    <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-2 px-8 leading-relaxed">
                      {t('no_new_notifications_msg')}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 pt-6">
                    {Object.entries(groupedNotifications).map(([groupKey, groupNotifs]) => {
                      if (groupNotifs.length === 0) return null;
                      return (
                        <div key={groupKey} className="px-4">
                          <h4 className="px-4 py-2 text-[10px] font-black text-slate-400 dark:text-slate-600 uppercase tracking-[0.2em] mb-2 flex items-center gap-3">
                            <span className="shrink-0">{t(`group_${groupKey}`)}</span>
                            <div className="h-px bg-slate-100 dark:bg-slate-800 flex-1" />
                          </h4>
                          <div className="space-y-2">
                            {groupNotifs.map((notif) => (
                              <motion.div 
                                layout
                                key={notif.id}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                onClick={() => {
                                  if (notif.link) {
                                    markAsRead(notif.id);
                                    window.location.href = notif.link;
                                    setIsOpen(false);
                                  } else {
                                    markAsRead(notif.id);
                                  }
                                }}
                                className={`p-4 sm:p-5 rounded-[1.5rem] sm:rounded-[2rem] transition-all group relative border-2 cursor-pointer ${!notif.read ? 'bg-brand-primary/[0.03] border-brand-primary/10 shadow-sm' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-transparent'}`}
                              >
                                <div className="flex gap-3 sm:gap-5">
                                  <div className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl shrink-0 h-fit ${getIconBg(notif.type)} relative`}>
                                    {getIcon(notif.type, 20)}
                                    {!notif.read && (
                                      <span className="absolute top-0 right-0 w-2.5 h-2.5 bg-brand-primary border-2 border-white dark:border-slate-900 rounded-full" />
                                    )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-2 sm:gap-3">
                                      <h4 className={`text-xs sm:text-sm font-black uppercase tracking-tight leading-tight ${notif.read ? 'text-slate-700 dark:text-slate-300' : 'text-slate-900 dark:text-white'}`}>
                                        {notif.type === 'appointment_new' ? t('new_appointment_notif_title') :
                                         notif.type === 'appointment_cancelled' ? t('cancelled_appointment_notif_title') :
                                         t(`notif_${notif.type}_title`, { defaultValue: notif.title })}
                                      </h4>
                                      <div className="flex items-center gap-1 shrink-0 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded-lg">
                                        <Clock size={8} className="text-slate-400" />
                                        <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-tight">
                                          {notif.createdAt?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                      </div>
                                    </div>
                                    <p className={`mt-1 sm:mt-2 text-[10px] sm:text-[11px] font-bold leading-relaxed ${notif.read ? 'text-slate-400 dark:text-slate-500' : 'text-slate-500 dark:text-slate-400'}`}>
                                      {notif.type === 'appointment_new' ? t('new_appointment_notif_body', { name: notif.message.replace(t('new_appointment_notif_body', { name: '' }).trim(), '').trim() || t('patient') }) :
                                       notif.type === 'appointment_cancelled' ? t('cancelled_appointment_notif_body', { name: notif.message.replace(t('cancelled_appointment_notif_body', { name: '' }).trim(), '').trim() || t('patient') }) :
                                       t(notif.message, { defaultValue: notif.message })}
                                    </p>
                                    
                                    <div className="flex items-center gap-2 sm:gap-4 mt-3 sm:mt-4 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                                      {!notif.read && (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            markAsRead(notif.id);
                                          }}
                                          className="text-[8px] sm:text-[9px] font-black text-brand-primary hover:bg-brand-primary/10 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full transition-all uppercase tracking-widest flex items-center gap-1.5"
                                        >
                                          <Check size={10} />
                                          {t('mark_as_read')}
                                        </button>
                                      )}
                                      {notif.link && (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            markAsRead(notif.id);
                                            window.location.href = notif.link!;
                                            setIsOpen(false);
                                          }}
                                          className="text-[8px] sm:text-[9px] font-black text-brand-secondary hover:bg-brand-secondary/10 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full transition-all uppercase tracking-widest flex items-center gap-1.5"
                                        >
                                          <ArrowRight size={10} className={i18n.language === 'ar' ? 'rotate-180' : ''} />
                                          {t('view')}
                                        </button>
                                      )}
                                      <div className="relative">
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDeletingId(notif.id);
                                          }}
                                          className={`text-[8px] sm:text-[9px] font-black hover:bg-rose-500/10 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full transition-all uppercase tracking-widest flex items-center gap-1.5 ${deletingId === notif.id ? 'bg-rose-500 text-white' : 'text-rose-500'}`}
                                        >
                                          <Trash2 size={10} />
                                          {t('delete')}
                                        </button>

                                        <AnimatePresence>
                                          {deletingId === notif.id && (
                                            <motion.div 
                                              initial={{ opacity: 0, scale: 0.8, y: 10 }}
                                              animate={{ opacity: 1, scale: 1, y: 0 }}
                                              exit={{ opacity: 0, scale: 0.8, y: 10 }}
                                              className={`absolute bottom-full mb-2 ${i18n.language === 'ar' ? 'left-0' : 'right-0'} bg-white dark:bg-slate-800 p-3 rounded-2xl shadow-xl border border-red-50 dark:border-red-900/20 flex flex-col gap-2 min-w-[140px] z-[60]`}
                                            >
                                               <p className="text-[8px] font-black text-slate-800 dark:text-white uppercase text-center leading-tight">
                                                  {t('are_you_sure')}
                                               </p>
                                               <div className="flex gap-1.5">
                                                  <button 
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      deleteNotification(notif.id);
                                                    }}
                                                    className="flex-1 py-1.5 bg-rose-500 text-white rounded-lg text-[8px] font-black uppercase hover:bg-red-600 transition-all shadow-sm"
                                                  >
                                                    {t('confirm')}
                                                  </button>
                                                  <button 
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      setDeletingId(null);
                                                    }}
                                                    className="flex-1 py-1.5 bg-slate-100 dark:bg-slate-700 text-slate-500 rounded-lg text-[8px] font-black uppercase"
                                                  >
                                                    {t('cancel')}
                                                  </button>
                                               </div>
                                            </motion.div>
                                          )}
                                        </AnimatePresence>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </motion.div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

