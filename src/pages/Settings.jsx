import React, { useState, useEffect, useMemo } from 'react';
import { User, MessageSquareText, Shield, Loader2, Eye, EyeOff, Target, RotateCcw, Save, CloudOff, Cloud, Download, Upload } from 'lucide-react';
import { useStore, getStaffTargetsMap, getMonthlyTargetForStaff } from '../store/useStore';
import { isUsingLocalFallback, getSupabaseHost, exportLocalDatabase, importLocalDatabase, uploadLocalDatabaseToCloud } from '../lib/supabase';
import { formatRibuan, parseRibuan } from '../lib/formatNumber';

export default function Settings() {
  const {
    user,
    changePassword,
    academicYear,
    marketingStaff,
    fetchMarketingStaff,
    staffTargetsByYear,
    updateStaffTargets,
    resetStaffTargets,
  } = useStore();

  // State untuk form Ubah Sandi Pribadi
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPersonalPassword, setNewPersonalPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState({ text: '', type: '' });
  const [isSaving, setIsSaving] = useState(false);

  // State untuk form Target Tim Bulanan (Manager only)
  const [targetInputs, setTargetInputs] = useState({});
  const [targetMsg, setTargetMsg] = useState({ text: '', type: '' });

  // State untuk Sinkronisasi / Backup-Restore antar perangkat
  const [syncMsg, setSyncMsg] = useState({ text: '', type: '' });
  const [isUploadingCloud, setIsUploadingCloud] = useState(false);
  const isLocalMode = isUsingLocalFallback();
  const supabaseHost = getSupabaseHost();

  const handleUploadLocalToCloud = async () => {
    if (!window.confirm('Unggah seluruh data lokal di browser ini (2025/2026 & 2026/2027) ke Cloud Supabase?')) return;
    setIsUploadingCloud(true);
    setSyncMsg({ text: '', type: '' });
    const res = await uploadLocalDatabaseToCloud(staffTargetsByYear);
    setIsUploadingCloud(false);
    if (res.success) {
      const st = useStore.getState();
      st.fetchSystemUsers();
      st.fetchStudents();
      st.fetchLeadsRecap();
      st.fetchUnregisteredStudents();
      st.fetchActivityReports();
      st.fetchReferralLogs();
      st.fetchTeamNotes();
      setSyncMsg({
        text: `✅ Berhasil migrasi ${res.totalRows} data lokal (2025/2026 & 2026/2027) ke Cloud Supabase!`,
        type: 'success',
      });
    } else {
      setSyncMsg({ text: '❌ ' + res.error, type: 'error' });
    }
  };

  const handleExportSyncFile = () => {
    const backup = exportLocalDatabase();
    backup.staffTargetsByYear = staffTargetsByYear;
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `EduLead_Sync_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSyncMsg({ text: '✅ File backup berhasil diunduh. Kirim file ini ke HP lalu klik "Import Data dari File".', type: 'success' });
  };

  const handleImportSyncFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target.result);
        const res = importLocalDatabase(parsed);
        if (res.success) {
          if (parsed.staffTargetsByYear) {
            Object.entries(parsed.staffTargetsByYear).forEach(([yr, map]) => {
              updateStaffTargets(yr, map);
            });
          }
          const st = useStore.getState();
          st.fetchSystemUsers();
          st.fetchStudents();
          st.fetchLeadsRecap();
          st.fetchUnregisteredStudents();
          st.fetchActivityReports();
          st.fetchReferralLogs();
          st.fetchTeamNotes();
          setSyncMsg({
            text: `✅ Berhasil sinkronisasi ${res.totalRows} data (${res.importedCount} tabel). Semua halaman sudah diperbarui!`,
            type: 'success',
          });
        } else {
          setSyncMsg({ text: '❌ ' + res.error, type: 'error' });
        }
      } catch (err) {
        setSyncMsg({ text: '❌ File JSON rusak atau tidak valid.', type: 'error' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  useEffect(() => {
    if (user?.role === 'Manager') {
      fetchMarketingStaff();
    }
  }, [user?.role]);

  const savedTargetsMap = useMemo(
    () => getStaffTargetsMap(staffTargetsByYear, academicYear),
    [staffTargetsByYear, academicYear]
  );

  // Sinkronkan daftar staff aktif + target yang tersimpan
  useEffect(() => {
    const merged = {};
    const activeNames = (marketingStaff || [])
      .filter((s) => s.is_active !== false && s.name)
      .map((s) => s.name);

    // Utamakan daftar staff aktif dari database
    activeNames.forEach((name) => {
      merged[name] = getMonthlyTargetForStaff(savedTargetsMap, name);
    });

    // Tambahkan key dari savedTargetsMap jika belum terwakili (case-insensitive)
    Object.entries(savedTargetsMap).forEach(([k, val]) => {
      const exists = Object.keys(merged).some(
        (m) => m.toLowerCase() === k.toLowerCase()
      );
      if (!exists) {
        merged[k] = Number(val) || 0;
      }
    });

    setTargetInputs(merged);
    setTargetMsg({ text: '', type: '' });
  }, [marketingStaff, savedTargetsMap, academicYear]);

  const totalTeamTarget = Object.values(targetInputs).reduce(
    (sum, v) => sum + (Number(v) || 0),
    0
  );

  const handleSaveTargets = (e) => {
    e.preventDefault();
    updateStaffTargets(academicYear, targetInputs);
    setTargetMsg({
      text: `✅ Target tim Tahun Ajaran ${academicYear} berhasil disimpan!`,
      type: 'success',
    });
    setTimeout(() => setTargetMsg({ text: '', type: '' }), 4000);
  };

  const handleResetTargets = () => {
    if (!window.confirm(`Reset target tim Tahun Ajaran ${academicYear} ke nilai default?`)) return;
    resetStaffTargets(academicYear);
    setTargetMsg({
      text: `✅ Target tim Tahun Ajaran ${academicYear} dikembalikan ke default.`,
      type: 'success',
    });
    setTimeout(() => setTargetMsg({ text: '', type: '' }), 4000);
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg({ text: '', type: '' });

    if (user?.password !== currentPassword) {
      setPasswordMsg({ text: '❌ Kata sandi lama Anda salah!', type: 'error' });
      return;
    }
    if (newPersonalPassword.length < 6) {
      setPasswordMsg({ text: '❌ Kata sandi baru minimal 6 karakter.', type: 'error' });
      return;
    }
    if (newPersonalPassword !== confirmPassword) {
      setPasswordMsg({ text: '❌ Konfirmasi kata sandi tidak cocok.', type: 'error' });
      return;
    }
    if (newPersonalPassword === currentPassword) {
      setPasswordMsg({ text: '❌ Kata sandi baru tidak boleh sama dengan yang lama.', type: 'error' });
      return;
    }

    setIsSaving(true);
    const result = await changePassword(user.id, newPersonalPassword);
    setIsSaving(false);

    if (result?.success) {
      setPasswordMsg({ text: '✅ Kata sandi berhasil diperbarui!', type: 'success' });
      setCurrentPassword('');
      setNewPersonalPassword('');
      setConfirmPassword('');
    } else {
      setPasswordMsg({ text: '❌ Gagal memperbarui: ' + (result?.error || 'Coba lagi.'), type: 'error' });
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-slate-500 mt-1">Konfigurasi akun dan preferensi aplikasi Anda.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Profile Section */}
        <div className="p-6 md:p-8 border-b border-slate-200">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Profil Pribadi</h2>
              <p className="text-sm text-slate-500">Update detail personal Anda.</p>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Lengkap</label>
              <input type="text" defaultValue={user?.name} className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input type="email" disabled defaultValue={user?.email} className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-100 text-slate-500 focus:outline-none cursor-not-allowed" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Role/Jabatan</label>
              <input type="text" disabled defaultValue={user?.role} className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-100 text-slate-500 focus:outline-none cursor-not-allowed" />
            </div>
          </div>
          <button className="mt-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg px-6 py-2.5 text-sm font-medium transition-colors">
            Update Profil
          </button>
        </div>

        {/* Ubah Kata Sandi Pribadi (Muncul untuk semua orang, termasuk Staff) */}
        <div className="p-6 md:p-8 border-b border-slate-200">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Ubah Kata Sandi</h2>
              <p className="text-sm text-slate-500">Pastikan akun Anda aman dengan sandi yang kuat.</p>
            </div>
          </div>
          
          <form onSubmit={handleUpdatePassword} className="space-y-4 max-w-sm">
            {/* Sandi Saat Ini */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sandi Saat Ini</label>
              <div className="relative">
                <input
                  required
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pr-10 border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-500/20"
                />
                <button type="button" onClick={() => setShowCurrent(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {/* Sandi Baru */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sandi Baru <span className="text-slate-400 text-xs font-normal">(min. 6 karakter)</span></label>
              <div className="relative">
                <input
                  required
                  type={showNew ? 'text' : 'password'}
                  value={newPersonalPassword}
                  onChange={e => setNewPersonalPassword(e.target.value)}
                  placeholder="Masukkan sandi baru"
                  className="w-full pr-10 border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button type="button" onClick={() => setShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {/* Konfirmasi Sandi */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Konfirmasi Sandi Baru</label>
              <input
                required
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Ulangi sandi baru"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            {passwordMsg.text && (
              <p className={`text-sm font-medium ${passwordMsg.type === 'error' ? 'text-red-500' : 'text-emerald-600'}`}>
                {passwordMsg.text}
              </p>
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="mt-2 flex items-center gap-2 text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed shadow-md shadow-indigo-200"
            >
              {isSaving ? <><Loader2 className="w-4 h-4 animate-spin" /> Menyimpan...</> : <><Shield className="w-4 h-4" /> Simpan Sandi Baru</>}
            </button>
          </form>
        </div>

        {/* WhatsApp Templates Section */}
        <div className="p-6 md:p-8 border-b border-slate-200 bg-slate-50/50">
          <div className="flex items-center gap-4 mb-6">
             <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <MessageSquareText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Template Pesan WhatsApp</h2>
              <p className="text-sm text-slate-500">Kelola teks default untuk mempercepat follow-up.</p>
            </div>
          </div>
          
          <div className="space-y-4 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Template Follow-up Pendaftaran</label>
              <textarea rows={3} defaultValue="Halo Kak [Nama], terima kasih sudah mendaftar di program kami. Apakah ada pertanyaan mengenai pendaftarannya?" className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none text-sm text-slate-600" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Template Tagihan DP</label>
              <textarea rows={3} defaultValue="Halo Kak [Nama], sekadar konfirmasi untuk batas akhir pembayaran DP Pangkal di tanggal [Tanggal]." className="w-full border border-slate-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none text-sm text-slate-600" />
            </div>
          </div>
        </div>

      </div>

      {/* Pengaturan Target Konversi Tim Bulanan (Manager Only) */}
      {user?.role === 'Manager' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 md:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
                  <Target className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Target Konversi Tim (Bulanan)</h2>
                  <p className="text-sm text-slate-500">
                    Tentukan target jumlah siswa <span className="font-semibold text-slate-700">Pangkal Lunas</span> per bulan untuk masing-masing staff.
                  </p>
                </div>
              </div>
              <span className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold whitespace-nowrap">
                Tahun Ajaran: {academicYear}
              </span>
            </div>

            <form onSubmit={handleSaveTargets} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Object.entries(targetInputs).map(([staffName, targetVal]) => (
                  <div
                    key={staffName}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{staffName}</p>
                      <p className="text-[11px] text-slate-400">Target / bulan</p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatRibuan(targetVal)}
                        onChange={(e) => {
                          const val = parseRibuan(e.target.value);
                          setTargetInputs((prev) => ({
                            ...prev,
                            [staffName]: val === '' ? '' : Math.min(999, Math.max(0, parseInt(val, 10) || 0)),
                          }));
                        }}
                        className="w-20 px-3 py-2 rounded-lg border border-slate-200 bg-white text-center text-sm font-black text-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                      <span className="text-xs font-medium text-slate-400">siswa</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100">
                <div className="text-sm text-slate-600">
                  Total Target Tim / Bulan:{' '}
                  <span className="font-black text-indigo-700 text-base">{totalTeamTarget}</span>{' '}
                  <span className="text-xs text-slate-400">pangkal lunas</span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleResetTargets}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset Default
                  </button>
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md shadow-indigo-200 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    Simpan Target Tim
                  </button>
                </div>
              </div>

              {targetMsg.text && (
                <p className="text-sm font-semibold text-emerald-600">{targetMsg.text}</p>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Status Database & Sinkronisasi Antar Perangkat */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${isLocalMode ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'}`}>
                {isLocalMode ? <CloudOff className="w-6 h-6" /> : <Cloud className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Status Database & Sinkronisasi Perangkat</h2>
                <p className="text-sm text-slate-500">
                  {isLocalMode
                    ? 'Server cloud Supabase lama sedang offline. Data saat ini disimpan lokal di masing-masing browser.'
                    : `Terhubung ke Cloud Supabase (${supabaseHost}) — semua perangkat otomatis sinkron.`}
                </p>
              </div>
            </div>
            <span className={`self-start sm:self-center px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap ${isLocalMode ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
              {isLocalMode ? '⚠️ Mode Lokal (Per Perangkat)' : '🟢 Cloud Online'}
            </span>
          </div>

          {isLocalMode && (
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 leading-relaxed mb-5">
              <strong>Mengapa data Laptop & HP berbeda?</strong> Karena proyek Supabase lama (<code>{supabaseHost}</code>) sudah tidak aktif, perubahan yang Anda buat di Laptop hanya tersimpan di browser Laptop. Agar sinkron otomatis selamanya, hubungkan proyek Supabase baru di Vercel & <code>.env.local</code>, atau gunakan tombol di bawah untuk memindahkan data Laptop ke HP secara instan.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {!isLocalMode && (
              <button
                type="button"
                onClick={handleUploadLocalToCloud}
                disabled={isUploadingCloud}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-emerald-200 transition-colors"
              >
                {isUploadingCloud ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                {isUploadingCloud ? 'Mengunggah ke Cloud...' : 'Migrasi Data Lokal → Cloud Supabase'}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportSyncFile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md shadow-indigo-200 transition-colors"
            >
              <Download className="w-4 h-4" />
              Export Data Perangkat Ini (.json)
            </button>

            <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-sm font-bold cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              Import Data dari File (.json)
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportSyncFile}
                className="hidden"
              />
            </label>
          </div>

          {syncMsg.text && (
            <p className={`mt-4 text-sm font-semibold ${syncMsg.type === 'error' ? 'text-red-500' : 'text-emerald-600'}`}>
              {syncMsg.text}
            </p>
          )}
        </div>
      </div>

      {/* Zona Bahaya / Pembersihan Data (Manager Only) */}
      {user?.role === 'Manager' && (
        <div className="bg-white rounded-2xl border border-red-200 shadow-sm overflow-hidden mt-8">
          <div className="p-6 md:p-8 bg-red-50/50">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-red-900">Manajemen Data Base Utama</h2>
                <p className="text-sm text-red-700">Bersihkan data dashboard, scheduler, dan student database.</p>
              </div>
            </div>
            <div className="bg-white p-5 rounded-xl border border-red-100 mb-4 max-w-2xl">
              <p className="text-sm text-slate-700 leading-relaxed font-medium mb-3">
                <span className="font-bold text-red-600">Perhatian:</span> Tombol di bawah ini akan menghapus <strong>seluruh data siswa (Leads), progress follow-up, penjadwalan, dan riwayat aktivitas yang ada di Dashboard & Scheduler.</strong>
              </p>
              <p className="text-xs text-slate-500">Tindakan ini tidak bisa dibatalkan. Gunakan ini hanya untuk mereset aplikasi dari data ujicoba menjadi kosong sebelum memberikan akses ke tim Anda.</p>
            </div>
            
            <button
              onClick={async () => {
                if (!window.confirm('⚠️ PERINGATAN KERAS: Semua data Leads, Scheduler, dan Dashboard akan hangus. Anda yakin?')) return;
                if (!window.confirm('KONFIRMASI TERAKHIR: Hapus sekarang?')) return;
                
                const { deleteAllStudents } = useStore.getState();
                const result = await deleteAllStudents();
                if (result.success) {
                  alert("✅ Berhasil: Database utama telah dibersihkan.");
                } else {
                  alert("❌ Gagal membersihkan data: " + result.error);
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white rounded-lg px-6 py-3 text-sm font-bold shadow-md shadow-red-200 transition-colors"
            >
              Kosongkan Database Master (Reset)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
