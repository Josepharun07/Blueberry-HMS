import type { ReactNode } from 'react';

/** Split sign-in frame shared by the staff login and the sign-in callback. */
export function AuthShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <main className="auth-page">
      <div className="auth-visual on-deep">
        <div className="brand-mark">Blueberry Hills</div>
        <div>
          <p className="page-kicker">Munnar, Kerala</p>
          <p className="auth-tagline">Every stay, cared for from the hills.</p>
        </div>
      </div>
      <section className="auth-panel">
        <div className="auth-inner">{children}</div>
      </section>
    </main>
  );
}
