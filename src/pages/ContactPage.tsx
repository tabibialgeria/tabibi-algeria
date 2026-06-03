import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { Mail, MessageSquare, Send, User, ChevronRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, auth } from '../lib/firebase';
import toast from 'react-hot-toast';

export default function ContactPage() {
  const { t, i18n } = useTranslation();
  
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: 'inquiry',
    message: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    
    // Set custom validity for required fields
    const nameInput = form.querySelector('input[type="text"]') as HTMLInputElement;
    const emailInput = form.querySelector('input[type="email"]') as HTMLInputElement;
    const messageTextarea = form.querySelector('textarea') as HTMLTextAreaElement;

    if (!formData.name) {
      nameInput.setCustomValidity(t('please_fill_field'));
    } else {
      nameInput.setCustomValidity('');
    }

    if (!formData.email) {
      emailInput.setCustomValidity(t('please_fill_field'));
    } else {
      const emailRegex = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
      if (!emailRegex.test(formData.email)) {
        emailInput.setCustomValidity(t('please_enter_email'));
      } else {
        emailInput.setCustomValidity('');
      }
    }

    if (!formData.message) {
      messageTextarea.setCustomValidity(t('please_fill_field'));
    } else {
      messageTextarea.setCustomValidity('');
    }

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setLoading(true);
    try {
      await addDoc(collection(db, 'support_messages'), {
        ...formData,
        status: 'unread',
        createdAt: serverTimestamp(),
        userId: auth.currentUser?.uid || null
      });
      setSubmitted(true);
      toast.success(t('message_sent_success'));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'support_messages');
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-white dark:bg-slate-900 p-12 rounded-[3rem] shadow-2xl border border-slate-100 dark:border-slate-800 text-center space-y-8"
        >
          <div className="w-24 h-24 bg-emerald-500/10 rounded-[2.5rem] flex items-center justify-center text-emerald-500 mx-auto">
            <CheckCircle2 size={48} />
          </div>
          <div className="space-y-4">
            <h2 className="text-3xl font-black text-slate-900 dark:text-white leading-tight">
              {t('registration_success')}
            </h2>
            <p className="text-slate-500 dark:text-slate-400 font-bold leading-relaxed">
              {t('message_sent_success')}
            </p>
          </div>
          <button 
            onClick={() => window.location.href = '/'}
            className="w-full py-5 bg-slate-900 dark:bg-brand-primary text-white rounded-2xl font-black flex items-center justify-center gap-3 hover:scale-[1.02] transition-all"
          >
            {t('back_to_home')}
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-24 pb-32 px-4 bg-slate-50 dark:bg-[#080E1B] transition-colors duration-300">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row gap-16 lg:gap-24 items-start">
          {/* Content Side */}
          <div className="flex-1 space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="inline-flex items-center gap-3 px-4 py-2 bg-brand-primary/10 text-brand-primary rounded-full text-xs font-black uppercase border border-brand-primary/20">
                <Mail size={14} />
                {t('footer_contact')}
              </div>
              <h1 className="text-4xl md:text-6xl font-black text-slate-900 dark:text-white leading-[1.1]">
                {t('contact_us')}
              </h1>
              <p className="text-lg md:text-xl text-slate-500 dark:text-slate-400 font-bold leading-relaxed max-w-xl">
                {t('contact_desc')}
              </p>
            </motion.div>

            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="grid sm:grid-cols-2 gap-6"
            >
              <div className="p-8 bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
                <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-500">
                  <Mail size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-1">Email</h4>
                  <p className="text-lg font-black text-slate-900 dark:text-white">tabibi.algeria@gmail.com</p>
                </div>
              </div>
              <div className="p-8 bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
                <div className="w-12 h-12 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-500">
                  <MessageSquare size={24} />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-1">WhatsApp</h4>
                  <p className="text-lg font-black text-slate-900 dark:text-white" dir="ltr">+213 696 80 60 32</p>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Form Side */}
          <motion.div 
            initial={{ opacity: 0, x: i18n.language === 'ar' ? -50 : 50 }}
            animate={{ opacity: 1, x: 0 }}
            className="w-full lg:w-[500px]"
          >
            <form 
              onSubmit={handleSubmit}
              noValidate
              className="bg-white dark:bg-slate-900 p-8 md:p-12 rounded-[3.5rem] shadow-2xl border border-white dark:border-slate-800 space-y-6 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-brand-primary/5 rounded-full blur-3xl -z-10" />
              
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400 px-2 tracking-widest flex items-center gap-2">
                    <User size={12} />
                    {t('name_label')}
                  </label>
                  <input 
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    placeholder={t('first_name_placeholder')}
                    className="w-full h-14 px-6 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/30 rounded-2xl outline-none font-bold text-slate-800 dark:text-white transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400 px-2 tracking-widest flex items-center gap-2">
                    <Mail size={12} />
                    {t('email_label')}
                  </label>
                  <input 
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    placeholder={t('email_placeholder')}
                    className="w-full h-14 px-6 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/30 rounded-2xl outline-none font-bold text-slate-800 dark:text-white transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400 px-2 tracking-widest flex items-center gap-2">
                    <AlertCircle size={12} />
                    {t('subject_label')}
                  </label>
                  <select 
                    value={formData.subject}
                    onChange={(e) => setFormData({...formData, subject: e.target.value})}
                    className="w-full h-14 px-6 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/30 rounded-2xl outline-none font-bold text-slate-800 dark:text-white appearance-none transition-all"
                  >
                    <option value="inquiry">{t('support_subject_inquiry')}</option>
                    <option value="technical">{t('support_subject_technical')}</option>
                    <option value="payment">{t('support_subject_payment')}</option>
                    <option value="other">{t('support_subject_other')}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-400 px-2 tracking-widest flex items-center gap-2">
                    <MessageSquare size={12} />
                    {t('message_label')}
                  </label>
                  <textarea 
                    required
                    rows={4}
                    value={formData.message}
                    onChange={(e) => setFormData({...formData, message: e.target.value})}
                    placeholder={t('message_placeholder')}
                    className="w-full p-6 bg-slate-50 dark:bg-slate-800 border-2 border-transparent focus:border-brand-primary/30 rounded-[2rem] outline-none font-bold text-slate-800 dark:text-white transition-all resize-none"
                  />
                </div>
              </div>

              <button 
                type="submit"
                disabled={loading}
                className="w-full py-5 bg-brand-primary text-white rounded-2xl font-black flex items-center justify-center gap-3 shadow-xl shadow-brand-primary/20 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:scale-100 transition-all group"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <span>{t('send_message_btn')}</span>
                    <Send size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                  </>
                )}
              </button>
            </form>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
