import { query } from '../config/db.js';

// Catat ke riwayat hanya kolom yang benar-benar berubah. Gagal mencatat tidak boleh menggagalkan penyimpanan.
async function logDiff(actorId, action, entity, entityId, unitId, before, patch) {
  try {
    if (!before) return;
    const oldV = {}, newV = {};
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === null || v === '') continue;
      if (String(before[k] ?? '') !== String(v)) { oldV[k] = before[k] ?? null; newV[k] = v; }
    }
    if (Object.keys(newV).length === 0) return;
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, old_value, new_value) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [actorId, action, entity, entityId, unitId, JSON.stringify(oldV), JSON.stringify(newV)]
    );
  } catch (e) { console.error('[riwayat] gagal mencatat:', e.message); }
}

// GET /admin/summary
// Angka ringkas buat ditaruh di kartu-kartu dashboard admin.
export async function getDashboardSummary(req, res) {
  const { rows: totals } = await query(`
    SELECT
      (SELECT COUNT(*) FROM owners) AS total_owners,
      (SELECT COUNT(*) FROM business_units) AS total_units
  `);

  // Status lunas/kurang dihitung untuk periode iuran yang sedang berjalan
  const { rows: periodStatus } = await query(`
    SELECT
      mp.id, mp.name, mp.amount_due,
      COUNT(bu.id) AS total_units,
      COUNT(bu.id) FILTER (
        WHERE COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.business_unit_id = bu.id AND p.period_id = mp.id AND p.status = 'verified'
        ), 0) >= iuran_due(mp.id, bu.id)
      ) AS units_lunas
    FROM membership_periods mp
    CROSS JOIN business_units bu
    WHERE mp.end_date >= now()
    GROUP BY mp.id, mp.name, mp.amount_due
    ORDER BY mp.start_date DESC
    LIMIT 1
  `);

  const { rows: revenue } = await query(`
    SELECT date_trunc('month', verified_at) AS month, SUM(amount) AS total
    FROM payments
    WHERE status = 'verified' AND verified_at >= now() - interval '6 months'
    GROUP BY 1 ORDER BY 1
  `);

  res.json({
    totals: totals[0],
    currentPeriod: periodStatus[0] || null,
    revenueByMonth: revenue,
  });
}

// GET /admin/flagged
// Daftar owner & unit usaha yang data_issues-nya tidak kosong, buat halaman "perlu dilengkapi".
export async function getFlaggedData(req, res) {
  const { rows: owners } = await query(
    `SELECT id, full_name, phone, data_issues FROM owners WHERE data_issues != '{}' ORDER BY full_name`
  );
  const { rows: units } = await query(
    `SELECT id, business_name, business_type, owner_id, data_issues
     FROM business_units WHERE data_issues != '{}' ORDER BY business_name`
  );

  res.json({ owners, businessUnits: units });
}

