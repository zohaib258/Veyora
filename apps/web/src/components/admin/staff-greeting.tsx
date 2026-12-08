'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';

export function StaffGreeting() {
  const { user } = useAuth();
  const [now, setNow] = useState<Date>();

  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 1000 * 30);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);

  const name = user?.firstName.trim() || user?.lastName.trim();
  const hour = now?.getHours();
  const greeting =
    hour === undefined
      ? 'Welcome'
      : hour < 12
        ? 'Good morning'
        : hour < 18
          ? 'Good afternoon'
          : 'Good evening';

  return (
    <div className="admin-welcome-copy">
      <div>
        <p className="admin-welcome-greeting">{name ? `${greeting}, ${name}` : greeting}</p>
        <h1 id="admin-overview-title">Operations dashboard</h1>
      </div>
      {now && (
        <div className="admin-welcome-clock">
          <time dateTime={now.toISOString()}>
            {new Intl.DateTimeFormat(undefined, {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            }).format(now)}
            <span>
              {new Intl.DateTimeFormat(undefined, {
                hour: 'numeric',
                minute: '2-digit',
                timeZoneName: 'short',
              }).format(now)}
            </span>
          </time>
        </div>
      )}
    </div>
  );
}
