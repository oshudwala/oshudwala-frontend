import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  CheckCircle2,
  MapPin,
  Building2,
  Phone,
  Receipt,
  Coins,
  ShieldCheck,
  RefreshCw,
  Bike,
  Search,
  Calendar,
  ChevronRight,
  Package,
  User,
} from 'lucide-react';
import Drawer from '../../components/workspace/Drawer';
import { useWorkspaceStore } from '../../services/workspace/useWorkspaceStore';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/common/Button';
import deliveryApi from '../../services/api/delivery.api';
import { getPaymentTypeMeta, resolveDeliveryPaymentMethod } from '../../utils/deliveryPayment';
import { formatOrderAddress } from '../../utils/addressFormat';

const toLocalDateKey = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const RiderHistoryPage = () => {
  const { user } = useAuth();
  const { orders } = useWorkspaceStore();

  const [backendDeliveries, setBackendDeliveries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'yesterday' | 'custom'
  const [customDate, setCustomDate] = useState(() => toLocalDateKey(new Date()));
  const [selectedOrder, setSelectedOrder] = useState(null);

  const fetchCompletedDeliveries = async () => {
    setIsLoading(true);
    try {
      const res = await deliveryApi.getMyDeliveries();
      const raw = Array.isArray(res) ? res : res?.deliveries || [];
      const mapped = raw.map((d) => {
        const ord = d.order || {};
        const addr = ord.deliveryAddress || {};
        const fullAddress = formatOrderAddress(ord, '');
        const hasExplicitPaymentMethod = Boolean(addr.paymentMethod || d.paymentMethod);
        return {
          id: ord.orderNumber || ord.id || d.id,
          backendId: ord.id,
          deliveryId: d.id,
          status: ord.status || d.status,
          deliveryStatus: d.status,
          total: (ord.totalPaise || 0) / 100,
          subtotal: (ord.subtotalPaise || 0) / 100,
          paymentMethod: resolveDeliveryPaymentMethod(ord, d),
          hasExplicitPaymentMethod,
          paymentStatus: ord.paymentStatus || 'COLLECTED',
          customerName: addr.fullName || 'Registered Patient',
          customerPhone: addr.phone || '',
          address: fullAddress,
          area: addr.area || addr.city || '',
          landmark: addr.landmark || '',
          pharmacyName: ord.pharmacy?.name || 'Primary Pharmacy Hub',
          pharmacyAddress: [ord.pharmacy?.line1, ord.pharmacy?.city].filter(Boolean).join(', ') || 'Dispensary Hub',
          pharmacyPhone: ord.pharmacy?.phone || '',
          items: (ord.items || []).map((it) => ({
            id: it.id,
            name: it.nameSnapshot || it.name || 'Prescription Medicine',
            quantity: it.quantity || 1,
            price: (it.unitPricePaise || it.mrpPaise || 0) / 100,
            lineTotal: (it.lineTotalPaise || 0) / 100,
            requiresPrescription: it.requiresPrescription,
          })),
          deliveredAt: d.deliveredAt || ord.deliveredAt || ord.updatedAt || new Date().toISOString(),
        };
      });
      setBackendDeliveries(mapped);
    } catch (err) {
      console.warn('Failed to load completed deliveries:', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCompletedDeliveries();
  }, [user]);

  // Real-time cross-tab sync when deliveries are completed
  useEffect(() => {
    const handleSync = (e) => {
      fetchCompletedDeliveries();
    };

    window.addEventListener('oshud_order_status_updated', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener('oshud_order_status_updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Merge backend completed deliveries with workspace store completed orders
  const completedDeliveries = useMemo(() => {
    const map = new Map();

    // 1. Add real backend delivered records first
    backendDeliveries
      .filter((d) => d.status === 'DELIVERED' || d.deliveryStatus === 'DELIVERED')
      .forEach((d) => map.set(d.id, d));

    // 2. Overlay workspace delivered orders assigned to this rider
    const cleanUserId = user?.id;
    const cleanUserPhone = (user?.phone || '').replace(/[^0-9]/g, '');
    const cleanUserName = (user?.fullName || user?.name || '').toLowerCase().trim();

    (orders || [])
      .filter((o) => o.status === 'DELIVERED')
      .forEach((o) => {
        const key = o.orderNumber || o.id;
        const riderId = o.assignedRider?.id;
        const riderPhone = (o.assignedRider?.phone || '').replace(/[^0-9]/g, '');
        const riderName = (o.assignedRider?.name || '').toLowerCase().trim();

        const isMatch =
          !o.assignedRider ||
          (riderId && (riderId === cleanUserId || riderId === user?.id)) ||
          (cleanUserPhone && riderPhone && riderPhone.slice(-10) === cleanUserPhone.slice(-10)) ||
          (cleanUserName && riderName && cleanUserName.includes(riderName));

        if (isMatch) {
          const existing = map.get(key);
          if (!existing) {
            map.set(key, {
              id: o.orderNumber || o.id,
              backendId: o.backendId || o.id,
              status: 'DELIVERED',
              total: Number(o.total || 0),
              subtotal: Number(o.subtotal || o.total || 0),
              paymentMethod: String(o.paymentMethod || 'COD').trim().toUpperCase() || 'COD',
              paymentStatus: 'COLLECTED',
              customerName: o.customerName || 'Registered Patient',
              customerPhone: o.customerPhone || '',
              address: formatOrderAddress(o, ''),
              area: o.area || '',
              pharmacyName: o.pharmacyName || 'Partner Pharmacy Hub',
              pharmacyAddress: o.pharmacyAddress || 'Dispensary Counter',
              pharmacyPhone: o.pharmacyPhone || '',
              items: o.items || [],
              deliveredAt: o.deliveredAt || o.updatedAt || new Date().toISOString(),
            });
          } else if (!existing.hasExplicitPaymentMethod && o.paymentMethod) {
            map.set(key, {
              ...existing,
              paymentMethod: String(o.paymentMethod).trim().toUpperCase(),
            });
          }
        }
      });

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.deliveredAt || 0).getTime() - new Date(a.deliveredAt || 0).getTime()
    );
  }, [backendDeliveries, orders, user]);

  const todayDateKey = toLocalDateKey(new Date());
  const yesterdayDateKey = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toLocalDateKey(d);
  })();

  // Filter by Today, Yesterday, or Picked Date
  const dateFilteredDeliveries = useMemo(() => {
    if (dateFilter === 'all') return completedDeliveries;
    const targetKey =
      dateFilter === 'today'
        ? todayDateKey
        : dateFilter === 'yesterday'
        ? yesterdayDateKey
        : customDate;
    if (!targetKey) return completedDeliveries;
    return completedDeliveries.filter((o) => toLocalDateKey(o.deliveredAt) === targetKey);
  }, [completedDeliveries, dateFilter, customDate, todayDateKey, yesterdayDateKey]);

  // Filtered by search query
  const filteredDeliveries = useMemo(() => {
    if (!searchQuery.trim()) return dateFilteredDeliveries;
    const q = searchQuery.toLowerCase().trim();
    return dateFilteredDeliveries.filter(
      (o) =>
        o.id?.toLowerCase().includes(q) ||
        o.orderNumber?.toLowerCase().includes(q) ||
        o.customerName?.toLowerCase().includes(q) ||
        o.customerPhone?.toLowerCase().includes(q) ||
        o.pharmacyName?.toLowerCase().includes(q) ||
        o.address?.toLowerCase().includes(q)
    );
  }, [dateFilteredDeliveries, searchQuery]);

  const totalCollectedAmount = useMemo(() => {
    return dateFilteredDeliveries.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  }, [dateFilteredDeliveries]);

  const totalEarnings = useMemo(() => {
    return dateFilteredDeliveries.length * 30;
  }, [dateFilteredDeliveries]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-forest-900 flex items-center gap-2">
            <History className="w-6 h-6 text-forest-700" />
            <span>Completed Deliveries</span>
          </h1>
          <p className="text-xs text-brandText-secondary mt-0.5">
            History of all successfully handed-over medicine packages, verified OTPs, and reconciled cash.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchCompletedDeliveries}
          isLoading={isLoading}
          className="text-xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Sync Deliveries</span>
        </Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-pure rounded-2xl p-4 border border-brandBorder-subtle shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-6 h-6 text-emerald-700" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-brandText-secondary uppercase tracking-wider">
              Total Completed
            </p>
            <p className="text-xl font-heading font-extrabold text-forest-900">
              {dateFilteredDeliveries.length} Packages
            </p>
          </div>
        </div>

        <div className="bg-surface-pure rounded-2xl p-4 border border-brandBorder-subtle shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
            <Coins className="w-6 h-6 text-amber-700" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-brandText-secondary uppercase tracking-wider">
              Cash Reconciled
            </p>
            <p className="text-xl font-heading font-extrabold text-forest-900">
              ₹{totalCollectedAmount.toFixed(2)}
            </p>
          </div>
        </div>

        <div className="bg-surface-pure rounded-2xl p-4 border border-brandBorder-subtle shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-800 flex items-center justify-center flex-shrink-0">
            <Bike className="w-6 h-6 text-blue-700" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-brandText-secondary uppercase tracking-wider">
              Rider Remuneration
            </p>
            <p className="text-xl font-heading font-extrabold text-forest-900">
              ₹{totalEarnings.toFixed(2)}
            </p>
          </div>
        </div>
      </div>

      {/* Date Filter Bar & Search Bar */}
      <div className="bg-surface-pure rounded-2xl border border-brandBorder-subtle p-3 sm:p-3.5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'custom', label: 'Datewise' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateFilter(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  dateFilter === opt.id
                    ? 'bg-forest-800 text-white shadow-xs'
                    : 'bg-surface-warm text-brandText-secondary hover:bg-forest-50 hover:text-forest-900 border border-brandBorder-subtle'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {dateFilter === 'custom' && (
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-forest-700" />
              <input
                type="date"
                value={customDate}
                max={todayDateKey}
                onChange={(e) => setCustomDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold bg-surface-warm border border-brandBorder-subtle rounded-xl text-forest-900 focus:outline-none focus:border-forest-600"
              />
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-brandText-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order ID, customer name, phone number, or pharmacy..."
            className="w-full pl-10 pr-4 py-2 bg-surface-warm border border-brandBorder-subtle rounded-xl text-xs text-forest-900 focus:outline-none focus:border-forest-600"
          />
        </div>
      </div>

      {/* Deliveries List */}
      {filteredDeliveries.length === 0 ? (
        <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle p-12 text-center space-y-3 shadow-card">
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h3 className="font-heading font-extrabold text-lg text-forest-900">
            {searchQuery || dateFilter !== 'all'
              ? 'No Matching Deliveries Found'
              : 'No Completed Deliveries Yet'}
          </h3>
          <p className="text-xs text-brandText-secondary max-w-sm mx-auto">
            {searchQuery
              ? 'Try searching with another keyword, phone number, or order ID.'
              : dateFilter === 'today'
              ? 'No completed deliveries recorded for today yet.'
              : dateFilter === 'yesterday'
              ? 'No completed deliveries recorded for yesterday.'
              : dateFilter === 'custom'
              ? `No completed deliveries recorded for ${customDate || 'the selected date'}.`
              : 'As soon as you verify customer OTPs and complete medicine deliveries, your delivery receipts will automatically populate here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredDeliveries.map((order) => {
            const paymentMeta = getPaymentTypeMeta(order.paymentMethod);
            const deliveredLabel = order.deliveredAt
              ? new Date(order.deliveredAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            const shortLocation = order.address || order.area || 'Address recorded';
            const itemCount = Array.isArray(order.items) ? order.items.length : 0;

            return (
              <div
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="group bg-surface-pure rounded-2xl border border-brandBorder-subtle hover:border-forest-300 shadow-subtle hover:shadow-card p-4 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3"
              >
                {/* Top Row: Order ID, Status & Timestamp */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-bold text-xs text-forest-900 bg-surface-warm px-2 py-0.5 rounded-lg border border-brandBorder-subtle truncate">
                      {order.id}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Delivered
                    </span>
                  </div>
                  {deliveredLabel && (
                    <span className="text-[10px] font-medium text-brandText-muted whitespace-nowrap shrink-0 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {deliveredLabel}
                    </span>
                  )}
                </div>

                {/* Essential Summary: Customer, Drop Location & Pharmacy */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-forest-900 min-w-0">
                      <User className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                      <span className="truncate">{order.customerName}</span>
                    </div>
                    <span className="text-[10px] font-semibold text-brandText-muted shrink-0 flex items-center gap-1">
                      <Package className="w-3 h-3 text-forest-600" />
                      {itemCount} {itemCount === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-brandText-secondary min-w-0">
                    <Building2 className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    <span className="truncate">{order.pharmacyName}</span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-brandText-secondary min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">{shortLocation}</span>
                  </div>
                </div>

                {/* Bottom Bar: Amount, Payment Method, Fee & View Details */}
                <div className="pt-2.5 border-t border-brandBorder-light flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-extrabold text-sm text-forest-900">
                      ₹{Number(order.total || 0).toFixed(2)}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-surface-warm border border-brandBorder-subtle ${paymentMeta.className}`}
                    >
                      {paymentMeta.label}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-100">
                      +₹30
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-forest-700 group-hover:text-forest-900 shrink-0">
                    Details
                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Delivery Receipt Drawer */}
      <Drawer
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Delivery Receipt • ${selectedOrder.id}` : 'Delivery Details'}
        subtitle={
          selectedOrder?.deliveredAt
            ? `Delivered on ${new Date(selectedOrder.deliveredAt).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}`
            : 'Completed Delivery Summary'
        }
      >
        {selectedOrder && (
          <div className="space-y-4">
            {/* Total & Payment Summary */}
            <div className="p-4 rounded-2xl bg-forest-900 text-white flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Order Amount Collected
                </p>
                <p className="text-2xl font-heading font-black mt-0.5">
                  ₹{Number(selectedOrder.total || 0).toFixed(2)}
                </p>
              </div>
              <div className="text-right space-y-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-200 uppercase">
                  {getPaymentTypeMeta(selectedOrder.paymentMethod).label}
                </span>
                <p className="text-[11px] font-semibold text-emerald-300">
                  Rider Fee: +₹30.00 Credited
                </p>
              </div>
            </div>

            {/* Verification Badges */}
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Customer OTP Authenticated</span>
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-forest-50 text-forest-900 border border-forest-200 font-bold flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-forest-700" />
                <span>₹30 Credited to Wallet</span>
              </span>
            </div>

            {/* Pharmacy & Patient Details */}
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-surface-warm/60 border border-brandBorder-subtle space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-forest-900">
                  <Building2 className="w-4 h-4 text-purple-700" />
                  <span>Fulfillment Pharmacy</span>
                </div>
                <p className="font-bold text-forest-900 pl-5">{selectedOrder.pharmacyName}</p>
                {selectedOrder.pharmacyAddress && (
                  <p className="text-[11px] text-brandText-secondary pl-5">
                    {selectedOrder.pharmacyAddress}
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-surface-warm/60 border border-brandBorder-subtle space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-forest-900">
                    <MapPin className="w-4 h-4 text-emerald-700" />
                    <span>Delivered to Patient</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    Delivered
                  </span>
                </div>
                <p className="font-bold text-forest-900 pl-5">{selectedOrder.customerName}</p>
                {selectedOrder.customerPhone && (
                  <p className="text-[11px] font-mono text-forest-800 pl-5 flex items-center gap-1">
                    <Phone className="w-3 h-3 text-forest-600" />
                    {selectedOrder.customerPhone}
                  </p>
                )}
                {selectedOrder.address && (
                  <p className="text-[11px] text-brandText-secondary pl-5">
                    {selectedOrder.address}
                  </p>
                )}
              </div>
            </div>

            {/* Delivered Medicines List */}
            <div className="p-4 rounded-2xl bg-forest-50/60 border border-forest-100 space-y-2.5">
              <h4 className="font-heading font-bold text-xs text-forest-900 flex items-center gap-1.5 uppercase tracking-wider">
                <Receipt className="w-3.5 h-3.5 text-forest-700" />
                <span>Delivered Medicines ({selectedOrder.items?.length || 0} Items)</span>
              </h4>
              <div className="border border-brandBorder-subtle rounded-xl overflow-hidden divide-y divide-brandBorder-subtle bg-surface-pure text-xs">
                {selectedOrder.items && selectedOrder.items.length > 0 ? (
                  selectedOrder.items.map((it, idx) => (
                    <div key={idx} className="p-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-forest-900">
                          {it.name || it.nameSnapshot || 'Prescription Medicine'}
                        </p>
                        <p className="text-[10px] text-brandText-muted">
                          Qty: <strong className="text-forest-800">{it.quantity}</strong>{' '}
                          {it.requiresPrescription ? '• Prescription Drug' : '• OTC Item'}
                        </p>
                      </div>
                      <span className="font-bold text-forest-800 font-mono">
                        ₹
                        {(
                          Number(it.price || it.unitPrice || 0) * Number(it.quantity || 1)
                        ).toFixed(2)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-3 text-center text-xs text-brandText-muted">
                    Prescription package handed over and verified by patient.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};

export default RiderHistoryPage;
