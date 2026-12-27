import type { ReactNode } from 'react';

export function PageHeader({
  kicker,
  title,
  description,
  action,
}: Readonly<{
  kicker: string;
  title: string;
  description?: string;
  action?: ReactNode;
}>) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="page-kicker">{kicker}</div>
        <h1 className="page-title">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-[color:var(--ink-soft)]">{description}</p>}
      </div>
      {action}
    </div>
  );
}
