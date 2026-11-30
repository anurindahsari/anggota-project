const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// Alamat berkas upload dari backend berbentuk relatif (/uploads/xxx). Tambah alamat API supaya
// gambar/PDF tidak dicari di domain Vercel.
export function fileUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setToken(token) {
  localStorage.setItem('token', token);
}

export function clearToken() {
  localStorage.removeItem('token');
}

// Baca role dari token (JWT) tanpa perlu request tambahan ke server.
// Ini cuma buat tampilan (munculin tombol Admin) - keamanan sebenarnya tetap dicek di backend.
export function getRole() {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.role || null;
  } catch {
    return null;
  }
}

// Wrapper tipis di atas fetch: nempelin base URL, header auth, dan ngelempar
// pesan error dari backend (bukan cuma "Failed to fetch") biar gampang ditampilkan di UI.
export async function apiFetch(path, options = {}) {
  const token = getToken();

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.error || 'Terjadi kesalahan, coba lagi.');
    error.status = res.status;
    if (data.code === 'PASSWORD_CHANGE_REQUIRED' && typeof window !== 'undefined' && window.location.pathname !== '/ganti-password') {
      window.location.href = '/ganti-password';
    }
    error.payload = data; // dipakai buat baca unpaidUnits pas gating event 402
    throw error;
  }

  return data;
}

// Upload file (multipart) - TIDAK pakai apiFetch karena harus tanpa header
// Content-Type: application/json (browser yang nentuin boundary multipart sendiri).
export async function apiUpload(path, file) {
  const token = getToken();
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Upload gagal.');
  return data;
}

// Alamat berkas notulensi. Untuk notulensi PUBLIK, alamat ini bisa dibuka langsung (tautan biasa).
export function notulensiFileUrl(eventId) {
  return `${API_URL}/events/${eventId}/notulensi/file`;
}

// Membuka notulensi PRIVAT: tautan biasa tidak membawa tanda login, jadi berkas diambil dengan header
// lalu dibuka dari memori browser. Tab dibuka lebih dulu (saat klik) agar tidak diblokir pop-up.
export async function openNotulensi(eventId) {
  const tab = window.open('', '_blank');
  try {
    const token = getToken();
    const res = await fetch(notulensiFileUrl(eventId), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Notulensi tidak bisa dibuka.');
    }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url;
    else window.location.href = url;
  } catch (err) {
    if (tab) tab.close();
    throw err;
  }
}

// Unduh laporan Excel. Diambil dengan header login lalu disimpan lewat browser.
export async function downloadReport(periodId) {
  const token = getToken();
  const res = await fetch(`${API_URL}/admin/report/xlsx${periodId ? `?periodId=${periodId}` : ''}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Laporan belum bisa diunduh. Coba lagi sebentar lagi.');
  }
  const m = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = m ? m[1] : 'laporan-iuran.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Unduh berkas dari backend dengan header login (dipakai daftar unit iuran, dll).
export async function downloadFile(path, fallbackName = 'unduhan.xlsx') {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Berkas belum bisa diunduh. Coba lagi sebentar lagi.');
  }
  const m = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = m ? m[1] : fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
