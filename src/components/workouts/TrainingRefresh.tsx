'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { workoutDayKey } from '@/lib/workouts/dates';

// Reconcile restored App Router views with persisted state and the saved calendar.
export default function TrainingRefresh({timeZone, localDate}: {timeZone?: string; localDate?: string | null}) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (path !== '/training' && path !== '/') return;
    const refresh = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    refresh();
    const timer = timeZone && localDate ? window.setInterval(() => {
      if (workoutDayKey(new Date().toISOString(), timeZone) !== localDate) refresh();
    }, 60_000) : undefined;
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [path, router, timeZone, localDate]);
  return null;
}
