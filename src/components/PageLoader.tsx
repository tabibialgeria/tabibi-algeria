import React from 'react';
import { useTranslation } from 'react-i18next';
import TabibiLogo from './TabibiLogo';

interface PageLoaderProps {
  fullScreen?: boolean;
}

const PageLoader: React.FC<PageLoaderProps> = ({ fullScreen = false }) => {
  const { t, i18n } = useTranslation();
  return (
    <div className={`PageLoader ${fullScreen ? 'fixed inset-0 z-50 h-screen bg-slate-50 dark:bg-slate-950' : 'h-[60vh]'} w-full flex flex-col items-center justify-center gap-6 transition-colors duration-300`}>
      <div className="relative flex flex-col items-center justify-center">
        {/* Glow pulsing effect behind the logo */}
        <div className="absolute w-28 h-28 bg-brand-primary/15 rounded-full filter blur-xl animate-ping opacity-60"></div>
        <div className="absolute w-24 h-24 bg-brand-primary/20 rounded-full filter blur-lg animate-pulse delay-75"></div>
        
        {/* Pulsing TabibiLogo wrapper */}
        <div className="relative animate-pulse flex flex-col items-center scale-105 sm:scale-110">
          <TabibiLogo size="lg" showText={true} />
        </div>
      </div>
      
      {/* Subtitle pulsing text and status dot */}
      <div className="flex items-center gap-2 mt-4 bg-slate-100/80 dark:bg-slate-800/50 px-4 py-2 rounded-full border border-slate-200/50 dark:border-slate-700/30 shadow-sm">
        <span className="flex h-2.5 w-2.5 relative">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-primary opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-brand-primary"></span>
        </span>
        <p className={`text-slate-600 dark:text-slate-300 font-black uppercase text-xs ${i18n.language !== 'ar' ? 'tracking-wider' : ''} animate-pulse`}>
          {t('loading')}
        </p>
      </div>
    </div>
  );
};

export default PageLoader;
