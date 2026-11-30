// Format nomor WhatsApp tersimpan (mis. 6281234567890) menjadi "+62 812-3456-7890".
export function formatPhone(raw) {
  if (!raw) return '';
  const d = String(raw).replace(/\D/g, '');
  if (!d) return '';
  const local = d.startsWith('62') ? d.slice(2) : d.startsWith('0') ? d.slice(1) : d;
  const groups = [];
  let rest = local;
  if (rest.length > 3) { groups.push(rest.slice(0, 3)); rest = rest.slice(3); }
  while (rest.length > 4) { groups.push(rest.slice(0, 4)); rest = rest.slice(4); }
  if (rest) groups.push(rest);
  return '+62 ' + groups.join('-');
}

export const STATUS_LABEL = { active: 'Aktif', inactive: 'Tidak aktif', suspended: 'Ditangguhkan' };
export const statusLabel = (s) => STATUS_LABEL[s] || s || '-';

// 1250000 -> "Rp 1.250.000"
export const rupiah = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
