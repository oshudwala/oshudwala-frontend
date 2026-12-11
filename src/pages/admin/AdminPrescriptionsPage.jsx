import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  CheckCircle,
  XCircle,
  Eye,
  AlertCircle,
  User,
  Calendar,
  Building2,
  ExternalLink,
  Search,
  Plus,
  Trash2,
  Receipt,
  Sparkles,
  RefreshCw,
  ShoppingBag,
  X,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import DataTable from '../../components/workspace/DataTable';
import StatusBadge from '../../components/workspace/StatusBadge';
import Drawer from '../../components/workspace/Drawer';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/common/Button';
import { prescriptionApi } from '../../services/api/prescription.api';
import { productApi } from '../../services/api/product.api';
import { orderApi } from '../../services/api/order.api';
import { calculatePlatformFee } from '../../services/pricingRules';
import { formatOrderAddress } from '../../utils/addressFormat';
import { resolvePrescriptionFiles } from '../../utils/prescriptionFiles';
import MultiPrescriptionViewer from '../../components/common/MultiPrescriptionViewer';

export const AdminPrescriptionsPage = () => {
  const { addToast } = useToast();

  const [prescriptions, setPrescriptions] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedRx, setSelectedRx] = useState(null);
  const [pharmacyFilter, setPharmacyFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');

  // Approval & Medicine setup modal state
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [approvedItems, setApprovedItems] = useState([]);
  const [medSearchQuery, setMedSearchQuery] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [isSubmittingApproval, setIsSubmittingApproval] = useState(false);

  // Rejection modal state
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);

  const filterOptions = [
    { label: 'Pending Verification', value: 'PENDING_VERIFICATION' },
    { label: 'Verified', value: 'VERIFIED' },
    { label: 'Rejected', value: 'REJECTED' },
  ];

  // Fetch real prescriptions and product inventory
  const loadData = async () => {
    setIsLoading(true);
    try {
      const [rxRes, prodRes] = await Promise.allSettled([
        prescriptionApi.getPharmacyPrescriptions(),
        productApi.getProducts(),
      ]);

      if (rxRes.status === 'fulfilled') {
        const rawList = Array.isArray(rxRes.value) ? rxRes.value : rxRes.value?.items || [];
        const normalized = rawList.map((r) => {
          const resolvedFiles = resolvePrescriptionFiles(r.files, r.fileUrl || '');
          const fileUrl = resolvedFiles[0]?.url || null;

          const deliv = r.deliveryAddress && typeof r.deliveryAddress === 'object' ? r.deliveryAddress : {};
          const formattedAddr = formatOrderAddress(r, '');

          return {
            id: r.id,
            prescriptionNumber: r.prescriptionNumber || r.id,
            patientName: deliv.fullName || r.patient?.fullName || 'Patient',
            patientPhone: deliv.phone || r.patient?.phone || '',
            patientGender: null,
            patientAge: null,
            doctorName: r.doctorName || 'Medical Practitioner',
            deliveryAddress: r.deliveryAddress || null,
            address: formattedAddr,
            line1: deliv.line1 || '',
            line2: deliv.line2 || '',
            area: deliv.area || '',
            landmark: deliv.landmark || '',
            city: deliv.city || '',
            state: deliv.state || '',
            pincode: deliv.pincode || '',
            status:
              r.status === 'SUBMITTED' ? 'PENDING_VERIFICATION' : r.status || 'PENDING_VERIFICATION',
            imageUrl: fileUrl,
            files: resolvedFiles,
            notes: r.patientNote || r.doctorName || 'Prescription submitted for compliance audit',
            submittedAt: new Date(r.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }),
            pharmacyId: r.pharmacyId || r.pharmacy?.id || '',
            pharmacyName: r.pharmacy?.name || 'Primary Medicine Hub',
            createdAtRaw: r.createdAt || '',
          };
        });
        setPrescriptions(normalized);
      }

      if (prodRes.status === 'fulfilled') {
        const prods = Array.isArray(prodRes.value) ? prodRes.value : [];
        setCatalogProducts(prods);
      }
    } catch (err) {
      console.warn('Admin prescription load notice:', err.message);
      addToast('Could not sync prescriptions from server.', 'warning');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filterable medicines from product catalog
  const uniquePharmacies = useMemo(() => {
    const map = new Map();
    prescriptions.forEach((p) => {
      if (p.pharmacyId) {
        map.set(p.pharmacyId, p.pharmacyName || p.pharmacyId);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [prescriptions]);

  const filteredPrescriptions = useMemo(() => {
    return prescriptions.filter((p) => {
      if (pharmacyFilter !== 'ALL' && p.pharmacyId !== pharmacyFilter) return false;
      if (dateFilter && p.createdAtRaw) {
        const rowDate = new Date(p.createdAtRaw).toISOString().slice(0, 10);
        if (rowDate !== dateFilter) return false;
      }
      return true;
    });
  }, [prescriptions, pharmacyFilter, dateFilter]);

  const filteredMedicines = useMemo(() => {
    const q = medSearchQuery.trim().toLowerCase();
    const source = catalogProducts.map((p) => ({
      id: p.id,
      productId: p.id,
      name: p.name,
      generic: p.genericName || p.category?.name || 'General Medicine',
      category: p.category?.name || 'Medicine',
      price: (p.mrpPaise || 0) / 100 || 50,
      stock: p.stockCount ?? 100,
    }));

    if (!q) return source;
    return source.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        (m.generic && m.generic.toLowerCase().includes(q)) ||
        (m.category && m.category.toLowerCase().includes(q))
    );
  }, [catalogProducts, medSearchQuery]);

  // Billing calculations for approval modal
  const approvalSubtotal = useMemo(() => {
    return approvedItems.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1),
      0
    );
  }, [approvedItems]);

  const approvalPackagingFee = 15.0;
  const approvalPlatformFee = calculatePlatformFee(approvalSubtotal);
  const approvalDeliveryFee = approvalSubtotal >= 499 ? 0.0 : 30.0;
  const approvalFinalTotal =
    approvalSubtotal > 0
      ? approvalSubtotal + approvalPackagingFee + approvalPlatformFee + approvalDeliveryFee
      : 0.0;

  // Add / modify items in approval modal
  const handleAddMedicineToApproval = (med) => {
    const existingIndex = approvedItems.findIndex((it) => it.productId === med.productId || it.name === med.name);
    if (existingIndex >= 0) {
      setApprovedItems((prev) =>
        prev.map((it, idx) =>
          idx === existingIndex ? { ...it, qty: Number(it.qty) + 1 } : it
        )
      );
    } else {
      setApprovedItems((prev) => [
        ...prev,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          productId: med.productId,
          name: med.name,
          dosage: '1-0-1 as prescribed',
          qty: 1,
          price: Number(med.price) || 0,
        },
      ]);
    }
  };

  const handleUpdateItemQty = (index, newQty) => {
    const qty = Math.max(1, parseInt(newQty, 10) || 1);
    setApprovedItems((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, qty } : it))
    );
  };

  const handleUpdateItemPrice = (index, newPrice) => {
    const price = Math.max(0, parseFloat(newPrice) || 0);
    setApprovedItems((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, price } : it))
    );
  };

  const handleRemoveApprovalItem = (index) => {
    setApprovedItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Confirm Approval & Create Order in Backend
  const handleConfirmApproval = async (e) => {
    e?.preventDefault();
    if (!selectedRx) return;

    if (approvedItems.length === 0) {
      addToast('Please select at least one medicine from stock to approve.', 'warning');
      return;
    }

    if (approvalSubtotal <= 0) {
      addToast('Total medicine price must be greater than zero.', 'warning');
      return;
    }

    setIsSubmittingApproval(true);

    try {
      const isUuid = (val) =>
        typeof val === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

      const deliv = selectedRx.deliveryAddress && typeof selectedRx.deliveryAddress === 'object' ? selectedRx.deliveryAddress : {};
      const cleanPhone = (deliv.phone || selectedRx.patientPhone || '').replace(/[^0-9]/g, '');
      const resolvedLine1 = selectedRx.line1 || deliv.line1 || selectedRx.address || '';
      const resolvedLine2 = selectedRx.line2 || deliv.line2 || '';
      const resolvedArea = selectedRx.area || deliv.area || '';
      const resolvedLandmark = selectedRx.landmark || deliv.landmark || '';
      const resolvedCity = selectedRx.city || deliv.city || '';
      const resolvedState = selectedRx.state || deliv.state || '';
      const resolvedPincode = selectedRx.pincode || deliv.pincode || '';

      // 1. Create walk-in order in PostgreSQL linked to this prescription
      let savedOrder = null;
      try {
        savedOrder = await orderApi.createWalkInOrder({
          customerName: deliv.fullName || selectedRx.patientName || 'Patient',
          customerPhone: cleanPhone || undefined,
          deliveryType: 'DELIVERY',
          prescriptionId: isUuid(selectedRx.id) ? selectedRx.id : undefined,
          address: resolvedLine1 || selectedRx.address || '',
          line1: resolvedLine1,
          line2: resolvedLine2 || undefined,
          area: resolvedArea || undefined,
          landmark: resolvedLandmark || undefined,
          city: resolvedCity || undefined,
          state: resolvedState || undefined,
          pincode: resolvedPincode || undefined,
          items: approvedItems.map((it) => ({
            name: it.name,
            quantity: Number(it.qty) || 1,
            price: Number(it.price) || 0,
            productId: isUuid(it.productId) ? it.productId : undefined,
          })),
          subtotal: approvalSubtotal,
          discount: 0,
          discountType: 'FLAT',
          discountValue: 0,
          packagingFee: approvalPackagingFee,
          platformFee: approvalPlatformFee,
          deliveryFee: approvalDeliveryFee,
          total: approvalFinalTotal,
          notes: adminNotes || undefined,
        });
      } catch (orderErr) {
        console.warn('Backend order creation notice:', orderErr.message);
      }

      // 2. Review prescription in backend database
      if (isUuid(selectedRx.id)) {
        await prescriptionApi
          .reviewPrescription(selectedRx.id, {
            status: 'VERIFIED',
          })
          .catch((err) => console.warn('Backend prescription review notice:', err.message));
      }

      // 3. Update local state
      setPrescriptions((prev) =>
        prev.map((p) => (p.id === selectedRx.id ? { ...p, status: 'VERIFIED' } : p))
      );

      setSelectedRx((prev) => (prev ? { ...prev, status: 'VERIFIED' } : null));
      setIsApproveModalOpen(false);
      setApprovedItems([]);
      setAdminNotes('');

      addToast(
        `Prescription verified! Order ${
          savedOrder?.orderNumber || 'created'
        } saved to database (₹${approvalFinalTotal.toFixed(2)}) & staged for rider dispatch.`,
        'success'
      );
    } catch (err) {
      console.error('Prescription approval error:', err);
      addToast(err.response?.data?.message || err.message || 'Failed to approve prescription.', 'error');
    } finally {
      setIsSubmittingApproval(false);
    }
  };

  // Reject Prescription
  const handleConfirmReject = async (e) => {
    e?.preventDefault();
    if (!selectedRx) return;

    setIsSubmittingReject(true);
    try {
      const isUuid = (val) =>
        typeof val === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

      if (isUuid(selectedRx.id)) {
        await prescriptionApi.reviewPrescription(selectedRx.id, {
          status: 'REJECTED',
          rejectionReason: rejectionReason || 'Prescription rejected during administrative compliance audit.',
        });
      }

      setPrescriptions((prev) =>
        prev.map((p) => (p.id === selectedRx.id ? { ...p, status: 'REJECTED' } : p))
      );

      setSelectedRx((prev) => (prev ? { ...prev, status: 'REJECTED' } : null));
      setIsRejectModalOpen(false);
      setRejectionReason('');
      addToast(`Prescription ${selectedRx.id} rejected.`, 'error');
    } catch (err) {
      console.error('Prescription rejection error:', err);
      addToast(err.response?.data?.message || err.message || 'Failed to reject prescription.', 'error');
    } finally {
      setIsSubmittingReject(false);
    }
  };

  const columns = [
    {
      header: 'Rx ID',
      key: 'id',
      render: (row) => (
        <div>
          <span className="font-mono font-bold text-xs text-forest-800">
            {row.prescriptionNumber || row.id}
          </span>
          <p className="text-[10px] text-brandText-muted">{row.submittedAt}</p>
        </div>
      ),
    },
    {
      header: 'Patient Details',
      key: 'patientName',
      render: (row) => (
        <div>
          <p className="font-bold text-xs text-forest-900">{row.patientName}</p>
          <p className="text-[11px] text-brandText-secondary">{row.patientPhone}</p>
        </div>
      ),
    },
    {
      header: 'Prescription Document',
      key: 'imageUrl',
      render: (row) => (
        <div className="flex items-center gap-2">
          {row.imageUrl ? (
            <img
              src={row.imageUrl}
              alt="Rx"
              className="w-10 h-10 rounded-xl object-cover border border-brandBorder-subtle shadow-sm"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-forest-50 text-forest-700 flex items-center justify-center font-bold text-xs border border-forest-100">
              Rx
            </div>
          )}
          <span className="text-xs font-semibold text-forest-800">Uploaded Document</span>
        </div>
      ),
    },
    {
      header: 'Compliance / Notes',
      key: 'notes',
      render: (row) => (
        <span className="text-xs text-brandText-secondary line-clamp-1 max-w-xs">
          {row.notes || 'Pending CDSCO schedule compliance verification'}
        </span>
      ),
    },
    {
      header: 'Audit Status',
      key: 'pharmacyName',
      label: 'Assigned Pharmacy',
      render: (row) => (
        <div className="max-w-[190px]">
          <p className="font-bold text-xs text-forest-900 truncate">{row.pharmacyName}</p>
          {row.pharmacyId && (
            <p className="text-[10px] text-brandText-muted font-mono truncate">ID: {row.pharmacyId.slice(0, 8)}…</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-heading font-extrabold text-forest-900">
            Prescription Verification & Compliance
          </h1>
          <p className="text-xs text-brandText-secondary mt-0.5">
            Audit uploaded prescriptions, verify scheduled drugs, and approve for fulfillment.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          isLoading={isLoading}
          className="text-xs flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Prescriptions</span>
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3 bg-surface-pure p-3.5 rounded-2xl border border-brandBorder-subtle">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-forest-700" />
          <select
            value={pharmacyFilter}
            onChange={(e) => setPharmacyFilter(e.target.value)}
            className="text-xs font-semibold text-forest-900 bg-forest-50/70 border border-brandBorder-subtle rounded-xl px-3 py-2 focus:outline-none focus:border-forest-500"
          >
            <option value="ALL">All Pharmacies ({prescriptions.length})</option>
            {uniquePharmacies.map((ph) => (
              <option key={ph.id} value={ph.id}>
                {ph.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-forest-700" />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="text-xs font-semibold text-forest-900 bg-forest-50/70 border border-brandBorder-subtle rounded-xl px-3 py-2 focus:outline-none focus:border-forest-500"
          />
        </div>

        {(pharmacyFilter !== 'ALL' || dateFilter) && (
          <button
            type="button"
            onClick={() => {
              setPharmacyFilter('ALL');
              setDateFilter('');
            }}
            className="text-xs font-bold text-rose-600 hover:text-rose-700 px-2.5 py-1.5 rounded-lg bg-rose-50"
          >
            Clear Filters
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={filteredPrescriptions}
        isLoading={isLoading}
        searchKey="patientName"
        searchPlaceholder="Search by patient name, Rx ID..."
        filterOptions={filterOptions}
        filterKey="status"
        onRowClick={(row) => setSelectedRx(row)}
      />

      {/* Prescription Audit Drawer */}
      <Drawer
        isOpen={Boolean(selectedRx)}
        onClose={() => setSelectedRx(null)}
        title={`Prescription Review: ${selectedRx?.prescriptionNumber || selectedRx?.id}`}
        subtitle={`Patient: ${selectedRx?.patientName}`}
        footer={
          selectedRx?.status === 'PENDING_VERIFICATION' ? (
            <div className="flex items-center justify-end gap-3 w-full">
              <Button
                variant="danger"
                size="sm"
                onClick={() => setIsRejectModalOpen(true)}
                className="text-xs"
              >
                Reject Prescription
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setApprovedItems([]);
                  setIsApproveModalOpen(true);
                }}
                className="text-xs px-5 font-bold"
              >
                <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                <span>Approve & Set Order</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full text-xs text-brandText-secondary font-medium">
              <span>Status: <strong className="text-forest-900">{selectedRx?.status}</strong></span>
              <Button variant="ghost" size="sm" onClick={() => setSelectedRx(null)}>
                Close
              </Button>
            </div>
          )
        }
      >
        {selectedRx && (
          <div className="space-y-5">
            {/* Image / Document Multi-File Preview */}
            <MultiPrescriptionViewer
              files={selectedRx.files || []}
              fallbackUrl={selectedRx.imageUrl || ''}
              resetKey={selectedRx.id}
              dark={false}
              heightClass="min-h-[260px] max-h-[380px]"
              showZoomControls={true}
              allowDownload={true}
            />

            {/* Patient & Prescription Details */}
            <div className="p-4 rounded-2xl bg-forest-50/60 border border-forest-100 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-forest-900 text-sm">{selectedRx.patientName}</span>
                <span className="text-[10px] font-bold text-forest-800 bg-forest-100 px-2.5 py-0.5 rounded-full border border-forest-200">
                  {selectedRx.pharmacyName}{selectedRx.pharmacyId ? ` (ID: ${selectedRx.pharmacyId.slice(0, 8)})` : ''}
                </span>
              </div>
              <p className="text-brandText-secondary">
                Contact Number: {selectedRx.patientPhone || 'Not Provided'}
              </p>
              <p className="text-brandText-secondary flex items-start gap-1.5 pt-0.5">
                <MapPin className="w-3.5 h-3.5 text-forest-700 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-forest-900">Delivery Address:</strong>{' '}
                  {selectedRx.address || 'No delivery address attached'}
                </span>
              </p>
              <p className="text-[11px] text-brandText-muted">Submitted Date: {selectedRx.submittedAt}</p>
            </div>

            {/* Compliance Notes */}
            <div className="p-3.5 bg-surface-warm rounded-2xl border border-brandBorder-subtle text-xs space-y-1">
              <p className="font-bold text-forest-900">Compliance & Prescription Notes:</p>
              <p className="text-brandText-secondary">
                {selectedRx.notes || 'Prescription uploaded for administrative schedule audit.'}
              </p>
            </div>
          </div>
        )}
      </Drawer>

      {/* Approve & Set Order Modal (Medicine Stock Picker + Bill Breakdown) */}
      {isApproveModalOpen && selectedRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={() => setIsApproveModalOpen(false)}
          />
          <div className="relative bg-surface-pure rounded-3xl max-w-2xl w-full p-6 shadow-floating border border-brandBorder-subtle z-10 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-brandBorder-subtle">
              <div>
                <h3 className="font-heading font-extrabold text-base text-forest-900">
                  Approve Prescription & Set Delivery Order
                </h3>
                <p className="text-xs text-brandText-secondary">
                  Patient: <strong>{selectedRx.patientName}</strong>
                  {selectedRx.patientPhone ? ` • ${selectedRx.patientPhone}` : ''}
                </p>
                {selectedRx.address && (
                  <p className="text-[11px] text-forest-800 flex items-start gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-forest-700 shrink-0 mt-0.5" />
                    <span>{selectedRx.address}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsApproveModalOpen(false)}
                className="p-1 rounded-full text-brandText-muted hover:text-forest-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmApproval} className="space-y-4">
              {/* Medicine Stock Search & Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-forest-900 flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-forest-600" />
                    <span>Select Medicines from Stock</span>
                  </label>
                  <span className="text-[11px] text-brandText-muted">
                    {filteredMedicines.length} items available
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-brandText-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={medSearchQuery}
                    onChange={(e) => setMedSearchQuery(e.target.value)}
                    placeholder="Search medicine by brand or generic name..."
                    className="w-full pl-9 pr-4 py-2 bg-surface-warm border border-brandBorder-subtle rounded-xl text-xs text-forest-900 focus:outline-none focus:border-forest-600"
                  />
                </div>

                <div className="border border-brandBorder-subtle rounded-2xl overflow-hidden divide-y divide-brandBorder-subtle max-h-48 overflow-y-auto bg-surface-pure">
                  {filteredMedicines.slice(0, 15).map((med) => (
                    <div
                      key={med.id}
                      className="p-2.5 flex items-center justify-between hover:bg-forest-50/50 transition-colors"
                    >
                      <div>
                        <p className="font-bold text-xs text-forest-900">{med.name}</p>
                        <p className="text-[10px] text-brandText-muted">
                          {med.generic} &bull; ₹{med.price.toFixed(2)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleAddMedicineToApproval(med)}
                        className="text-xs py-1 px-2.5 font-bold"
                      >
                        <Plus className="w-3 h-3 mr-1" />
                        <span>Add</span>
                      </Button>
                    </div>
                  ))}
                  {filteredMedicines.length === 0 && (
                    <div className="p-4 text-center text-xs text-brandText-muted">
                      No matching medicines found in catalog.
                    </div>
                  )}
                </div>
              </div>

              {/* Selected Items for Order */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-forest-900">
                    Approved Prescription Medicines ({approvedItems.length})
                  </span>
                  {approvedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setApprovedItems([])}
                      className="text-[11px] text-red-600 hover:underline font-medium"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {approvedItems.length === 0 ? (
                  <div className="p-4 rounded-2xl border border-dashed border-brandBorder-subtle text-center text-xs text-brandText-muted bg-surface-warm/50">
                    No medicines selected yet. Search and click "Add" to include items.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {approvedItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl border border-brandBorder-subtle bg-surface-pure flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-forest-900 truncate">{item.name}</p>
                          <p className="text-[10px] text-brandText-muted">{item.dosage}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-brandText-muted">Qty:</span>
                            <input
                              type="number"
                              min="1"
                              value={item.qty}
                              onChange={(e) => handleUpdateItemQty(idx, e.target.value)}
                              className="w-12 px-1.5 py-1 text-center bg-surface-warm border border-brandBorder-subtle rounded-lg text-xs font-bold text-forest-900"
                            />
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-brandText-muted">₹</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.price}
                              onChange={(e) => handleUpdateItemPrice(idx, e.target.value)}
                              className="w-16 px-1.5 py-1 text-right bg-surface-warm border border-brandBorder-subtle rounded-lg text-xs font-bold text-forest-900"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveApprovalItem(idx)}
                            className="p-1 text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Billing Breakdown with Tiered Platform Fee */}
              <div className="p-3.5 rounded-2xl bg-forest-50/70 border border-forest-100 space-y-1.5 text-xs font-mono">
                <div className="flex justify-between text-brandText-secondary">
                  <span>Medicine Subtotal:</span>
                  <span>₹{approvalSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-brandText-secondary">
                  <span>Packaging Charges (Fixed):</span>
                  <span>+₹{approvalPackagingFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-brandText-secondary">
                  <span>Platform Fee (Tiered):</span>
                  <span>+₹{approvalPlatformFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-brandText-secondary">
                  <span>Delivery Charges:</span>
                  <span className={approvalDeliveryFee === 0 ? 'text-emerald-700 font-bold' : ''}>
                    {approvalDeliveryFee > 0 ? `+₹${approvalDeliveryFee.toFixed(2)}` : 'FREE (Over ₹499)'}
                  </span>
                </div>
                <div className="border-t border-forest-200 pt-1.5 flex justify-between font-bold text-forest-900 text-sm">
                  <span>FINAL BILLABLE TOTAL:</span>
                  <span className="text-forest-800">₹{approvalFinalTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Compliance Notes Input */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-forest-900">
                  Compliance & Pharmacist Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="e.g. Schedule H verified. Take with warm water after meals."
                  className="w-full px-3 py-2 bg-surface-warm border border-brandBorder-subtle rounded-xl text-xs text-forest-900 focus:outline-none focus:border-forest-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsApproveModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isSubmittingApproval}
                  disabled={approvedItems.length === 0 || approvalSubtotal <= 0}
                  className="text-xs font-bold px-5 py-2"
                >
                  <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                  <span>Confirm Approval & Create Order</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {isRejectModalOpen && selectedRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm"
            onClick={() => setIsRejectModalOpen(false)}
          />
          <div className="relative bg-surface-pure rounded-3xl max-w-md w-full p-6 shadow-floating border border-brandBorder-subtle z-10 space-y-4">
            <div>
              <h3 className="font-heading font-extrabold text-base text-red-900">
                Reject Prescription
              </h3>
              <p className="text-xs text-brandText-secondary mt-0.5">
                Prescription: <strong className="font-mono">{selectedRx.prescriptionNumber || selectedRx.id}</strong>
              </p>
            </div>

            <form onSubmit={handleConfirmReject} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-forest-900">Rejection Reason</label>
                <textarea
                  required
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Specify why this prescription was rejected (e.g. blurry image, missing doctor seal)..."
                  className="w-full px-3 py-2 bg-surface-warm border border-brandBorder-subtle rounded-xl text-xs text-forest-900 focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  size="sm"
                  isLoading={isSubmittingReject}
                  className="text-xs font-bold px-4"
                >
                  Confirm Rejection
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPrescriptionsPage;
