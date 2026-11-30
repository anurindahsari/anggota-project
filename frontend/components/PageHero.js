// Kepala halaman yang seragam di semua halaman (selaras dengan beranda dan kontak).
export default function PageHero({ eyebrow, line1, line2, lead, children }) {
  return (
    <section className="kt-hero">
      <div className="hx-mesh" aria-hidden="true"><i /><i /><i /></div>
      <div className="kt-hero-inner">
        {eyebrow && <span className="home-eyebrow">{eyebrow}</span>}
        <h1 className="hx-h1 pg-h1">
          <span>{line1}</span>
          {line2 && <span className="hx-h1-grad">{line2}</span>}
        </h1>
        {lead && <p className="hx-lead" style={{ marginBottom: children ? 20 : 0 }}>{lead}</p>}
        {children}
      </div>
    </section>
  );
}
