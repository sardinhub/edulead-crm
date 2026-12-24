export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ status: false, reason: 'Method Not Allowed' });
  }

  const token = process.env.FONNTE_TOKEN;
  if (!token) {
    return res.status(500).json({
      status: false,
      reason: 'FONNTE_TOKEN belum dikonfigurasi di Environment Variables Vercel.',
    });
  }

  try {
    const { target, message } = req.body || {};
    if (!target || !message) {
      return res.status(400).json({
        status: false,
        reason: 'Nomor tujuan (target) dan isi pesan (message) wajib diisi.',
      });
    }

    const formBody = new URLSearchParams();
    formBody.append('target', String(target));
    formBody.append('message', String(message));
    formBody.append('countryCode', '62');

    const response = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formBody.toString(),
    });

    const data = await response.json();
    return res.status(response.ok ? 200 : 400).json(data);
  } catch (err) {
    return res.status(500).json({
      status: false,
      reason: err?.message || 'Gagal menghubungi server Fonnte.',
    });
  }
}
