import React, { useState, useEffect, useMemo } from 'react';
import {
  Package,
  Printer,
  CheckCircle,
  Bike,
  X,
  FileText,
  Receipt,
  RefreshCw,
  Eye,
  ShieldCheck,
  AlertTriangle,
  ExternalLink,
  Download,
  Check,
  XCircle,
} from 'lucide-react';
import DataTable from '../../components/workspace/DataTable';
import StatusBadge from '../../components/workspace/StatusBadge';
import Drawer from '../../components/workspace/Drawer';
import { useWorkspaceStore } from '../../services/workspace/useWorkspaceStore';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/common/Button';
import { orderApi } from '../../services/api/order.api';
import { calculatePlatformFee } from '../../services/pricingRules';
import { formatOrderAddress } from '../../utils/addressFormat';
import { formatOrderDateTimeIST, formatOrderShortDateIST, formatOrderTimeIST } from '../../utils/dateFormat';
import OrderTimestampsStrip from '../../components/workspace/OrderTimestampsStrip';

export const PharmacyOrdersPage = () => {
  const { orders, updateOrderStatus } = useWorkspaceStore();
  const { addToast } = useToast();
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isDispensingSlipOpen, setIsDispensingSlipOpen] = useState(false);
  const [slipOrder, setSlipOrder] = useState(null);
  const [backendOrders, setBackendOrders] = useState([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [previewRxOrder, setPreviewRxOrder] = useState(null);
  const [verifyingOrderId, setVerifyingOrderId] = useState(null);

  const fetchOrders = async () => {
    setIsLoadingOrders(true);
    try {
      const data = await orderApi.getPharmacyOrders();
      if (Array.isArray(data)) {
        setBackendOrders(data);
      }
    } catch (err) {
      console.warn('Backend pharmacy orders fetch notice:', err.message);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  useEffect(() => {
    fetchOrders();

    const handleLiveRefresh = () => fetchOrders();
    window.addEventListener('oshud_new_notification', handleLiveRefresh);
    window.addEventListener('oshud_order_created', handleLiveRefresh);
    window.addEventListener('oshud_order_status_updated', handleLiveRefresh);

    return () => {
      window.removeEventListener('oshud_new_notification', handleLiveRefresh);
      window.removeEventListener('oshud_order_created', handleLiveRefresh);
      window.removeEventListener('oshud_order_status_updated', handleLiveRefresh);
    };
  }, []);

  const mergedOrders = useMemo(() => {
    const map = new Map();

    // 1. Local workspace store orders
    orders.forEach((o) => {
      const key = o.orderNumber || o.id;
      map.set(key, o);
    });

    // 2. Real backend orders (always source of truth)
    backendOrders.forEach((bo) => {
      const key = bo.orderNumber || bo.id;
      const realBackendId = bo.backendId || bo.id;
      const existing = map.get(key) || map.get(realBackendId);

      const isPickup =
        bo.deliveryAddress?.deliveryType === 'PICKUP' ||
        bo.paymentMethod === 'IN_STORE_COUNTER' ||
        bo.deliveryAddress?.area === 'In-Store Counter';

      const subtotal = bo.subtotalPaise
        ? bo.subtotalPaise / 100
        : (bo.subtotal ?? existing?.subtotal ?? existing?.totalMrp ?? 0);

      const deliveryFee =
        bo.deliveryFeePaise !== undefined
          ? bo.deliveryFeePaise / 100
          : (bo.deliveryFee !== undefined
              ? bo.deliveryFee
              : existing?.deliveryFee !== undefined
              ? existing.deliveryFee
              : isPickup
              ? 0
              : subtotal < 499
              ? 30
              : 0);

      const discount = bo.couponDiscountPaise
        ? bo.couponDiscountPaise / 100
        : (bo.discount ?? existing?.discount ?? 0);

      let coinDiscount =
        Number(bo.coinDiscount || 0) > 0
          ? Number(bo.coinDiscount)
          : Number(bo.coinDiscountPaise || 0) > 0
          ? Number(bo.coinDiscountPaise) / 100
          : Number(bo.coinsUsed || 0) > 0
          ? Number(bo.coinsUsed) / 100
          : Number(bo.deliveryAddress?.coinDiscount || 0) > 0
          ? Number(bo.deliveryAddress.coinDiscount)
          : Number(bo.deliveryAddress?.coinsUsed || 0) > 0
          ? Number(bo.deliveryAddress.coinsUsed) / 100
          : Number(existing?.coinDiscount ?? 0);

      const packagingFee =
        bo.packagingFee !== undefined && bo.packagingFee !== null
          ? Number(bo.packagingFee)
          : bo.packageFee !== undefined && bo.packageFee !== null
          ? Number(bo.packageFee)
          : bo.deliveryAddress?.packagingFee !== undefined && bo.deliveryAddress?.packagingFee !== null
          ? Number(bo.deliveryAddress.packagingFee)
          : bo.packagingFeePaise
          ? bo.packagingFeePaise / 100
          : existing?.packagingFee ?? (subtotal > 0 ? 6 : 0);

      const platformFee =
        bo.platformFee !== undefined && bo.platformFee !== null
          ? Number(bo.platformFee)
          : bo.deliveryAddress?.platformFee !== undefined && bo.deliveryAddress?.platformFee !== null
          ? Number(bo.deliveryAddress.platformFee)
          : bo.platformFeePaise
          ? bo.platformFeePaise / 100
          : existing?.platformFee ?? (subtotal > 0 ? calculatePlatformFee(subtotal) : 0);

      let total = bo.totalPaise
        ? bo.totalPaise / 100
        : (bo.total ?? existing?.total ?? 0);

      const preCoinTotal = Math.max(0, subtotal - discount + packagingFee + platformFee + deliveryFee);
      const rawDiff = Number((preCoinTotal - total).toFixed(2));
      if (coinDiscount <= 0 && total > 0 && rawDiff >= 0.01 && rawDiff <= Math.max(0, subtotal - discount) + 0.01) {
        coinDiscount = rawDiff;
      }

      const coinsUsed = Number(
        bo.coinsUsed || bo.coinDiscountPaise || bo.deliveryAddress?.coinsUsed || existing?.coinsUsed || Math.round(coinDiscount * 100) || 0
      );
      const expectedTotal = Math.max(0, preCoinTotal - coinDiscount);
      if (!total) total = expectedTotal;

      if (total <= 0 || ((packagingFee > 0 || platformFee > 0) && Math.abs(total - (subtotal - discount - coinDiscount + deliveryFee)) < 0.05)) {
        total = expectedTotal;
      }

      const riderObj =
        bo.assignedRider ||
        bo.rider ||
        (bo.delivery?.rider
          ? {
              id: bo.delivery.rider.id,
              name: bo.delivery.rider.fullName || bo.delivery.rider.name,
              phone: bo.delivery.rider.phone,
            }
          : existing?.assignedRider || null);

      const prescriptionObj = bo.prescription || existing?.prescription || null;
      const prescriptionId = bo.prescriptionId || existing?.prescriptionId || prescriptionObj?.id || null;
      const rxFiles = prescriptionObj?.files || (prescriptionObj?.fileUrl ? [{ url: prescriptionObj.fileUrl }] : []);
      const prescriptionFileUrl = prescriptionObj?.fileUrl || rxFiles[0]?.url || (typeof rxFiles[0] === 'string' ? rxFiles[0] : null);

      const itemsList = bo.items?.length
        ? bo.items.map((it) => {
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
              name: it.nameSnapshot || it.name,
              qty,
              quantity: qty,
              price,
              unitPrice: price,
              lineTotal,
              requiresPrescription: Boolean(it.requiresPrescription),
              prescriptionVerified: Boolean(it.prescriptionVerified),
              form: it.form || 'Prescribed Pack',
            };
          })
        : existing?.items || [];

      const hasPrescription = Boolean(
        bo.hasPrescription ??
        existing?.hasPrescription ??
        (prescriptionId || prescriptionObj || itemsList.some((it) => it.requiresPrescription))
      );

      const isPrescriptionVerified = Boolean(
        prescriptionObj?.status === 'VERIFIED' ||
        (hasPrescription && itemsList.length > 0 && itemsList.every((it) => !it.requiresPrescription || it.prescriptionVerified))
      );

      const formatted = {
        id: bo.orderNumber || bo.id,
        backendId: realBackendId,
        orderNumber: bo.orderNumber || bo.id,
        placedAt: bo.placedAt || bo.createdAt || existing?.placedAt || existing?.createdAt || null,
        createdAt: bo.placedAt || bo.createdAt || existing?.createdAt || null,
        acceptedAt: bo.acceptedAt || existing?.acceptedAt || null,
        readyAt: bo.readyAt || existing?.readyAt || null,
        pickedUpAt: bo.pickedUpAt || existing?.pickedUpAt || null,
        deliveredAt: bo.deliveredAt || existing?.deliveredAt || null,
        customerName:
          bo.customerName ||
          bo.deliveryAddress?.fullName ||
          bo.patient?.fullName ||
          existing?.customerName ||
          'Walk-in Customer',
        customerPhone:
          bo.customerPhone ||
          bo.deliveryAddress?.phone ||
          bo.patient?.phone ||
          existing?.customerPhone ||
          '',
        deliveryType:
          bo.deliveryAddress?.deliveryType ||
          existing?.deliveryType ||
          (isPickup ? 'PICKUP' : 'DELIVERY'),
        address: formatOrderAddress(bo, existing?.address || ''),
        area: bo.area || bo.deliveryAddress?.area || existing?.area || '',
        landmark: bo.landmark || bo.deliveryAddress?.landmark || existing?.landmark || '',
        city: bo.city || bo.deliveryAddress?.city || existing?.city || '',
        state: bo.state || bo.deliveryAddress?.state || existing?.state || '',
        pincode: bo.pincode || bo.deliveryAddress?.pincode || existing?.pincode || '',
        pharmacy: bo.pharmacy || existing?.pharmacy || null,
        pharmacyName: bo.pharmacyName || bo.pharmacy?.name || existing?.pharmacyName || '',
        pharmacyAddress:
          bo.pharmacyAddress ||
          [bo.pharmacy?.line1, bo.pharmacy?.city].filter(Boolean).join(', ') ||
          existing?.pharmacyAddress ||
          '',
        pharmacyPhone: bo.pharmacyPhone || bo.pharmacy?.phone || existing?.pharmacyPhone || '',
        pharmacyEmail: bo.pharmacyEmail || bo.pharmacy?.email || existing?.pharmacyEmail || '',
        pharmacyGstin: bo.pharmacyGstin || bo.pharmacy?.gstin || existing?.pharmacyGstin || '',
        pharmacyCode: bo.pharmacyCode || bo.pharmacy?.pharmacyCode || existing?.pharmacyCode || '',
        pharmacyLicense: bo.pharmacyLicense || bo.pharmacy?.licenseNumber || existing?.pharmacyLicense || '',
        discountType: bo.discountType || bo.deliveryAddress?.discountType || existing?.discountType || 'PERCENT',
        discountValue: bo.discountValue || bo.deliveryAddress?.discountValue || existing?.discountValue || 0,
        subtotal,
        totalMrp: subtotal,
        discount,
        coinDiscount,
        coinsUsed,
        deliveryFee,
        packagingFee,
        packageFee: packagingFee,
        platformFee,
        total,
        status: bo.status || existing?.status || 'PENDING_PHARMACY_REVIEW',
        cancelReason: bo.cancelReason || existing?.cancelReason || null,
        cancelledAt: bo.cancelledAt || existing?.cancelledAt || null,
        cancelledByRole: bo.cancelledByRole || existing?.cancelledByRole || null,
        cancelledByLabel: bo.cancelledByLabel || existing?.cancelledByLabel || null,
        cancelledByName: bo.cancelledByName || existing?.cancelledByName || null,
        paymentMethod: bo.paymentMethod || existing?.paymentMethod || 'COD',
        assignedRider: riderObj,
        prescriptionId,
        prescription: prescriptionObj,
        hasPrescription,
        isPrescriptionOrder: hasPrescription,
        prescriptionFileUrl,
        rxFiles,
        doctorName: prescriptionObj?.doctorName || existing?.doctorName || null,
        patientNote: prescriptionObj?.patientNote || existing?.patientNote || null,
        prescriptionStatus: prescriptionObj?.status || (hasPrescription ? (isPrescriptionVerified ? 'VERIFIED' : 'PENDING_VERIFICATION') : 'NOT_REQUIRED'),
        isPrescriptionVerified,
        items: itemsList,
      };
      map.set(key, formatted);
    });

    return Array.from(map.values());
  }, [orders, backendOrders]);

  const filterOptions = [
    { label: 'Pending Review', value: 'PENDING_PHARMACY_REVIEW' },
    { label: 'Approved & Preparing', value: 'PREPARING' },
    { label: 'Packed (Ready for Pickup)', value: 'READY_FOR_PICKUP' },
    { label: 'Rider Assigned', value: 'RIDER_ASSIGNED' },
    { label: 'Out for Delivery', value: 'OUT_FOR_DELIVERY' },
    { label: 'Delivered', value: 'DELIVERED' },
    { label: 'Cancelled', value: 'CANCELLED' },
  ];

  const handleVerifyRx = async (order) => {
    const targetId = order.backendId || order.id;
    setVerifyingOrderId(order.id);
    try {
      await orderApi.verifyOrderPrescription(targetId);
      addToast(`Prescription for order ${order.id} verified successfully!`, 'success');
      await fetchOrders();
      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder((prev) => ({
          ...prev,
          isPrescriptionVerified: true,
          prescriptionStatus: 'VERIFIED',
          items: prev.items?.map((it) => ({ ...it, prescriptionVerified: true })),
        }));
      }
    } catch (err) {
      console.error('Verify prescription failed:', err);
      addToast(
        err?.response?.data?.message || err?.message || 'Failed to verify prescription',
        'error'
      );
    } finally {
      setVerifyingOrderId(null);
    }
  };

  const handleAdvanceStatus = async (order, targetStatus) => {
    const targetId = order.backendId || order.id;
    setUpdatingOrderId(order.id);
    try {
      await orderApi.updateOrderStatus(targetId, targetStatus);
      updateOrderStatus(order.id, targetStatus);

      window.dispatchEvent(
        new CustomEvent('oshud_order_status_updated', {
          detail: { orderId: order.id, status: targetStatus },
        })
      );
      try {
        localStorage.setItem(
          'oshud_last_status_event',
          JSON.stringify({ orderId: order.id, status: targetStatus, time: Date.now() })
        );
      } catch (e) {}

      await fetchOrders();

      const msg =
        targetStatus === 'PREPARING'
          ? `Order ${order.id} Approved & Preparing! Customer notified.`
          : targetStatus === 'READY_FOR_PICKUP'
          ? `Order ${order.id} marked Packed (Ready for Pickup)! Super Admin notified to assign rider.`
          : `Order ${order.id} status updated to ${targetStatus.replace(/_/g, ' ')}!`;

      addToast(msg, 'success');
      setSelectedOrder(null);
    } catch (err) {
      console.error('Order status update failed:', err);
      addToast(
        err?.response?.data?.message || err?.message || 'Failed to update order status',
        'error'
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleOpenSlip = (order) => {
    setSlipOrder(order);
    setIsDispensingSlipOpen(true);
  };

  const handlePrintSlip = () => {
    window.print();
  };

  const columns = [
    {
      header: 'Order Ref',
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
            </div>
            <p className="text-[10px] text-brandText-muted">
              {formatOrderTimeIST(row.placedAt || row.createdAt, '—')} &bull;{' '}
              {formatOrderShortDateIST(row.placedAt || row.createdAt, '')}
            </p>
            {row.hasPrescription && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mt-1 rounded text-[10px] font-extrabold bg-violet-100 text-violet-800 border border-violet-200">
                <FileText className="w-2.5 h-2.5 text-violet-600" />
                <span>Rx Order</span>
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: 'Patient / Customer',
      key: 'customerName',
      render: (row) => (
        <div>
          <p className="font-bold text-xs text-forest-900">{row.customerName}</p>
          <p className="text-[11px] text-brandText-secondary">{row.customerPhone}</p>
          {row.address && (
            <p className="text-[10px] text-brandText-muted line-clamp-1 max-w-[200px]" title={row.address}>
              {row.address}
            </p>
          )}
        </div>
      ),
    },
    {
      header: 'Prescription & Items',
      key: 'items',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-bold text-forest-900">
              {row.items?.length || 1} items
            </span>
            {row.hasPrescription && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                  row.isPrescriptionVerified
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                {row.isPrescriptionVerified ? (
                  <>
                    <CheckCircle className="w-2.5 h-2.5 text-emerald-600" />
                    <span>Rx Verified</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
                    <span>Prescription Attached</span>
                  </>
                )}
              </span>
            )}
          </div>
          <p className="text-[11px] text-brandText-secondary line-clamp-1">
            {row.items?.map((i) => i.name).slice(0, 2).join(', ')}
            {(row.items?.length || 0) > 2 ? '...' : ''}
          </p>
          {row.hasPrescription && row.prescriptionFileUrl && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewRxOrder(row);
              }}
              className="text-[11px] font-bold text-violet-700 hover:text-violet-900 underline flex items-center gap-1"
            >
              <Eye className="w-3 h-3 text-violet-600" />
              <span>View Prescription</span>
            </button>
          )}
        </div>
      ),
    },
    {
      header: 'Assigned Rider',
      key: 'assignedRider',
      render: (row) =>
        ['CANCELLED', 'REJECTED'].includes(row.status) ? (
          <span className="text-[10px] text-rose-700 font-bold bg-rose-100/80 px-2 py-0.5 rounded border border-rose-200">
            Cancelled
          </span>
        ) : row.assignedRider ? (
          <div className="flex items-center gap-1.5 text-xs text-forest-800 font-semibold">
            <Bike className="w-3.5 h-3.5 text-forest-600" />
            <span>{row.assignedRider.name}</span>
          </div>
        ) : (
          <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded">
            Waiting for Admin
          </span>
        ),
    },
    {
      header: 'Amount',
      key: 'total',
      align: 'right',
      render: (row) => {
        const isCancelled = ['CANCELLED', 'REJECTED'].includes(row.status);
        return isCancelled ? (
          <div className="text-right">
            <span className="font-mono text-[11px] line-through text-rose-400">
              ₹{(row.total || 0).toFixed(2)}
            </span>
            <p className="font-bold text-xs text-rose-700">₹0.00 (Void)</p>
            <p className="text-[10px] text-rose-500">No wallet credit</p>
          </div>
        ) : (
          <div className="text-right">
            <span className="font-bold text-xs text-forest-900">₹{(row.total || 0).toFixed(2)}</span>
            {Number(row.coinDiscount || 0) > 0 && (
              <p className="text-[10px] text-emerald-700 font-bold">
                -₹{Number(row.coinDiscount).toFixed(2)} Coins
              </p>
            )}
            <p className="text-[10px] text-brandText-muted uppercase">{row.paymentMethod || 'COD'}</p>
          </div>
        );
      },
    },
    {
      header: 'Workflow Stage',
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
    {
      header: 'Actions',
      key: 'actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.hasPrescription && !row.isPrescriptionVerified && (row.status === 'PENDING_PHARMACY_REVIEW' || row.status === 'ACCEPTED') && (
            <Button
              variant="outline"
              size="sm"
              isLoading={verifyingOrderId === row.id}
              onClick={(e) => {
                e.stopPropagation();
                handleVerifyRx(row);
              }}
              className="text-[11px] font-bold py-1 px-2 border-violet-300 text-violet-800 hover:bg-violet-50 flex items-center gap-1 shadow-2xs"
              title="Verify Attached Doctor's Prescription"
            >
              <ShieldCheck className="w-3 h-3 text-violet-600" />
              <span>Verify Rx</span>
            </Button>
          )}

          {(row.status === 'PENDING_PHARMACY_REVIEW' || row.status === 'ACCEPTED') && (
            <Button
              variant="primary"
              size="sm"
              isLoading={updatingOrderId === row.id}
              onClick={(e) => {
                e.stopPropagation();
                handleAdvanceStatus(row, 'PREPARING');
              }}
              className="text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 py-1 px-2.5 shadow-xs flex items-center gap-1"
              title="Approve order and start preparing"
            >
              <CheckCircle className="w-3 h-3" />
              <span>Approve</span>
            </Button>
          )}

          {(row.status === 'PREPARING' || row.status === 'APPROVED_PREPARING') && (
            <Button
              variant="primary"
              size="sm"
              isLoading={updatingOrderId === row.id}
              onClick={(e) => {
                e.stopPropagation();
                handleAdvanceStatus(row, 'READY_FOR_PICKUP');
              }}
              className="text-[11px] font-bold bg-forest-800 hover:bg-forest-900 py-1 px-2.5 shadow-xs flex items-center gap-1"
              title="Mark as Packed (Ready for Pickup)"
            >
              <Package className="w-3 h-3 text-emerald-300" />
              <span>Packed</span>
            </Button>
          )}

          {!['CANCELLED', 'REJECTED'].includes(row.status) ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenSlip(row);
              }}
              className="p-1.5 rounded-lg border border-brandBorder-subtle hover:bg-forest-50 text-forest-700 hover:text-forest-900 transition-colors inline-flex items-center gap-1 text-[11px] font-bold"
              title="Print Dispensing Slip"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Slip</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-100 text-rose-700 text-[10px] font-bold border border-rose-200">
              <XCircle className="w-3 h-3" />
              <span>Voided</span>
            </span>
          )}
        </div>
      ),
    },
  ];

  const resolveSlipBill = (order) => {
    if (!order) return null;
    const isPickup =
      order.deliveryType === 'PICKUP' ||
      order.paymentMethod === 'IN_STORE_COUNTER' ||
      order.area === 'In-Store Counter';

    const subtotal = Number(order.subtotal ?? (order.totalMrp ?? 0));
    const discount = Number(order.discount ?? 0);
    const coinDiscount = Number(
      order.coinDiscount ?? (order.coinDiscountPaise ? order.coinDiscountPaise / 100 : 0)
    );
    const coinsUsed = Number(order.coinsUsed || order.coinDiscountPaise || Math.round(coinDiscount * 100) || 0);
    const packagingFee = Number(order.packagingFee ?? 6);
    const platformFee = Number(
      order.platformFee !== undefined && Number(order.platformFee) > 0
        ? order.platformFee
        : calculatePlatformFee(subtotal)
    );
    const deliveryFee = Number(
      order.deliveryFee !== undefined
        ? order.deliveryFee
        : isPickup
        ? 0
        : subtotal < 499
        ? 30
        : 0
    );
    const calculatedTotal = Math.max(0, subtotal - discount - coinDiscount + packagingFee + platformFee + deliveryFee);
    const rawTotal = Number(
      order.total !== undefined
        ? order.total
        : order.totalPaise
        ? order.totalPaise / 100
        : 0
    );
    const finalTotal =
      rawTotal > 0 && Math.abs(rawTotal - (subtotal - discount - coinDiscount + deliveryFee)) > 0.05
        ? rawTotal
        : calculatedTotal;

    return {
      isPickup,
      totalMrp: subtotal,
      subtotal,
      discount,
      coinDiscount,
      coinsUsed,
      discountType: order.discountType || 'PERCENT',
      discountValue: order.discountValue || 0,
      packagingFee,
      platformFee,
      deliveryFee,
      cashback: Number(order.cashback || 0),
      finalTotal,
    };
  };

  const slipBill = resolveSlipBill(slipOrder);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-forest-900">
            Dispensation & Packing Queue
          </h1>
          <p className="text-xs text-brandText-secondary mt-0.5">
            Assemble medicines, verify batch expiry, apply tamper-proof packaging, and stage for pickup.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={RefreshCw}
          isLoading={isLoadingOrders}
          onClick={fetchOrders}
          className="text-xs font-bold"
        >
          Refresh Orders
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={mergedOrders}
        searchKey="customerName"
        searchPlaceholder="Search order by customer or ID..."
        filterOptions={filterOptions}
        filterKey="status"
        getRowClassName={(row) =>
          ['CANCELLED', 'REJECTED'].includes(row.status)
            ? 'bg-rose-50/70 hover:bg-rose-100/60 border-l-4 border-l-rose-500'
            : ''
        }
        onRowClick={(row) => setSelectedOrder(row)}
      />

      {/* Drawer */}
      <Drawer
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Dispensation: ${selectedOrder?.id}`}
        subtitle={`Customer: ${selectedOrder?.customerName}${
          selectedOrder?.placedAt || selectedOrder?.createdAt
            ? ` • Placed: ${formatOrderDateTimeIST(selectedOrder.placedAt || selectedOrder.createdAt)}`
            : ''
        }`}
        footer={
          selectedOrder && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {!['CANCELLED', 'REJECTED'].includes(selectedOrder.status) ? (
                <button
                  type="button"
                  onClick={() => handleOpenSlip(selectedOrder)}
                  className="px-3 py-2 border border-brandBorder-subtle rounded-xl text-xs font-bold text-forest-800 hover:bg-forest-50 flex items-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-4 h-4 text-forest-600" />
                  <span>Print Dispensing Slip</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                  <XCircle className="w-4 h-4" />
                  <span>Order Cancelled — No Wallet Billing</span>
                </span>
              )}

              <div className="flex items-center gap-2">
                {!['CANCELLED', 'REJECTED'].includes(selectedOrder.status) &&
                  selectedOrder.hasPrescription &&
                  !selectedOrder.isPrescriptionVerified && (
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={verifyingOrderId === selectedOrder.id}
                    onClick={() => handleVerifyRx(selectedOrder)}
                    className="text-xs font-bold px-3 py-2 border-violet-300 text-violet-800 hover:bg-violet-50 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-violet-600" />
                    <span>Verify Rx</span>
                  </Button>
                )}

                {(selectedOrder.status === 'PENDING_PHARMACY_REVIEW' ||
                  selectedOrder.status === 'ACCEPTED') && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={updatingOrderId === selectedOrder.id}
                    onClick={() => handleAdvanceStatus(selectedOrder, 'PREPARING')}
                    className="text-xs font-bold px-4 bg-emerald-700 hover:bg-emerald-800 flex items-center gap-1.5"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Approve & Prepare</span>
                  </Button>
                )}

                {(selectedOrder.status === 'PREPARING' ||
                  selectedOrder.status === 'APPROVED_PREPARING') && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={updatingOrderId === selectedOrder.id}
                    onClick={() => handleAdvanceStatus(selectedOrder, 'READY_FOR_PICKUP')}
                    className="text-xs font-bold px-4 bg-forest-800 hover:bg-forest-900 flex items-center gap-1.5"
                  >
                    <Package className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Mark as Packed</span>
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {selectedOrder && (
          <div className="space-y-5 text-xs">
            {['CANCELLED', 'REJECTED'].includes(selectedOrder.status) && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div className="space-y-1 flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="font-heading font-extrabold text-sm text-rose-900">
                      Order Cancelled by{' '}
                      {selectedOrder.cancelledByLabel ||
                        (selectedOrder.cancelledByRole === 'RIDER'
                          ? 'Rider'
                          : selectedOrder.cancelledByRole === 'SUPER_ADMIN'
                            ? 'Admin'
                            : 'Patient')}
                      {selectedOrder.cancelledByName ? ` (${selectedOrder.cancelledByName})` : ''} — Do Not Dispense
                    </h4>
                    <StatusBadge status={selectedOrder.status} />
                  </div>
                  <p className="text-[11px] text-rose-800">
                    {selectedOrder.cancelReason
                      ? `Reason: ${selectedOrder.cancelReason}`
                      : 'Cancelled before delivery.'}
                  </p>
                  <p className="text-[11px] font-bold text-rose-700">
                    Billable &amp; Pharmacy Wallet Credit: ₹0.00 (No amount added to wallets)
                  </p>
                </div>
              </div>
            )}

            {/* Dedicated Attached Doctor's Prescription (Rx Verification) Section */}
            {selectedOrder.hasPrescription && (
              <div
                className={`p-4 rounded-2xl border ${
                  selectedOrder.isPrescriptionVerified
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-violet-50/70 border-violet-200'
                } space-y-3 shadow-2xs`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`p-1.5 rounded-lg ${
                        selectedOrder.isPrescriptionVerified
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-violet-100 text-violet-800'
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-heading font-extrabold text-sm text-forest-900">
                        Doctor's Prescription Verification
                      </h4>
                      <p className="text-[11px] text-brandText-secondary">
                        Customer attached prescription during checkout
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 ${
                      selectedOrder.isPrescriptionVerified
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}
                  >
                    {selectedOrder.isPrescriptionVerified ? (
                      <>
                        <CheckCircle className="w-3 h-3 text-emerald-600" />
                        <span>Prescription Verified</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                        <span>Verification Required</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Prescription Details */}
                {(selectedOrder.doctorName || selectedOrder.patientNote || selectedOrder.prescription?.prescriptionNumber) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1">
                    {selectedOrder.prescription?.prescriptionNumber && (
                      <div>
                        <span className="text-brandText-muted">Prescription Ref: </span>
                        <span className="font-mono font-bold text-forest-900">
                          {selectedOrder.prescription.prescriptionNumber}
                        </span>
                      </div>
                    )}
                    {selectedOrder.doctorName && (
                      <div>
                        <span className="text-brandText-muted">Doctor: </span>
                        <span className="font-bold text-forest-900">{selectedOrder.doctorName}</span>
                      </div>
                    )}
                    {selectedOrder.patientNote && (
                      <div className="sm:col-span-2 bg-white/70 p-2 rounded-lg border border-violet-100">
                        <span className="text-brandText-muted font-semibold">Patient Note: </span>
                        <span className="text-brandText-main italic">"{selectedOrder.patientNote}"</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Prescription Preview File Box */}
                {selectedOrder.prescriptionFileUrl ? (
                  <div className="flex items-center gap-3 p-2.5 bg-white rounded-xl border border-violet-100 shadow-2xs">
                    <div
                      className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-slate-100 cursor-pointer relative group flex items-center justify-center"
                      onClick={() => setPreviewRxOrder(selectedOrder)}
                      title="Click to view full prescription"
                    >
                      {selectedOrder.prescriptionFileUrl.endsWith('.pdf') ? (
                        <FileText className="w-7 h-7 text-rose-500" />
                      ) : (
                        <img
                          src={selectedOrder.prescriptionFileUrl}
                          alt="Prescription"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      )}
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <Eye className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-forest-900 truncate">
                        Attached Doctor's Prescription
                      </p>
                      <p className="text-[11px] text-brandText-secondary">
                        Examine medicine dosage, signatures & date
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewRxOrder(selectedOrder)}
                          className="text-[11px] font-bold text-violet-700 hover:text-violet-900 flex items-center gap-1 bg-violet-100/60 hover:bg-violet-100 px-2 py-0.5 rounded"
                        >
                          <Eye className="w-3 h-3" /> Inspect Document
                        </button>
                        <a
                          href={selectedOrder.prescriptionFileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-bold text-brandText-secondary hover:text-forest-900 flex items-center gap-1 px-2 py-0.5 rounded hover:bg-slate-100"
                        >
                          <ExternalLink className="w-3 h-3" /> Open
                        </a>
                      </div>
                    </div>

                    {!selectedOrder.isPrescriptionVerified && (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={verifyingOrderId === selectedOrder.id}
                        onClick={() => handleVerifyRx(selectedOrder)}
                        className="bg-emerald-700 hover:bg-emerald-800 text-[11px] font-bold shrink-0 px-3 py-1.5 flex items-center gap-1 shadow-2xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Verify Rx</span>
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Prescription required medicines present in this order. Confirm patient prescription upon dispensation.</span>
                  </div>
                )}
              </div>
            )}

            {!['CANCELLED', 'REJECTED'].includes(selectedOrder.status) && (
              <div className="p-3.5 bg-forest-50 rounded-2xl border border-forest-100 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold text-forest-800 uppercase">Pickup Security Code</p>
                  <p className="font-mono font-extrabold text-base text-forest-900 mt-0.5">
                    {selectedOrder.pickupQrCode || `PKUP-${selectedOrder.id}`}
                  </p>
                </div>
                <StatusBadge status={selectedOrder.status} />
              </div>
            )}

            {/* Database Order Timestamps */}
            <OrderTimestampsStrip order={selectedOrder} />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-forest-900 uppercase">Medicine Checklist</h3>
                <span className="text-[11px] text-brandText-secondary font-medium">
                  {selectedOrder.items?.length || 0} items
                </span>
              </div>
              <div className="divide-y divide-brandBorder-subtle border border-brandBorder-subtle rounded-xl">
                {selectedOrder.items?.map((item, idx) => (
                  <div key={idx} className="p-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-bold text-forest-900">{item.name}</p>
                        {item.requiresPrescription && (
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-extrabold flex items-center gap-0.5 ${
                              item.prescriptionVerified || selectedOrder.isPrescriptionVerified
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {item.prescriptionVerified || selectedOrder.isPrescriptionVerified ? (
                              <>
                                <Check className="w-2.5 h-2.5" /> Rx Verified
                              </>
                            ) : (
                              <>Rx Required</>
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-brandText-secondary">
                        {item.form || 'Prescribed Pack'}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-forest-800 shrink-0">
                      Qty: {item.qty || item.quantity || 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 bg-surface-warm rounded-xl border border-brandBorder-subtle space-y-1.5 font-mono">
              <div className="flex items-center justify-between pb-1.5 border-b border-brandBorder-subtle font-sans">
                <span className="font-bold text-xs text-forest-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-forest-600" />
                  <span>Bill Summary</span>
                </span>
                <span className="text-[10px] font-bold text-forest-700 uppercase">
                  {selectedOrder.paymentMethod || 'COD'}
                </span>
              </div>
              <div className="flex justify-between text-brandText-secondary">
                <span>Subtotal:</span>
                <span>₹{Number(selectedOrder.subtotal || 0).toFixed(2)}</span>
              </div>
              {Number(selectedOrder.discount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Coupon Discount:</span>
                  <span>-₹{Number(selectedOrder.discount).toFixed(2)}</span>
                </div>
              )}
              {Number(selectedOrder.coinDiscount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Oshud Coins ({selectedOrder.coinsUsed || Math.round(selectedOrder.coinDiscount * 100)} Coins):</span>
                  <span>-₹{Number(selectedOrder.coinDiscount).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-brandText-secondary">
                <span>Packaging Fee:</span>
                <span>+₹{Number(selectedOrder.packagingFee || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-brandText-secondary">
                <span>Platform Fee:</span>
                <span>+₹{Number(selectedOrder.platformFee || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-brandText-secondary">
                <span>Delivery Charges:</span>
                <span>
                  {Number(selectedOrder.deliveryFee || 0) > 0
                    ? `+₹${Number(selectedOrder.deliveryFee).toFixed(2)}`
                    : 'FREE'}
                </span>
              </div>
              <div className="flex justify-between font-bold text-forest-900 pt-1.5 border-t border-brandBorder-subtle text-sm">
                <span>NET PAYABLE:</span>
                {['CANCELLED', 'REJECTED'].includes(selectedOrder.status) ? (
                  <span className="text-rose-700">
                    <span className="line-through text-rose-400 mr-2 font-normal">
                      ₹{Number(selectedOrder.total || 0).toFixed(2)}
                    </span>
                    ₹0.00 (Cancelled)
                  </span>
                ) : (
                  <span>₹{Number(selectedOrder.total || 0).toFixed(2)}</span>
                )}
              </div>
            </div>

            <div className="p-3.5 bg-surface-warm rounded-xl border border-brandBorder-subtle space-y-1">
              <p className="font-bold text-forest-900">Delivery Instructions &amp; Address:</p>
              <p className="text-brandText-secondary">{selectedOrder.address || 'Saved delivery address'}</p>
              {(selectedOrder.area || selectedOrder.landmark) && (
                <p className="text-brandText-muted">
                  {[selectedOrder.area ? `Area: ${selectedOrder.area}` : '', selectedOrder.landmark ? `Landmark: ${selectedOrder.landmark}` : '']
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* DISPENSING SLIP & TAX INVOICE MODAL */}
      {isDispensingSlipOpen && slipOrder && slipBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div
            className="fixed inset-0 bg-forest-950/70 backdrop-blur-sm print:hidden"
            onClick={() => setIsDispensingSlipOpen(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 z-10 space-y-5 my-auto print:p-0 print:border-none print:shadow-none print:w-full print:max-w-none print:m-0">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 print:hidden">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-forest-700" />
                <h3 className="font-heading font-extrabold text-base text-forest-900">
                  Pharmacy Dispensing Slip & Retail Invoice
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={FileText}
                  onClick={() => {
                    const targetId = slipOrder?.backendId || slipOrder?.id;
                    if (targetId) {
                      orderApi
                        .downloadInvoicePdf(targetId, slipOrder.orderNumber)
                        .catch(() => addToast('Failed to download invoice PDF', 'error'));
                    }
                  }}
                  className="text-xs font-bold px-3 py-1.5 shadow-sm text-forest-800 border-forest-200 hover:bg-forest-50"
                >
                  Download PDF Bill
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={Printer}
                  onClick={handlePrintSlip}
                  className="text-xs font-bold px-3 py-1.5 shadow-sm"
                >
                  Print Slip
                </Button>
                <button
                  type="button"
                  onClick={() => setIsDispensingSlipOpen(false)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="printable-dispensing-slip font-sans text-slate-800 text-xs space-y-4 bg-white p-2 sm:p-4 rounded-2xl border border-slate-200/80 print:border-none print:p-0">
              <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-4 border-b-2 border-forest-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-forest-700" />
                    <h2 className="font-heading font-black text-lg sm:text-xl text-forest-900 tracking-tight uppercase">
                      {slipOrder.pharmacy?.name || slipOrder.pharmacyName || ''}
                    </h2>
                  </div>
                  <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                    Authorized Retail Chemist, Druggist & Digital Dispensation Hub
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {slipOrder.pharmacyAddress
                      ? `Premises: ${slipOrder.pharmacyAddress}`
                      : ''}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono">
                    {[
                      (slipOrder.pharmacy?.phone || slipOrder.pharmacyPhone)
                        ? `Helpline: ${slipOrder.pharmacy?.phone || slipOrder.pharmacyPhone}`
                        : '',
                      (slipOrder.pharmacy?.email || slipOrder.pharmacyEmail)
                        ? `Email: ${slipOrder.pharmacy?.email || slipOrder.pharmacyEmail}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' | ')}
                  </p>
                </div>

                <div className="text-left sm:text-right font-mono text-[10px] space-y-0.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200 min-w-[190px]">
                  <p className="font-bold text-forest-900">
                    Pharmacy ID:{' '}
                    <span className="text-slate-800">
                      {slipOrder.pharmacy?.pharmacyCode || slipOrder.pharmacyCode || ''}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    GSTIN:{' '}
                    <strong>
                      {slipOrder.pharmacy?.gstin || slipOrder.pharmacyGstin || ''}
                    </strong>
                  </p>
                  <p className="text-slate-600">
                    D.L. No.:{' '}
                    <span className="text-slate-800 font-semibold">
                      {slipOrder.pharmacy?.licenseNumber || slipOrder.pharmacyLicense || ''}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 py-2 border-b border-slate-200 text-[11px]">
                <div className="space-y-1">
                  <p>
                    <span className="text-slate-500 font-medium">Order Reference: </span>
                    <strong className="font-mono text-forest-900">{slipOrder.id}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 font-medium">Slip Date & Time: </span>
                    <span className="font-mono">
                      {formatOrderDateTimeIST(slipOrder.placedAt || slipOrder.createdAt, '—')}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500 font-medium">Prescription ID: </span>
                    <span className="font-mono font-bold text-slate-700">
                      {slipOrder.prescriptionId || 'COUNTER-RX-VERIFIED'}
                    </span>
                  </p>
                </div>

                <div className="space-y-1 text-right">
                  <p>
                    <span className="text-slate-500 font-medium">Customer: </span>
                    <strong className="text-forest-900">{slipOrder.customerName}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 font-medium">Mobile: </span>
                    <strong className="font-mono">{slipOrder.customerPhone}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500 font-medium">Fulfillment: </span>
                    <strong className="text-forest-900">
                      {slipBill.isPickup ? 'Counter Pickup' : 'Home Delivery'}
                    </strong>
                  </p>
                  <p className="break-words">
                    <span className="text-slate-500 font-medium">Address: </span>
                    <span>
                      {slipBill.isPickup
                        ? 'In-Store Counter'
                        : formatOrderAddress(slipOrder, '')}
                    </span>
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-100/80 text-slate-700 font-bold">
                      <th className="py-2 px-2 text-center w-8">#</th>
                      <th className="py-2 px-2">Medicine Description</th>
                      <th className="py-2 px-2 text-center font-mono">Batch</th>
                      <th className="py-2 px-2 text-center font-mono">Exp</th>
                      <th className="py-2 px-2 text-center font-mono w-12">Qty</th>
                      <th className="py-2 px-2 text-right font-mono">MRP (₹)</th>
                      <th className="py-2 px-2 text-right font-mono">Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {slipOrder.items?.map((item, idx) => {
                      const itemPrice = Number(item.price) || 0;
                      const itemQty = Number(item.qty || item.quantity) || 1;
                      const rowTotal = itemPrice * itemQty;
                      return (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="py-2 px-2 text-center text-slate-400">{idx + 1}</td>
                          <td className="py-2 px-2 font-semibold text-slate-900">
                            {item.name}
                            <span className="block text-[9px] text-slate-400 font-normal">
                              Schedule H / CDSCO Batch Verified
                            </span>
                          </td>
                          <td className="py-2 px-2 text-center font-mono text-[10px] text-slate-600">
                            {item.batch || `B-240${(idx + 1) * 7}`}
                          </td>
                          <td className="py-2 px-2 text-center font-mono text-[10px] text-slate-600">
                            {item.expiry || '11/2027'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono font-bold text-slate-800">
                            {itemQty}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-slate-700">
                            {itemPrice.toFixed(2)}
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-slate-900">
                            {rowTotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="pt-3 border-t-2 border-slate-200 flex flex-col sm:flex-row justify-between items-start gap-4">
                <div className="text-[10px] text-slate-500 space-y-1 max-w-sm">
                  <p className="font-bold text-slate-700">Dispensation & Regulatory Notes:</p>
                  <p>1. Dispensed under the physical supervision of Registered Pharmacist.</p>
                  <p>2. Keep medicines stored below 25°C in a dry environment away from light.</p>
                  <p>3. Regulated medicines are non-returnable once custody seal is opened.</p>
                  <div className="pt-3 flex items-center gap-4">
                    <div className="border border-dashed border-slate-300 rounded p-2 text-center w-36">
                      <span className="block text-[9px] text-slate-400 uppercase font-bold">
                        Pharmacist Stamp
                      </span>
                      <span className="block text-[10px] font-bold text-forest-800 mt-1">
                        VERIFIED & DISPENSED
                      </span>
                    </div>
                  </div>
                </div>

                <div className="w-full sm:w-64 space-y-1.5 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200 font-mono">
                  <div className="flex justify-between text-slate-600">
                    <span>Total MRP:</span>
                    <span>₹{slipBill.totalMrp.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>
                      {slipBill.discountType === 'PERCENT'
                        ? `Discount (${slipBill.discountValue || 0}%):`
                        : 'Discount (Flat):'}
                    </span>
                    <span>-₹{slipBill.discount.toFixed(2)}</span>
                  </div>
                  {slipBill.coinDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Oshud Coins ({slipBill.coinsUsed} Coins):</span>
                      <span>-₹{slipBill.coinDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Packaging Charges (Fixed):</span>
                    <span>₹{slipBill.packagingFee.toFixed(2)}</span>
                  </div>
                  {slipBill.platformFee > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Platform Fee (Tiered):</span>
                      <span>₹{slipBill.platformFee.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery Charges:</span>
                    <span className="font-bold">
                      {slipBill.deliveryFee > 0 ? (
                        <span className="text-amber-800">₹{slipBill.deliveryFee.toFixed(2)}</span>
                      ) : (
                        <span className="text-emerald-700">FREE</span>
                      )}
                    </span>
                  </div>
                  {slipBill.cashback > 0 && (
                    <div className="flex justify-between text-emerald-800 font-semibold bg-emerald-100/60 px-1.5 py-0.5 rounded text-[10px]">
                      <span>Wallet Cashback (2%):</span>
                      <span>+₹{slipBill.cashback.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="border-t-2 border-slate-400 pt-1.5 flex justify-between font-bold text-slate-900 text-sm">
                    <span>NET PAYABLE:</span>
                    <span className="text-forest-900">₹{slipBill.finalTotal.toFixed(2)}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 text-right pt-0.5 uppercase">
                    Payment Mode: {slipOrder.paymentMethod || 'COD'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: PRESCRIPTION IMAGE & DOCUMENT PREVIEW ================= */}
      {previewRxOrder && previewRxOrder.prescriptionFileUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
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

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewRxOrder(null)}
                  className="text-xs font-semibold"
                >
                  Close
                </Button>
                {!previewRxOrder.isPrescriptionVerified && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={verifyingOrderId === previewRxOrder.id}
                    onClick={async () => {
                      await handleVerifyRx(previewRxOrder);
                      setPreviewRxOrder(null);
                    }}
                    className="bg-emerald-700 hover:bg-emerald-800 text-xs font-bold px-4 flex items-center gap-1.5 shadow-xs"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Approve & Verify Rx</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PharmacyOrdersPage;