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
    <div className="page-header">
      <div>
        <div className="page-kicker">{kicker}</div>
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-lead">{description}</p>}
      </div>
      {action}
    </div>
  );
}
