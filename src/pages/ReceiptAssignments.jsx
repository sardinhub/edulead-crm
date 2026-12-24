import React, { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  FileCheck2, Search, CheckCircle2, Clock, RefreshCw,
  UserCheck, ShieldAlert, Receipt, Calendar, User
} from 'lucide-react';
import { useStore } from '../store/useStore';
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
    isReceiptLoading,
    academicYear,
  } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'PENDING' | 'ASSIGNED'
  const [assigningId, setAssigningId] = useState(null);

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
    </div>
  );
}