// GET /admin/export/payments?periodId=...
// Export CSV rekap pembayaran untuk laporan pertanggungjawaban.
export async function exportPaymentsCsv(req, res) {
  const { periodId } = req.query;

  const { rows } = await query(
    `SELECT
       o.full_name, bu.business_name, bu.business_type, bu.unit_number,
       mp.name AS period, p.amount, p.unique_code, (p.amount + p.unique_code) AS total_transfer,
       p.method, p.status, p.verified_at
     FROM payments p
     JOIN business_units bu ON bu.id = p.business_unit_id
     JOIN owners o ON o.id = bu.owner_id
     JOIN membership_periods mp ON mp.id = p.period_id
     WHERE ($1::uuid IS NULL OR p.period_id = $1)
       AND p.status IN ('pending','verified','rejected')
     ORDER BY o.full_name`,
    [periodId || null]
  );

  const header = 'nama_pemilik,nama_usaha,bidang_usaha,nomor_unit,periode,iuran,kode_unik,total_transfer,metode,status,tanggal_verifikasi\n';
  const csvBody = rows
    .map((r) =>
      [r.full_name, r.business_name, r.business_type, r.unit_number, r.period, r.amount, r.unique_code, r.total_transfer, r.method, r.status, r.verified_at]
        .map((v) => `"${v ?? ''}"`)
        .join(',')
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="rekap-pembayaran.csv"');
  res.send(header + csvBody);
}

// GET /admin/owners?search=...
// List semua owner + unit usaha mereka, buat halaman kelola data anggota.
export async function listOwnersAdmin(req, res) {
  const { search } = req.query;
  const params = [];
  let where = '';
  const term = (search || '').trim();
  if (term) {
    // Cari di nama pemilik, nomor HP (0812... dianggap sama dengan 62812...), nama usaha, dan nomor unit.
    let digits = term.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    params.push(`%${term}%`);
    let cond = `o2.full_name ILIKE $1 OR b2.business_name ILIKE $1 OR b2.unit_number ILIKE $1`;
    if (digits.length >= 3) {
      params.push(`%${digits}%`);
      cond += ` OR o2.phone LIKE $2`;
    }
    where = `WHERE o.id IN (SELECT o2.id FROM owners o2 LEFT JOIN business_units b2 ON b2.owner_id = o2.id WHERE ${cond})`;
  }

  const { rows } = await query(
    `SELECT o.id, o.full_name, o.phone, o.role, o.status,
       COALESCE(
         json_agg(
           json_build_object(
             'id', bu.id, 'business_name', bu.business_name, 'business_type', bu.business_type,
             'unit_number', bu.unit_number, 'address', bu.address, 'city', bu.city,
             'contact_email', bu.contact_email, 'status', bu.status
           ) ORDER BY bu.business_name
         ) FILTER (WHERE bu.id IS NOT NULL), '[]'
       ) AS business_units
     FROM owners o
     LEFT JOIN business_units bu ON bu.owner_id = o.id
     ${where}
     GROUP BY o.id
     ORDER BY o.full_name
     LIMIT 100`,
    params
  );
  const { rows: cnt } = await query(
    `SELECT COUNT(*)::int AS n FROM owners o ${where}`,
    params
  );

  res.json({ owners: rows, total: cnt[0].n });
}

// PATCH /admin/owners/:id  { fullName, phone, status }
export async function updateOwnerAdmin(req, res) {
  const { id } = req.params;
  const { fullName, phone, status } = req.body;

  const before = (await query('SELECT full_name, phone, status FROM owners WHERE id = $1', [id])).rows[0];
  await query(
    `UPDATE owners SET
       full_name = COALESCE($2, full_name),
       phone = COALESCE($3, phone),
       status = COALESCE($4, status),
       updated_at = now()
     WHERE id = $1`,
    [id, fullName || null, phone || null, status || null]
  );
  await logDiff(req.ownerId, 'owner_updated', 'owners', id, null, before, { full_name: fullName, phone, status });

  res.json({ message: 'Data pemilik diperbarui.' });
}

// PATCH /admin/business-units/:id
export async function updateBusinessUnitAdmin(req, res) {
  const { id } = req.params;
  const { businessName, businessType, unitNumber, address, city, contactEmail, status } = req.body;

  const before = (await query('SELECT business_name, business_type, unit_number, address, city, contact_email, status FROM business_units WHERE id = $1', [id])).rows[0];
  await query(
    `UPDATE business_units SET
       business_name = COALESCE($2, business_name),
       business_type = COALESCE($3, business_type),
       unit_number = COALESCE($4, unit_number),
       address = COALESCE($5, address),
       city = COALESCE($6, city),
       contact_email = COALESCE($7, contact_email),
       status = COALESCE($8, status)
     WHERE id = $1`,
    [id, businessName || null, businessType || null, unitNumber || null, address || null, city || null, contactEmail || null, status || null]
  );
  await logDiff(req.ownerId, 'unit_updated', 'business_units', id, id, before, {
    business_name: businessName, business_type: businessType, unit_number: unitNumber, address, city, contact_email: contactEmail, status,
  });

  res.json({ message: 'Data unit usaha diperbarui.' });
}

// GET /admin/business-units/breakdown
// Rincian jumlah badan usaha per bidang usaha & kota, buat diklik dari kartu "Total unit usaha".
export async function getBusinessUnitBreakdown(req, res) {
  const { rows } = await query(`
    SELECT business_type, COALESCE(NULLIF(city, ''), '(kota belum diisi)') AS city, COUNT(*) AS total
    FROM business_units
    GROUP BY business_type, city
    ORDER BY business_type, total DESC
  `);
  res.json({ breakdown: rows });
}

// GET /admin/payment-stats?type=SPBU&type=Agen%20LPG&city=Surabaya
// Persentase unit yang sudah lunas pada periode berjalan, bisa disaring per bidang usaha dan kota (boleh digabung).
// Dalam satu kelompok filter berlaku "atau"; antar kelompok berlaku "dan".
export async function getPaymentStats(req, res) {
  const arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
  const types = arr(req.query.type), cities = arr(req.query.city);

  const { rows } = await query(`
    WITH cur AS (
      SELECT id, name FROM membership_periods WHERE end_date >= now() ORDER BY start_date DESC LIMIT 1
    ), u AS (
      SELECT bu.id,
             COALESCE(NULLIF(TRIM(bu.business_type), ''), 'Belum diisi') AS type_label,
             COALESCE(NULLIF(TRIM(bu.city), ''), 'Belum diisi') AS city_label,
             (COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.business_unit_id = bu.id AND p.period_id = cur.id AND p.status = 'verified'), 0) >= iuran_due(cur.id, bu.id)) AS lunas,
             cur.name AS period_name
      FROM business_units bu CROSS JOIN cur
      JOIN owners o ON o.id = bu.owner_id AND o.role <> 'admin'
    )
    SELECT type_label, city_label, lunas, period_name, COUNT(*)::int AS n FROM u GROUP BY 1,2,3,4
  `);

  // Satukan penulisan yang beda huruf besar/kecil (mis. "spbu" dan "SPBU") dan pakai penulisan yang paling sering.
  const canon = { type: new Map(), city: new Map() };
  const tally = (kind, label, n) => {
    const k = label.toLowerCase();
    const e = canon[kind].get(k) || { best: label, bestN: 0, seen: new Map() };
    e.seen.set(label, (e.seen.get(label) || 0) + n);
    if (e.seen.get(label) > e.bestN) { e.best = label; e.bestN = e.seen.get(label); }
    canon[kind].set(k, e);
  };
  rows.forEach((r) => { tally('type', r.type_label, r.n); tally('city', r.city_label, r.n); });

  const acc = () => ({ total: 0, lunas: 0 });
  const add = (a, r) => { a.total += r.n; if (r.lunas) a.lunas += r.n; };
  const overall = acc(), byType = new Map(), byCity = new Map(), combos = new Map();
  const inT = (r) => types.length === 0 || types.includes(r.type_label.toLowerCase());
  const inC = (r) => cities.length === 0 || cities.includes(r.city_label.toLowerCase());
  for (const r of rows) {
    const tk = r.type_label.toLowerCase(), ck = r.city_label.toLowerCase();
    if (inC(r)) add(byType.get(tk) || byType.set(tk, acc()).get(tk), r);   // daftar bidang: ikut filter kota
    if (inT(r)) add(byCity.get(ck) || byCity.set(ck, acc()).get(ck), r);   // daftar kota: ikut filter bidang
    if (inT(r) && inC(r)) {
      add(overall, r);
      const key = tk + '||' + ck;
      add(combos.get(key) || combos.set(key, acc()).get(key), r);
    }
  }
  const nice = (t) => (t === t.toLowerCase() ? t.replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()) : t);
  for (const m of [canon.type, canon.city]) for (const e of m.values()) e.best = nice(e.best);
  const pct = (a) => (a.total ? Math.round((a.lunas / a.total) * 1000) / 10 : 0);
  const out = (m, kind) => [...m.entries()].map(([k, a]) => ({ key: k, label: canon[kind].get(k).best, ...a, kurang: a.total - a.lunas, pct: pct(a) })).sort((a, b) => b.total - a.total);
  const allTypes = [...canon.type.entries()].map(([k, e]) => ({ key: k, label: e.best })).sort((a, b) => a.label.localeCompare(b.label));
  const allCities = [...canon.city.entries()].map(([k, e]) => ({ key: k, label: e.best })).sort((a, b) => a.label.localeCompare(b.label));
  res.json({
    period: rows[0]?.period_name || null,
    overall: { ...overall, kurang: overall.total - overall.lunas, pct: pct(overall) },
    byType: out(byType, 'type'), byCity: out(byCity, 'city'),
    combos: [...combos.entries()].map(([k, a]) => { const [t, c] = k.split('||'); return { type: canon.type.get(t).best, city: canon.city.get(c).best, ...a, kurang: a.total - a.lunas, pct: pct(a) }; }).sort((a, b) => b.total - a.total).slice(0, 60),
    options: { types: allTypes, cities: allCities },
  });
}
