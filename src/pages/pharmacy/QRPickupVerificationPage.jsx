import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  QrCode,
  AlertCircle,
  Bike,
  Clock,
  ShieldCheck,
  RefreshCw,
  Search,
  Check,
  Package,
  CheckCircle2,
} from 'lucide-react';
import { useWorkspaceStore } from '../../services/workspace/useWorkspaceStore';
import { useToast } from '../../context/ToastContext';
import { deliveryApi } from '../../services/api/delivery.api';
import { orderApi } from '../../services/api/order.api';
import Button from '../../components/common/Button';

const DONE_STATUSES = ['PICKED_UP', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REJECTED'];

export const QRPickupVerificationPage = () => {
  const { handovers, recordHandover } = useWorkspaceStore();
  const { addToast } = useToast();

  const [backendOrders, setBackendOrders] = useState([]);
  const [isLoadingBackend, setIsLoadingBackend] = useState(false);
  const [completedOrderIds, setCompletedOrderIds] = useState(() => new Set());

  const fetchBackendOrders = async () => {
    setIsLoadingBackend(true);
    try {
      const data = await orderApi.getPharmacyOrders();
      const rawList = Array.isArray(data) ? data : data?.orders || [];
      setBackendOrders(rawList);
    } catch (err) {
      console.warn('Backend orders fetch notice in QR page:', err.message);
    } finally {
      setIsLoadingBackend(false);
    }
  };

  useEffect(() => {
    fetchBackendOrders();
    const handleLive = () => fetchBackendOrders();
    window.addEventListener('oshud_new_notification', handleLive);
    window.addEventListener('oshud_order_status_updated', handleLive);
    return () => {
      window.removeEventListener('oshud_new_notification', handleLive);
      window.removeEventListener('oshud_order_status_updated', handleLive);
    };
  }, []);

  // Single source of truth: ONLY real backend DB orders
  const normalizedOrders = useMemo(() => {
    return backendOrders.map((bo) => {
      const realBackendId = bo.backendId || bo.id;
      const riderObj =
        bo.assignedRider ||
        bo.rider ||
        (bo.delivery?.rider
          ? {
              id: bo.delivery.rider.id,
              name: bo.delivery.rider.fullName || bo.delivery.rider.name,
              phone: bo.delivery.rider.phone,
              vehicle: 'Express Courier Partner',
            }
          : null);

      return {
        id: bo.orderNumber || bo.id,
        backendId: realBackendId,
        orderNumber: bo.orderNumber || bo.id,
        customerName:
          bo.customerName || bo.deliveryAddress?.fullName || bo.patient?.fullName || 'Customer',
        customerPhone: bo.customerPhone || bo.deliveryAddress?.phone || bo.patient?.phone || '',
        address: bo.address || bo.deliveryAddress?.line1 || '',
        area: bo.area || bo.deliveryAddress?.area || '',
        total: bo.totalPaise ? bo.totalPaise / 100 : (bo.total ?? 0),
        status: bo.status,
        assignedRider: riderObj,
        items: (bo.items || []).map((it) => ({
          name: it.nameSnapshot || it.name,
          qty: it.quantity || it.qty || 1,
          quantity: it.quantity || it.qty || 1,
          price: it.unitPricePaise ? it.unitPricePaise / 100 : (it.price ?? 0),
        })),
      };
    });
  }, [backendOrders]);

  // Strictly show ONLY orders waiting for pickup (NEVER show picked-up / shipped / delivered orders)
  const readyOrders = useMemo(() => {
    return normalizedOrders.filter(
      (o) =>
        ['READY_FOR_PICKUP', 'RIDER_ASSIGNED'].includes(o.status) &&
        !DONE_STATUSES.includes(o.status) &&
        !completedOrderIds.has(o.id) &&
        !completedOrderIds.has(o.backendId)
    );
  }, [normalizedOrders, completedOrderIds]);

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [activeQrData, setActiveQrData] = useState(null);
  const [secondsRemaining, setSecondsRemaining] = useState(15 * 60);
  const [autoVerifiedNotice, setAutoVerifiedNotice] = useState(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [qrImgError, setQrImgError] = useState(false);
  const [isGeneratingQr, setIsGeneratingQr] = useState(false);

  const processedHandoversRef = useRef(new Set());

  useEffect(() => {
    if (readyOrders.length === 0) {
      setSelectedOrderId('');
      return;
    }
    if (!selectedOrderId || !readyOrders.find((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(readyOrders[0].id);
    }
  }, [readyOrders, selectedOrderId]);

  // 15-Minute Countdown Timer
  useEffect(() => {
    if (!activeQrData) return;
    const interval = setInterval(() => {
      const remainingSec = Math.max(0, Math.floor((activeQrData.expiresAt - Date.now()) / 1000));
      setSecondsRemaining(remainingSec);
      if (remainingSec <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [activeQrData]);

  // Poll backend every 2.5s while QR is open to detect real Rider scan
  useEffect(() => {
    if (!activeQrData) return;
    const pollInterval = setInterval(() => {
      fetchBackendOrders();
    }, 2500);
    return () => clearInterval(pollInterval);
  }, [activeQrData]);

  // Auto-detect when Rider scans the QR on their device and backend marks order SHIPPED / PICKED_UP
  useEffect(() => {
    if (!activeQrData?.order) return;
    const targetId = activeQrData.order.id;
    const targetBackendId = activeQrData.order.backendId;

    const matched = normalizedOrders.find(
      (o) => o.id === targetId || (targetBackendId && o.backendId === targetBackendId)
    );

    if (matched && DONE_STATUSES.includes(matched.status)) {
      if (!processedHandoversRef.current.has(targetId)) {
        processedHandoversRef.current.add(targetId);
        handleExecuteAutomatedHandover(matched, activeQrData.token);
      }
    }
  }, [normalizedOrders, activeQrData]);

  const handleExecuteAutomatedHandover = (order, qrToken) => {
    const assignedRider = order.assignedRider || {
      id: 'rider-verified',
      name: 'Assigned Rider',
      phone: '',
      vehicle: 'Express Courier Partner',
    };

    recordHandover({
      orderId: order.id,
      customerName: order.customerName,
      destination: order.area || order.address,
      riderId: assignedRider.id,
      riderName: assignedRider.name,
      riderPhone: assignedRider.phone,
      riderVehicle: assignedRider.vehicle,
      items: order.items,
      qrToken: qrToken || activeQrData?.token,
    });

    setCompletedOrderIds((prev) => {
      const next = new Set(prev);
      next.add(order.id);
      if (order.backendId) next.add(order.backendId);
      return next;
    });

    setAutoVerifiedNotice({
      orderId: order.id,
      riderName: assignedRider.name,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    });

    addToast(
      `Rider scanned QR! Order ${order.id} verified and handed over to ${assignedRider.name}.`,
      'success'
    );

    setActiveQrData(null);
    setSelectedOrderId('');
  };

  const handleGenerateQR = async (orderId) => {
    const targetOrder = readyOrders.find((o) => o.id === orderId);
    if (!targetOrder) {
      addToast('Order is no longer waiting for pickup.', 'warning');
      return;
    }

    if (!targetOrder.assignedRider) {
      setActiveQrData(null);
      addToast('Super Admin must assign a delivery rider before a QR code can be generated.', 'warning');
      return;
    }

    setIsGeneratingQr(true);
    setQrImgError(false);
    setAutoVerifiedNotice(null);

    try {
      const lookupId = targetOrder.backendId || targetOrder.id;
      const qrPayload = await deliveryApi.getOrderPickupQr(lookupId);

      const expiresAt = qrPayload.expiresAt
        ? new Date(qrPayload.expiresAt).getTime()
        : Date.now() + 15 * 60 * 1000;

      setActiveQrData({
        ...qrPayload,
        token: qrPayload.qrToken || qrPayload.token,
        order: targetOrder,
        expiresAt,
      });

      setSecondsRemaining(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)) || 15 * 60);
      addToast(`15-minute pickup QR ready for Order ${orderId}!`, 'success');
    } catch (err) {
      setActiveQrData(null);
      addToast(err.message || 'Unable to fetch pickup QR.', 'error');
    } finally {
      setIsGeneratingQr(false);
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const targetOrder = readyOrders.find((o) => o.id === selectedOrderId) || readyOrders[0] || null;
  const hasRiderAssigned = Boolean(targetOrder?.assignedRider);
  const assignedRider = targetOrder?.assignedRider || null;

  const qrPayloadObject =
    activeQrData && targetOrder
      ? {
          qrToken: activeQrData.token,
          orderId: targetOrder.id,
          orderNumber: targetOrder.orderNumber,
        }
      : null;  

  const qrCodeImageUrl = qrPayloadObject
    ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(
        JSON.stringify(qrPayloadObject)
      )}&color=064e3b&bgcolor=FFFFFF`
    : '';

  const filteredHandovers = (handovers || []).filter((h) => {
    if (!auditSearch) return true;
    const q = auditSearch.toLowerCase();
    return (
      h.orderId?.toLowerCase().includes(q) ||
      h.riderName?.toLowerCase().includes(q) ||
      h.items?.some((i) => i.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-extrabold text-forest-900">
          Rider Pickup & QR Handover Verification
        </h1>
        <p className="text-xs text-brandText-secondary mt-0.5">
          Admin assigns the rider &bull; Unique 15-minute single-use QR &bull; Auto-verifies when rider scans.
        </p>
      </div>

      {autoVerifiedNotice && (
        <div className="p-4 bg-emerald-50 border-2 border-emerald-500 rounded-3xl flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="font-heading font-extrabold text-sm text-emerald-950">
                Pickup Verified & Completed!
              </p>
              <p className="text-xs text-emerald-800 font-medium">
                Order <strong>{autoVerifiedNotice.orderId}</strong> scanned by{' '}
                <strong>{autoVerifiedNotice.riderName}</strong> at {autoVerifiedNotice.timestamp}.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-brandBorder-subtle">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center font-bold">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-heading font-bold text-base text-forest-900">
                  15-Minute Pickup QR Code
                </h2>
                <p className="text-xs text-brandText-secondary">
                  Only assigned rider can scan and verify handover
                </p>
              </div>
            </div>

            {activeQrData && (
              <span
                className={`text-xs font-mono font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5 ${
                  secondsRemaining > 120
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : secondsRemaining > 0
                    ? 'bg-amber-100 text-amber-800 border border-amber-200 animate-pulse'
                    : 'bg-rose-100 text-rose-800 border border-rose-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{secondsRemaining > 0 ? `Timer: ${formatTime(secondsRemaining)}` : 'QR Expired'}</span>
              </span>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-forest-900">
                Packed Orders Ready for Rider Pickup ({readyOrders.length} waiting)
              </label>
              <button
                type="button"
                onClick={fetchBackendOrders}
                className="text-[11px] text-forest-700 hover:text-forest-900 font-semibold flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${isLoadingBackend ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {readyOrders.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {readyOrders.map((order) => {
                  const isSelected = selectedOrderId === order.id;
                  const orderHasRider = Boolean(order.assignedRider);

                  return (
                    <div
                      key={order.id}
                      className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                        isSelected
                          ? 'bg-forest-50/90 border-forest-600 shadow-sm'
                          : 'bg-surface-warm border-brandBorder-subtle hover:bg-forest-50/40'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-forest-900">{order.id}</span>
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                            ₹{(order.total || 0).toFixed(2)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-forest-800 mt-1">{order.customerName}</p>
                        <p className="text-[10px] text-brandText-secondary truncate">
                          {order.area || order.address}
                        </p>
                        {orderHasRider ? (
                          <p className="text-[10px] text-emerald-800 font-bold mt-1.5 flex items-center gap-1 bg-emerald-100/80 px-2 py-0.5 rounded-md inline-flex">
                            <Bike className="w-3 h-3 text-emerald-700" />
                            <span>Rider: {order.assignedRider.name}</span>
                          </p>
                        ) : (
                          <p className="text-[10px] text-amber-800 font-bold mt-1.5 flex items-center gap-1 bg-amber-100/80 px-2 py-0.5 rounded-md inline-flex">
                            <Clock className="w-3 h-3 text-amber-700" />
                            <span>Awaiting Rider Assignment</span>
                          </p>
                        )}
                      </div>

                      <div className="pt-2 mt-2 border-t border-brandBorder-subtle/70 flex items-center justify-between">
                        <span className="text-[10px] text-brandText-muted">
                          {order.items?.length || 1} medicine items
                        </span>
                        {orderHasRider ? (
                          <Button
                            type="button"
                            variant={isSelected && activeQrData ? 'primary' : 'outline'}
                            size="xs"
                            leftIcon={QrCode}
                            isLoading={isGeneratingQr && isSelected}
                            onClick={() => {
                              setSelectedOrderId(order.id);
                              handleGenerateQR(order.id);
                            }}
                            className="text-[11px] font-bold py-1 px-2.5"
                          >
                            {isSelected && activeQrData ? 'Showing QR' : 'Fetch Pickup QR'}
                          </Button>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-800">Waiting for Admin</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-6 bg-surface-warm border border-brandBorder-subtle rounded-2xl text-center text-xs text-brandText-secondary space-y-1">
                <Package className="w-6 h-6 mx-auto text-brandText-muted opacity-60 mb-1" />
                <p className="font-bold text-forest-900">All packed orders have been picked up!</p>
                <p className="text-[11px] text-brandText-muted">
                  New orders will appear here once packed and ready for rider handover.
                </p>
              </div>
            )}
          </div>

          {targetOrder && !hasRiderAssigned && !activeQrData && (
            <div className="p-4 bg-amber-50/90 rounded-2xl border border-amber-200 text-xs space-y-1.5">
              <div className="flex items-center gap-2 text-amber-900 font-bold">
                <AlertCircle className="w-4 h-4 text-amber-700" />
                <span>Rider Assignment Pending by Admin</span>
              </div>
              <p className="text-amber-800 text-[11px]">
                Super Admin must assign a delivery rider to order <strong>{targetOrder.id}</strong> before
                an authentic pickup QR can be generated.
              </p>
            </div>
          )}

          {activeQrData && targetOrder && (
            <div className="space-y-4 pt-3 border-t border-brandBorder-subtle animate-fade-in">
              <div className="flex flex-col sm:flex-row items-stretch gap-6 p-5 bg-gradient-to-br from-forest-50 via-surface-pure to-teal-50/40 rounded-3xl border border-forest-200">
                <div className="p-3 bg-white rounded-2xl shadow-md border border-slate-200 flex flex-col items-center justify-center flex-shrink-0 text-center w-full sm:w-52">
                  <div className="w-44 h-44 bg-surface-pure rounded-xl flex items-center justify-center p-2 border border-slate-200">
                    {!qrImgError ? (
                      <img
                        src={qrCodeImageUrl}
                        alt="Pickup Verification QR"
                        className="w-full h-full object-contain"
                        onError={() => setQrImgError(true)}
                      />
                    ) : (
                      <p className="text-[11px] text-slate-500">Use token below</p>
                    )}
                  </div>

                  <span className="font-mono font-bold text-[10px] text-forest-800 mt-2 block break-all select-all">
                    {activeQrData.token}
                  </span>

                  <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full mt-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>Single-Use Active QR</span>
                  </span>
                </div>

                <div className="flex-1 space-y-3 text-xs w-full flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div>
                      <span className="text-[10px] font-bold text-forest-700 uppercase">
                        Assigned Delivery Rider
                      </span>
                      <div className="p-2.5 bg-white rounded-xl border border-forest-200 mt-1 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-forest-100 text-forest-800 flex items-center justify-center">
                            <Bike className="w-4 h-4 text-forest-700" />
                          </div>
                          <div>
                            <p className="font-bold text-forest-900">{assignedRider?.name}</p>
                            <p className="text-[10px] text-brandText-secondary">{assignedRider?.phone}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-forest-700 uppercase">
                        Order Items ({targetOrder.items?.length || 1})
                      </span>
                      <div className="divide-y divide-slate-100 bg-white rounded-xl border border-slate-200 p-2 max-h-28 overflow-y-auto mt-1">
                        {targetOrder.items?.map((item, idx) => (
                          <div key={idx} className="py-1 flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-800 truncate max-w-[180px]">
                              {item.name}
                            </span>
                            <span className="font-mono font-bold text-forest-800">
                              x{item.qty || item.quantity || 1}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 bg-forest-100/70 border border-forest-300/70 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                      <p className="text-[11px] font-bold text-forest-900">
                        Waiting for Rider to Scan QR...
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-brandBorder-subtle">
            <div>
              <h2 className="font-heading font-bold text-base text-forest-900">Verified Custody Log</h2>
              <p className="text-[11px] text-brandText-secondary">
                Audit trail of verified rider handovers
              </p>
            </div>
            <span className="text-xs font-bold text-forest-700 bg-forest-50 px-2.5 py-0.5 rounded-full border border-forest-100">
              {filteredHandovers.length} logged
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-brandText-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search by Order ID or Rider..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
            />
          </div>

          <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
            {filteredHandovers.length > 0 ? (
              filteredHandovers.map((h, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-surface-warm rounded-2xl border border-brandBorder-subtle text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-forest-900">{h.orderId}</span>
                    <span className="text-[10px] font-mono text-brandText-muted">{h.timestamp}</span>
                  </div>
                  <div className="flex items-center gap-2 text-forest-800 font-semibold">
                    <Bike className="w-3.5 h-3.5 text-forest-600" />
                    <span>{h.riderName}</span>
                  </div>
                  <div className="pt-1 border-t border-brandBorder-subtle/80 flex items-center justify-between text-[10px]">
                    <span className="font-mono text-emerald-800 font-bold bg-emerald-50 px-1.5 py-0.5 rounded truncate max-w-[180px]">
                      {h.qrToken}
                    </span>
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" /> Handed Over
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-brandText-muted">
                No rider handovers logged yet today.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default QRPickupVerificationPage;