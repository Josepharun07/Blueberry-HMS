import { useEffect, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

function useTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · Blueberry Hills`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

interface FrameProps {
  code: string;
  kicker: string;
  title: string;
  children: ReactNode;
}

function Frame({ code, kicker, title, children }: FrameProps) {
  useTitle(title);
  return (
    <div className="error-frame w-full flex-1">
      <section className="error-body" aria-labelledby="error-title">
        <p className="error-code" aria-hidden="true">{code}</p>
        <p className="page-kicker">{kicker}</p>
        <h1 id="error-title" className="page-title">{title}</h1>
        {children}
      </section>
    </div>
  );
}

/** Shown inside the desk layout when a signed-in staff member opens an unknown address. */
export function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <Frame code="404" kicker="Page not found" title="That page is not on the desk">
      <p className="page-lead">
        Nothing is filed at <code className="break-all rounded bg-[color:var(--accent-soft)] px-1.5 py-0.5 text-xs text-[color:var(--accent-strong)]">{location.pathname}</code>.
        It may have moved, or the address may have a typo.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/" className="btn btn-primary">Go to the dashboard</Link>
        <button type="button" className="btn" onClick={() => navigate(-1)}>Go back</button>
        <Link to="/reservations" className="btn">Open reservations</Link>
      </div>
    </Frame>
  );
}

/** Full-screen page for an unexpected render error. */
export function CrashPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[color:var(--surface)]">
      <div className="on-deep bg-[color:var(--deep)] text-white">
        <div className="mx-auto flex min-h-[72px] max-w-[1280px] items-center px-[var(--gutter)]">
          <span className="brand-mark">Blueberry Hills</span>
        </div>
      </div>
      <Frame code="500" kicker="Something went wrong" title="The desk could not show this page">
        <p className="page-lead">
          The error was recorded. Reload the page, and if it keeps happening, tell the owner which page you opened.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload the page</button>
          <button type="button" className="btn" onClick={() => { window.location.href = '/'; }}>Go to the dashboard</button>
        </div>
      </Frame>
    </div>
  );
}

/** Shown when the address exists but the signed-in role cannot open it. */
export function NoAccessPage() {
  return (
    <Frame code="403" kicker="No access" title="Your role cannot open this page">
      <p className="page-lead">Ask the owner if you need this part of the desk.</p>
      <div className="mt-8">
        <Link to="/" className="btn btn-primary">Go to the dashboard</Link>
      </div>
    </Frame>
  );
}
