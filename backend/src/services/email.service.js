import axios from 'axios';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Kirim email lewat Resend (https://resend.com). Aktif hanya kalau RESEND_API_KEY dan MAIL_FROM
// diisi di environment backend. Kalau belum, pesan cukup dicatat di log dan fungsi mengembalikan
// false: notifikasi di dashboard tetap jalan, alur pembayaran tidak boleh gagal gara-gara email.
export async function sendEmail({ to, subject, html, text }) {
  if (!to || !EMAIL_RE.test(String(to).trim())) return false;

  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) {
    console.log(`[EMAIL SIMULASI - ke ${to}] ${subject}`);
    return false;
  }

  try {
    const payload = { from: process.env.MAIL_FROM, to: [String(to).trim()], subject, html, text };
    // Opsional: balasan anggota diarahkan ke email sekretariat (isi MAIL_REPLY_TO di Railway).
    if (process.env.MAIL_REPLY_TO) payload.reply_to = process.env.MAIL_REPLY_TO;

    await axios.post(
      'https://api.resend.com/emails',
      payload,
      { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, timeout: 10000 }
    );
    return true;
  } catch (err) {
    console.error('Gagal kirim email ke', to, err.response?.data || err.message);
    return false;
  }
}
