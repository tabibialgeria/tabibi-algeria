import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, ArrowLeft, Facebook, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import toast from 'react-hot-toast';

export default function ActivationPage() {
  const { t } = useTranslation();

  const handleFacebookClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const textToCopy = "كيفية دفع الاشتراك";
    navigator.clipboard.writeText(textToCopy)
      .then(() => {
        toast.success(t('message_copied_toast') || "تم نسخ 'كيفية دفع الاشتراك' وجاري فتح فيسبوك!");
      })
      .catch((err) => {
        console.error("Could not copy text: ", err);
      });

    setTimeout(() => {
      window.open("https://www.facebook.com/share/18LZehAUBo/", "_blank", "noopener,noreferrer");
    }, 400);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080E1B] flex items-center justify-center px-4 py-12 transition-colors duration-300">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-xl w-full bg-white dark:bg-slate-900 rounded-[3rem] p-8 md:p-12 shadow-xl border border-slate-100 dark:border-slate-800 text-center transition-all"
      >
        <div className="w-24 h-24 bg-brand-primary/10 rounded-[2.5rem] flex items-center justify-center text-brand-primary mx-auto mb-8 shadow-inner">
          <ShieldCheck size={48} />
        </div>
        
        <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-6 transition-colors font-sans tracking-tight">
          {t('activation_needed_title')}
        </h2>
        
        <p className="text-slate-500 dark:text-slate-400 font-bold mb-10 leading-relaxed transition-colors">
          {t('activation_needed_msg')}
        </p>

        <div className="bg-emerald-50 dark:bg-emerald-950/10 border border-emerald-100 dark:border-emerald-900/20 rounded-[2rem] p-8 mb-10 text-center transition-colors">
          <p className="text-emerald-700 dark:text-emerald-400 font-bold mb-6 text-base leading-relaxed">
            {t('how_to_pay_subscription_desc')}
          </p>

          <a
            href="https://www.facebook.com/share/18LZehAUBo/"
            onClick={handleFacebookClick}
            className="inline-flex items-center gap-2.5 text-xl font-black text-[#1877F2] hover:text-[#166FE5] dark:text-[#4267B2] dark:hover:text-[#3b5998] transition-all border-b-2 border-dashed border-[#1877F2]/50 hover:border-[#1877F2] pb-0.5 cursor-pointer hover:scale-105 active:scale-95"
          >
            <Facebook size={24} className="inline" />
            <span>{t('how_to_pay_subscription')}</span>
            <ExternalLink size={18} className="opacity-70" />
          </a>
        </div>

        <Link 
          to="/dashboard" 
          className="inline-flex items-center gap-3 px-10 py-5 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl font-black hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl"
        >
          <ArrowLeft size={20} className="rtl:rotate-180" />
          {t('back_to_home')}
        </Link>
      </motion.div>
    </div>
  );
}
