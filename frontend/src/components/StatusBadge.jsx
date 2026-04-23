import React from 'react';
import { STATUS_COLORS, STATUS_LABELS, PRIORITY_COLORS, PRIORITY_LABELS } from '../lib/format';

export const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_COLORS[status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
    {STATUS_LABELS[status] || status}
  </span>
);

export const PriorityBadge = ({ priority }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${PRIORITY_COLORS[priority] || ''}`}>
    {PRIORITY_LABELS[priority] || priority}
  </span>
);
