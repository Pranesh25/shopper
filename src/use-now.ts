import { useEffect, useState } from 'react';

/** The current time, refreshed every minute so "today" stays right if the app is left open. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
