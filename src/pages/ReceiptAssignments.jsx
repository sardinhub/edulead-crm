import React, { useEffect, useState, useMemo } from 'react';
import {
  FileCheck2, Search, CheckCircle2, Clock, RefreshCw,
  UserCheck, ShieldAlert, Receipt, Calendar, User, Pencil, Trash2, X, Save
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '../store/useStore';
import { formatRibuan, parseRibuan } from '../lib/formatNumber';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export default function ReceiptAssignments() {
  const {
    user,
    receiptRequests,
    fetchReceiptRequests,
    assignReceiptRequest,
    updateReceiptRequest,
    deleteReceiptRequest,
    isReceiptLoading,
    academicYear,
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'PENDING' | 'ASSIGNED'
  const [assigningId, setAssigningId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [editSaving, setEditSaving] = useState(false);

  const isManager = user?.role === 'Manager';

  useEffect(() => {
    fetchReceiptRequests();
  }, [academicYear]);

  if (!isManager) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full border border-red-100 shadow-xl text-center space-y-4">
          <div className="w-16 h-16 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Akses Terbatas</h2>
          <p className="text-slate-500 text-sm">
            Halaman Portal Penerbitan Kwitansi & Assign hanya dapat diakses oleh <strong>Manager</strong>.
          </p>
        </div>
      </div>
    );
  }

  const filteredRequests = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return (receiptRequests || []).filter((r) => {
      const matchesSearch =
        !term ||
        r.staff_name?.toLowerCase().includes(term) ||
        r.student_name?.toLowerCase().includes(term) ||
        r.school?.toLowerCase().includes(term) ||
        r.receipt_no?.toLowerCase().includes(term);
      const matchesStatus = filterStatus === 'all' || r.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [receiptRequests, searchTerm, filterStatus]);

  const pendingCount = (receiptRequests || []).filter((r) => r.status === 'PENDING').length;
  const assignedCount = (receiptRequests || []).filter((r) => r.status === 'ASSIGNED').length;
  const totalNominalAssigned = (receiptRequests || [])
    .filter((r) => r.status === 'ASSIGNED')
    .reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);

  const handleAssign = async (req) => {
    if (!window.confirm(`Konfirmasi ASSIGN kwitansi "${req.student_name}" (${req.payment_type}) oleh tim ${req.staff_name}?`)) {
      return;
    }
    setAssigningId(req.id);
    const res = await assignReceiptRequest(req);
    setAssigningId(null);
    if (!res?.success) {
      alert('❌ Gagal melakukan ASSIGN: ' + (res?.error || 'Coba lagi.'));
    }
  };

  const openEditModal = (req) => {
    setEditModal({
      id: req.id,
      staff_name: req.staff_name || '',
      student_name: req.student_name || '',
      school: req.school || '',
      receipt_no: req.receipt_no || '',
      issued_date: req.issued_date ? req.issued_date.split('T')[0] : '',
      nominal: String(req.nominal || ''),
      payment_type: req.payment_type || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModal) return;
    setEditSaving(true);
    const res = await updateReceiptRequest(editModal.id, {
      staff_name: editModal.staff_name.trim(),
      student_name: editModal.student_name.trim().toUpperCase(),
      school: editModal.school.trim().toUpperCase(),
      receipt_no: editModal.receipt_no.trim(),
      issued_date: editModal.issued_date || null,
      nominal: Number(editModal.nominal) || 0,
      payment_type: editModal.payment_type.trim(),
    });
    setEditSaving(false);
    if (res?.success) {
      setEditModal(null);
    } else {
      alert('❌ Gagal menyimpan perubahan: ' + (res?.error || 'Coba lagi.'));
    }
  };

  const handleDelete = async (req) => {
    if (!window.confirm(`⚠️ Hapus data kwitansi "${req.student_name}" (${req.staff_name})?`)) return;
    setDeletingId(req.id);
    const res = await deleteReceiptRequest(req.id);
    setDeletingId(null);
    if (!res?.success) {
      alert('❌ Gagal menghapus: ' + (res?.error || 'Coba lagi.'));
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-200">
            <FileCheck2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Portal Kwitansi & Assign</h1>
            <p className="text-slate-500 text-sm">
              Verifikasi penerbitan kwitansi oleh tim agar data Pendaftar / Pangkal masuk ke Dashboard & Rekap Leads
            </p>
          </div>
        </div>

        <button
          onClick={() => fetchReceiptRequests()}
          disabled={isReceiptLoading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={cn('w-4 h-4', isReceiptLoading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-amber-700 uppercase tracking-wider">Menunggu Assign</p>
            <p className="text-3xl font-black text-amber-900 mt-1">{pendingCount}</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Sudah Assign</p>
            <p className="text-3xl font-black text-emerald-900 mt-1">{assignedCount}</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Nominal Assigned</p>
            <p className="text-2xl font-black text-indigo-700 mt-1">
              Rp {Math.round(totalNominalAssigned).toLocaleString('id-ID')}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
            <Receipt className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama tim, siswa, sekolah, atau no. kwitansi..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {[
            { value: 'all', label: 'Semua' },
            { value: 'PENDING', label: `⏳ Menunggu (${pendingCount})` },
            { value: 'ASSIGNED', label: `✅ Assigned (${assignedCount})` },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilterStatus(tab.value)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold transition-all',
                filterStatus === tab.value
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-100">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Nama Tim</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Siswa & Sekolah</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tanggal Kwitansi</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Nominal Kwitansi</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Keterangan Bayar</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-center">Status & Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequests.map((req) => {
                const isAssigned = req.status === 'ASSIGNED';
                return (
                  <tr key={req.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-900">{req.staff_name}</p>
                          {req.receipt_no && (
                            <p className="text-[10px] text-slate-400 font-semibold">No: {req.receipt_no}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-slate-800 uppercase">{req.student_name}</p>
                      <p className="text-xs text-slate-400">{req.school || '—'}</p>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {req.issued_date
                          ? new Date(req.issued_date).toLocaleDateString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '—'}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap font-black text-indigo-700">
                      Rp {Math.round(Number(req.nominal || 0)).toLocaleString('id-ID')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                        {req.payment_type}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-center whitespace-nowrap">
                      <div className="inline-flex items-center justify-center gap-2">
                        {isAssigned ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              ASSIGN telah berhasil
                            </span>
                            {req.assigned_by && (
                              <span className="text-[10px] text-slate-400">oleh {req.assigned_by}</span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAssign(req)}
                            disabled={assigningId === req.id}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-200 transition-all disabled:opacity-50"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            {assigningId === req.id ? 'Memproses...' : 'ASSIGN'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(req)}
                          className="p-2 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 border border-amber-200/70 transition-all"
                          title="Edit Data Kwitansi"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(req)}
                          disabled={deletingId === req.id}
                          className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-600 hover:text-white border border-red-200/70 transition-all disabled:opacity-50"
                          title="Hapus Data Kwitansi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-slate-400 italic">
                    Belum ada penerbitan kwitansi dari tim pada filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>

      {/* Modal Edit Kwitansi */}
      <AnimatePresence>
        {editModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center">
                  <Pencil className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Edit Data Kwitansi</h3>
                  <p className="text-xs text-slate-500">Perbarui rincian kwitansi tim</p>
                </div>
                <button
                  onClick={() => setEditModal(null)}
                  className="ml-auto w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">Nama Tim</label>
                    <input
                      required
                      type="text"
                      value={editModal.staff_name}
                      onChange={(e) => setEditModal((m) => ({ ...m, staff_name: e.target.value }))}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">No. Kwitansi</label>
                    <input
                      type="text"
                      value={editModal.receipt_no}
                      onChange={(e) => setEditModal((m) => ({ ...m, receipt_no: e.target.value }))}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Nama Siswa</label>
                  <input
                    required
                    type="text"
                    value={editModal.student_name}
                    onChange={(e) => setEditModal((m) => ({ ...m, student_name: e.target.value.toUpperCase() }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Asal Sekolah</label>
                  <input
                    type="text"
                    value={editModal.school}
                    onChange={(e) => setEditModal((m) => ({ ...m, school: e.target.value.toUpperCase() }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">Tanggal Kwitansi</label>
                    <input
                      type="date"
                      value={editModal.issued_date}
                      onChange={(e) => setEditModal((m) => ({ ...m, issued_date: e.target.value }))}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase">Nominal (Rp)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatRibuan(editModal.nominal)}
                      onChange={(e) => setEditModal((m) => ({ ...m, nominal: parseRibuan(e.target.value) }))}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-black text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase">Keterangan Bayar</label>
                  <input
                    required
                    type="text"
                    value={editModal.payment_type}
                    onChange={(e) => setEditModal((m) => ({ ...m, payment_type: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditModal(null)}
                    className="flex-1 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="flex-[2] py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
