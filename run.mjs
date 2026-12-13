name: Pengingat izin YouTube
on:
  schedule:
    - cron: '0 12 * * 6'   # tiap Sabtu 19.00 WIB
  workflow_dispatch:
permissions:
  issues: write
jobs:
  ingatkan:
    runs-on: ubuntu-latest
    steps:
      - name: Buat pengingat
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
        run: |
          gh issue create \
            --title "Perbarui izin YouTube (berlaku 7 hari)" \
            --body "@meidyeriawanto-hash saatnya memperbarui izin YouTube supaya video harian tidak gagal. 1) Buka developers.google.com/oauthplayground. 2) Authorize APIs, lalu Exchange authorization code for tokens, dan salin Refresh token. 3) Di repositori ini buka Settings > Secrets and variables > Actions, lalu ganti isi secret YT_REFRESH_TOKEN dengan token baru. Setelah selesai, tutup catatan ini."
