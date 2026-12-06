import React, { useState, useEffect } from 'react';
import {
  Bike,
  User,
  Phone,
  MapPin,
  Clock,
  CheckCircle,
  Building2,
  Calendar,
  Receipt,
  RefreshCw,
  AlertCircle,
  Download,
  FileText,
  Eye,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import DataTable from '../../components/workspace/DataTable';
import StatusBadge from '../../components/workspace/StatusBadge';
import Drawer from '../../components/workspace/Drawer';
import { useWorkspaceStore } from '../../services/workspace/useWorkspaceStore';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/common/Button';
import { calculatePlatformFee } from '../../services/pricingRules';
import { deliveryApi } from '../../services/api/delivery.api';
import { orderApi } from '../../services/api/order.api';
import apiClient from '../../services/api/client';
import { formatOrderAddress } from '../../utils/addressFormat';
import { formatOrderDateTimeIST, formatOrderShortDateIST, formatOrderTimeIST } from '../../utils/dateFormat';
import OrderTimestampsStrip from '../../components/workspace/OrderTimestampsStrip';

export const AdminOrdersPage = () => {
  const { assignRider: storeAssignRider } = useWorkspaceStore();
  const { addToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [riders, setRiders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedRiderId, setSelectedRiderId] = useState('');
  const [previewRxOrder, setPreviewRxOrder] = useState(null);

  const [dateFilter, setDateFilter] = useState('all');
  const [customDate, setCustomDate] = useState('');

  const filterOptions = [
    { label: 'Pending Review', value: 'PENDING_PHARMACY_REVIEW' },
    { label: 'Accepted', value: 'ACCEPTED' },
    { label: 'Approved & Preparing', value: 'PREPARING' },
    { label: 'Packed (Ready for Pickup)', value: 'READY_FOR_PICKUP' },
    { label: 'Rider Assigned', value: 'RIDER_ASSIGNED' },
    { label: 'Out for Delivery', value: 'OUT_FOR_DELIVERY' },
    { label: 'Delivered', value: 'DELIVERED' },
    { label: 'Cancelled', value: 'CANCELLED' },
  ];

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [ordersRes, ridersRes] = await Promise.allSettled([
        orderApi.getPharmacyOrders(),
        apiClient.get('/riders'),
      ]);

      if (ordersRes.status === 'fulfilled') {
        const rawOrders = Array.isArray(ordersRes.value)
          ? ordersRes.value
          : ordersRes.value?.orders || [];

        const normalized = rawOrders.map((o) => {
          const subtotal = o.subtotal !== undefined ? Number(o.subtotal) : (o.subtotalPaise || 0) / 100;
          const discount = o.discount !== undefined ? Number(o.discount) : (o.couponDiscountPaise || 0) / 100;
          const addr = o.deliveryAddress || {};

          const packagingFee =
            o.packagingFee !== undefined && o.packagingFee !== null
              ? Number(o.packagingFee)
              : o.packageFee !== undefined && o.packageFee !== null
              ? Number(o.packageFee)
              : addr.packagingFee !== undefined && addr.packagingFee !== null
              ? Number(addr.packagingFee)
              : o.packagingFeePaise
              ? o.packagingFeePaise / 100
              : (subtotal > 0 ? 6 : 0);

          const platformFee =
            o.platformFee !== undefined && o.platformFee !== null
              ? Number(o.platformFee)
              : addr.platformFee !== undefined && addr.platformFee !== null
              ? Number(addr.platformFee)
              : o.platformFeePaise
              ? o.platformFeePaise / 100
              : (subtotal > 0 ? calculatePlatformFee(subtotal) : 0);

          const deliveryFee =
            o.deliveryFee !== undefined && o.deliveryFee !== null
              ? Number(o.deliveryFee)
              : (o.deliveryFeePaise || 0) / 100 || (subtotal > 0 && subtotal < 499 ? 30 : 0);

          let total = o.total !== undefined ? Number(o.total) : (o.totalPaise || 0) / 100;

          let coinDiscount =
            Number(o.coinDiscount || 0) > 0
              ? Number(o.coinDiscount)
              : Number(o.coinDiscountPaise || 0) > 0
              ? Number(o.coinDiscountPaise) / 100
              : Number(o.coinsUsed || 0) > 0
              ? Number(o.coinsUsed) / 100
              : Number(addr.coinDiscount || 0) > 0
              ? Number(addr.coinDiscount)
              : Number(addr.coinsUsed || 0) > 0
              ? Number(addr.coinsUsed) / 100
              : 0;

          // Fallback: if API list omitted coin fields while total already includes coin deduction
          const preCoinTotal = Math.max(0, subtotal - discount + packagingFee + platformFee + deliveryFee);
          const rawDiff = Number((preCoinTotal - total).toFixed(2));
          if (coinDiscount <= 0 && total > 0 && rawDiff >= 0.01 && rawDiff <= Math.max(0, subtotal - discount) + 0.01) {
            coinDiscount = rawDiff;
          }

          const coinsUsed = Number(o.coinsUsed || o.coinDiscountPaise || addr.coinsUsed || Math.round(coinDiscount * 100) || 0);
          const expectedTotal = Math.max(0, preCoinTotal - coinDiscount);

          if (total <= 0 || ((packagingFee > 0 || platformFee > 0) && Math.abs(total - (subtotal - discount - coinDiscount + deliveryFee)) < 0.05)) {
            total = expectedTotal;
          }

          const fullAddress = formatOrderAddress(
            { ...o, deliveryAddress: addr },
            'Direct Dispatch / Counter Pickup'
          );

          const riderObj =
            o.assignedRider ||
            o.rider ||
            (o.delivery?.rider
              ? {
                  id: o.delivery.rider.id,
                  name: o.delivery.rider.fullName || 'Assigned Rider',
                  phone: o.delivery.rider.phone || '',
                }
              : null);

          const prescriptionObj = o.prescription || null;
          const prescriptionId = o.prescriptionId || prescriptionObj?.id || null;
          const rxFiles = prescriptionObj?.files || (prescriptionObj?.fileUrl ? [{ url: prescriptionObj.fileUrl }] : []);
          const prescriptionFileUrl = prescriptionObj?.fileUrl || rxFiles[0]?.url || (typeof rxFiles[0] === 'string' ? rxFiles[0] : null);

          const itemsList = (o.items || []).map((it) => {
            const qty = Number(it.quantity || it.qty || 1);
            const price =
              it.price !== undefined && it.price !== null && Number(it.price) > 0
                ? Number(it.price)
                : it.unitPrice !== undefined && it.unitPrice !== null && Number(it.unitPrice) > 0
                ? Number(it.unitPrice)
                : it.unitPricePaise !== undefined && it.unitPricePaise !== null && Number(it.unitPricePaise) > 0
                ? Number(it.unitPricePaise) / 100
                : it.mrpPaise !== undefined && it.mrpPaise !== null && Number(it.mrpPaise) > 0
                ? Number(it.mrpPaise) / 100
                : it.mrp !== undefined && it.mrp !== null && Number(it.mrp) > 0
                ? Number(it.mrp)
                : it.lineTotalPaise && qty > 0
                ? (Number(it.lineTotalPaise) / 100) / qty
                : it.lineTotal && qty > 0
                ? Number(it.lineTotal) / qty
                : 0;

            const lineTotal =
              it.lineTotal !== undefined && it.lineTotal !== null && Number(it.lineTotal) > 0
                ? Number(it.lineTotal)
                : price * qty;

            return {
              id: it.id,
              name: it.nameSnapshot || it.name || it.product?.name || 'Medicine Item',
              qty,
              quantity: qty,
              price,
              unitPrice: price,
              lineTotal,
              form: it.form || 'Strip / Unit',
              requiresPrescription: Boolean(it.requiresPrescription || it.product?.requiresPrescription),
              prescriptionVerified: Boolean(it.prescriptionVerified),
            };
          });

          const hasPrescription = Boolean(
            o.hasPrescription ||
            prescriptionId ||
            prescriptionObj ||
            itemsList.some((it) => it.requiresPrescription)
          );

          const isPrescriptionVerified = Boolean(
            prescriptionObj?.status === 'VERIFIED' ||
            (hasPrescription && itemsList.length > 0 && itemsList.every((it) => !it.requiresPrescription || it.prescriptionVerified))
          );

          const GENERIC_NAMES = new Set(['customer', 'walk-in customer', 'walk in customer', 'patient', 'registered patient', 'not specified']);
          const resolvedCustomerName =
            [
              o.customerName,
              addr.fullName,
              o.patient?.fullName,
              prescriptionObj?.patient?.fullName,
            ].find((v) => v && String(v).trim() && !GENERIC_NAMES.has(String(v).trim().toLowerCase())) || 'Customer';

          const resolvedCustomerPhone =
            [
              o.customerPhone,
              addr.phone,
              o.patient?.phone,
              prescriptionObj?.patient?.phone,
            ].find((v) => v && String(v).trim() && String(v).trim().toLowerCase() !== 'not specified') || 'Not Specified';

          return {
            id: o.orderNumber || o.id,
            backendId: o.backendId || o.id,
            customerName: resolvedCustomerName,
            customerPhone: resolvedCustomerPhone,
            area: o.area || addr.area || addr.city || 'Delivery Area',
            address: fullAddress,
            landmark: o.landmark || addr.landmark || '',
            pharmacyName: o.pharmacyName || o.pharmacy?.name || 'Primary Medicine Hub',
            pharmacyAddress:
              o.pharmacyAddress ||
              [o.pharmacy?.line1, o.pharmacy?.city].filter(Boolean).join(', ') ||
              'Kolkata Dispensary Hub',
            assignedRider: riderObj,
            pickupQrCode:
              o.delivery?.qrToken || (o.status === 'READY_FOR_PICKUP' ? 'READY_FOR_PICKUP' : null),
            deliveryOtp: o.deliveryOtp || addr.deliveryOtp || 'Verified on Handover',
            items: itemsList,
            totalMrp: subtotal,
            subtotal,
            discount,
            coinDiscount,
            coinsUsed,
            packagingFee: packagingFee,
            packageFee: packagingFee,
            platformFee,
            deliveryFee,
            total,
            status: o.status,
            cancelReason: o.cancelReason || null,
            cancelledAt: o.cancelledAt || null,
            cancelledByRole: o.cancelledByRole || null,
            cancelledByLabel: o.cancelledByLabel || null,
            cancelledByName: o.cancelledByName || null,
            paymentMethod: o.paymentMethod || 'COD',
            paymentStatus: o.paymentStatus || 'PENDING',
            placedAt: o.placedAt || o.createdAt || null,
            createdAt: o.placedAt || o.createdAt || null,
            acceptedAt: o.acceptedAt || null,
            readyAt: o.readyAt || null,
            pickedUpAt: o.pickedUpAt || null,
            deliveredAt: o.deliveredAt || null,
            timeline: Array.isArray(o.timeline) && o.timeline.length > 0 ? o.timeline : [],
            prescriptionId,
            prescription: prescriptionObj,
            hasPrescription,
            prescriptionFileUrl,
            rxFiles,
            doctorName: prescriptionObj?.doctorName || null,
            patientNote: prescriptionObj?.patientNote || null,
            prescriptionStatus: prescriptionObj?.status || (hasPrescription ? (isPrescriptionVerified ? 'VERIFIED' : 'PENDING_VERIFICATION') : 'NOT_REQUIRED'),
            isPrescriptionVerified,
          };
        });

        setOrders(normalized);
      }

      if (ridersRes.status === 'fulfilled') {
        const rawRiders = ridersRes.value.data?.data || ridersRes.value.data || [];
        const normalizedRiders = (Array.isArray(rawRiders) ? rawRiders : []).map((r) => ({
          id: r.user?.id || r.userId || r.id,
          profileId: r.id,
          name: r.user?.fullName || r.fullName || 'Delivery Partner',
          phone: r.user?.phone || r.phone || '',
          email: r.user?.email || r.email || '',
          zone: r.zone || 'Kolkata City & Suburbs',
          vehicle: r.vehicleType
            ? `${r.vehicleType} (${r.vehicleNumber || 'Registered'})`
            : 'Two-Wheeler Delivery Partner',
          isOnline: r.status === 'AVAILABLE' || r.status === 'ACTIVE' || r.isOnline !== false,
          status: r.status,
          kycStatus: r.kycStatus || 'APPROVED',
        }));
        setRiders(normalizedRiders);
      }
    } catch (err) {
      console.warn('Admin orders & riders fetch notice:', err.message);
      addToast('Could not sync orders from server. Showing cached view.', 'warning');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    const handleLiveRefresh = () => fetchData();
    window.addEventListener('oshud_new_notification', handleLiveRefresh);
    window.addEventListener('oshud_order_status_updated', handleLiveRefresh);

    return () => {
      window.removeEventListener('oshud_new_notification', handleLiveRefresh);
      window.removeEventListener('oshud_order_status_updated', handleLiveRefresh);
    };
  }, []);

  const todayStr = new Date().toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toDateString();

  const filteredOrders = orders.filter((order) => {
    if (dateFilter === 'all') return true;
    const orderDate = new Date(order.createdAt || Date.now());

    if (dateFilter === 'today') return orderDate.toDateString() === todayStr;
    if (dateFilter === 'yesterday') return orderDate.toDateString() === yesterdayStr;
    if (dateFilter === 'week') {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      return orderDate >= weekAgo;
    }
    if (dateFilter === 'month') {
      const now = new Date();
      return (
        orderDate.getMonth() === now.getMonth() && orderDate.getFullYear() === now.getFullYear()
      );
    }
    if (dateFilter === 'custom' && customDate) {
      return orderDate.toISOString().split('T')[0] === customDate;
    }
    return true;
  });

  const handleAssignRiderSubmit = async () => {
    if (!selectedRiderId || !selectedOrder) return;
    if (selectedOrder.status === 'DELIVERED') {
      addToast('Delivered orders are already fulfilled and cannot be reassigned.', 'warning');
      setIsAssignModalOpen(false);
      return;
    }
    const rider = riders.find((r) => r.id === selectedRiderId);
    if (!rider) return;

    setIsAssigning(true);
    try {
      const result = await deliveryApi.assignDeliveries(rider.id, [
        selectedOrder.backendId || selectedOrder.id,
      ]);
      const backendQr =
        result?.pickupQrs?.[0]?.qrToken || result?.deliveries?.[0]?.qrToken || null;

      storeAssignRider(selectedOrder.id, rider, backendQr, selectedOrder);

      addToast(
        `Order ${selectedOrder.id} successfully assigned to ${rider.name}! Pickup QR token created & saved in DB.`,
        'success'
      );
      setIsAssignModalOpen(false);
      setSelectedRiderId('');
      setSelectedOrder(null);
      await fetchData();
    } catch (err) {
      console.error('Assign rider error:', err);
      addToast(
        err.response?.data?.message || err.message || 'Failed to assign rider to this order',
        'error'
      );
    } finally {
      setIsAssigning(false);
    }
  };

  const handleDownloadInvoice = async (order) => {
    if (!order) return;
    try {
      await orderApi.downloadInvoicePdf(order.backendId || order.id, order.id);
      addToast(`Invoice PDF for Order ${order.id} downloaded successfully.`, 'success');
    } catch (err) {
      console.warn('Invoice download notice:', err.message);
      window.print();
    }
  };

  const columns = [
    {
      header: 'Order ID',
      key: 'id',
      render: (row) => {
        const isCancelled = ['CANCELLED', 'REJECTED'].includes(row.status);
        return (
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`font-mono font-bold text-xs ${
                  isCancelled ? 'line-through text-rose-700' : 'text-forest-800'
                }`}
              >
                {row.id}
              </span>
              {isCancelled && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-100 text-rose-700 border border-rose-200 uppercase">
                  Void
                </span>
              )}
              {row.hasPrescription && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                  Rx Order
                </span>
              )}
            </div>
            <p className="text-[10px] text-brandText-muted">
              {formatOrderTimeIST(row.placedAt || row.createdAt, '—')} &bull;{' '}
              {formatOrderShortDateIST(row.placedAt || row.createdAt, '')}
            </p>
          </div>
        );
      },
    },
    {
      header: 'Customer',
      key: 'customerName',
      render: (row) => (
        <div>
          <p className="font-bold text-xs text-forest-900">{row.customerName}</p>
          <p className="text-[11px] text-brandText-secondary">{row.customerPhone}</p>
        </div>
      ),
    },
    {
      header: 'Location / Area',
      key: 'area',
      render: (row) => (
        <span className="text-xs text-brandText-secondary line-clamp-1">{row.area}</span>
      ),
    },
    {
      header: 'Fulfillment Pharmacy',
      key: 'pharmacyName',
      render: (row) => (
        <span className="text-xs font-medium text-forest-700">{row.pharmacyName}</span>
      ),
    },
    {
      header: 'Assigned Rider',
      key: 'assignedRider',
      render: (row) =>
        ['CANCELLED', 'REJECTED'].includes(row.status) ? (
          <span className="text-[11px] text-rose-700 font-bold bg-rose-100/80 px-2 py-0.5 rounded border border-rose-200">
            Cancelled
          </span>
        ) : row.assignedRider ? (
          <div className="flex items-center gap-1.5 text-xs text-forest-800 font-medium">
            <Bike className="w-3.5 h-3.5 text-forest-600" />
            <span>{row.assignedRider.name}</span>
          </div>
        ) : (
          <span className="text-[11px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
            Unassigned
          </span>
        ),
    },
    {
      header: 'Total Amount',
      key: 'total',
      align: 'right',
      render: (row) => {
        const isCancelled = ['CANCELLED', 'REJECTED'].includes(row.status);
        return isCancelled ? (
          <div className="text-right">
            <span className="font-mono text-[11px] line-through text-rose-400">
              ₹{row.total.toFixed(2)}
            </span>
            <p className="font-bold text-xs text-rose-700">₹0.00 (Void)</p>
            <p className="text-[10px] text-rose-500">No wallet credit</p>
          </div>
        ) : (
          <div className="text-right">
            <span className="font-bold text-xs text-forest-900">₹{row.total.toFixed(2)}</span>
            {Number(row.coinDiscount || 0) > 0 && (
              <p className="text-[10px] text-emerald-700 font-bold">
                -₹{Number(row.coinDiscount).toFixed(2)} Coins
              </p>
            )}
            <p className="text-[10px] text-brandText-muted uppercase">{row.paymentMethod}</p>
          </div>
        );
      },
    },
    {
      header: 'Status',
      key: 'status',
      render: (row) => {
        const isCancelled = row.status === 'CANCELLED';
        const byLabel = row.cancelledByLabel || (row.cancelledByRole === 'RIDER' ? 'Rider' : row.cancelledByRole === 'SUPER_ADMIN' ? 'Admin' : 'Patient');
        return (
          <div className="space-y-1">
            <StatusBadge status={row.status} />
            {isCancelled && (
              <p
                className={`text-[10px] font-bold px-2 py-0.5 rounded-md w-fit border ${
                  row.cancelledByRole === 'RIDER'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-rose-100/80 text-rose-800 border-rose-200'
                }`}
              >
                By {byLabel}
                {row.cancelledByName ? ` (${row.cancelledByName})` : ''}
              </p>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-forest-900">
            Platform Orders Directory
          </h1>
          <p className="text-xs text-brandText-secondary mt-0.5">
            Monitor, assign riders, and manage medicine delivery orders across all zones.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            isLoading={isLoading}
            className="text-xs flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Orders</span>
          </Button>
        </div>
      </div>

      <div className="bg-surface-pure p-4 rounded-2xl border border-brandBorder-subtle shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-forest-900 flex items-center gap-1.5 mr-1">
            <Calendar className="w-3.5 h-3.5 text-forest-600" />
            <span>Filter by Date:</span>
          </span>

          <div className="inline-flex rounded-xl p-1 bg-surface-warm border border-brandBorder-subtle text-xs font-semibold">
            {[
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'week', label: 'Last 7 Days' },
              { id: 'month', label: 'This Month' },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setDateFilter(btn.id);
                  setCustomDate('');
                }}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  dateFilter === btn.id && !customDate
                    ? 'bg-forest-700 text-white shadow-sm font-bold'
                    : 'text-brandText-secondary hover:text-forest-900'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-surface-warm px-2.5 py-1 rounded-xl border border-brandBorder-subtle">
            <span className="text-[11px] text-brandText-secondary font-medium">Custom:</span>
            <input
              type="date"
              value={customDate}
              onChange={(e) => {
                setCustomDate(e.target.value);
                setDateFilter('custom');
              }}
              className="bg-transparent text-xs font-semibold text-forest-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="text-xs text-brandText-secondary">
          Showing <strong className="text-forest-900">{filteredOrders.length}</strong> of{' '}
          {orders.length} total orders
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredOrders}
        isLoading={isLoading}
        searchKey="customerName"
        searchPlaceholder="Search by customer name, phone, order ID..."
        filterOptions={filterOptions}
        filterKey="status"
        getRowClassName={(row) =>
          ['CANCELLED', 'REJECTED'].includes(row.status)
            ? 'bg-rose-50/70 hover:bg-rose-100/60 border-l-4 border-l-rose-500'
            : ''
        }
        onRowClick={(row) => setSelectedOrder(row)}
      />

      <Drawer
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Order Details: ${selectedOrder?.id}`}
        subtitle={`Placed on ${formatOrderDateTimeIST(
          selectedOrder?.placedAt || selectedOrder?.createdAt,
          '—'
        )}`}
        footer={
          <div className="flex items-center justify-between gap-3 w-full">
            {!['CANCELLED', 'REJECTED'].includes(selectedOrder?.status) ? (
              <button
                onClick={() => handleDownloadInvoice(selectedOrder)}
                className="px-3.5 py-2 border border-brandBorder-subtle rounded-xl text-xs font-bold text-forest-800 hover:bg-forest-50 flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-4 h-4 text-forest-600" />
                <span>Download PDF Invoice</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                <XCircle className="w-4 h-4" />
                <span>Order Cancelled — Invoice Voided</span>
              </span>
            )}
            <div className="flex items-center gap-2">
              {(selectedOrder?.status === 'READY_FOR_PICKUP' ||
                selectedOrder?.status === 'RIDER_ASSIGNED') && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsAssignModalOpen(true)}
                  className="text-xs px-4"
                >
                  <Bike className="w-3.5 h-3.5 mr-1.5" />
                  <span>
                    {selectedOrder?.assignedRider ? 'Reassign Rider' : 'Assign Delivery Rider'}
                  </span>
                </Button>
              )}

              {['PENDING_PHARMACY_REVIEW', 'ACCEPTED', 'PREPARING'].includes(
                selectedOrder?.status
              ) && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Waiting for Pharmacy to Pack</span>
                </span>
              )}

              {selectedOrder?.status === 'DELIVERED' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Delivered to Customer</span>
                </span>
              )}
            </div>
          </div>
        }
      >
        {selectedOrder && (
          <div className="space-y-6">
            {['CANCELLED', 'REJECTED'].includes(selectedOrder.status) ? (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-rose-800 tracking-wider">
                    Order Cancelled by{' '}
                    {selectedOrder.cancelledByLabel ||
                      (selectedOrder.cancelledByRole === 'RIDER'
                        ? 'Rider'
                        : selectedOrder.cancelledByRole === 'SUPER_ADMIN'
                          ? 'Admin'
                          : 'Patient')}
                    {selectedOrder.cancelledByName ? ` (${selectedOrder.cancelledByName})` : ''} — Voided
                  </p>
                  <div className="mt-1">
                    <StatusBadge status={selectedOrder.status} />
                  </div>
                  {selectedOrder.cancelReason && (
                    <p className="text-[11px] text-rose-800 pt-1">
                      Reason: <strong>{selectedOrder.cancelReason}</strong>
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold text-rose-800 tracking-wider">
                    Wallet / Billable
                  </p>
                  <p className="text-xs font-mono line-through text-rose-400">
                    ₹{selectedOrder.total.toFixed(2)}
                  </p>
                  <p className="text-lg font-extrabold text-rose-700">₹0.00</p>
                </div>
              </div>
            ) : (
              <>
                <div className="p-4 rounded-2xl bg-forest-50/60 border border-forest-100 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-forest-800 tracking-wider">
                      Current Status
                    </p>
                    <div className="mt-1">
                      <StatusBadge status={selectedOrder.status} />
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase font-bold text-forest-800 tracking-wider">
                      Total Billable
                    </p>
                    <p className="text-lg font-extrabold text-forest-900">
                      ₹{selectedOrder.total.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 p-3.5 bg-surface-warm rounded-2xl border border-brandBorder-subtle text-xs">
                  <div>
                    <p className="text-[10px] font-bold text-brandText-secondary uppercase">
                      Pharmacy Pickup QR Code
                    </p>
                    <p className="font-mono font-bold text-forest-800 mt-0.5 break-all">
                      {selectedOrder.pickupQrCode || (
                        <span className="text-brandText-muted font-normal italic">
                          Generated upon rider assignment
                        </span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-brandText-secondary uppercase">
                      Customer Delivery OTP
                    </p>
                    <p className="font-mono font-bold text-emerald-700 text-sm mt-0.5">
                      {selectedOrder.deliveryOtp}
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* Database Milestone Timestamps */}
            <OrderTimestampsStrip order={selectedOrder} />

            <div className="space-y-2">
              <h3 className="font-heading font-bold text-xs text-forest-900 uppercase tracking-wider">
                Customer & Delivery Address
              </h3>
              <div className="p-3.5 rounded-xl border border-brandBorder-subtle bg-surface-pure space-y-1.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-forest-900">
                  <User className="w-3.5 h-3.5 text-forest-600" />
                  <span>{selectedOrder.customerName}</span>
                </div>
                <div className="flex items-center gap-2 text-brandText-secondary">
                  <Phone className="w-3.5 h-3.5 text-brandText-muted" />
                  <span>{selectedOrder.customerPhone}</span>
                </div>
                <div className="flex items-start gap-2 text-brandText-secondary pt-1">
                  <MapPin className="w-3.5 h-3.5 text-brandText-muted flex-shrink-0 mt-0.5" />
                  <div>
                    <p>{selectedOrder.address}</p>
                    {(selectedOrder.area || selectedOrder.landmark) && (
                      <p className="text-[11px] text-brandText-muted mt-0.5">
                        {[selectedOrder.area ? `Area: ${selectedOrder.area}` : '', selectedOrder.landmark ? `Landmark: ${selectedOrder.landmark}` : '']
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl border border-brandBorder-subtle bg-surface-pure space-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-forest-800 font-bold">
                  <Building2 className="w-3.5 h-3.5 text-forest-600" />
                  <span>Fulfillment Pharmacy</span>
                </div>
                <p className="font-semibold text-brandText-main">{selectedOrder.pharmacyName}</p>
                <p className="text-[11px] text-brandText-secondary">
                  {selectedOrder.pharmacyAddress}
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-brandBorder-subtle bg-surface-pure space-y-1 text-xs">
                <div className="flex items-center gap-1.5 text-forest-800 font-bold">
                  <Bike className="w-3.5 h-3.5 text-forest-600" />
                  <span>Dispatch Rider</span>
                </div>
                {selectedOrder.assignedRider ? (
                  <>
                    <p className="font-semibold text-brandText-main">
                      {selectedOrder.assignedRider.name}
                    </p>
                    <p className="text-[11px] text-brandText-secondary">
                      {selectedOrder.assignedRider.phone || 'Active Partner'}
                    </p>
                  </>
                ) : (
                  <p className="text-amber-700 font-medium">No rider assigned yet</p>
                )}
              </div>
            </div>

            {selectedOrder.hasPrescription && (
              <div className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/50 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-purple-900">
                    <FileText className="w-4 h-4 text-purple-600" />
                    <span>Doctor's Prescription</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      selectedOrder.isPrescriptionVerified
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {selectedOrder.isPrescriptionVerified ? 'Verified' : 'Pending Verification'}
                  </span>
                </div>

                {selectedOrder.doctorName && (
                  <p className="text-[11px] text-purple-800">
                    <span className="font-semibold">Prescribing Doctor:</span> {selectedOrder.doctorName}
                  </p>
                )}
                {selectedOrder.patientNote && (
                  <p className="text-[11px] text-purple-700 italic">
                    "{selectedOrder.patientNote}"
                  </p>
                )}

                {selectedOrder.prescriptionFileUrl && (
                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewRxOrder(selectedOrder)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors shadow-sm"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Prescription Document</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="font-heading font-bold text-xs text-forest-900 uppercase tracking-wider">
                Order Items ({selectedOrder.items.length})
              </h3>
              <div className="border border-brandBorder-subtle rounded-xl overflow-hidden divide-y divide-brandBorder-subtle text-xs">
                {selectedOrder.items.length > 0 ? (
                  selectedOrder.items.map((item, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-forest-900">{item.name}</p>
                        <p className="text-[11px] text-brandText-muted">
                          {item.form} &bull; Qty: {item.qty} {Number(item.price) > 0 && `(₹${Number(item.price).toFixed(2)} each)`}
                        </p>
                      </div>
                      <span className="font-bold text-forest-800">
                        ₹{(Number(item.lineTotal || (item.price * item.qty)) || 0).toFixed(2)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-brandText-muted">
                    Prescription items verified by pharmacy
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-heading font-bold text-xs text-forest-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-forest-600" />
                  <span>Itemized Bill Breakdown</span>
                </h3>
                <span className="text-[10px] font-mono text-brandText-secondary uppercase">
                  Rule Engine Verified
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-surface-warm border border-brandBorder-subtle space-y-1.5 text-xs font-mono">
                <div className="flex justify-between text-brandText-secondary">
                  <span>Total MRP / Subtotal:</span>
                  <span>₹{selectedOrder.subtotal.toFixed(2)}</span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Discount Applied:</span>
                    <span>-₹{selectedOrder.discount.toFixed(2)}</span>
                  </div>
                )}
                {(Number(selectedOrder.coinDiscount || 0) > 0 || Number(selectedOrder.coinsUsed || 0) > 0) && (() => {
                  const cd = Number(selectedOrder.coinDiscount || 0) || (Number(selectedOrder.coinsUsed || 0) / 100);
                  const cu = Number(selectedOrder.coinsUsed || Math.round(cd * 100));
                  return (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Oshud Coins Redeemed ({cu.toLocaleString('en-IN')} Coins):</span>
                      <span>-₹{cd.toFixed(2)}</span>
                    </div>
                  );
                })()}
                <div className="flex justify-between text-brandText-secondary">
                  <span>Packaging Charges (Fixed):</span>
                  <span>+₹{selectedOrder.packagingFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-brandText-secondary">
                  <span>Platform Fee (Tiered):</span>
                  <span>+₹{selectedOrder.platformFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-brandText-secondary">
                  <span>Delivery Charges:</span>
                  <span>
                    {selectedOrder.deliveryFee > 0
                      ? `+₹${selectedOrder.deliveryFee.toFixed(2)}`
                      : 'FREE'}
                  </span>
                </div>
                <div className="border-t border-brandBorder-subtle pt-2 flex justify-between font-bold text-forest-900 text-sm">
                  <span>NET AMOUNT PAYABLE:</span>
                  {['CANCELLED', 'REJECTED'].includes(selectedOrder.status) ? (
                    <span className="text-rose-700">
                      <span className="line-through text-rose-400 mr-2 font-normal">
                        ₹{selectedOrder.total.toFixed(2)}
                      </span>
                      ₹0.00 (Cancelled)
                    </span>
                  ) : (
                    <span className="text-forest-800">₹{selectedOrder.total.toFixed(2)}</span>
                  )}
                </div>
                <div className="flex justify-between text-[11px] text-brandText-secondary pt-1 border-t border-dashed border-brandBorder-subtle font-sans">
                  <span>
                    Payment Mode: <strong>{selectedOrder.paymentMethod || 'COD'}</strong>
                  </span>
                  <span>
                    Status:{' '}
                    <strong className="text-forest-700">
                      {selectedOrder.paymentStatus || 'PENDING'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {selectedOrder.hasPrescription && (
              <div className="p-3.5 rounded-xl border border-purple-200 bg-purple-50/50 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-purple-900">
                    <FileText className="w-4 h-4 text-purple-600" />
                    <span>Doctor's Prescription</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      selectedOrder.isPrescriptionVerified
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {selectedOrder.isPrescriptionVerified ? 'Verified' : 'Pending Verification'}
                  </span>
                </div>

                {selectedOrder.doctorName && (
                  <p className="text-[11px] text-purple-800">
                    <span className="font-semibold">Prescribing Doctor:</span> {selectedOrder.doctorName}
                  </p>
                )}
                {selectedOrder.patientNote && (
                  <p className="text-[11px] text-purple-700 italic">
                    "{selectedOrder.patientNote}"
                  </p>
                )}

                {selectedOrder.prescriptionFileUrl && (
                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewRxOrder(selectedOrder)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-purple-600 text-white hover:bg-purple-700 transition-colors shadow-sm"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Prescription Document</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="font-heading font-bold text-xs text-forest-900 uppercase tracking-wider">
                6-Step Progression Timeline
              </h3>
              <div className="border border-brandBorder-subtle rounded-xl p-4 bg-surface-pure space-y-3">
                {selectedOrder.timeline.map((step, idx) => (
                  <div key={idx} className="flex items-center gap-3 text-xs">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        step.completed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {step.completed ? '✓' : idx + 1}
                    </span>
                    <span
                      className={`font-medium ${
                        step.completed ? 'text-forest-900 font-bold' : 'text-brandText-muted'
                      }`}
                    >
                      {step.status}
                    </span>
                    <span className="ml-auto text-[11px] text-brandText-muted">{step.time}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={() => setIsAssignModalOpen(false)}
          />
          <div className="relative bg-surface-pure rounded-3xl max-w-md w-full p-6 shadow-floating border border-brandBorder-subtle z-10 space-y-5">
            <div>
              <h3 className="font-heading font-bold text-lg text-forest-900">
                Dispatch Order to Rider
              </h3>
              <p className="text-xs text-brandText-secondary mt-0.5">
                Assign Order{' '}
                <span className="font-mono font-bold text-forest-800">{selectedOrder?.id}</span> to
                an active delivery partner registered in the database.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-forest-800">
                Select Available Rider ({riders.length} registered)
              </label>

              {riders.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 text-center space-y-2">
                  <AlertCircle className="w-5 h-5 text-amber-600 mx-auto" />
                  <p className="font-bold">No registered riders found in database.</p>
                  <p className="text-[11px]">
                    Create rider accounts in the Admin Staff Management tab to dispatch deliveries.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {riders.map((r) => (
                    <label
                      key={r.id}
                      className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                        selectedRiderId === r.id
                          ? 'border-forest-600 bg-forest-50/80 shadow-sm'
                          : 'border-brandBorder-subtle hover:bg-forest-50/30'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="riderChoice"
                          value={r.id}
                          checked={selectedRiderId === r.id}
                          onChange={() => setSelectedRiderId(r.id)}
                          className="text-forest-600 focus:ring-forest-500"
                        />
                        <div>
                          <p className="font-bold text-forest-900">{r.name}</p>
                          <p className="text-[11px] text-brandText-secondary">
                            {r.phone} &bull; {r.vehicle}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          r.isOnline
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {r.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsAssignModalOpen(false)}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!selectedRiderId || isAssigning}
                isLoading={isAssigning}
                onClick={handleAssignRiderSubmit}
                className="text-xs px-5"
              >
                Confirm Assignment
              </Button>
            </div>
          </div>
        </div>
      )}
      {previewRxOrder && previewRxOrder.prescriptionFileUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div
            className="fixed inset-0 bg-forest-950/80 backdrop-blur-sm"
            onClick={() => setPreviewRxOrder(null)}
          />
          <div className="relative bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 z-10 space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-violet-700" />
                <div>
                  <h3 className="font-heading font-extrabold text-base text-forest-900">
                    Prescription Verification: Order {previewRxOrder.id}
                  </h3>
                  <p className="text-[11px] text-brandText-secondary">
                    Patient: {previewRxOrder.customerName} ({previewRxOrder.customerPhone || 'Direct Order'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRxOrder(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 max-h-[60vh] flex items-center justify-center p-2">
              {previewRxOrder.prescriptionFileUrl.endsWith('.pdf') ? (
                <iframe
                  src={previewRxOrder.prescriptionFileUrl}
                  title="Prescription PDF"
                  className="w-full h-[50vh] rounded-xl"
                />
              ) : (
                <img
                  src={previewRxOrder.prescriptionFileUrl}
                  alt="Prescription Document"
                  className="max-h-[58vh] max-w-full object-contain rounded-xl shadow-xs"
                />
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <a
                href={previewRxOrder.prescriptionFileUrl}
                target="_blank"
                rel="noreferrer"
                download
                className="text-xs font-bold text-forest-800 hover:text-forest-900 flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-xl hover:bg-slate-50 shadow-2xs"
              >
                <Download className="w-3.5 h-3.5 text-forest-600" />
                <span>Download Document</span>
              </a>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewRxOrder(null)}
                className="text-xs font-semibold"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminOrdersPage;
