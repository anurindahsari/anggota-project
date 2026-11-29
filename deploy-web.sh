#!/bin/bash
# Deploy frontend Hiswana: build lalu kirim ke Vercel
cd "$(dirname "$0")/frontend" || exit 1
if npm run build && vercel --prod; then
  echo
  echo "BERHASIL. Cek https://www.hiswanamigassby.com"
else
  echo
  echo "GAGAL. Jangan anggap selesai. Kirim tampilan error di atas ke Claude."
  exit 1
fi
