import React, { useState, useEffect, useRef } from 'react';
import { X, Printer, Download, Image, MessageCircle, Loader2, AlertTriangle } from 'lucide-react';
import html2canvas from 'html2canvas';
import { formatRibuan, parseRibuan } from '../lib/formatNumber';
import { sendReceiptWhatsApp } from '../lib/whatsapp';
import { allocateNextReceiptNumber, getReceiptPrefix } from '../lib/receiptNumber';
import { useStore } from '../store/useStore';

// Fungsi konversi angka ke terbilang Bahasa Indonesia
function angkaTerbilang(angka) {
    const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if (angka < 12) return satuan[angka];
    if (angka < 20) return satuan[angka - 10] + ' Belas';
    if (angka < 100) return satuan[Math.floor(angka / 10)] + ' Puluh' + (angka % 10 ? ' ' + satuan[angka % 10] : '');
    if (angka < 200) return 'Seratus' + (angka % 100 ? ' ' + angkaTerbilang(angka % 100) : '');
    if (angka < 1000) return satuan[Math.floor(angka / 100)] + ' Ratus' + (angka % 100 ? ' ' + angkaTerbilang(angka % 100) : '');
    if (angka < 2000) return 'Seribu' + (angka % 1000 ? ' ' + angkaTerbilang(angka % 1000) : '');
    if (angka < 1000000) return angkaTerbilang(Math.floor(angka / 1000)) + ' Ribu' + (angka % 1000 ? ' ' + angkaTerbilang(angka % 1000) : '');
    if (angka < 1000000000) return angkaTerbilang(Math.floor(angka / 1000000)) + ' Juta' + (angka % 1000000 ? ' ' + angkaTerbilang(angka % 1000000) : '');
    if (angka < 1000000000000) return angkaTerbilang(Math.floor(angka / 1000000000)) + ' Miliar' + (angka % 1000000000 ? ' ' + angkaTerbilang(angka % 1000000000) : '');
    return String(angka);
}

// Fungsi konversi format tanggal YYYY-MM-DD ke Bahasa Indonesia (menghindari timezone shift)
function formatDateIndonesia(dateStr, formatUppercase = false) {
    if (!dateStr) return '—';
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length !== 3) {
        try {
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return '—';
            const formatted = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
            return formatUppercase ? formatted.toUpperCase() : formatted;
        } catch (e) {
            return '—';
        }
    }
    const year = parts[0];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const months = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    if (monthIndex < 0 || monthIndex > 11 || isNaN(day) || isNaN(monthIndex) || isNaN(year)) {
        return '—';
    }
    const formatted = `${day} ${months[monthIndex]} ${year}`;
    return formatUppercase ? formatted.toUpperCase() : formatted;
}

function getLocalTodayDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getDefaultUntukPembayaran(statusPembayaran) {
    const raw = (statusPembayaran || '').trim();
    const lower = raw.toLowerCase();
    if (!raw || lower === 'baru mendaftar' || lower === 'baru mendaftar (via leads)' || lower === 'pendaftaran') {
        return 'PENDAFTARAN';
    }
    return raw;
}

const SIGNATURE_FILE_MAP = {
    'SELVI': '/Selvi.png',
    'SALMA': '/Salma.png',
    'KASMIRA': '/Kasmira.png',
    'IRA': '/Kasmira.png',
    'IRFANDI NYONDRI': '/Irfandi%20Nyondri.png',
    'IRFANDI': '/Irfandi%20Nyondri.png',
    'DANDI': '/Irfandi%20Nyondri.png',
    'FINA': '/Fina.png',
    'FITRI ALFANI': '/Fitri%20Alfani.png',
    'BELLA SINTIA': '/Bella%20Sintia.png',
    'DARWIN': '/Darwin.png',
    'DARWIN1': '/Darwin.png',
    'SHERA': '/Shera.png',
    'NIRWA': '/Nirwa.png',
    'AYU': '/TTD%20Stempel%20Ayu.png',
    'SRI RAHAYU': '/SRIRAHAYUSIGN.png',
};

function getSignatureImage(name) {
    const trimmed = String(name || '').trim();
    if (!trimmed) return '';
    const upper = trimmed.toUpperCase();
    if (SIGNATURE_FILE_MAP[upper]) return SIGNATURE_FILE_MAP[upper];
    return `/${encodeURIComponent(trimmed)}.png`;
}

