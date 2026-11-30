'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '../../../../lib/api';
import { useAuthGuard } from '../../../../lib/useAuthGuard';
import PublicNav from '../../../../components/PublicNav';

const LABELS = ['Kurang', 'Cukup', 'Baik', 'Sangat baik', 'Luar biasa'];

export default function FeedbackPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (rating === 0) return setError('Pilih dulu jumlah bintangnya.');
    setBusy(true);
    try {
      await apiFetch(`/events/${id}/feedback`, { method: 'POST', body: JSON.stringify({ rating, comment }) });
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href={`/events/${id}`} className="backlink"><span aria-hidden="true">←</span> Kembali ke acara</Link>
      </div>
      <div className="page pgx">
        {sent ? (
          <div className="card text-center">
            <h1 className="page-title" style={{ fontSize: 26 }}>Terima kasih!</h1>
            <p className="text-secondary" style={{ margin: '6px 0 16px' }}>Masukanmu sudah kami terima dan membantu acara berikutnya jadi lebih baik.</p>
            <Link href="/events" className="btn btn-primary">Lihat acara lain</Link>
          </div>
        ) : (
          <>
            <h1 className="page-title">Bagaimana acaranya?</h1>
            <p className="page-subtitle">Ceritakan pengalamanmu. Masukanmu membantu kami menyiapkan acara berikutnya.</p>

            <form onSubmit={handleSubmit}>
              <fieldset className="stars">
                <legend className="sr-only">Nilai acara, 1 sampai 5 bintang</legend>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className={n <= rating ? 'on' : ''} title={LABELS[n - 1]}>
                    <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} aria-label={`${n} bintang, ${LABELS[n - 1]}`} />
                    <span aria-hidden="true">★</span>
                  </label>
                ))}
              </fieldset>
              <p className="text-secondary text-center" style={{ minHeight: 22, marginTop: -6, marginBottom: 18, fontSize: 14 }} aria-live="polite">{rating ? LABELS[rating - 1] : 'Ketuk bintang untuk menilai'}</p>

              <div className="field">
                <label className="label" htmlFor="comment">Catatan (boleh dikosongkan)</label>
                <textarea id="comment" className="input" rows={4} maxLength={1000} placeholder="Apa yang sudah bagus, dan apa yang bisa diperbaiki?"
                  value={comment} onChange={(e) => setComment(e.target.value)} />
              </div>

              {error && <div className="alert alert-danger" role="alert">{error}</div>}
              <button type="submit" disabled={busy} className="btn btn-primary btn-full">{busy ? 'Mengirim...' : 'Kirim masukan'}</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
