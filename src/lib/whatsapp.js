function normalizeWhatsAppTarget(phone) {
  if (!phone) return '';
  let digits = String(phone).replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

export function buildReceiptMessage({ student, form, isFullyPaid, sisaBayar, picStaff }) {
  const nominal = Number(form?.uangSebanyak || student?.nominal_pembayaran || 0);
  const totalBiaya = Number(form?.totalBiaya || 0);
  const statusText = isFullyPaid ? 'LUNAS ✅' : 'BELUM LUNAS';

  const lines = [
    '*BUKTI PEMBAYARAN RESMI - TRIESAKTI INSTITUTE OF AIRLINES*',
    '',
    `Halo *${student?.nama || '-'}*,`,
    'Berikut informasi kwitansi pembayaran Anda yang telah diterbitkan oleh tim kami:',
    '',
    `• No. Kwitansi : ${form?.noKwitansi || '-'}`,
    `• Tanggal Bayar : ${form?.tanggalPembayaran || '-'}`,
    `• Program Studi : ${form?.programStudi || student?.program_interest || '-'}`,
    `• Asal Sekolah : ${student?.asal_sekolah || '-'}`,
    `• Keterangan : ${form?.untukPembayaran || student?.status_pembayaran || '-'}`,
    `• Nominal Dibayar : *Rp ${Math.round(nominal).toLocaleString('id-ID')}*`,
    ...(totalBiaya > 0 ? [`• Total Biaya : Rp ${Math.round(totalBiaya).toLocaleString('id-ID')}`] : []),
    ...(!isFullyPaid && sisaBayar > 0 ? [`• Sisa Pembayaran : Rp ${Math.round(sisaBayar).toLocaleString('id-ID')}`] : []),
    `• Status : *${statusText}*`,
    `• PIC / Penerbit : ${picStaff || form?.penerima || 'Admin CRM'}`,
    '',
    'Simpan pesan ini sebagai bukti informasi pembayaran Anda. Terima kasih.',
    '',
    '📌 _Catatan: Mohon simpan nomor ini sebagai *Admin Triesakti Airlines* untuk menerima informasi resmi & bukti pembayaran berikutnya._',
    '_Dikirim otomatis oleh Admin Triesakti Airlines (082151827727)_',
  ];

  return lines.join('\n');
}

export async function sendReceiptWhatsApp({ student, form, isFullyPaid, sisaBayar, picStaff }) {
  const target = normalizeWhatsAppTarget(student?.telepon || student?.phone);
  if (!target) {
    return { success: false, error: 'Nomor WhatsApp siswa tidak tersedia.' };
  }

  const message = buildReceiptMessage({ student, form, isFullyPaid, sisaBayar, picStaff });

  try {
    const res = await fetch('/api/send-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target, message }),
    });
    const data = await res.json();
    if (res.ok && data?.status !== false) {
      return { success: true, target };
    }
    return {
      success: false,
      error: data?.reason || data?.detail || 'Gagal mengirim WhatsApp via Fonnte.',
    };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Gagal terhubung ke layanan kirim WhatsApp.',
    };
  }
}

const MANAGER_FORWARD_PHONE = '62811412805';

export async function sendManagerForwardWhatsApp({ type, request, assignedBy }) {
  const nominalText = `Rp ${Math.round(Number(request?.nominal || 0)).toLocaleString('id-ID')}`;
  const isAssigned = type === 'ASSIGNED';

  const lines = isAssigned
    ? [
        '*[ASSIGN BERHASIL]*',
        `Tim: ${request?.staff_name || '-'}`,
        `Siswa: ${request?.student_name || '-'}`,
        `No. Kwitansi: ${request?.receipt_no || '-'}`,
        `Keterangan: ${request?.payment_type || '-'}`,
        `Nominal: ${nominalText}`,
        `Status: ASSIGN TELAH BERHASIL${assignedBy ? ` (oleh ${assignedBy})` : ''}`,
      ]
    : [
        '*[KWITANSI MASUK - MENUNGGU ASSIGN]*',
        `Tim: ${request?.staff_name || '-'}`,
        `Siswa: ${request?.student_name || '-'}`,
        `No. Kwitansi: ${request?.receipt_no || '-'}`,
        `Tanggal: ${request?.issued_date || '-'}`,
        `Keterangan: ${request?.payment_type || '-'}`,
        `Nominal: ${nominalText}`,
        'Status: MENUNGGU ASSIGN',
      ];

  try {
    const res = await fetch('/api/send-whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: MANAGER_FORWARD_PHONE,
        message: lines.join('\n'),
      }),
    });
    const data = await res.json();
    return { success: res.ok && data?.status !== false };
  } catch (err) {
    console.warn('Forward WA ke Manager gagal:', err?.message);
    return { success: false };
  }
}
