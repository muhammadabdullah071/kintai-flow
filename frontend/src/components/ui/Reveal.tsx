import { motion, useReducedMotion } from 'framer-motion';
import { ReactNode } from 'react';

export function Reveal({
  children,
  delay = 0,
  y = 20,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const canObserve = typeof IntersectionObserver !== 'undefined';

  if (reduce || !canObserve) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 0.8, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
