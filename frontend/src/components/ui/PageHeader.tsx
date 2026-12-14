import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

const tones: Record<string, string> = {
  ai: 'bg-gradient-to-br from-[#2A86AE] to-[#0F4763]',
  shu: 'bg-gradient-to-br from-[#F0704F] to-[#C23A1F]',
  matcha: 'bg-gradient-to-br from-[#7EAC57] to-[#4A7230]',
  yamabuki: 'bg-gradient-to-br from-[#E7B33C] to-[#C08A10]',
};

export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  tone = 'ai',
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  tone?: keyof typeof tones;
  children?: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="group relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-4 sm:px-6 sm:py-5 shadow-[var(--shadow-sm)]"
    >
      <div className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-[var(--ai)]/10 blur-2xl kf-drift" />
      <div className="pointer-events-none absolute right-24 -bottom-16 h-32 w-32 rounded-full bg-[var(--sakura)]/30 blur-2xl kf-drift [animation-delay:-7s]" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className={`kf-icon-tile h-11 w-11 shrink-0 text-white ${tones[tone] ?? tones.ai}`}>
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">{title}</h1>
            {subtitle && (
              <p className="text-xs font-medium text-[var(--sumi-soft)] mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
      <div className="kf-hairline-tricolor pointer-events-none absolute inset-x-0 bottom-0 h-[3px] opacity-80" />
    </motion.div>
  );
}
