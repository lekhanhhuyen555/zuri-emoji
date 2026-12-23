# Zuri Emoji cho Premiere Pro

Panel tìm và chèn emoji kiểu iOS vào timeline Premiere Pro (UXP, Premiere 25.6 trở lên).

- Tìm bằng tiếng Việt hoặc tiếng Anh, chia nhóm giống bàn phím iPhone, có mục "Hay dùng".
- Bấm icon người để chọn màu da.
- Double-click hoặc Enter: chèn lên track trống từ V2 trở lên tại đầu phát, rộng 18% khung, nằm giữa, dài 2 giây.
- Kéo thả vào timeline cũng được; thả xong bấm "Chỉnh cỡ clip đang chọn".

## Cài đặt

1. Vào mục **Releases** của repo, tải file `ZuriEmoji-vX.Y.Z.ccx` mới nhất.
2. Tắt Premiere, double-click file `.ccx`, Creative Cloud sẽ cài.
3. Mở Premiere: **Window → UXP Plugins → Zuri Emoji**.

## Ra bản mới

1. Sửa `version` trong `plugin/manifest.json` (ví dụ `0.1.3`).
2. Trên GitHub: **Releases → Draft a new release**, tạo tag `v0.1.3` (khớp version), bấm **Publish release**.
3. GitHub Actions tự đóng gói và gắn file `.ccx` vào Release sau khoảng 1 phút.

Đóng gói trên máy: `powershell -ExecutionPolicy Bypass -File scripts\pack.ps1` (ra file trong `dist\`).

## Cấu trúc

| File | Việc |
|---|---|
| `plugin/manifest.json` | Khai báo plugin cho Premiere |
| `plugin/main.js` | Giao diện panel |
| `plugin/src/emoji-data.js` | Tải danh sách emoji, chia nhóm |
| `plugin/src/search.js`, `vi-keywords.js` | Tìm kiếm, từ khoá tiếng Việt |
| `plugin/src/premiere.js` | Import, chèn vào timeline, chỉnh Scale |
| `plugin/src/storage.js` | Lưu file, cache ảnh |
| `plugin/src/usage.js` | Hay dùng, màu da, cỡ mặc định |

## Bản quyền

Code trong repo này của chủ repo. Danh sách emoji lấy từ [iamcal/emoji-data](https://github.com/iamcal/emoji-data) (MIT).
Hình emoji của Apple thuộc bản quyền Apple Inc. và **không** nằm trong repo; plugin chỉ tải chúng về máy người dùng khi dùng.
