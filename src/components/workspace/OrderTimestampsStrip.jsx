import React from 'react';
import { formatOrderDateTimeIST, formatOrderTimeIST } from '../../utils/dateFormat';

export const OrderTimestampsStrip = ({ order }) => {
  if (!order) return null;

  const entries = [
    {
      label: 'Placed',
      value: formatOrderDateTimeIST(order.placedAt || order.createdAt, '—'),
      tone: 'text-forest-900',
    },
    order.acceptedAt && {
      label: 'Accepted',
      value: formatOrderTimeIST(order.acceptedAt),
      tone: 'text-forest-900',
    },
    order.readyAt && {
      label: 'Packed',
      value: formatOrderTimeIST(order.readyAt),
      tone: 'text-forest-900',
    },
    order.deliveredAt && {
      label: 'Delivered',
      value: formatOrderDateTimeIST(order.deliveredAt),
      tone: 'text-emerald-700',
    },
    order.cancelledAt && {
      label: 'Cancelled',
      value: formatOrderDateTimeIST(order.cancelledAt),
      tone: 'text-rose-700',
    },
  ].filter(Boolean);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-surface-warm rounded-2xl border border-brandBorder-subtle text-[11px]">
      {entries.map((entry) => (
        <div key={entry.label}>
          <p className="text-[10px] font-bold text-brandText-muted uppercase">{entry.label}</p>
          <p className={`font-semibold mt-0.5 ${entry.tone}`}>{entry.value}</p>
        </div>
      ))}
    </div>
  );
};

export default OrderTimestampsStrip;
