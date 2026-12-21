/**
 * Konfigurasi PM2 untuk PermataOps (Next.js) di VPS.
 *
 * Persiapan di VPS:
 *   yarn install --immutable
 *   yarn prisma generate
 *   yarn prisma migrate deploy
 *   yarn build
 *   cp .env.example .env && nano .env
 *
 * Menjalankan:
 *   pm2 start ecosystem.config.cjs
 *   pm2 save
 *   pm2 startup    # ikuti perintah yang dicetak agar auto-start saat reboot
 *
 * Operasional:
 *   pm2 logs permata-ops
 *   pm2 restart permata-ops
 *   pm2 reload ecosystem.config.cjs --update-env
 *
 * Catatan:
 * - Script memakai binary Next.js langsung (bukan lewat yarn) agar PM2 tidak
 *   perlu menebak package manager/interpreter.
 * - 1 instance mode fork; Next.js sudah melayani request secara async.
 * - Default bind ke 0.0.0.0 sehingga bisa diakses lewat http://IP_VPS:3000.
 *   Jika memakai Nginx/Caddy sebagai reverse proxy, batasi ke loopback:
 *     BIND_HOST=127.0.0.1 pm2 start ecosystem.config.cjs --update-env
 * - File .env dimuat otomatis oleh Next.js dari folder cwd (__dirname).
 */

const path = require("node:path");

const PORT = process.env.PORT || "3000";
const BIND_HOST = process.env.BIND_HOST || "0.0.0.0";

module.exports = {
  apps: [
    {
      name: "permata-ops",
      cwd: __dirname,
      script: path.join(__dirname, "node_modules/next/dist/bin/next"),
      interpreter: "node",
      args: `start -H ${BIND_HOST} -p ${PORT}`,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      kill_timeout: 5000,
      time: true,
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      merge_logs: true,
      env: {
        NODE_ENV: "production",
        PORT,
      },
    },
  ],
};
