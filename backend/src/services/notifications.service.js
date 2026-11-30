import { query } from '../config/db.js';
import { sendEmail, escapeHtml } from './email.service.js';

const APP_URL = () => (process.env.APP_URL || 'https://www.hiswanamigassby.com').replace(/\/$/, '');

// Notifikasi untuk pemilik sebuah unit usaha: selalu masuk dashboard, dan ke email kontak
// unit tersebut bila ada. Dipanggil SETELAH perubahan status tersimpan; kegagalan di sini
// tidak boleh membatalkan persetujuan/penolakan, jadi semua error ditelan dan dicatat.
export async function notifyUnitOwner(businessUnitId, { type, title, body, link }) {
  try {
    const { rows } = await query(
      `SELECT owner_id, business_name, contact_email FROM business_units WHERE id = $1`,
      [businessUnitId]
    );
    const unit = rows[0];
    if (!unit) return;

    await query(
      `INSERT INTO notifications (owner_id, type, title, body, link) VALUES ($1, $2, $3, $4, $5)`,
      [unit.owner_id, type, title, body || null, link || null]
    );

    if (unit.contact_email) {
      const url = link ? `${APP_URL()}${link}` : APP_URL();
      await sendEmail({
        to: unit.contact_email,
        subject: `${title} - Hiswana Migas DPC Surabaya`,
        text: `${title}\n\n${body || ''}\n\n${url}\n\nEmail ini dikirim otomatis, mohon tidak dibalas.\nAda pertanyaan? Hubungi sekretariat di (031) 3521658 atau buka ${APP_URL()}/kontak\n\nHiswana Migas DPC Surabaya`,
        html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1a1a1a;max-width:520px">
  <p style="font-weight:600;font-size:16px;margin:0 0 8px">${escapeHtml(title)}</p>
  <p style="margin:0 0 6px;color:#555">${escapeHtml(unit.business_name)}</p>
  <p style="margin:0 0 16px;line-height:1.5">${escapeHtml(body || '')}</p>
  <p style="margin:0 0 20px"><a href="${escapeHtml(url)}" style="background:#0d3b66;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Buka portal anggota</a></p>
  <p style="margin:0 0 6px;color:#888;font-size:13px;line-height:1.5">Email ini dikirim otomatis, mohon tidak dibalas.<br>Ada pertanyaan? Hubungi sekretariat di (031) 3521658 atau <a href="${escapeHtml(APP_URL())}/kontak" style="color:#0d3b66">buka halaman Kontak</a>.</p>
  <p style="margin:0;color:#888;font-size:13px">Hiswana Migas DPC Surabaya</p>
</div>`,
      });
    }
  } catch (err) {
    console.error('Gagal membuat notifikasi untuk unit', businessUnitId, err.message);
  }
}
