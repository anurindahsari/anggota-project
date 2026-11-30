/** @type {import('next').NextConfig} */
module.exports = {
  async redirects() {
    return [
      { source: '/panduan', destination: '/faq', permanent: true },
      { source: '/padelday', destination: 'https://padelday.hiswanamigassby.com/', permanent: false },
      { source: '/padelday/:path*', destination: 'https://padelday.hiswanamigassby.com/:path*', permanent: false },
    ];
  },
};
