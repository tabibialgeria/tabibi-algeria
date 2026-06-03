import React from 'react';
import { useTranslation } from 'react-i18next';
import { Stethoscope } from 'lucide-react';

interface TabibiLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'default' | 'white';
  className?: string;
  showText?: boolean;
  grayscale?: boolean;
}

const TabibiLogo: React.FC<TabibiLogoProps> = ({ 
  size = 'md', 
  variant = 'default',
  className = '',
  showText = true,
  grayscale = false
}) => {
  const { t, i18n } = useTranslation();

  // Responsive definitions for containers, icons, headings, and taglines
  const classes = {
    sm: {
      container: 'w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-xl',
      icon: 'w-4 h-4 sm:w-4.5 sm:h-4.5 md:w-5 md:h-5',
      title: 'text-sm sm:text-base md:text-lg lg:text-xl',
      tagline: 'text-[9px] sm:text-[10px] md:text-[11px] lg:text-xs'
    },
    md: {
      container: 'w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-2xl',
      icon: 'w-5 h-5 sm:w-5.5 sm:h-5.5 md:w-6 md:h-6',
      title: 'text-base sm:text-lg md:text-xl lg:text-2xl',
      tagline: 'text-[10px] sm:text-[11px] md:text-xs lg:text-sm'
    },
    lg: {
      container: 'w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 rounded-2xl',
      icon: 'w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8',
      title: 'text-xl sm:text-2xl md:text-3xl lg:text-4xl',
      tagline: 'text-xs sm:text-[13px] md:text-sm lg:text-base'
    },
    xl: {
      container: 'w-16 h-16 sm:w-18 sm:h-18 md:w-20 md:h-20 rounded-3xl',
      icon: 'w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10',
      title: 'text-2xl sm:text-3xl md:text-4xl lg:text-5xl',
      tagline: 'text-[13px] sm:text-sm md:text-base lg:text-[17px]'
    }
  };

  const current = classes[size];
  const isWhite = variant === 'white';

  const renderTitle = () => {
    const fullText = t('tabibi_logo_text');
    if (fullText.includes('-')) {
      const [part1, part2] = fullText.split('-');
      return (
        <span className="flex items-center">
          <span className={`${isWhite ? 'text-white' : 'text-slate-900 dark:text-white'} font-black tracking-tight transition-colors duration-300`}>
            {part1}
          </span>
          <span className={`mx-0.5 font-light ${isWhite ? 'text-white/60' : 'text-brand-primary/50'}`}>-</span>
          <span className={`
            font-extrabold
            ${isWhite ? 'text-white/95' : 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-400 bg-clip-text text-transparent'}
          `}>
            {part2}
          </span>
        </span>
      );
    }
    return <span className={isWhite ? 'text-white' : 'text-slate-900 dark:text-white font-black'}>{fullText}</span>;
  };

  return (
    <div 
      className={`
        flex items-center gap-2 sm:gap-3 select-none group 
        transition-all duration-300 
        ${grayscale ? 'grayscale opacity-50' : ''} 
        ${className}
      `}
    >
      {/* Icon Section with dual-layer glow */}
      <div className="relative flex items-center justify-center shrink-0">
        {/* Glow / Breathing Ring (Decorative back layer) */}
        {!isWhite && (
          <div 
            className={`
              absolute inset-0 rounded-full bg-brand-primary/20 dark:bg-brand-primary/10 
              blur-md group-hover:blur-lg scale-110 group-hover:scale-125 transition-all duration-500 -z-10
            `}
          />
        )}

        {/* Dynamic active pulse badge */}
        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 z-10">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-white dark:border-slate-900"></span>
        </span>

        {/* Outer Pulsing Aura Ring */}
        {!isWhite && (
          <div className="absolute -inset-1 rounded-[1.25rem] border border-brand-primary/10 dark:border-brand-primary/5 group-hover:scale-110 transition-all duration-500 pointer-events-none -z-10" />
        )}

        {/* Main Icon Background Wrapper */}
        <div 
          className={`
            relative flex items-center justify-center 
            transition-all duration-500 ease-out
            group-hover:rotate-6 group-hover:scale-105 
            border-2 border-slate-200/10 dark:border-white/5
            ${current.container}
            ${isWhite ? 'bg-white shadow-[0_8px_30px_rgb(0,0,0,0.12)]' : 'bg-gradient-to-tr from-brand-primary via-emerald-500 to-emerald-400 dark:from-brand-primary dark:via-emerald-600 dark:to-cyan-600 shadow-[0_8px_30px_rgba(13,148,136,0.2)]'}
          `}
        >
          {/* High-end glass overlay highlight */}
          <div className="absolute inset-0.5 rounded-[inherit] bg-gradient-to-tr from-white/10 to-transparent pointer-events-none" />

          {/* Icon element with subtle bounce */}
          <Stethoscope 
            className={`
              transition-all duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110
              ${current.icon}
              ${isWhite ? 'text-brand-primary' : 'text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.15)]'}
            `}
            strokeWidth={2.5}
          />
        </div>
      </div>

      {/* Text Section */}
      {showText && (
        <div className="flex flex-col justify-center">
          <h1 
            className={`
              ${current.title} 
              font-extrabold 
              ${i18n.language !== 'ar' ? 'tracking-tight' : ''} 
              leading-none flex items-center
            `}
          >
            {renderTitle()}
          </h1>
          <p 
            className={`
              ${current.tagline} 
              font-black 
              ${isWhite ? 'text-white/70' : 'text-slate-400 dark:text-slate-500'} 
              uppercase 
              ${i18n.language !== 'ar' ? 'tracking-wider' : 'tracking-normal'} 
              mt-1 transition-colors duration-300 flex items-center gap-1
            `}
          >
            <span className="w-1 h-1 rounded-full bg-emerald-500 inline-block shrink-0 animate-pulse" />
            {t('logo_tagline')}
          </p>
        </div>
      )}
    </div>
  );
};

export default TabibiLogo;
