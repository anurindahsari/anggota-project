'use client';

// Tombol pilih berkas berbahasa Indonesia (tombol bawaan browser mengikuti bahasa perangkat, sering berbahasa Inggris).
export default function FilePicker({ id, accept, multiple = false, onChange, inputRef, names = [], ariaLabel, buttonLabel }) {
  const text = names.length === 0 ? 'Belum ada berkas dipilih' : names.length === 1 ? names[0] : `${names.length} berkas dipilih`;
  return (
    <div className="fp">
      <input ref={inputRef} id={id} className="fp-input" type="file" accept={accept} multiple={multiple} onChange={onChange} aria-label={ariaLabel} />
      <label htmlFor={id} className="btn btn-secondary btn-sm fp-btn">{buttonLabel || (multiple ? 'Pilih foto' : 'Pilih berkas')}</label>
      <span className="fp-name" aria-live="polite">{text}</span>
    </div>
  );
}
