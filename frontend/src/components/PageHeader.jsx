import React from 'react';

export default function PageHeader({ title, subtitle, actions, overline }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-8">
      <div>
        {overline && (
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500 mb-2">{overline}</p>
        )}
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tighter text-slate-900">{title}</h1>
        {subtitle && <p className="mt-2 text-slate-600 max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
