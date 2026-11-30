import localFont from 'next/font/local';
import './globals.css';
import BottomNav from '../components/BottomNav';

// Font disimpan di dalam proyek (public/fonts) supaya build tidak bergantung pada Google Fonts.
const jakarta = localFont({
  src: [
    { path: '../public/fonts/plus-jakarta-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../public/fonts/plus-jakarta-sans-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-jakarta',
  display: 'swap',
});

export const viewport = { themeColor: '#355FF7', width: 'device-width', initialScale: 1 };

export const metadata = {
  title: { default: 'Hiswana Migas DPC Surabaya', template: '%s | Hiswana Migas DPC Surabaya' },
  description: 'Iuran, acara, dan informasi anggota Hiswana Migas DPC Surabaya',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body style={{ fontFamily: 'var(--font-jakarta), system-ui, sans-serif' }}>
        {children}
        <BottomNav />
      </body>
    </html>
  );
}
