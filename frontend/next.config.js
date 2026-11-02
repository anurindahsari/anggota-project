/** @type {import('next').NextConfig} */
module.exports = {
  async redirects() {
    return [
      { source: '/padelday', destination: 'https://padelday.hiswanamigassby.com/', permanent: false },
      { source: '/padelday/:path*', destination: 'https://padelday.hiswanamigassby.com/:path*', permanent: false },
    ];
  },
};
