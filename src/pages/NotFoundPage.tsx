import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Home, ArrowLeft, ArrowRight, Search } from 'lucide-react';
import TabibiLogo from '../components/TabibiLogo';
import { motion } from 'motion/react';

const NotFoundPage = () => {
  const { t, i18n } = useTranslation();

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center max-w-md w-full"
      >
        <div className="flex justify-center mb-8">
          <div className="relative">
            <div className="w-24 h-24 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center text-slate-300 dark:text-slate-600">
              <Search size={48} />
            </div>
            <motion.div 
              animate={{ 
                scale: [1, 1.2, 1],
                rotate: [0, 10, -10, 0]
              }}
              transition={{ repeat: Infinity, duration: 3 }}
              className="absolute -top-2 -right-2 w-10 h-10 bg-brand-primary text-white rounded-xl flex items-center justify-center shadow-lg shadow-brand-primary/20"
            >
              <span className="font-black text-xs">404</span>
            </motion.div>
          </div>
        </div>

        <h1 className="text-3xl font-black text-slate-900 dark:text-white mb-4 uppercase tracking-tight">
          {t('page_not_found_title')}
        </h1>
        <p className="text-slate-500 dark:text-slate-400 font-medium mb-12 leading-relaxed">
          {t('page_not_found_subtitle')}
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link 
            to="/" 
            className="px-8 py-4 bg-brand-primary text-white rounded-2xl font-black text-sm uppercase shadow-xl shadow-brand-primary/20 hover:shadow-2xl hover:-translate-y-1 transition-all flex items-center justify-center gap-2 group"
          >
            <Home size={18} />
            {t('go_back_home')}
            {i18n.language === 'ar' ? (
              <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
            ) : (
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
            )}
          </Link>
        </div>

        <div className="mt-16 flex justify-center">
          <TabibiLogo size="sm" grayscale />
        </div>
      </motion.div>
    </div>
  );
};

export default NotFoundPage;
