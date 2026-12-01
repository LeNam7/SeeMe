# Hướng dẫn Deploy SEEME Homestay lên `https://seemehomestay.vn` (VPS Full-Stack)

## Bước 1: Thuê Cloud Server / VPS Linux
Ngay trong trang **`portal.inet.vn`** (mục **Cloud Server** bên cột trái) — hoặc Vietnix / AZDIGI / Vultr:
- **Hệ điều hành:** `Ubuntu 24.04 LTS` (hoặc `Ubuntu 22.04 LTS`)
- **Cấu hình khuyên dùng:** `2 vCPU` · `2 GB RAM` · `30–40 GB SSD NVMe` (~120.000 – 180.000 đ/tháng)
- **Khu vực:** Việt Nam (Hà Nội / TP.HCM) để tải ảnh phòng & video 25MB cực nhanh.
- Sau khi tạo xong, nhà cung cấp sẽ gửi email gồm: **IP máy chủ** (ví dụ `103.xxx.xxx.xxx`), tài khoản `root` và mật khẩu SSH.

---

## Bước 2: Trỏ tên miền `seemehomestay.vn` trên iNET (`portal.inet.vn`)
1. Vào **`portal.inet.vn`** → **Tên miền** → chọn **`seemehomestay.vn`** → **Cấu hình bản ghi DNS**.
2. Thêm đúng **2 bản ghi `A`** (thay `103.xxx.xxx.xxx` bằng IP VPS của bạn):

| Tên bản ghi (Host) | Loại (Type) | Giá trị (Value) | TTL |
|---|---|---|---|
| `@` | `A` | `103.xxx.xxx.xxx` | `300` (hoặc mặc định) |
| `www` | `A` | `103.xxx.xxx.xxx` | `300` (hoặc mặc định) |

3. Bấm **Lưu** và đợi khoảng 2–5 phút để DNS cập nhật.

---

## Bước 3: Chạy 1 lệnh cài đặt toàn bộ trên VPS
Mở PowerShell / Terminal trên máy Windows của bạn, kết nối vào VPS:
```powershell
ssh root@103.xxx.xxx.xxx
```
*(Nhập mật khẩu root của VPS — lúc gõ sẽ không hiện ký tự, cứ gõ xong rồi bấm Enter).*

Sau khi vào được VPS, chạy đúng 1 dòng lệnh sau:
```bash
curl -fsSL https://raw.githubusercontent.com/LeNam7/SeeMe/main/deploy/setup-vps.sh | sudo bash
```

Script sẽ **tự động làm toàn bộ**:
- Cài Node.js 20, PostgreSQL 16, PM2 và Caddy.
- Tạo database PostgreSQL riêng + mật khẩu ngẫu nhiên an toàn.
- Kéo code từ `https://github.com/LeNam7/SeeMe.git`, build Next.js, khởi tạo bảng giá & 4 phòng chính thức.
- Tự động cấp **chứng chỉ HTTPS ổ khóa xanh miễn phí (Let's Encrypt)** cho cả `https://seemehomestay.vn` và tự chuyển `www.seemehomestay.vn` về `seemehomestay.vn`.
- Cuối quá trình sẽ in ra **tài khoản & mật khẩu Admin** (lưu trong `/var/www/seemee/.env`).

---

## Bước 4: Thiết lập nhanh sau khi web lên sóng
1. Mở **`https://seemehomestay.vn/admin`** → đăng nhập bằng tài khoản vừa nhận.
2. Vào tab **Cài đặt** → bấm **Tải ảnh QR từ máy** để tải ảnh mã QR ngân hàng thật của SEEME Homestay.
3. *(Tùy chọn)* Nếu muốn bật gửi Email xác nhận đặt phòng thật, sửa `/var/www/seemee/.env` thêm `SMTP_*` hoặc `RESEND_API_KEY`, rồi chạy `pm2 restart seemee-web`.

---

## Cập nhật web sau này (khi bạn chỉnh sửa thêm tính năng mới)
Chỉ cần SSH vào VPS và chạy 1 lệnh duy nhất:
```bash
sudo bash /var/www/seemee/deploy/update-vps.sh
```
*(Không làm mất dữ liệu đơn hàng, không làm mất ảnh phòng hay ảnh mã QR đã tải lên!)*

## Sao lưu cơ sở dữ liệu PostgreSQL (khuyên chạy định kỳ)
```bash
pg_dump -U seemee_app -h 127.0.0.1 seemee > /root/backup-seemee-$(date +%F).sql
```
