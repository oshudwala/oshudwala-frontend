import React, { useState, useEffect } from 'react';
import { AlertTriangle, X, XCircle } from 'lucide-react';
import Button from '../common/Button';

const DEFAULT_REASONS = [
  'Customer unavailable / unreachable',
  'Customer requested cancellation',
  'Incorrect or incomplete address',
  'Unable to complete delivery',
];

export const CancelOrderModal = ({
  order,
  isOpen,
  isSubmitting = false,
  reasons = DEFAULT_REASONS,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) setReason('');
  }, [isOpen, order?.id]);

  if (!isOpen || !order) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm(order, reason.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
        onClick={() => !isSubmitting && onClose()}
      />
      <div className="relative bg-surface-pure rounded-3xl max-w-md w-full p-6 shadow-floating border border-rose-200 z-10 space-y-4 animate-scale-up">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-brandBorder-subtle">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-heading font-extrabold text-base text-forest-900">
                Cancel Order #{order.orderNumber || order.id}?
              </h3>
              <p className="text-[11px] text-brandText-secondary">
                No delivery fee or COD bill will be added to any wallet.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1 rounded-full text-brandText-muted hover:text-forest-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-forest-900 block">
              Reason for cancellation (optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {reasons.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    reason === preset
                      ? 'bg-rose-50 border-rose-300 text-rose-800'
                      : 'bg-surface-warm border-brandBorder-subtle text-brandText-secondary hover:border-rose-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter cancellation reason..."
              className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-rose-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
              className="text-xs"
            >
              Keep Order
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={isSubmitting}
              leftIcon={XCircle}
              className="text-xs font-bold px-4"
            >
              Confirm Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CancelOrderModal;
