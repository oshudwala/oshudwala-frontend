import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  Phone,
  Building2,
  RotateCcw,
  MapPin,
  KeyRound,
  Receipt,
  Printer,
  FileText,
  Navigation,
  Pill,
  CreditCard,
  ShieldCheck,
  XCircle,
  AlertTriangle,
  X,
} from 'lucide-react';
import { orderService } from '../services/orderService';
import { useWorkspaceStore } from '../services/workspace/useWorkspaceStore';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { printOrderInvoicePdf } from '../utils/orderInvoicePdf';
import { formatOrderDateTimeIST, formatOrderTimeIST } from '../utils/dateFormat';
import Button from '../components/common/Button';
import StatusBadge from '../components/workspace/StatusBadge';
import Drawer from '../components/workspace/Drawer';

const PAST_STATUSES = ['DELIVERED', 'CANCELLED', 'REJECTED'];
const PATIENT_CANCEL_BLOCKED_STATUSES = [
  'PICKED_UP',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERY_FAILED',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
  'RETURNED',
];

const formatCurrency = (val) => `₹${Number(val || 0).toFixed(2)}`;

const getOrderTotal = (order) =>
  Number(order?.total ?? (order?.totalPaise ? order.totalPaise / 100 : 0));

export const OrdersPage = () => {
  const [searchParams] = useSearchParams();
  const highlightedOrderId = searchParams.get('order');
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const { user } = useAuth();
  const { orders: storeOrders, updateOrderStatus } = useWorkspaceStore();

  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'history'
  const [orders, setOrders] = useState(() => orderService.getCachedUserOrders());
  const [isLoading, setIsLoading] = useState(() => orderService.getCachedUserOrders().length === 0);

  // Drawer state (Track Order / Order Details)
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('track'); // 'track' | 'details'

  // Cancel Order Modal state
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const syncOrders = async () => {
      try {
        const data = await orderService.getUserOrders();
        const map = new Map();

        (storeOrders || []).forEach((so) => {
          const key = so.orderNumber || so.backendId || so.id;
          map.set(key, so);
        });

        (data || []).forEach((bo) => {
          const key = bo.orderNumber || bo.backendId || bo.id;
          const existing =
            map.get(key) ||
            (bo.backendId && map.get(bo.backendId)) ||
            (bo.id && map.get(bo.id)) ||
            (bo.orderNumber && map.get(bo.orderNumber));
          const finalStatus =
            existing?.status === 'DELIVERED' || bo.status === 'DELIVERED' ? 'DELIVERED' : bo.status;
          map.set(key, { ...existing, ...bo, status: finalStatus });
        });

        if (isMounted) {
          const mergedList = Array.from(map.values());
          setOrders(mergedList.length > 0 ? mergedList : (storeOrders || []));
        }
      } catch {
        if (isMounted) setOrders(storeOrders || []);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    syncOrders();

    const handleSyncEvent = () => syncOrders();

    window.addEventListener('oshud_order_created', handleSyncEvent);
    window.addEventListener('oshud_order_status_updated', handleSyncEvent);
    window.addEventListener('oshud_new_notification', handleSyncEvent);
    window.addEventListener('storage', handleSyncEvent);

    return () => {
      isMounted = false;
      window.removeEventListener('oshud_order_created', handleSyncEvent);
      window.removeEventListener('oshud_order_status_updated', handleSyncEvent);
      window.removeEventListener('oshud_new_notification', handleSyncEvent);
      window.removeEventListener('storage', handleSyncEvent);
    };
  }, [storeOrders]);

  const activeOrders = useMemo(
    () => orders.filter((o) => !PAST_STATUSES.includes(o.status)),
    [orders]
  );
  const pastOrders = useMemo(
    () => orders.filter((o) => PAST_STATUSES.includes(o.status)),
    [orders]
  );

  const displayedOrders = activeTab === 'active' ? activeOrders : pastOrders;

  const selectedOrder = useMemo(
    () => orders.find((o) => (o.orderNumber || o.backendId || o.id) === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const openOrderDrawer = (order, initialTab = 'track') => {
    setSelectedOrderId(order.orderNumber || order.backendId || order.id);
    setDrawerTab(initialTab);
  };

  const closeOrderDrawer = () => {
    setSelectedOrderId(null);
  };

  const handleReorder = (order) => {
    (order.items || []).forEach((item) => {
      addToCart(item, item.quantity || item.qty || 1);
    });
    addToast('Items added to cart for re-ordering!', 'success');
    navigate('/cart');
  };

  const handlePrintPdf = (order) => {
    const opened = printOrderInvoicePdf(order, user);
    if (!opened) {
      addToast('Please allow pop-ups in your browser to download/print the PDF invoice.', 'warning');
    }
  };

  const handleOpenCancelModal = (order) => {
    setCancelTargetOrder(order);
    setCancelReasonInput('');
  };

  const handleConfirmCancelOrder = async (e) => {
    e?.preventDefault?.();
    if (!cancelTargetOrder || isCancellingOrder) return;

    const targetOrder = cancelTargetOrder;
    const targetId = targetOrder.backendId || targetOrder.id;
    const reason = cancelReasonInput.trim() || 'Cancelled by customer';
    setIsCancellingOrder(true);

    try {
      await orderService.cancelOrder(targetId, reason);

      // Close modal & drawer immediately once cancellation succeeds on backend
      setCancelTargetOrder(null);
      setCancelReasonInput('');
      if (
        selectedOrder &&
        (selectedOrder.id === targetOrder.id || selectedOrder.backendId === targetOrder.backendId)
      ) {
        setSelectedOrderId(null);
      }

      try {
        updateOrderStatus(targetOrder.id, 'CANCELLED', {
          cancelReason: reason,
          cancelledAt: new Date().toISOString(),
        });
      } catch (storeErr) {
        console.warn('Local workspaceStore cancel sync notice:', storeErr);
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === targetOrder.id || o.backendId === targetOrder.backendId
            ? {
                ...o,
                status: 'CANCELLED',
                cancelReason: reason,
                cancelledAt: new Date().toISOString(),
              }
            : o
        )
      );

      window.dispatchEvent(
        new CustomEvent('oshud_order_status_updated', {
          detail: { orderId: targetOrder.id, status: 'CANCELLED', reason },
        })
      );

      const usedCoins = Number(targetOrder.coinsUsed || 0) > 0 || Number(targetOrder.coinDiscount || 0) > 0;
      addToast(
        usedCoins
          ? `Order #${targetOrder.id} cancelled. Your redeemed Oshud Coins have been refunded.`
          : `Order #${targetOrder.id} has been cancelled.`,
        'info'
      );
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Could not cancel this order.';
      const isTimeout = err?.isNetworkError || String(msg).toLowerCase().includes('timeout');

      if (isTimeout) {
        try {
          const latestList = await orderService.getUserOrders();
          const matched = latestList.find(
            (o) =>
              o.id === targetOrder.id ||
              o.backendId === targetOrder.backendId ||
              o.orderNumber === targetOrder.orderNumber
          );
          if (matched && ['CANCELLED', 'REJECTED'].includes(matched.status)) {
            setOrders(latestList);
            try {
              updateOrderStatus(targetOrder.id, 'CANCELLED', {
                cancelReason: reason,
                cancelledAt: new Date().toISOString(),
              });
            } catch {}
            setCancelTargetOrder(null);
            setCancelReasonInput('');
            setSelectedOrderId(null);
            addToast(`Order #${targetOrder.id} has been cancelled.`, 'info');
            return;
          }
        } catch {}
      }

      if (String(msg).toUpperCase().includes('CANCELLED')) {
        setCancelTargetOrder(null);
        setCancelReasonInput('');
        setSelectedOrderId(null);
      }
      addToast(msg, 'error');
    } finally {
      setIsCancellingOrder(false);
    }
  };

  const getItemsSummaryText = (items = []) => {
    if (!items.length) return 'Pharmacy verified medicines';
    const firstName = items[0].name || items[0].nameSnapshot || 'Medicine';
    if (items.length === 1) return firstName;
    return `${firstName} + ${items.length - 1} more item${items.length - 1 > 1 ? 's' : ''}`;
  };

  const getLatestTimelineLabel = (order) => {
    const completedSteps = (order.timeline || []).filter((s) => s.completed);
    if (completedSteps.length > 0) {
      const latest = completedSteps[completedSteps.length - 1];
      return latest.status || latest.title;
    }
    return order.status?.replace(/_/g, ' ') || 'Order Placed';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 animate-fade-in">
      {/* Page Header Bar with Bordered Segregation */}
      <div className="bg-surface-pure rounded-2xl sm:rounded-3xl border border-forest-200/80 shadow-subtle p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-heading font-extrabold text-forest-900">
            My Orders &amp; Deliveries
          </h1>
          <p className="text-xs sm:text-sm text-brandText-secondary mt-1">
            View order summaries, track live rider dispatches, and download tax invoices
          </p>
        </div>

        {/* Bordered Tab Switcher */}
        <div className="inline-flex rounded-2xl p-1 bg-surface-warm border border-brandBorder-subtle shadow-2xs self-start sm:self-auto text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'active'
                ? 'bg-forest-700 text-white shadow-sm'
                : 'text-brandText-secondary hover:text-forest-800'
            }`}
          >
            Active Orders ({activeOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-xl transition-all ${
              activeTab === 'history'
                ? 'bg-forest-700 text-white shadow-sm'
                : 'text-brandText-secondary hover:text-forest-800'
            }`}
          >
            Past Orders ({pastOrders.length})
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="bg-surface-pure rounded-3xl border border-brandBorder-subtle p-6 animate-pulse space-y-4"
            >
              <div className="h-5 w-48 bg-forest-100 rounded-lg" />
              <div className="h-16 bg-surface-warm rounded-2xl border border-brandBorder-subtle" />
              <div className="h-9 w-64 bg-forest-50 rounded-xl ml-auto" />
            </div>
          ))}
        </div>
      ) : displayedOrders.length === 0 ? (
        /* Empty State */
        <div className="bg-surface-pure rounded-3xl p-8 sm:p-12 text-center border border-forest-200/80 shadow-subtle max-w-md mx-auto space-y-3">
          <div className="w-16 h-16 rounded-full bg-forest-50 border border-forest-100 text-forest-600 mx-auto flex items-center justify-center">
            <Package className="w-8 h-8" />
          </div>
          <h3 className="font-heading font-bold text-lg text-forest-800">
            {activeTab === 'active' ? 'No active orders' : 'No past orders found'}
          </h3>
          <p className="text-xs text-brandText-secondary">
            {activeTab === 'active'
              ? 'All your medicine deliveries have arrived safely.'
              : 'You have not completed any medicine orders yet.'}
          </p>
          <div className="pt-2">
            <Button variant="primary" size="sm" onClick={() => navigate('/shop')}>
              Browse Medicines
            </Button>
          </div>
        </div>
      ) : (
        /* Clean Segregated Order Cards */
        <div className="space-y-4">
          {displayedOrders.map((order) => {
            const isHighlighted = highlightedOrderId === order.id;
            const isPast = PAST_STATUSES.includes(order.status);
            const riderInfo = order.rider || order.assignedRider;
            const pharmacyName =
              order.pharmacy?.name ||
              order.pharmacyName ||
              (order.pharmacyId ? 'Assigned Pharmacy Partner' : 'Licensed Partner Pharmacy');
            const items = order.items || [];
            const hasRxItem = items.some((it) => it.requiresPrescription) || Boolean(order.prescriptionId);
            const orderTotal = getOrderTotal(order);

            return (
              <div
                key={order.id}
                className={`bg-surface-pure rounded-2xl sm:rounded-3xl border transition-all overflow-hidden ${
                  isHighlighted
                    ? 'border-forest-600 ring-2 ring-forest-500/25 shadow-card'
                    : 'border-forest-200/80 shadow-subtle hover:border-forest-300 hover:shadow-card'
                }`}
              >
                {/* Section 1: Order Header */}
                <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-surface-warm/90 border-b border-brandBorder-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-extrabold text-sm sm:text-base text-forest-900">
                        #{order.id}
                      </span>
                      <StatusBadge status={order.status} />
                      {hasRxItem && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                          <ShieldCheck className="w-3 h-3" />
                          Rx Order
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-brandText-secondary flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-forest-600" />
                      <span>
                        Placed on{' '}
                        {formatOrderDateTimeIST(order.placedAt || order.createdAt, '—')}
                      </span>
                      <span className="text-brandBorder-subtle">&bull;</span>
                      <span className="font-semibold text-forest-800">
                        {order.paymentMethod || 'COD'}
                      </span>
                    </p>
                  </div>

                  {/* Right: Delivery OTP (Active only) + Total Amount */}
                  <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-3 pt-2 sm:pt-0 border-t sm:border-0 border-brandBorder-subtle">
                    {order.deliveryOtp && !isPast && (
                      <div className="bg-forest-900 text-white px-3 py-1.5 rounded-xl border border-forest-700 flex items-center gap-2 shadow-2xs">
                        <KeyRound className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                        <div className="leading-none">
                          <p className="text-[9px] uppercase tracking-wider font-bold text-emerald-300">
                            OTP
                          </p>
                          <p className="font-mono font-extrabold text-sm tracking-widest text-white mt-0.5">
                            {order.deliveryOtp}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="px-3.5 py-1.5 rounded-xl bg-surface-pure border border-brandBorder-subtle text-right">
                      <p className="text-[10px] uppercase tracking-wider text-brandText-muted font-bold">
                        Total Bill
                      </p>
                      <p className="font-heading font-extrabold text-forest-900 text-sm sm:text-base leading-tight">
                        {formatCurrency(orderTotal)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Section 2: Segregated Summary Grid (Essentials Only) */}
                <div className="p-4 sm:px-6 sm:py-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 rounded-2xl border border-brandBorder-subtle divide-y md:divide-y-0 md:divide-x divide-brandBorder-subtle bg-surface-warm/40">
                    {/* Cell 1: Medicines Preview */}
                    <div className="p-3.5 flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-forest-100/80 border border-forest-200/70 text-forest-700 flex items-center justify-center flex-shrink-0">
                        <Pill className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-brandText-muted">
                          Items ({items.length || 1})
                        </p>
                        <p className="text-xs font-bold text-forest-900 truncate mt-0.5">
                          {getItemsSummaryText(items)}
                        </p>
                      </div>
                    </div>

                    {/* Cell 2: Pharmacy & Current Stage / Rider */}
                    <div className="p-3.5 flex items-start justify-between gap-2 min-w-0">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center flex-shrink-0">
                          {riderInfo ? <Truck className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-brandText-muted">
                            {riderInfo ? 'Rider & Pharmacy' : 'Fulfillment'}
                          </p>
                          <p className="text-xs font-bold text-forest-900 truncate mt-0.5">
                            {pharmacyName}
                          </p>
                          <p className="text-[11px] text-forest-700 font-medium truncate">
                            {riderInfo ? `Rider: ${riderInfo.name}` : getLatestTimelineLabel(order)}
                          </p>
                        </div>
                      </div>
                      {riderInfo?.phone && !isPast && (
                        <a
                          href={`tel:${riderInfo.phone}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex-shrink-0"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Call</span>
                        </a>
                      )}
                    </div>

                    {/* Cell 3: Delivery Address */}
                    <div className="p-3.5 flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center flex-shrink-0">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-brandText-muted">
                          Delivery Address
                        </p>
                        <p className="text-xs font-semibold text-forest-900 line-clamp-2 mt-0.5">
                          {order.address || 'Saved delivery address'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 3: Action Footer */}
                <div className="px-4 sm:px-6 py-3 bg-surface-warm/60 border-t border-brandBorder-subtle flex flex-wrap items-center justify-between gap-2.5">
                  <span className="text-[11px] font-semibold text-brandText-secondary">
                    Stage:{' '}
                    <strong className="text-forest-800">{getLatestTimelineLabel(order)}</strong>
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant={isPast ? 'outline' : 'primary'}
                      size="sm"
                      leftIcon={Navigation}
                      onClick={() => openOrderDrawer(order, 'track')}
                      className="text-xs font-bold"
                    >
                      Track Order
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={FileText}
                      onClick={() => openOrderDrawer(order, 'details')}
                      className="text-xs font-bold border-forest-200 text-forest-800 hover:bg-forest-50"
                    >
                      Order Details
                    </Button>

                    {order.status === 'DELIVERED' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={Printer}
                        onClick={() => handlePrintPdf(order)}
                        className="text-xs font-bold border-brandBorder-subtle text-brandText-secondary hover:text-forest-800 hover:bg-forest-50"
                      >
                        Invoice PDF
                      </Button>
                    ) : !PATIENT_CANCEL_BLOCKED_STATUSES.includes(order.status) ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={XCircle}
                        onClick={() => handleOpenCancelModal(order)}
                        className="text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-50 hover:border-rose-300"
                      >
                        Cancel Order
                      </Button>
                    ) : !isPast ? (
                      <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                        Out for delivery (rider only)
                      </span>
                    ) : null}

                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={RotateCcw}
                      onClick={() => handleReorder(order)}
                      className="text-xs font-bold"
                    >
                      Reorder
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Track Order & Order Details Drawer */}
      <Drawer
        isOpen={Boolean(selectedOrder)}
        onClose={closeOrderDrawer}
        title={selectedOrder ? `Order #${selectedOrder.id}` : 'Order Details'}
        subtitle={
          selectedOrder
            ? `Placed on ${formatOrderDateTimeIST(
                selectedOrder.placedAt || selectedOrder.createdAt,
                '—'
              )}`
            : ''
        }
        width="max-w-xl"
        footer={
          selectedOrder ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {selectedOrder.status === 'DELIVERED' ? (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={Printer}
                  onClick={() => handlePrintPdf(selectedOrder)}
                  className="text-xs font-bold border-forest-200 text-forest-800"
                >
                  Print / Save PDF
                </Button>
              ) : !PATIENT_CANCEL_BLOCKED_STATUSES.includes(selectedOrder.status) ? (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={XCircle}
                  onClick={() => handleOpenCancelModal(selectedOrder)}
                  className="text-xs font-bold border-rose-200 text-rose-700 hover:bg-rose-50 hover:border-rose-300"
                >
                  Cancel Order
                </Button>
              ) : !PAST_STATUSES.includes(selectedOrder.status) ? (
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                  Out for delivery — only rider can cancel
                </span>
              ) : (
                <span className="text-xs font-bold text-rose-600">
                  Order {selectedOrder.status === 'REJECTED' ? 'Rejected' : 'Cancelled'}
                </span>
              )}
              <Button
                variant="primary"
                size="sm"
                leftIcon={RotateCcw}
                onClick={() => handleReorder(selectedOrder)}
                className="text-xs font-bold"
              >
                Reorder Items
              </Button>
            </div>
          ) : null
        }
      >
        {selectedOrder && (() => {
          const isPast = PAST_STATUSES.includes(selectedOrder.status);
          const riderInfo = selectedOrder.rider || selectedOrder.assignedRider;
          const pharmacyName =
            selectedOrder.pharmacy?.name ||
            selectedOrder.pharmacyName ||
            (selectedOrder.pharmacyId ? 'Assigned Pharmacy Partner' : 'Licensed Partner Pharmacy');
          const pharmacyAddress =
            selectedOrder.pharmacy?.address || selectedOrder.pharmacyAddress || '';
          const pharmacyPhone =
            selectedOrder.pharmacy?.phone || selectedOrder.pharmacyPhone || '';
          const items = selectedOrder.items || [];
          const orderTotal = getOrderTotal(selectedOrder);
          const subtotal = Number(selectedOrder.subtotal || 0);
          const deliveryFee = Number(selectedOrder.deliveryFee || 0);
          const packagingFee = Number(
            selectedOrder.packagingFee ?? selectedOrder.packageFee ?? 0
          );
          const platformFee = Number(selectedOrder.platformFee || 0);
          const discount = Number(selectedOrder.discount || 0);
          const coinDiscount = Number(selectedOrder.coinDiscount || 0);

          return (
            <div className="space-y-5">
              {/* Top Status & Drawer Tab Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-brandBorder-subtle">
                <StatusBadge status={selectedOrder.status} />
                <div className="inline-flex rounded-xl p-1 bg-surface-warm border border-brandBorder-subtle text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('track')}
                    className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                      drawerTab === 'track'
                        ? 'bg-forest-700 text-white shadow-xs'
                        : 'text-brandText-secondary hover:text-forest-800'
                    }`}
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Track Order</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('details')}
                    className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                      drawerTab === 'details'
                        ? 'bg-forest-700 text-white shadow-xs'
                        : 'text-brandText-secondary hover:text-forest-800'
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Order Details</span>
                  </button>
                </div>
              </div>

              {drawerTab === 'track' ? (
                /* TRACK ORDER VIEW */
                <div className="space-y-4">
                  {/* Active Delivery OTP Banner */}
                  {selectedOrder.deliveryOtp && !isPast && (
                    <div className="bg-forest-900 text-white p-4 rounded-2xl border border-forest-700 flex items-center justify-between gap-3 shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center flex-shrink-0">
                          <KeyRound className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-extrabold text-emerald-300">
                            Handover Delivery OTP
                          </p>
                          <p className="text-xs text-forest-100 mt-0.5">
                            Share this 4-digit PIN only when receiving your sealed parcel
                          </p>
                        </div>
                      </div>
                      <span className="font-mono font-extrabold text-xl tracking-widest text-emerald-300 bg-forest-800 px-3 py-1.5 rounded-xl border border-forest-700">
                        {selectedOrder.deliveryOtp}
                      </span>
                    </div>
                  )}

                  {/* Delivery Progress Tracker Card */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-brandBorder-subtle bg-surface-warm/50 space-y-4">
                    <h4 className="text-xs font-extrabold text-forest-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-forest-700" />
                      <span>Delivery Progress Tracker</span>
                    </h4>

                    <div className="space-y-3">
                      {(selectedOrder.timeline || []).map((step, idx, arr) => {
                        const isDone = step.completed;
                        const isLast = idx === arr.length - 1;
                        const formattedStepTime = step.timestamp
                          ? (() => {
                              const ist = formatOrderTimeIST(step.timestamp);
                              if (!ist) return step.time;
                              const riderSuffix =
                                typeof step.time === 'string' && step.time.includes('(')
                                  ? ` ${step.time.slice(step.time.indexOf('('))}`
                                  : '';
                              return `${ist}${riderSuffix}`;
                            })()
                          : step.time;
                        return (
                          <div key={idx} className="relative flex items-start gap-3">
                            {!isLast && (
                              <span
                                className={`absolute left-3.5 top-7 bottom-[-12px] w-0.5 ${
                                  isDone ? 'bg-forest-500' : 'bg-slate-200'
                                }`}
                              />
                            )}
                            <div
                              className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 border ${
                                isDone
                                  ? 'bg-forest-600 border-forest-600 text-white'
                                  : 'bg-surface-pure border-slate-300 text-slate-500'
                              }`}
                            >
                              {isDone ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                            </div>
                            <div className="flex-1 pb-1 flex items-center justify-between gap-2 border-b border-brandBorder-subtle/60 last:border-b-0">
                              <p
                                className={`text-xs sm:text-sm font-bold ${
                                  isDone ? 'text-forest-900' : 'text-brandText-muted'
                                }`}
                              >
                                {step.status || step.title}
                              </p>
                              <span className="text-[11px] font-medium text-brandText-secondary flex-shrink-0">
                                {formattedStepTime}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Assigned Rider & Fulfilling Pharmacy Cards */}
                  <div className="grid grid-cols-1 gap-3.5">
                    {riderInfo ? (
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-forest-800">
                            <Truck className="w-4 h-4 text-emerald-700" />
                            <h5 className="font-heading font-bold text-xs uppercase tracking-wider">
                              Assigned Delivery Rider
                            </h5>
                          </div>
                          {riderInfo.phone && !isPast && (
                            <a
                              href={`tel:${riderInfo.phone}`}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-forest-700 hover:bg-forest-800 text-white text-xs font-bold shadow-xs"
                            >
                              <Phone className="w-3 h-3" /> Call Rider
                            </a>
                          )}
                        </div>
                        <p className="text-sm font-bold text-forest-900">{riderInfo.name}</p>
                        {riderInfo.vehicle && (
                          <p className="text-xs text-brandText-secondary">{riderInfo.vehicle}</p>
                        )}
                      </div>
                    ) : null}

                    <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle space-y-1.5">
                      <div className="flex items-center gap-2 text-forest-800">
                        <Building2 className="w-4 h-4 text-forest-700" />
                        <h5 className="font-heading font-bold text-xs uppercase tracking-wider">
                          Fulfilling Pharmacy
                        </h5>
                      </div>
                      <p className="text-sm font-bold text-forest-900">{pharmacyName}</p>
                      {pharmacyAddress && (
                        <p className="text-xs text-brandText-secondary">{pharmacyAddress}</p>
                      )}
                      {pharmacyPhone && (
                        <p className="text-xs text-forest-700 font-semibold">{pharmacyPhone}</p>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle space-y-1.5">
                      <div className="flex items-center gap-2 text-forest-800">
                        <MapPin className="w-4 h-4 text-forest-700" />
                        <h5 className="font-heading font-bold text-xs uppercase tracking-wider">
                          Delivery Destination
                        </h5>
                      </div>
                      <p className="text-xs font-semibold text-forest-900">
                        {selectedOrder.customerName}
                        {selectedOrder.customerPhone ? ` • ${selectedOrder.customerPhone}` : ''}
                      </p>
                      <p className="text-xs text-brandText-secondary">
                        {selectedOrder.address || 'Saved delivery address'}
                      </p>
                      {selectedOrder.landmark && (
                        <p className="text-[11px] text-brandText-muted">
                          Landmark: <strong>{selectedOrder.landmark}</strong>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* ORDER DETAILS VIEW */
                <div className="space-y-4">
                  {/* Items List Card */}
                  <div className="rounded-2xl border border-brandBorder-subtle overflow-hidden bg-surface-pure">
                    <div className="px-4 py-3 bg-surface-warm border-b border-brandBorder-subtle flex items-center justify-between">
                      <h4 className="text-xs font-extrabold text-forest-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Pill className="w-4 h-4 text-forest-700" />
                        <span>Ordered Medicines &amp; Items ({items.length})</span>
                      </h4>
                    </div>

                    <div className="divide-y divide-brandBorder-subtle">
                      {items.length > 0 ? (
                        items.map((item, idx) => {
                          const itemName =
                            item.name || item.nameSnapshot || 'Prescription Medicine';
                          const itemQty = Number(item.qty || item.quantity || 1);
                          const itemPrice = Number(
                            item.price ?? (item.unitPricePaise ? item.unitPricePaise / 100 : 0)
                          );
                          const itemLineTotal = Number(item.lineTotal || itemPrice * itemQty);

                          return (
                            <div
                              key={idx}
                              className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-forest-900 text-xs sm:text-sm">
                                    {itemName}
                                  </span>
                                  {item.requiresPrescription ? (
                                    <span className="text-[9px] bg-purple-100 text-purple-800 font-bold px-1.5 py-0.5 rounded border border-purple-200">
                                      Rx
                                    </span>
                                  ) : (
                                    <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded border border-emerald-200">
                                      OTC
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-brandText-secondary">
                                  Qty: <strong className="text-forest-900">{itemQty}</strong> &bull;
                                  Unit: {formatCurrency(itemPrice)}
                                </p>
                              </div>
                              <span className="font-mono font-extrabold text-forest-900 text-xs sm:text-sm flex-shrink-0">
                                {formatCurrency(itemLineTotal)}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center text-xs text-brandText-muted">
                          Medicines prepared and verified by fulfillment pharmacist.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bill Summary & Fee Breakdown */}
                  <div className="p-4 rounded-2xl border border-forest-200/80 bg-surface-warm/50 space-y-2.5 text-xs">
                    <h4 className="font-extrabold text-forest-900 uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-brandBorder-subtle">
                      <CreditCard className="w-4 h-4 text-forest-700" />
                      <span>Bill Summary ({selectedOrder.paymentMethod || 'COD'})</span>
                    </h4>

                    <div className="flex justify-between text-brandText-secondary">
                      <span>Items Subtotal</span>
                      <span className="font-semibold text-forest-900">{formatCurrency(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-brandText-secondary">
                      <span>Delivery Fee</span>
                      <span className="font-semibold text-forest-900">
                        {deliveryFee > 0 ? formatCurrency(deliveryFee) : 'Free'}
                      </span>
                    </div>
                    {packagingFee > 0 && (
                      <div className="flex justify-between text-brandText-secondary">
                        <span>Packaging Fee</span>
                        <span className="font-semibold text-forest-900">
                          {formatCurrency(packagingFee)}
                        </span>
                      </div>
                    )}
                    {platformFee > 0 && (
                      <div className="flex justify-between text-brandText-secondary">
                        <span>Platform Fee</span>
                        <span className="font-semibold text-forest-900">
                          {formatCurrency(platformFee)}
                        </span>
                      </div>
                    )}
                    {discount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Coupon Discount</span>
                        <span>-{formatCurrency(discount)}</span>
                      </div>
                    )}
                    {coinDiscount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Oshud Coins Used</span>
                        <span>-{formatCurrency(coinDiscount)}</span>
                      </div>
                    )}

                    <div className="pt-2.5 border-t border-brandBorder-subtle flex justify-between items-center text-sm font-extrabold text-forest-900">
                      <span>Grand Total</span>
                      <span className="font-mono text-base">{formatCurrency(orderTotal)}</span>
                    </div>
                  </div>

                  {/* Fulfillment & Delivery Details */}
                  <div className="p-4 rounded-2xl border border-brandBorder-subtle bg-surface-warm/40 space-y-2 text-xs">
                    <h4 className="font-extrabold text-forest-900 uppercase tracking-wider flex items-center gap-1.5 pb-1.5 border-b border-brandBorder-subtle">
                      <Building2 className="w-4 h-4 text-forest-700" />
                      <span>Fulfillment &amp; Delivery</span>
                    </h4>
                    <p className="text-brandText-secondary">
                      <strong className="text-forest-900">Pharmacy:</strong> {pharmacyName}
                      {pharmacyAddress ? ` (${pharmacyAddress})` : ''}
                    </p>
                    <p className="text-brandText-secondary">
                      <strong className="text-forest-900">Customer:</strong>{' '}
                      {selectedOrder.customerName}
                      {selectedOrder.customerPhone ? ` (${selectedOrder.customerPhone})` : ''}
                    </p>
                    <p className="text-brandText-secondary">
                      <strong className="text-forest-900">Address:</strong>{' '}
                      {selectedOrder.address || 'Saved delivery address'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Drawer>

      {/* Cancel Order Confirmation Modal */}
      {cancelTargetOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={() => !isCancellingOrder && setCancelTargetOrder(null)}
          />
          <div className="relative bg-surface-pure rounded-3xl max-w-md w-full p-6 shadow-floating border border-rose-200 z-10 space-y-4 animate-scale-up">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-brandBorder-subtle">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-extrabold text-base text-forest-900">
                    Cancel Order #{cancelTargetOrder.id}?
                  </h3>
                  <p className="text-[11px] text-brandText-secondary">
                    This action cannot be undone once cancelled.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isCancellingOrder}
                onClick={() => setCancelTargetOrder(null)}
                className="p-1 rounded-full text-brandText-muted hover:text-forest-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelOrder} className="space-y-4">
              {(Number(cancelTargetOrder.coinsUsed || 0) > 0 || Number(cancelTargetOrder.coinDiscount || 0) > 0) && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  Your redeemed <strong>Oshud Coins</strong> on this order will be refunded back to your wallet automatically.
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold text-forest-900 block">
                  Reason for cancellation (optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Ordered by mistake',
                    'Changed my mind',
                    'Delivery taking too long',
                    'Need to change address',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCancelReasonInput(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        cancelReasonInput === preset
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
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  placeholder="Enter reason (optional)..."
                  className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isCancellingOrder}
                  onClick={() => setCancelTargetOrder(null)}
                  className="text-xs"
                >
                  Keep Order
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  size="sm"
                  isLoading={isCancellingOrder}
                  leftIcon={XCircle}
                  className="text-xs font-bold px-4"
                >
                  Confirm Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrdersPage;
