import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Calendar,
  ArrowUpRight,
  ArrowDownLeft,
  Receipt,
  FileText,
  Search,
  Filter,
  CheckCircle,
  Clock,
  Building2,
  X,
  CreditCard,
  Printer,
  ChevronRight,
  Tag,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { useWorkspaceStore } from '../../services/workspace/useWorkspaceStore';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/common/Button';
import apiClient from '../../services/api/client';
import { orderApi } from '../../services/api/order.api';

export const PharmacyWalletPage = () => {
  const { orders } = useWorkspaceStore();
  const { addToast } = useToast();

  const [dateFilter, setDateFilter] = useState('today'); // 'today' | 'yesterday' | 'week' | 'all'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBillOrder, setSelectedBillOrder] = useState(null);

  // Live Backend Orders
  const [backendOrders, setBackendOrders] = useState([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);

  const fetchOrders = async () => {
    setIsLoadingOrders(true);
    try {
      const data = await orderApi.getPharmacyOrders();
      if (Array.isArray(data)) {
        setBackendOrders(data);
      }
    } catch (err) {
      console.warn('Backend orders fetch notice in wallet:', err.message);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // Merge store orders with backend orders
  const mergedOrders = useMemo(() => {
    const map = new Map();
    orders.forEach((o) => {
      map.set(o.id, o);
      if (o.backendId) map.set(o.backendId, o);
      if (o.orderNumber) map.set(o.orderNumber, o);
    });

    backendOrders.forEach((bo) => {
      const key = bo.orderNumber || bo.id;
      const existing = map.get(key) || map.get(bo.id);
      const isPickup =
        bo.deliveryType === 'PICKUP' ||
        bo.deliveryAddress?.deliveryType === 'PICKUP' ||
        bo.paymentMethod === 'IN_STORE_COUNTER' ||
        bo.deliveryAddress?.area === 'In-Store Counter';

      const subtotal = Number(
        bo.subtotal ?? (bo.subtotalPaise ? bo.subtotalPaise / 100 : (existing?.subtotal ?? 0))
      );
      const discount = Number(bo.discount ?? existing?.discount ?? 0);
      const deliveryFee = Number(bo.deliveryFee ?? existing?.deliveryFee ?? 0);
      const packagingFee = Number(bo.packagingFee ?? existing?.packagingFee ?? 6);
      const platformFee = Number(bo.platformFee ?? existing?.platformFee ?? 0);
      const finalMedicine = Number(bo.finalMedicineAmount ?? Math.max(0, subtotal - discount));
      const netEarning = Number(bo.netEarning ?? finalMedicine);
      const total = Number(
        bo.total ?? existing?.total ?? (finalMedicine + packagingFee + platformFee + deliveryFee)
      );

      const formatted = {
        id: bo.orderNumber || bo.id,
        backendId: bo.id,
        orderNumber: bo.orderNumber,
        createdAt: bo.placedAt || bo.createdAt || existing?.createdAt || new Date().toISOString(),
        customerName:
          bo.deliveryAddress?.fullName ||
          bo.patient?.fullName ||
          existing?.customerName ||
          'Walk-in Customer',
        customerPhone:
          bo.deliveryAddress?.phone ||
          bo.patient?.phone ||
          existing?.customerPhone ||
          '',
        deliveryType: bo.deliveryType || bo.deliveryAddress?.deliveryType || (isPickup ? 'PICKUP' : 'DELIVERY'),
        address: bo.deliveryAddress?.line1 || existing?.address || '',
        area: bo.deliveryAddress?.area || existing?.area || '',
        pincode: bo.deliveryAddress?.pincode || existing?.pincode || '',
        discountType: bo.discountType || bo.deliveryAddress?.discountType || existing?.discountType || 'PERCENT',
        discountValue: bo.discountValue || bo.deliveryAddress?.discountValue || existing?.discountValue || 0,
        subtotal,
        totalMrp: subtotal,
        discount,
        deliveryFee,
        packagingFee,
        platformFee,
        total,
        finalMedicineAmount: finalMedicine,
        netEarning,
        status: bo.status || existing?.status || 'READY_FOR_PICKUP',
        cancelReason: bo.cancelReason || existing?.cancelReason || null,
        cancelledByRole: bo.cancelledByRole || existing?.cancelledByRole || null,
        cancelledByLabel: bo.cancelledByLabel || existing?.cancelledByLabel || null,
        cancelledByName: bo.cancelledByName || existing?.cancelledByName || null,
        paymentMethod: bo.paymentMethod || existing?.paymentMethod || 'COD',
        isManualInStore: bo.paymentMethod === 'IN_STORE_COUNTER' || existing?.isManualInStore,
        items: bo.items?.length
          ? bo.items.map((it) => ({
              name: it.name || it.nameSnapshot,
              qty: it.quantity,
              quantity: it.quantity,
              price: it.unitPricePaise
                ? it.unitPricePaise / 100
                : (it.mrpPaise ? it.mrpPaise / 100 : 0),
            }))
          : existing?.items || [],
      };
      map.set(key, formatted);
    });

    return Array.from(map.values());
  }, [orders, backendOrders]);

  // Withdrawal Modal State
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [isSubmittingWithdrawal, setIsSubmittingWithdrawal] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [isLoadingBalance, setIsLoadingBalance] = useState(true);
  const [withdrawalsHistory, setWithdrawalsHistory] = useState([]);
  const [isLoadingWithdrawals, setIsLoadingWithdrawals] = useState(false);

  // Fetch real wallet balance from backend
  const fetchWallet = async () => {
    try {
      setIsLoadingBalance(true);
      const res = await apiClient.get('/wallet/my');
      const data = res.data?.data || res.data;
      if (data) {
        if (data.balancePaise !== undefined && data.balancePaise !== null) {
          setWalletBalance(Number(data.balancePaise) / 100);
        } else if (data.balance !== undefined && data.balance !== null) {
          setWalletBalance(Number(data.balance));
        }
      }
    } catch (err) {
      setWalletBalance(0);
    } finally {
      setIsLoadingBalance(false);
    }
  };

  // Fetch real withdrawals history from backend
  const fetchWithdrawals = async () => {
    try {
      setIsLoadingWithdrawals(true);
      const res = await apiClient.get('/wallet/withdrawals');
      const data = res.data?.data || res.data || [];
      if (Array.isArray(data)) {
        setWithdrawalsHistory(data);
      }
    } catch (err) {
      console.warn('Backend withdrawals fetch notice in wallet:', err.message);
    } finally {
      setIsLoadingWithdrawals(false);
    }
  };

  useEffect(() => {
    fetchWallet();
    fetchWithdrawals();

    const handleFinanceUpdated = () => {
      fetchWallet();
      fetchWithdrawals();
      fetchOrders();
    };

    window.addEventListener('oshud_finance_updated', handleFinanceUpdated);
    window.addEventListener('oshud_order_created', handleFinanceUpdated);
    window.addEventListener('oshud_order_status_updated', handleFinanceUpdated);
    window.addEventListener('oshud_new_notification', handleFinanceUpdated);
    return () => {
      window.removeEventListener('oshud_finance_updated', handleFinanceUpdated);
      window.removeEventListener('oshud_order_created', handleFinanceUpdated);
      window.removeEventListener('oshud_order_status_updated', handleFinanceUpdated);
      window.removeEventListener('oshud_new_notification', handleFinanceUpdated);
    };
  }, []);

  // Filter orders by selected date period
  const todayStr = new Date().toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toDateString();

  const filteredOrders = mergedOrders.filter((order) => {
    const orderDate = new Date(order.createdAt || Date.now()).toDateString();

    if (dateFilter === 'today' && orderDate !== todayStr) return false;
    if (dateFilter === 'yesterday' && orderDate !== yesterdayStr) return false;
    if (dateFilter === 'week') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      if (new Date(order.createdAt || Date.now()) < sevenDaysAgo) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchesId = order.id?.toLowerCase().includes(q);
      const matchesCustomer = order.customerName?.toLowerCase().includes(q);
      const matchesPhone = order.customerPhone?.includes(q);
      if (!matchesId && !matchesCustomer && !matchesPhone) return false;
    }

    return true;
  });

  const resolveOrderBill = (order) => {
    const isPickup =
      order.deliveryType === 'PICKUP' ||
      order.paymentMethod === 'IN_STORE_COUNTER' ||
      order.area === 'In-Store Counter';

    const subtotal = Number(order.subtotal ?? (order.totalMrp ?? 0));
    const discount = Number(order.discount ?? 0);
    const finalMedicine = Number(order.finalMedicineAmount ?? Math.max(0, subtotal - discount));
    const packagingFee = Number(order.packagingFee ?? 6);
    const platformFee = Number(order.platformFee ?? 0);
    const deliveryFee = Number(
      order.deliveryFee !== undefined
        ? order.deliveryFee
        : (isPickup ? 0 : (finalMedicine <= 499 ? 30 : 0))
    );
    const isCancelled = ['CANCELLED', 'REJECTED'].includes(order.status);
    // Patient payable = final medicine + packaging + delivery + platform fee
    const originalGrossBill = Number(
      order.total !== undefined
        ? order.total
        : finalMedicine + packagingFee + platformFee + deliveryFee
    );
    // Pharmacy earning = final discounted medicine amount ONLY
    const originalNetEarning = finalMedicine;

    if (isCancelled) {
      return {
        isCancelled: true,
        isPickup,
        totalMrp: subtotal,
        subtotal: 0,
        discount: 0,
        discountType: order.discountType || 'PERCENT',
        discountValue: order.discountValue || 0,
        packagingFee: 0,
        platformFee: 0,
        deliveryFee: 0,
        cashback: 0,
        finalMedicine: 0,
        grossBill: 0,
        finalTotal: 0,
        netEarning: 0,
        originalGrossBill,
        originalNetEarning,
      };
    }

    return {
      isCancelled: false,
      isPickup,
      totalMrp: subtotal,
      subtotal,
      discount,
      discountType: order.discountType || 'PERCENT',
      discountValue: order.discountValue || 0,
      packagingFee,
      platformFee,
      deliveryFee,
      cashback: Number(order.cashback || 0),
      finalMedicine,
      grossBill: originalGrossBill,
      finalTotal: originalGrossBill,
      netEarning: originalNetEarning,
      originalGrossBill,
      originalNetEarning,
    };
  };

  // Accurate Financial Calculations for the active filter period
  // Gross billing = sum of patient payable after discount (strictly excludes cancelled/rejected)
  const billableOrders = filteredOrders.filter(
    (o) => !['CANCELLED', 'REJECTED'].includes(o.status)
  );

  // Gross Billings = final discounted medicine amount (no packaging/delivery/platform fee)
  const periodGrossBillings = billableOrders.reduce((sum, o) => {
    return sum + resolveOrderBill(o).finalMedicine;
  }, 0);

  // Net Earnings = same final discounted medicine amount (nothing deducted)
  const periodNetEarnings = billableOrders.reduce((sum, o) => {
    return sum + resolveOrderBill(o).netEarning;
  }, 0);

  const periodDiscounts = billableOrders.reduce((sum, o) => {
    return sum + (Number(o.discount) || 0);
  }, 0);

  const periodPackagingFees = billableOrders.reduce((sum, o) => {
    return sum + (Number(o.packagingFee) ?? 6);
  }, 0);

  const periodPlatformFees = billableOrders.reduce((sum, o) => {
    return sum + resolveOrderBill(o).platformFee;
  }, 0);

  const periodDeliveryFees = billableOrders.reduce((sum, o) => {
    return sum + resolveOrderBill(o).deliveryFee;
  }, 0);

  const periodCompletedCount = billableOrders.filter((o) =>
    ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'SHIPPED'].includes(o.status)
  ).length;

  const dateFilterLabels = {
    today: "Today's",
    yesterday: "Yesterday's",
    week: 'Last 7 Days',
    all: 'All Time',
  };
  const activeLabel = dateFilterLabels[dateFilter] || "Today's";

  const handleRequestWithdrawal = async (e) => {
    e.preventDefault();
    const amount = Number(withdrawAmount);
    if (!amount || amount <= 0) {
      addToast('Please enter a valid withdrawal amount.', 'warning');
      return;
    }
    if (amount > walletBalance) {
      addToast(`Requested amount (₹${amount.toFixed(2)}) exceeds available balance of ₹${walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 'error');
      return;
    }

    setIsSubmittingWithdrawal(true);
    try {
      await apiClient.post('/wallet/withdrawals', {
        amountPaise: Math.round(amount * 100),
        payoutDetails: {
          method: 'OFFLINE_SETTLEMENT',
          notes: 'Pharmacy settlement payout request awaiting Super Admin password authorization',
        },
      });

      // Instantly refresh balance and withdrawal records from live database
      await Promise.all([fetchWallet(), fetchWithdrawals()]);
      setIsWithdrawModalOpen(false);
      setWithdrawAmount('');
      addToast(
        `Withdrawal request for ₹${amount.toLocaleString('en-IN')} submitted! Verification is pending Super Admin authorization.`,
        'success'
      );
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      addToast(msg || 'Withdrawal failed. Please check your network and try again.', 'error');
    } finally {
      setIsSubmittingWithdrawal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-forest-900">
            Pharmacy Wallet & Daily Billing Console
          </h1>
          <p className="text-xs text-brandText-secondary mt-0.5">
            Real-time settlement balances, daily order bills, statutory packaging fee, and platform charges.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            leftIcon={RefreshCw}
            isLoading={isLoadingOrders}
            onClick={fetchOrders}
            className="text-xs font-bold"
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={ArrowUpRight}
            onClick={() => setIsWithdrawModalOpen(true)}
            className="text-xs font-bold shadow-sm"
          >
            Request Settlement / Withdrawal
          </Button>
        </div>
      </div>

      {/* KPI Financial Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Wallet Balance */}
        <div className="p-5 rounded-3xl bg-surface-pure border border-brandBorder-subtle shadow-card space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brandText-secondary uppercase">
              Available Balance
            </span>
            <div className="w-8 h-8 rounded-xl bg-forest-50 text-forest-700 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            {isLoadingBalance ? (
              <div className="h-8 w-28 bg-forest-100/80 rounded-xl animate-pulse" />
            ) : (
              <span className="font-heading font-extrabold text-2xl text-forest-900">
                ₹{walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>
          <p className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
            <CheckCircle className="w-3 h-3" /> Auto-synced from orders net earnings minus withdrawals
          </p>
        </div>

        {/* Period Gross Billings */}
        <div className="p-5 rounded-3xl bg-surface-pure border border-brandBorder-subtle shadow-card space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brandText-secondary uppercase">
              {activeLabel} Gross Billings
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-heading font-extrabold text-2xl text-forest-900">
              ₹{periodGrossBillings.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <p className="text-[10px] text-brandText-secondary">
            Final medicine amount (after discount) across {billableOrders.length} orders
          </p>
        </div>

        {/* Period Net Pharmacy Earnings */}
        <div className="p-5 rounded-3xl bg-surface-pure border border-brandBorder-subtle shadow-card space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brandText-secondary uppercase">
              {activeLabel} Net Earnings
            </span>
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-heading font-extrabold text-2xl text-emerald-800">
              ₹{periodNetEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <p className="text-[10px] text-emerald-700 font-semibold">
            Medicine amount only. Packaging, delivery & platform fee not included
          </p>
        </div>

        {/* Orders Dispensed */}
        <div className="p-5 rounded-3xl bg-surface-pure border border-brandBorder-subtle shadow-card space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-brandText-secondary uppercase">
              Orders Dispensed ({activeLabel})
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-heading font-extrabold text-2xl text-forest-900">
              {periodCompletedCount} / {billableOrders.length}
            </span>
          </div>
          <p className="text-[10px] text-brandText-secondary">
            Dispensed & packaged at counter
          </p>
        </div>
      </div>

      {/* Daily Orders & Bills Section */}
      <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card p-6 space-y-4">
        {/* Filters & Search Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-brandBorder-subtle">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { id: 'today', label: "Today's Orders" },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'week', label: 'Last 7 Days' },
              { id: 'all', label: 'All Orders' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  dateFilter === tab.id
                    ? 'bg-forest-800 text-white shadow-xs'
                    : 'bg-surface-warm text-brandText-secondary hover:bg-forest-50 hover:text-forest-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-brandText-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order ref or customer..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
            />
          </div>
        </div>

        {/* Orders List with Complete Bills */}
        <div className="space-y-3">
          {filteredOrders.length > 0 ? (
            filteredOrders.map((order) => {
              const bill = resolveOrderBill(order);

              return (
                <div
                  key={order.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    bill.isCancelled
                      ? 'bg-rose-50/70 border-rose-200 border-l-4 border-l-rose-500 hover:border-rose-300'
                      : 'bg-surface-warm border-brandBorder-subtle hover:border-forest-300'
                  }`}
                >
                  {/* Left: Order Info & Customer */}
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-mono font-bold text-xs ${
                          bill.isCancelled ? 'line-through text-rose-700' : 'text-forest-900'
                        }`}
                      >
                        {order.id}
                      </span>
                      {bill.isCancelled && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200 uppercase">
                          Cancelled by{' '}
                          {order.cancelledByLabel ||
                            (order.cancelledByRole === 'RIDER'
                              ? 'Rider'
                              : order.cancelledByRole === 'SUPER_ADMIN'
                                ? 'Admin'
                                : 'Patient')}
                        </span>
                      )}
                      <span className="text-[10px] text-brandText-muted font-mono">
                        {new Date(order.createdAt || Date.now()).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {order.deliveryType === 'PICKUP' ? (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-teal-100 text-teal-800">
                          Counter Pickup
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-100 text-blue-800">
                          Home Delivery
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-xs text-forest-900">
                      {order.customerName}{' '}
                      <span className="font-mono text-brandText-secondary font-normal">
                        ({order.customerPhone})
                      </span>
                    </p>
                    <p className="text-[11px] text-brandText-secondary truncate max-w-md">
                      {order.items?.map((i) => i.name).join(', ') || 'Prescribed Medicines'}
                    </p>
                  </div>

                  {/* Middle: Itemized Bill Breakdown */}
                  {bill.isCancelled ? (
                    <div className="flex items-center gap-3 text-[11px] font-mono bg-white/80 p-2.5 rounded-xl border border-rose-200">
                      <div>
                        <span className="text-[10px] text-rose-600 block">Cancelled Order</span>
                        <span className="line-through text-rose-400 mr-2">
                          ₹{bill.originalGrossBill.toFixed(2)}
                        </span>
                        <strong className="text-rose-700 font-extrabold">₹0.00</strong>
                      </div>
                      <div className="border-l border-rose-200 pl-3">
                        <span className="text-[9px] text-rose-700 font-extrabold block uppercase tracking-wide">
                          Wallet Credit
                        </span>
                        <strong className="text-xs font-extrabold text-rose-800">
                          ₹0.00 (Excluded)
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono bg-white p-2.5 rounded-xl border border-brandBorder-subtle">
                      <div>
                        <span className="text-[10px] text-brandText-muted block">Gross Bill (Patient)</span>
                        <strong className="text-slate-900 text-xs font-bold">₹{bill.grossBill.toFixed(2)}</strong>
                      </div>
                      {bill.discount > 0 && (
                        <div className="text-emerald-700">
                          <span className="text-[10px] text-emerald-600 block">Disc ({bill.discountValue}%)</span>
                          <strong>-₹{bill.discount.toFixed(2)}</strong>
                        </div>
                      )}
                      <div>
                        <span className="text-[10px] text-brandText-muted block">Platform Fee</span>
                        <strong className="text-slate-600">₹{bill.platformFee.toFixed(2)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-brandText-muted block">Delivery Chg</span>
                        <strong className={bill.deliveryFee > 0 ? 'text-amber-800' : 'text-slate-600'}>
                          {bill.deliveryFee > 0 ? `₹${bill.deliveryFee.toFixed(2)}` : '₹0.00'}
                        </strong>
                      </div>
                      <div className="border-l border-slate-200 pl-2.5 bg-emerald-50/70 p-1.5 rounded-lg border border-emerald-100">
                        <span className="text-[9px] text-emerald-800 font-extrabold block uppercase tracking-wide">
                          Net Pharmacy Earning
                        </span>
                        <strong className="text-sm font-extrabold text-emerald-900">
                          ₹{bill.netEarning.toFixed(2)}
                        </strong>
                      </div>
                    </div>
                  )}

                  {/* Right: Payment Status & Actions */}
                  <div className="flex items-center gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedBillOrder(order)}
                      className="px-3 py-1.5 bg-surface-pure hover:bg-forest-50 border border-brandBorder-subtle rounded-xl text-xs font-bold text-forest-800 transition-colors flex items-center gap-1 shadow-2xs"
                    >
                      <Receipt className="w-3.5 h-3.5 text-forest-600" />
                      <span>View Bill</span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-12 text-center text-xs text-brandText-secondary space-y-2">
              <ShoppingBag className="w-8 h-8 text-brandText-muted mx-auto" />
              <p>No orders found for the selected time filter.</p>
            </div>
          )}
        </div>
      </div>

      {/* ============================================================== */}
      {/* PHARMACY WITHDRAWALS & SUPER ADMIN DISBURSALS HISTORY          */}
      {/* ============================================================== */}
      <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-brandBorder-subtle">
          <div>
            <h2 className="text-base font-heading font-extrabold text-forest-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-forest-700" />
              <span>Withdrawals & Super Admin Disbursals History</span>
            </h2>
            <p className="text-xs text-brandText-secondary mt-0.5">
              Settlement payouts requested, live Super Admin verification status, and completed disbursals.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            leftIcon={RefreshCw}
            isLoading={isLoadingWithdrawals}
            onClick={fetchWithdrawals}
            className="text-xs font-bold"
          >
            Refresh Withdrawals
          </Button>
        </div>

        {withdrawalsHistory.length > 0 ? (
          <div className="divide-y divide-brandBorder-subtle">
            {withdrawalsHistory.map((w) => {
              const amt = Number(w.amountPaise || 0) / 100 || Number(w.amount || 0);
              const isPending = w.status === 'REQUESTED' || w.status === 'WAITING_VERIFICATION';
              const isPaid = w.status === 'PAID' || w.status === 'APPROVED';
              const isRejected = w.status === 'REJECTED';

              return (
                <div key={w.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-forest-900">
                        REQ-{w.id.slice(0, 8).toUpperCase()}
                      </span>
                      <span className="text-[10px] text-brandText-muted">
                        {new Date(w.requestedAt || w.createdAt || Date.now()).toLocaleString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-surface-warm text-brandText-secondary">
                        {w.payoutDetails?.method || 'OFFLINE_SETTLEMENT'}
                      </span>
                    </div>
                    <p className="text-xs text-brandText-secondary">
                      {w.payoutDetails?.notes || 'Pharmacy Settlement Reconcile'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 justify-between sm:justify-end">
                    <span className="font-mono font-extrabold text-base text-forest-900">
                      ₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>

                    {isPending && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1.5 animate-pulse">
                        <Clock className="w-3.5 h-3.5 text-amber-700" />
                        <span>Processing (Awaiting Admin Verification)</span>
                      </span>
                    )}

                    {isPaid && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Success (Verified & Disbursed)</span>
                      </span>
                    )}

                    {isRejected && (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        Rejected
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-brandText-secondary space-y-1">
            <Clock className="w-6 h-6 text-brandText-muted mx-auto" />
            <p>No withdrawal requests submitted yet.</p>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* DETAILED ORDER BILL MODAL                                      */}
      {/* ============================================================== */}
      {selectedBillOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={() => setSelectedBillOrder(null)}
          />
          <div className="relative bg-surface-pure rounded-3xl max-w-md w-full p-6 shadow-floating border border-brandBorder-subtle z-10 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-brandBorder-subtle">
              <div>
                <h3 className="font-heading font-extrabold text-base text-forest-900">
                  Order Bill Breakdown
                </h3>
                <p className="font-mono text-xs text-brandText-secondary">
                  Ref: {selectedBillOrder.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBillOrder(null)}
                className="p-1 rounded-full text-brandText-muted hover:text-forest-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer Details */}
            <div className="p-3 bg-surface-warm rounded-xl text-xs space-y-1">
              <p className="font-bold text-forest-900">{selectedBillOrder.customerName}</p>
              <p className="text-brandText-secondary">{selectedBillOrder.customerPhone}</p>
              <p className="text-brandText-muted">{selectedBillOrder.area || selectedBillOrder.address}</p>
            </div>

            {/* Itemized Medicine List */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-forest-900 uppercase">Items Dispensed</p>
              <div className="divide-y divide-brandBorder-subtle bg-surface-warm p-2.5 rounded-xl text-xs max-h-40 overflow-y-auto">
                {selectedBillOrder.items?.map((item, idx) => (
                  <div key={idx} className="py-1.5 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-forest-900">{item.name}</p>
                      <p className="text-[10px] text-brandText-muted">Qty: {item.qty || item.quantity || 1}</p>
                    </div>
                    <span className="font-mono font-bold text-forest-800">
                      ₹{((Number(item.price) || 0) * (Number(item.qty || item.quantity) || 1)).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bill Summary */}
            {(() => {
              const bill = resolveOrderBill(selectedBillOrder);

              if (bill.isCancelled) {
                return (
                  <div className="p-4 bg-rose-50 rounded-2xl border border-rose-200 text-xs space-y-2 font-mono">
                    <div className="flex items-center justify-between font-sans font-extrabold text-rose-800">
                      <span>ORDER CANCELLED — NO WALLET CREDIT</span>
                      <span className="px-2 py-0.5 rounded bg-rose-100 border border-rose-200 text-[10px]">
                        VOID
                      </span>
                    </div>
                    <div className="flex justify-between text-rose-600">
                      <span>Original Bill Amount:</span>
                      <span className="line-through">₹{bill.originalGrossBill.toFixed(2)}</span>
                    </div>
                    <div className="border-t border-rose-200 pt-2 flex justify-between font-extrabold text-rose-900 text-sm">
                      <span>NET PHARMACY EARNING:</span>
                      <span>₹0.00</span>
                    </div>
                  </div>
                );
              }

              return (
                <div className="p-3.5 bg-forest-50/80 rounded-2xl border border-forest-100 text-xs space-y-1.5 font-mono">
                  <div className="flex justify-between text-brandText-secondary">
                    <span>Total MRP:</span>
                    <span>₹{bill.totalMrp.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>
                      {bill.discountType === 'PERCENT'
                        ? `Discount (${bill.discountValue || 0}%):`
                        : 'Discount (Flat):'}
                    </span>
                    <span>-₹{bill.discount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-brandText-secondary">
                    <span>Packaging Charges (Fixed):</span>
                    <span>+₹{bill.packagingFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-brandText-secondary">
                    <span>Delivery Charges:</span>
                    <span className="font-bold">
                      {bill.deliveryFee > 0 ? (
                        <span className="text-amber-800">+₹{bill.deliveryFee.toFixed(2)}</span>
                      ) : (
                        <span className="text-emerald-700">FREE</span>
                      )}
                    </span>
                  </div>
                  {bill.cashback > 0 && (
                    <div className="flex justify-between text-emerald-800 font-bold bg-emerald-100/70 p-1.5 rounded-lg text-[10px]">
                      <span>Wallet Cashback (2% credited to patient):</span>
                      <span>+₹{bill.cashback.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t-2 border-forest-300 pt-2 flex justify-between font-bold text-forest-900 text-sm">
                    <span>GROSS BILL (Patient Payable):</span>
                    <span className="text-forest-900">₹{bill.grossBill.toFixed(2)}</span>
                  </div>

                  <div className="p-2.5 bg-surface-pure rounded-xl space-y-1 text-[11px] border border-forest-200">
                    <div className="flex justify-between text-brandText-secondary">
                      <span>Platform Fee (in patient bill):</span>
                      <span>+₹{bill.platformFee.toFixed(2)}</span>
                    </div>
                    <p className="text-[10px] text-brandText-muted">
                      Platform fee, packaging and delivery are not part of pharmacy earning.
                    </p>
                  </div>

                  <div className="border-t-2 border-emerald-500 pt-2 flex justify-between font-extrabold text-emerald-900 text-sm bg-emerald-50 p-2 rounded-xl border border-emerald-200">
                    <span>NET PHARMACY EARNING (Medicine after discount):</span>
                    <span className="text-base text-emerald-800">₹{bill.netEarning.toFixed(2)}</span>
                  </div>

                  <div className="text-[10px] text-right text-brandText-muted uppercase pt-1">
                    Payment Mode: {selectedBillOrder.paymentMethod || 'COD'}
                  </div>
                </div>
              );
            })()}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedBillOrder(null)}
              className="w-full text-xs font-bold"
            >
              Close
            </Button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SETTLEMENT / WITHDRAWAL MODAL                                  */}
      {/* ============================================================== */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={() => setIsWithdrawModalOpen(false)}
          />
          <div className="relative bg-surface-pure rounded-3xl max-w-md w-full p-6 shadow-floating border border-brandBorder-subtle z-10 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-brandBorder-subtle">
              <div>
                <h3 className="font-heading font-extrabold text-base text-forest-900">
                  Request Wallet Settlement
                </h3>
                <p className="text-xs text-brandText-secondary">
                  Offline & personal settlement with pharmacy partner
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="p-1 rounded-full text-brandText-muted hover:text-forest-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRequestWithdrawal} className="space-y-4">
              <div className="p-3 bg-forest-50 rounded-2xl border border-forest-100 text-xs">
                <span className="text-brandText-secondary block">Available for Payout:</span>
                <span className="font-heading font-extrabold text-xl text-forest-900">
                  ₹{walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-forest-900 block mb-1">
                  Withdrawal Amount (₹)
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={walletBalance}
                  step="any"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Enter amount (₹)"
                  className="w-full px-3 py-2 text-sm font-bold bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                />
              </div>

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/70 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>Direct Offline / Personal Reconcile</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Settlements are processed offline and personally. No bank or UPI input required.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isSubmittingWithdrawal}
                  className="text-xs font-bold px-4 py-2"
                >
                  Confirm Payout Request
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PharmacyWalletPage;