export default function ReceiptModal({ student, onClose, picStaff, onReceiptIssued }) {
    const user = useStore((state) => state.user);
    const printRef = useRef(null);
    const allocatedForRef = useRef(null);
    const [waStatus, setWaStatus] = useState({ loading: false, text: '', type: '' });
    const [signatureMissing, setSignatureMissing] = useState(false);
    const [form, setForm] = useState({
        noKwitansi: '',
        angkatan: '',
        totalBiaya: '',
        uangSebanyak: '',
        untukPembayaran: 'PENDAFTARAN',
        jatuhTempo: getLocalTodayDate(),
        metode: 'TRANSFER BANK',
        penerima: (user?.name || picStaff || 'SRI RAHAYU').toUpperCase(),
        programStudi: 'AVSEC',
        tanggalPembayaran: '',
    });

    useEffect(() => {
        if (!student) {
            allocatedForRef.current = null;
            setSignatureMissing(false);
            return;
        }
        const todayStr = getLocalTodayDate();
        const defaultTanggal = student.tanggal_daftar || student.created_at?.split('T')[0] || todayStr;
        const defaultUntuk = getDefaultUntukPembayaran(student.status_pembayaran);
        const defaultPenerima = (user?.name || picStaff || 'SRI RAHAYU').toUpperCase();

        setSignatureMissing(false);
        setForm(f => ({
            ...f,
            penerima: defaultPenerima,
            untukPembayaran: defaultUntuk,
            uangSebanyak: String(student.nominal_pembayaran || ''),
            tanggalPembayaran: defaultTanggal,
            jatuhTempo: todayStr,
        }));

        const studentKey = student.id || student.nama;
        if (allocatedForRef.current !== studentKey) {
            allocatedForRef.current = studentKey;
            allocateNextReceiptNumber(defaultUntuk).then((nextNo) => {
                setForm(f => ({ ...f, noKwitansi: nextNo }));
            });
        }
    }, [student]);

    if (!student) return null;

    const uangSebanyak = Math.round(Number(form.uangSebanyak || 0));
    const totalBiaya = Math.round(Number(form.totalBiaya || 0));
    const sisaBayar = totalBiaya > 0 ? totalBiaya - uangSebanyak : 0;
    
    // Menentukan status lunas untuk mencantumkan watermark secara otomatis
    const statusLower = (form.untukPembayaran || '').toLowerCase();
    const isLunasStatus = statusLower.includes('lunas') || statusLower.includes('full') || statusLower.includes('won');
    const isFullyPaid = (totalBiaya > 0 && sisaBayar <= 0) || (totalBiaya === 0 && uangSebanyak > 0 && isLunasStatus);

    const tglBayar = form.tanggalPembayaran;
    const terbilang = uangSebanyak > 0 ? angkaTerbilang(uangSebanyak) + ' Rupiah' : '';
    const programStudi = form.programStudi;
    const loggedInPicName = user?.name || form.penerima || 'PIC';
    const signatureSrc = getSignatureImage(form.penerima);

    const triggerAutoWhatsApp = async () => {
        setWaStatus({ loading: true, text: 'Mengirim informasi kwitansi ke WhatsApp siswa...', type: 'info' });
        const res = await sendReceiptWhatsApp({ student, form, isFullyPaid, sisaBayar, picStaff });
        if (res.success) {
            setWaStatus({
                loading: false,
                text: `✅ Informasi kwitansi berhasil dikirim ke WhatsApp siswa (${student.telepon || res.target}) via Admin CRM.`,
                type: 'success',
            });
        } else {
            setWaStatus({
                loading: false,
                text: `⚠️ Info WA belum terkirim: ${res.error}`,
                type: 'error',
            });
        }
    };

    const handlePrint = () => {
        if (signatureMissing || !signatureSrc) return;
        const content = printRef.current;
        if (!content) return;
        const printWindow = window.open('', '_blank', 'width=560,height=790');
        printWindow.document.write(`<!DOCTYPE html><html><head><title>Kwitansi - ${student.nama}</title>
<style>
  @page { size: A5 portrait; margin: 8mm; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10px; color: #1a1a2e; padding: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .receipt { max-width: 500px; margin: auto; }
  ul { padding-left: 14px; margin: 0; }
  ul li { margin-bottom: 2px; font-size: 10px; }
</style></head><body>`);
        printWindow.document.write(content.innerHTML);
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        setTimeout(() => { printWindow.print(); }, 400);
        if (typeof onReceiptIssued === 'function') {
            onReceiptIssued({
                student,
                receiptNo: form.noKwitansi,
                nominal: Number(form.uangSebanyak) || 0,
                paymentType: form.untukPembayaran || student.status_pembayaran || 'Baru mendaftar',
                issuedDate: form.tanggalPembayaran || new Date().toISOString().split('T')[0],
            });
        }
        triggerAutoWhatsApp();
    };

    const handleDownloadPNG = async () => {
        if (signatureMissing || !signatureSrc) return;
        const content = printRef.current;
        if (!content) return;
        const canvas = await html2canvas(content, {
            scale: 3,
            useCORS: true,
            backgroundColor: '#ffffff',
        });
        const link = document.createElement('a');
        link.download = `Kwitansi_${student.nama.replace(/\s+/g, '_')}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        if (typeof onReceiptIssued === 'function') {
            onReceiptIssued({
                student,
                receiptNo: form.noKwitansi,
                nominal: Number(form.uangSebanyak) || 0,
                paymentType: form.untukPembayaran || student.status_pembayaran || 'Baru mendaftar',
                issuedDate: form.tanggalPembayaran || new Date().toISOString().split('T')[0],
            });
        }
        triggerAutoWhatsApp();
    };

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
            <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                {/* Toolbar */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 sticky top-0 bg-white z-10">
                    <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                        <Printer className="w-5 h-5 text-indigo-600" /> Preview Kwitansi
                    </h2>
                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={triggerAutoWhatsApp}
                            disabled={waStatus.loading}
                            className="px-4 py-2 bg-teal-600 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-teal-700 transition-all shadow-md disabled:opacity-60"
                            title="Kirim informasi kwitansi ke WhatsApp siswa via Admin CRM"
                        >
                            {waStatus.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
                            Kirim WA Siswa
                        </button>
                        <button
                            onClick={handleDownloadPNG}
                            disabled={signatureMissing}
                            className="px-5 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-emerald-700 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Image className="w-4 h-4" /> Simpan PNG
                        </button>
                        <button
                            onClick={handlePrint}
                            disabled={signatureMissing}
                            className="px-5 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-indigo-700 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Printer className="w-4 h-4" /> Cetak
                        </button>
                        <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-xl transition-all">
                            <X className="w-5 h-5 text-slate-500" />
                        </button>
                    </div>
                </div>

                {waStatus.text && (
                    <div className={`mx-6 mt-4 px-4 py-2.5 rounded-xl text-xs font-bold border ${
                        waStatus.type === 'success'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : waStatus.type === 'error'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    }`}>
                        {waStatus.text}
                    </div>
                )}

                {/* Form Input (tidak tercetak) */}
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 grid grid-cols-2 md:grid-cols-3 gap-3">
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">No. Kwitansi</label>
                        <input value={form.noKwitansi} onChange={e => setForm({ ...form, noKwitansi: e.target.value })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200" placeholder="DAF-497" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Angkatan</label>
                        <input value={form.angkatan} onChange={e => setForm({ ...form, angkatan: e.target.value })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200" placeholder="2026" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Uang Sebanyak (Rp)</label>
                        <input type="text" inputMode="numeric" value={formatRibuan(form.uangSebanyak)} onChange={e => setForm({ ...form, uangSebanyak: parseRibuan(e.target.value) })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200" placeholder="6.650.000" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Total Biaya</label>
                        <input type="text" inputMode="numeric" value={formatRibuan(form.totalBiaya)} onChange={e => setForm({ ...form, totalBiaya: parseRibuan(e.target.value) })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200" placeholder="15.000.000" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Untuk Pembayaran</label>
                        <input
                            value={form.untukPembayaran}
                            onChange={e => {
                                const val = e.target.value;
                                const newPrefix = getReceiptPrefix(val);
                                setForm(f => ({
                                    ...f,
                                    untukPembayaran: val,
                                    noKwitansi: /^[A-Z]+-\d+$/.test(f.noKwitansi)
                                        ? `${newPrefix}-${f.noKwitansi.split('-')[1]}`
                                        : f.noKwitansi,
                                }));
                            }}
                            className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200"
                            placeholder="PENDAFTARAN"
                        />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Jatuh Tempo</label>
                        <input type="date" value={form.jatuhTempo} onChange={e => setForm({ ...form, jatuhTempo: e.target.value })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Tanggal Pembayaran</label>
                        <input type="date" value={form.tanggalPembayaran} onChange={e => setForm({ ...form, tanggalPembayaran: e.target.value })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Program Studi</label>
                        <select value={form.programStudi} onChange={e => setForm({ ...form, programStudi: e.target.value })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200 cursor-pointer">
                            <option value="AVSEC">AVSEC</option>
                            <option value="Ground Staff">Ground Staff</option>
                            <option value="Flight Attendant">Flight Attendant</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Metode Bayar</label>
                        <select value={form.metode} onChange={e => setForm({ ...form, metode: e.target.value })} className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200 cursor-pointer">
                            <option>TRANSFER BANK</option>
                            <option>TUNAI</option>
                            <option>LAINNYA</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Nama Penerima</label>
                        <input
                            value={form.penerima}
                            onChange={e => {
                                setSignatureMissing(false);
                                setForm({ ...form, penerima: e.target.value.toUpperCase() });
                            }}
                            className="w-full mt-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-200"
                        />
                    </div>
                    <div className="flex flex-col justify-center">
                        <label className="text-[10px] font-bold text-slate-500 uppercase">Status Pembayaran</label>
                        <div className="mt-1">
                            {isFullyPaid ? (
                                <span className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-black bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200 select-none">
                                    LUNAS
                                </span>
                            ) : (
                                <span className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-black bg-amber-100 text-amber-700 ring-1 ring-amber-200 select-none">
                                    BELUM LUNAS
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Receipt Preview (ini yang dicetak) */}
                <div className="p-6" ref={printRef} style={{ position: 'relative', overflow: 'hidden' }}>
                    {/* Watermark LUNAS */}
                    {isFullyPaid && (
                        <div style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%) rotate(-35deg)',
                            fontSize: '72px',
                            fontWeight: 900,
                            color: 'rgba(22, 163, 74, 0.16)',
                            letterSpacing: '12px',
                            textTransform: 'uppercase',
                            pointerEvents: 'none',
                            zIndex: 1,
                            whiteSpace: 'nowrap',
                            border: '4px solid rgba(22, 163, 74, 0.16)',
                            padding: '10px 40px',
                            borderRadius: '12px',
                            fontFamily: "'Segoe UI', Arial, sans-serif",
                            WebkitPrintColorAdjust: 'exact',
                            printColorAdjust: 'exact',
                        }}>LUNAS</div>
                    )}
                    <div className="receipt" style={{ position: 'relative', zIndex: 0 }}>
                        {/* Header */}
                        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '4px' }}><tbody><tr>
                            <td style={{ verticalAlign: 'middle', padding: '0 16px 0 0', width: 'auto' }}>
                                <img src="/logo-trisakti.png" alt="Logo" style={{ height: '55px', width: 'auto', display: 'block' }} />
                            </td>
                            <td style={{ verticalAlign: 'middle', padding: 0 }}>
                                <div style={{ background: '#1a1a5e', color: 'white', height: '36px', lineHeight: '36px', paddingLeft: '28px', paddingRight: '28px', fontSize: '15px', fontWeight: 900, letterSpacing: '2px', textTransform: 'uppercase', display: 'inline-block' }}>BUKTI PEMBAYARAN</div>
                            </td>
                            <td style={{ verticalAlign: 'middle', padding: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                                    <span style={{ color: '#fff', background: '#1a1a5e', padding: '5px 10px', borderRadius: '4px', fontSize: '11px', lineHeight: '14px' }}>No.</span>
                                    <span style={{ border: '1.5px solid #1a1a5e', padding: '5px 14px', fontWeight: 900, minWidth: '80px', textAlign: 'center', fontSize: '13px', lineHeight: '16px' }}>{form.noKwitansi || '—'}</span>
                                </div>
                            </td>
                        </tr></tbody></table>
                        <div style={{ textAlign: 'center', fontWeight: 900, fontSize: '14px', letterSpacing: '1px', margin: '8px 0 14px', color: '#1a1a5e' }}>PROGRAM STUDI: {programStudi}</div>

                        {/* Form Section */}
                        <div style={{ border: '1.5px solid #ccc', borderRadius: '6px', padding: '16px 18px', marginBottom: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '11.5px' }}>
                                <label style={{ fontWeight: 700, minWidth: '120px' }}>Sudah terima dari</label>
                                <div style={{ flex: 1, borderBottom: '1.5px solid #bbb', padding: '4px 6px', fontWeight: 600 }}>{student.nama}</div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '11.5px' }}>
                                <label style={{ fontWeight: 700, minWidth: '120px' }}>Asal Sekolah</label>
                                <div style={{ flex: 1, borderBottom: '1.5px solid #bbb', padding: '4px 6px', fontWeight: 600 }}>{student.asal_sekolah}</div>
                                <span style={{ fontWeight: 700, marginLeft: '12px' }}>Angkatan</span>
                                <div style={{ width: '80px', borderBottom: '1.5px solid #bbb', padding: '4px 6px', fontWeight: 600, textAlign: 'center' }}>{form.angkatan || '—'}</div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '11.5px' }}>
                                <label style={{ fontWeight: 700, minWidth: '120px' }}>Uang Sebanyak</label>
                                <div style={{ width: '140px', borderBottom: '1.5px solid #bbb', padding: '4px 6px', fontWeight: 600 }}>Rp {uangSebanyak.toLocaleString('id-ID')}</div>
                                <span style={{ fontWeight: 700, marginLeft: '12px' }}>Untuk Pembayaran</span>
                                <div style={{ flex: 1, borderBottom: '1.5px solid #bbb', padding: '4px 6px', fontWeight: 600 }}>{form.untukPembayaran || '—'}</div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px' }}>
                                <label style={{ fontWeight: 700, minWidth: '120px' }}>Terbilang</label>
                                <div style={{ flex: 1, borderBottom: '1.5px solid #bbb', padding: '4px 6px', fontWeight: 700, fontStyle: 'italic', textTransform: 'uppercase' }}>{terbilang || '—'}</div>
                            </div>
                        </div>

                        {/* Table */}
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px', marginBottom: '4px' }}>
                            <thead>
                                <tr>
                                    <th style={{ background: '#1a1a5e', color: '#fff', padding: '6px 8px', fontWeight: 800, border: '1px solid #1a1a5e', textTransform: 'uppercase' }}>Total Biaya</th>
                                    <th style={{ background: '#1a1a5e', color: '#fff', padding: '6px 8px', fontWeight: 800, border: '1px solid #1a1a5e', textTransform: 'uppercase' }}>Dibayar</th>
                                    <th style={{ background: '#1a1a5e', color: '#fff', padding: '6px 8px', fontWeight: 800, border: '1px solid #1a1a5e', textTransform: 'uppercase' }}>Sisa Pembayaran</th>
                                    <th style={{ background: '#fff', padding: '6px 8px', fontWeight: 800, border: '1px solid #ccc', fontStyle: 'italic' }}>Tanggal Pembayaran</th>
                                    <th style={{ background: '#fff', padding: '6px 8px', fontWeight: 800, border: '1px solid #ccc' }}>{formatDateIndonesia(tglBayar, true)}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td style={{ padding: '6px 8px', border: '1px solid #ccc', textAlign: 'center', fontWeight: 700 }}>Rp {totalBiaya > 0 ? totalBiaya.toLocaleString('id-ID') : '—'}</td>
                                    <td style={{ padding: '6px 8px', border: '1px solid #ccc', textAlign: 'center', fontWeight: 700 }}>Rp {uangSebanyak.toLocaleString('id-ID')}</td>
                                    <td style={{ padding: '6px 8px', border: '1px solid #ccc', textAlign: 'center', fontWeight: 900 }}>{sisaBayar <= 0 && totalBiaya > 0 ? 'LUNAS' : (sisaBayar > 0 ? `Rp ${sisaBayar.toLocaleString('id-ID')}` : '—')}</td>
                                    <td colSpan={2} style={{ border: '1px solid #ccc' }}></td>
                                </tr>
                                <tr>
                                    <td colSpan={2} style={{ border: '1px solid #ccc', padding: 0, verticalAlign: 'top' }}>
                                        <div style={{ background: '#1a1a5e', color: '#fff', fontWeight: 800, textAlign: 'center', padding: '4px', textTransform: 'uppercase', fontSize: '10px' }}>Perhatian</div>
                                        <ul style={{ padding: '6px 6px 6px 22px', margin: 0, fontSize: '9.5px', lineHeight: '1.5', listStyleType: 'disc', fontStyle: 'italic' }}>
                                            <li>Uang yang sudah dibayarkan tidak dapat ditarik Kembali</li>
                                            <li>Bukti ini disimpan dengan baik dan harus diperlihatkan pada pembayaran berikutnya</li>
                                            <li>Semua jenis pembayaran melalui rekening BRI Lembaga Pendidikan Triesakti Indonesia dengan No. Rekening: <strong>2085-01-000301-565</strong></li>
                                            <li>Kwitansi digital ini memiliki kekuatan hukum yang sah sebagai pengganti bukti pembayaran kertas</li>
                                        </ul>
                                    </td>
                                    <td style={{ border: '1px solid #ccc', verticalAlign: 'top', padding: 0 }}>
                                        <div style={{ background: '#1a1a5e', color: '#fff', fontWeight: 800, textAlign: 'center', padding: '4px', textTransform: 'uppercase', fontSize: '10px' }}>Jatuh Tempo</div>
                                        <div style={{ textAlign: 'center', padding: '8px', fontWeight: 700, fontSize: '11px' }}>
                                            {formatDateIndonesia(form.jatuhTempo)}
                                        </div>
                                        <div style={{ textAlign: 'center', paddingTop: '8px' }}>
                                            <div style={{ fontSize: '9px', color: '#666' }}>Metode Pembayaran</div>
                                            <div style={{ fontWeight: 900, fontSize: '12px' }}>{form.metode}</div>
                                        </div>
                                    </td>
                                    <td style={{ border: '1px solid #ccc', verticalAlign: 'top', padding: '8px', textAlign: 'center' }}>
                                        <div style={{ fontWeight: 700, marginBottom: '4px' }}>Penyetor,</div>
                                        <div style={{ height: '50px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                                        </div>
                                        <div style={{ borderTop: '1px solid #aaa', paddingTop: '4px', fontWeight: 600, fontSize: '10px' }}>({student.nama})</div>
                                    </td>
                                    <td style={{ border: '1px solid #ccc', verticalAlign: 'top', padding: '8px', textAlign: 'center' }}>
                                        <div style={{ fontWeight: 700, marginBottom: '4px' }}>Penerima,</div>
                                        <div style={{ height: '80px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                            {signatureSrc && !signatureMissing ? (
                                                <img
                                                    key={signatureSrc}
                                                    src={signatureSrc}
                                                    alt={`TTD & Stempel ${form.penerima}`}
                                                    onError={() => setSignatureMissing(true)}
                                                    style={{ maxHeight: '80px', maxWidth: '100%', width: 'auto', height: 'auto' }}
                                                />
                                            ) : (
                                                <span style={{ fontSize: '10px', color: '#dc2626', fontWeight: 700 }}>Stempel tidak tersedia</span>
                                            )}
                                        </div>
                                        <div style={{ fontWeight: 900, textDecoration: 'underline' }}>{form.penerima}</div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <div style={{ textAlign: 'center', marginTop: '10px', fontSize: '10px', color: '#888', letterSpacing: '2px' }}>--- Register by {(picStaff || student.pic_staff || '').toUpperCase()} ---</div>
                    </div>
                </div>
            </div>

            {/* Pop-up Peringatan jika file stempel/TTD PIC tidak ditemukan di public/ */}
            {signatureMissing && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4" onClick={e => e.stopPropagation()}>
                    <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-6 text-center space-y-4 border border-red-100">
                        <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                            <AlertTriangle className="w-7 h-7" />
                        </div>
                        <div className="space-y-2">
                            <h3 className="text-lg font-black text-slate-900">Stempel Tidak Ditemukan</h3>
                            <p className="text-sm text-slate-600 font-medium leading-relaxed">
                                PIC <span className="font-bold text-red-600">{loggedInPicName}</span> tidak dapat mencetak kwitansi, hubungi admin CRM
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-md shadow-red-200 transition-all"
                        >
                            Tutup
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
