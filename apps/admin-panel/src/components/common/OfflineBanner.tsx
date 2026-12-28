import { useEffect, useState } from 'react';

export function OfflineBanner() {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  useEffect(() => {
    const update = () => setOffline(navigator.onLine === false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="px-4 py-2.5 text-center text-sm text-white bg-[color:var(--accent)]">
      You appear to be offline. The desk needs an internet connection to load rooms, reservations, and payments.
    </div>
  );
}
