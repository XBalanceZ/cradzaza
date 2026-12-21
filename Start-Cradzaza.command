#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo 'ไม่พบ Node.js กรุณาติดตั้ง Node.js รุ่น LTS จาก https://nodejs.org แล้วเปิดไฟล์นี้อีกครั้ง'
  exit 1
fi
exec node server.mjs --open
