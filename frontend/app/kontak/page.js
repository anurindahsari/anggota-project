'use client';

import { useEffect, useState } from 'react';
import PublicNav from '../../components/PublicNav';
import ContactBox from '../../components/ContactBox';

const ADDRESS = ['Jl. Perak Timur No.168, Perak Timur', 'Kec. Pabean Cantian, Surabaya', 'Jawa Timur 60165'];
const PHONE = '(031) 3521658';
const PHONE_HREF = 'tel:+62313521658';
const MAPS_QUERY = encodeURIComponent('Jl. Perak Timur No.168, Pabean Cantian, Surabaya 60165');

// Senin - Jumat, 08.00 - 16.00 WIB
function openNow() {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(new Date());
    const wd = parts.find((p) => p.type === 'weekday').value;
    const hr = parseInt(parts.find((p) => p.type === 'hour').value, 10) % 24;
    return !['Sat', 'Sun'].includes(wd) && hr >= 8 && hr < 16;
  } catch { return null; }
}

function Ico({ name }) {
  const c = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'pin') return (<svg {...c}><path d="M12 21s7-5.6 7-11a7 7 0 10-14 0c0 5.4 7 11 7 11z" /><circle cx="12" cy="10" r="2.4" /></svg>);
  if (name === 'phone') return (<svg {...c}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" /></svg>);
  return (<svg {...c}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>);
}

export default function KontakPage() {
  const [open, setOpen] = useState(null);
  useEffect(() => { setOpen(openNow()); }, []);

  return (
    <div className="hx">
      <PublicNav />
      <section className="kt-hero">
        <div className="hx-mesh" aria-hidden="true"><i /><i /><i /></div>
        <div className="kt-hero-inner">
          <span className="home-eyebrow">Sekretariat</span>
          <h1 className="hx-h1" style={{ marginBottom: 12 }}>
            <span>Hubungi</span>
            <span className="hx-h1-grad">kami.</span>
          </h1>
          <p className="hx-lead" style={{ marginBottom: 0 }}>Tinggalkan pesan di bawah, kami jawab lewat web dan kabari Anda lewat WhatsApp. Untuk hal mendesak, sekretariat melayani pada jam kerja.</p>
        </div>
      </section>

      <div className="kt-wrap">
        <ContactBox />
        <h2 className="kt-sub">Atau datang dan hubungi langsung</h2>
        <div className="kt-grid">
          <article className="kt-card kt-addr">
            <div className="kt-ico"><Ico name="pin" /></div>
            <h2>Alamat</h2>
            <p>{ADDRESS.map((l) => (<span key={l}>{l}<br /></span>))}</p>
            <a className="btn btn-primary" href={`https://www.google.com/maps/search/?api=1&query=${MAPS_QUERY}`} target="_blank" rel="noopener noreferrer">Buka di Maps</a>
          </article>

          <article className="kt-card">
            <div className="kt-ico"><Ico name="phone" /></div>
            <h2>Telepon</h2>
            <p className="kt-big">{PHONE}</p>
            <a className="btn btn-secondary" href={PHONE_HREF}>Telepon</a>
          </article>

          <article className="kt-card">
            <div className="kt-ico"><Ico name="clock" /></div>
            <h2>Jam operasional</h2>
            <p className="kt-big">Senin – Jumat</p>
            <p>08.00 – 16.00 WIB</p>
            {open !== null && (
              <span className={'badge ' + (open ? 'badge-success' : 'badge-pending')}>{open ? 'Buka sekarang' : 'Sedang tutup'}</span>
            )}
          </article>
        </div>

        <div className="kt-map">
          <iframe
            title="Peta kantor Hiswana Migas DPC Surabaya"
            src={`https://www.google.com/maps?q=${MAPS_QUERY}&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>
    </div>
  );
}
