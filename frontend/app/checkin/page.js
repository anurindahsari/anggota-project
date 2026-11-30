'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch, getRole } from '../../lib/api';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';

export default function CheckinPage() {
  const ready = useAuthGuard();
  const [isAdmin, setIsAdmin] = useState(null);
  const [qrCode, setQrCode] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [canScan, setCanScan] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const loopRef = useRef(0);

  useEffect(() => {
    setIsAdmin(getRole() === 'admin');
    setCanScan(typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia);
    return stopScan;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopScan() {
    cancelAnimationFrame(loopRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  async function startScan() {
    setError(''); setResult('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanning(true);
      await new Promise((r) => setTimeout(r, 50));
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const tick = async () => {
        if (!streamRef.current) return;
        try {
          const codes = await detector.detect(video);
          if (codes.length > 0 && codes[0].rawValue) {
            const value = codes[0].rawValue;
            stopScan();
            setQrCode(value);
            submit(value);
            return;
          }
        } catch { /* lanjut memindai */ }
        loopRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      stopScan();
      setError('Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau ketik kodenya manual.');
    }
  }

  async function submit(code) {
    setError(''); setResult('');
    if (!code.trim()) return setError('Kode QR wajib diisi.');
    setLoading(true);
    try {
      const data = await apiFetch('/events/checkin', { method: 'POST', body: JSON.stringify({ qrCode: code.trim() }) });
      setResult(data.message);
      setQrCode('');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  if (!ready || isAdmin === null) return null;

  if (!isAdmin) {
    return (
      <div>
        <PublicNav />
        <div className="page pgx text-center">
          <h1 className="page-title">Khusus panitia</h1>
          <p className="page-subtitle">Halaman check-in hanya bisa dipakai admin atau panitia acara.</p>
          <Link href="/events" className="btn btn-primary">Lihat acara</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page pgx">
        <h1 className="page-title">Check-in peserta</h1>
        <p className="page-subtitle">Pindai QR kehadiran anggota dengan kamera, atau ketik kodenya.</p>

        {canScan && (
          <div style={{ marginBottom: 16 }}>
            {scanning ? (
              <>
                <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: 20, background: '#000', aspectRatio: '1 / 1', objectFit: 'cover' }} />
                <button type="button" className="btn btn-secondary btn-full" style={{ marginTop: 10 }} onClick={stopScan}>Tutup kamera</button>
              </>
            ) : (
              <button type="button" className="btn btn-primary btn-full" onClick={startScan} disabled={loading}>Pindai dengan kamera</button>
            )}
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); submit(qrCode); }}>
          <div className="field">
            <label className="label" htmlFor="qr">Kode QR</label>
            <input id="qr" className="input" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Ketik atau tempel kode QR"
              value={qrCode} onChange={(e) => setQrCode(e.target.value)} />
          </div>
          <button disabled={loading} type="submit" className="btn btn-secondary btn-full">
            {loading ? 'Memproses...' : 'Check-in'}
          </button>
        </form>

        <div aria-live="polite">
          {result && <div className="alert alert-success mt-24" role="status">{result}</div>}
          {error && <div className="alert alert-danger mt-24" role="alert">{error}</div>}
        </div>
      </div>
    </div>
  );
}
