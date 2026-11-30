export default function manifest() {
  return {
    name: 'Portal Anggota Hiswana Migas DPC Surabaya',
    short_name: 'Hiswana SBY',
    description: 'Iuran, acara, dan informasi anggota Hiswana Migas DPC Surabaya',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    lang: 'id',
    background_color: '#ffffff',
    theme_color: '#355FF7',
    icons: [
      { src: '/logo.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
    ],
  };
}
