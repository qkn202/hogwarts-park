# 🧙‍♂️ HOGWARTS BOOM ONLINE (v16.0)

Tựa game **Đặt Bóng Nước Phép Thuật** phong cách **Boom Online 2007 (Crazy Arcade BnB) × Hogwarts** — thiết kế giao diện Sảnh Chính chuẩn **Game AAA**, **0 npm dependencies**, chạy mượt `60 FPS` trên cả **PC & Mobile (PWA)**, hỗ trợ chơi Offline đấu AI thông minh, **Phiêu Lưu 777 Tầng Solo**, **Săn 4 Đại Trùm Co-op** và **Đại Chiến 20 Người Online** qua **WebSocket RFC 6455 + SSE 30Hz**.

---

## ✨ Tính Năng Nổi Bật

- **Giao Diện Sảnh Chính Chuẩn Game AAA (`v16.0`):**
  - Phông nền Key-Art 16:9 Đại Sảnh Hogwarts huyền ảo, hệ thống kính mờ Obsidian–Vàng Hogwarts, thanh chế độ tinh gọn 1 hàng, hộp thoại phím điều khiển chuẩn `<dialog>`.
  - **Sân Khấu Nhân Vật Sống (Hero Pedestal):** hiển thị toàn thân chibi phù thủy trên bệ vòng rune phát sáng đổi màu theo Nhà + **Dock 20 chân dung chọn nhanh 1 chạm**.
- **20 Phù Thủy Hogwarts Cân Bằng & Tuyệt Chiêu `[R]`:**
  - Đủ 20 nhân vật độc nhất (*Harry, Hermione, Ron, Draco, Luna, Hagrid, Neville, Ginny, Cedric, Cho, Fred, George, Dumbledore, Snape, McGonagall, Dobby, Sirius, Tonks, Bellatrix, Newt*) với **351 sprite Option 5A** sắc nét, `0` cặp áp đảo chỉ số.
  - **5 hệ Tuyệt Chiêu `[R]`:** *Độn Thổ (Apparate)*, *Expecto Patronum*, *Protego Maxima*, *Lửa Quỷ Fiendfyre (nổ 8 hướng)*, *Wingardium Leviosa*.
- **Vật Phẩm Kinh Điển Boom Online 2007:**
  - *Găng Tay Ném Bóng `[F]`* (ném parabol qua tường gây choáng `0.85s`), *Khiên Phép*, *Bom Điều Khiển Từ Xa `[X]`*, *Kim Chích `[E]`*, *Phi Tiêu `[Q]`*, *Găng Đá Bom*, *Thú Cưỡi* (*Cú Tuyết, Chổi Tia Chớp, Niffler*), *Rớt đồ khi KO* & *Killstreak Banner*.
- **8 Đấu Trường Hogwarts & 5 Kiểu Tường Chiến Thuật:**
  - 4 bản đồ cổ điển `15×13` và 4 đấu trường Mega `31×25` (chứa tới **20 người chơi cùng lúc**, có Camera bám mượt + Minimap chiến thuật): *Tường Đá Gia Cố 2 HP*, *Thùng Pháo Weasley nổ chuỗi*, *Tường Băng → Sàn Trượt Băng*, *Rào Pha Lê xuyên tia nước/phi tiêu*, *Trụ Đệm Bludger bật ngược 180°*.
- **6 Chế Độ Chơi Đầy Đủ:**
  1. **Đấu Tự Do (4P)**
  2. **🗺️ Phiêu Lưu 777 Tầng (7 Năm Học Hogwarts · 3 Tim · Bùa nâng cấp giữa tầng · Lưu tiến trình)**
  3. **⚔️ Đại Chiến 20 Người (`31×25` Mega Royale)**
  4. **Chia Đội 2v2 / 10v10 (Cứu Bồ)**
  5. **Săn Trùm Co-op (4 Đại Trùm Đa Giai Đoạn):** *🐍 Tử Xà Basilisk (24 HP)* · *👻 Giám Ngục Dementor (26 HP)* · *🐉 Rồng Đuôi Gai Hungary (28 HP)* · *⚡ Chúa Tể Voldemort (32 HP)* + Bảng đóng góp MVP/DPS.
  6. **Phòng Online:** WebSocket RFC 6455 (tự fallback SSE), đo Ping trực tiếp, tự kết nối lại, Public Room Browser tự làm mới `5s`, Biểu cảm nhanh `[F1–F4]` và nội suy chuyển động mượt.
- **Âm Thanh 8 Chủ Đề, Mobile Pro & PWA:**
  - 8 bản nhạc nền WebAudio riêng theo từng bản đồ + tăng tốc `1.27×` khi vào Sudden Death.
  - **Mobile Floating Virtual Joystick** cảm ứng + phản hồi rung + cài ứng dụng PWA (`manifest.webmanifest` & `sw.js`).

---

## 🚀 Chạy Local, Build & Kiểm Thử

Yêu cầu: **Node.js 20+** (không cần cài thêm gói ngoài).

```bash
# Chạy máy chủ game tại http://localhost:3017 (gồm Online WebSocket & SSE)
npm start

# Kiểm tra cú pháp toàn bộ 16 module
npm run check

# Build bản tĩnh vào dist/ (dùng cho GitHub Pages / Vercel)
npm run build

# Chạy đủ 28 bài kiểm thử tự động (Engine, 20 Wizards, 4 Bosses, 777 Adventure & WebSocket)
npm test
```

## ⌨️ Phím Điều Khiển Nhanh

| Phím | Chức năng |
| --- | --- |
| `WASD` / `↑↓←→` | Di chuyển 4 hướng |
| `SPACE` / `J` | Đặt Bóng Nước (bấm lần 2 trên bóng để ném khi có Găng) |
| `R` | Kích hoạt Tuyệt Chiêu Phù Thủy |
| `E` / `1` | Kim Chích tự thoát Bóng Nước |
| `Q` / `2` | Bắn Phi Tiêu xuyên Rào Pha Lê |
| `F` | Ném Bóng qua tường (Găng Ném Bóng) |
| `X` | Kích nổ Bom Điều Khiển Từ Xa |
| `F1`–`F4` | Biểu cảm nhanh (*Cứu! · Haha! · Chạy! · Đỉnh!*) |
| `V` · `P` · `M` · `TAB` | Đổi góc xem (20P) · Sắc màu HD/Vivid · Âm thanh · Bật/tắt HUD |
