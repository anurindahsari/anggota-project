'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import PublicNav from '../../components/PublicNav';
import PageHero from '../../components/PageHero';
import { useReveal } from '../../lib/useReveal';

const TOPICS = ['Semua', 'Akun', 'Iuran', 'Acara', 'Lainnya'];

const ITEMS = [
  { t: 'Akun', q: 'Bagaimana cara masuk?', a: 'Buka halaman Masuk, ketik nomor WhatsApp yang terdaftar dan password kamu, lalu tekan Masuk. Password awal diberikan oleh sekretariat. Kalau akun kamu baru, kamu akan diminta membuat password sendiri saat pertama kali masuk.' },
  { t: 'Akun', q: 'Nomor atau password saya tidak diterima, apa yang harus dilakukan?', a: 'Periksa dulu nomor dan password (tombol "Tampilkan" membantu memastikan tidak salah ketik). Kalau masih gagal, kemungkinan nomor kamu belum terdaftar atau password perlu diatur ulang. Hubungi sekretariat DPC Surabaya.' },
  { t: 'Akun', q: 'Bagaimana cara mengganti password?', a: 'Masuk, buka menu Profil, lalu pilih ganti password. Masukkan password lama dan password baru (minimal 6 karakter).' },
  { t: 'Akun', q: 'Bagaimana cara mengganti nomor WhatsApp?', a: 'Buka menu Profil, pilih Ganti nomor, lalu masukkan nomor baru. Untuk keamanan, kamu diminta mengetik password akun kamu sebagai pengesahan.' },
  { t: 'Iuran', q: 'Bagaimana cara melihat status iuran?', a: 'Setelah masuk, halaman Iuran menampilkan ringkasan di bagian atas, lalu daftar badan usaha kamu: yang perlu dibayar, yang sedang dicek admin, dan yang sudah lunas.' },
  { t: 'Iuran', q: 'Bagaimana cara membayar iuran?', a: 'Pembayaran lewat transfer manual. Di halaman Iuran, tekan Bayar pada badan usaha yang perlu dibayar, transfer sesuai nominal yang tampil (termasuk kode unik di ujung nominal), lalu unggah foto bukti transfernya. Admin akan memeriksa dan mengubah status menjadi Lunas.' },
  { t: 'Iuran', q: 'Apa itu kode unik pada nominal transfer?', a: 'Beberapa angka kecil di akhir nominal yang membantu admin mencocokkan transfer kamu dengan tagihan yang benar. Transfer persis sesuai nominal yang tampil di layar.' },
  { t: 'Iuran', q: 'Bukti transfer saya ditolak, bagaimana?', a: 'Alasan penolakan tampil di kartu badan usaha tersebut. Perbaiki sesuai alasannya, lalu tekan Kirim ulang bukti dan unggah bukti yang benar.' },
  { t: 'Iuran', q: 'Berapa lama verifikasi pembayaran?', a: 'Admin memeriksa pada jam kerja sekretariat. Status berubah jadi Lunas setelah diverifikasi dan kamu mendapat pemberitahuan di dashboard.' },
  { t: 'Acara', q: 'Bagaimana cara konfirmasi kehadiran di acara?', a: 'Buka menu Acara, pilih acara yang mau kamu ikuti, lalu tekan Konfirmasi kehadiran. Setelah itu kamu mendapat QR kehadiran untuk ditunjukkan di lokasi.' },
  { t: 'Acara', q: 'Kenapa saya belum bisa konfirmasi kehadiran?', a: 'Seluruh badan usaha milik kamu harus lunas iuran lebih dulu. Cek halaman Iuran untuk melihat mana yang masih perlu dibayar.' },
  { t: 'Acara', q: 'Di mana membaca notulensi rapat?', a: 'Notulensi yang dibuka untuk umum ada di halaman Notulensi. Notulensi khusus anggota muncul di halaman acara yang bersangkutan setelah kamu masuk.' },
  { t: 'Lainnya', q: 'Bagaimana memasang situs ini di layar utama ponsel?', a: 'Di Android (Chrome): ketuk menu titik tiga lalu Instal aplikasi atau Tambahkan ke layar utama. Di iPhone (Safari): ketuk tombol Bagikan lalu Tambah ke Layar Utama. Setelah itu situs terbuka seperti aplikasi biasa.' },
  { t: 'Lainnya', q: 'Ke mana saya bertanya kalau jawabannya tidak ada di sini?', a: 'Hubungi sekretariat lewat halaman Kontak. Sebutkan nama badan usaha dan nomor WhatsApp yang terdaftar supaya cepat dibantu.' },
];

const STEPS = [
  { n: 1, t: 'Masuk', d: 'Pakai nomor WhatsApp dan password.' },
  { n: 2, t: 'Cek iuran', d: 'Lihat ringkasan di halaman Iuran.' },
  { n: 3, t: 'Transfer dan unggah bukti', d: 'Sesuai nominal yang tampil.' },
  { n: 4, t: 'Tunggu verifikasi', d: 'Status berubah jadi Lunas.' },
];

export default function FaqPage() {
  const [topic, setTopic] = useState('Semua');
  const [term, setTerm] = useState('');
  const list = useMemo(() => {
    const k = term.trim().toLowerCase();
    return ITEMS.filter((f) => (topic === 'Semua' || f.t === topic) && (!k || (f.q + ' ' + f.a).toLowerCase().includes(k)));
  }, [topic, term]);
  useReveal(list.length);

  return (
    <div className="hx">
      <PublicNav />
      <PageHero eyebrow="Pusat bantuan" line1="FAQ" line2="pertanyaan yang sering diajukan." lead="Jawaban singkat untuk hal yang paling sering ditanyakan anggota." />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: ITEMS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) }} />
      <div className="kt-wrap pd-wrap">
        <ol className="pd-steps" aria-label="Langkah singkat membayar iuran">
          {STEPS.map((s) => (
            <li key={s.n} className="hx-reveal"><span className="pd-step-n">{s.n}</span><b>{s.t}</b><span>{s.d}</span></li>
          ))}
        </ol>

        <div className="pd-tools">
          <label className="sr-only" htmlFor="cari-faq">Cari pertanyaan</label>
          <input id="cari-faq" className="input pd-search" type="search" placeholder="Cari pertanyaan, misalnya: bukti transfer" value={term} onChange={(e) => setTerm(e.target.value)} />
          <div className="chips" role="group" aria-label="Topik">
            {TOPICS.map((t) => (
              <button key={t} type="button" className={'chip' + (topic === t ? ' on' : '')} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>
            ))}
          </div>
        </div>

        <div className="pd-list" aria-live="polite">
          {list.map((f) => (
            <details className="pd-item hx-reveal" key={f.q}>
              <summary><span className="pd-tag">{f.t}</span><span className="pd-q">{f.q}</span></summary>
              <p>{f.a}</p>
            </details>
          ))}
          {list.length === 0 && (
            <div className="pd-empty">
              <b>Tidak ada yang cocok.</b>
              <span>Coba kata lain, atau <Link href="/kontak#pesan">tinggalkan pesan</Link> untuk sekretariat.</span>
            </div>
          )}
        </div>

        <div className="pd-help hx-reveal">
          <div><b>Masih bingung?</b><span>Tinggalkan pesan, kami jawab lewat web dan kabari lewat WhatsApp.</span></div>
          <Link href="/kontak#pesan" className="btn btn-primary">Tinggalkan pesan</Link>
        </div>
      </div>
    </div>
  );
}
