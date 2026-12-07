const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Las secciones del resultado usan los bloques y estilos de la app (`../../src`): se compilan desde acá,
  // con los paquetes de esta carpeta (en CI la raíz no tiene `node_modules`).
  experimental: {
    externalDir: true,
  },
  webpack: (config) => {
    config.resolve.modules = [path.join(__dirname, 'node_modules'), ...(config.resolve.modules || ['node_modules'])];
    return config;
  },
};

module.exports = nextConfig;
