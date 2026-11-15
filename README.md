# 🪄 Hogwarts: Kẻ Phản Bội Áo Chùng — 3D Social Deduction

Tựa game suy luận xã hội & phản bội tổ đội 3D (*Among Us* × *Goose Goose Duck* × *Nhiệm vụ chung bóp nhau*) lấy bối cảnh lâu đài **Hogwarts**, chạy trực tiếp trên trình duyệt (**PC & Mobile**) bằng **Three.js r187** và **Node.js SSE chống gian lận**.

---

## ✨ Điểm Nhấn Lối Chơi

1. **Không Gian 3D Diorama Cắt Mái + Raycast Fog-of-War (`Three.js r187`):**
   - Góc nhìn từ trên chéo xuống thấy rõ kiến trúc 7 khu vực vòng tròn quanh **Đại Sảnh Đường**, kết hợp **nón tầm nhìn 150 tia Raycast** che khuất hoàn toàn kẻ rình rập sau tường đá và cửa khóa.
2. **Nhiệm Vụ Chung Trên Sân 3D · "Bóp Nhau" & Phản Bội:**
   - **Vạc Độc Dược Chung:** Cả nhóm bê nguyên liệu thả vào vạc — nhưng Tử Thần Thực Tử và Yêu Tinh Peeves có nút **🍄 Bỏ Nấm Độc Ẩn Danh** làm vạc nổ tung sau `4.2s`, hất văng cả đám!
   - **Bùa Đẩy Vật Lý (`⚡ Depulso`):** Ai cũng bắn được tia đẩy làm đồng đội rớt nguyên liệu hoặc văng khỏi **Cầu Phép Cầu Thang Xoay** xuống vực sâu!
   - **Nhổ Nhân Sâm Mandrake Đồng Bộ:** Hợp lực 2 người nhanh gấp 3 lần — trừ khi ai đó lén cài bẫy tiếng hét làm choáng cả phòng!
3. **3 Phe · Bộ 8 Vai Trò Tinh Hoa (Chuẩn *Goose Goose Duck*):**
   - **Phe Học Sinh:** `⚡ Huynh Trưởng` (bắn nhầm người vô tội/Peeves là tự bị Hóa Đá!), `🔥 Song Sinh Weasley` (chui Lò Sưởi Floo), `🔮 Tiên Tri` (soi thời gian & hướng hung thủ quanh tượng Hóa Đá) + Học Sinh thường.
   - **Phe Tử Thần Thực Tử:** `🧪 Bậc Thầy Đa Dịch` (lấy tóc & biến hình thành người khác `18s`), `🧥 Áo Khoác Tàng Hình` (`10s`), `🌀 Kẻ Giấu Xác` (*Evanesco* xóa tượng Hóa Đá).
   - **Phe Thứ 3 Trung Lập:** `🃏 Yêu Tinh Peeves` (thắng độc lập ngay nếu lừa cả Đại Sảnh Đường vote đuổi mình!), `👻 Kẻ Trộm Hồn` (hút đủ Tượng Hóa Đá trước khi bị báo án là thắng riêng!).
4. **4 Bùa Phá Hoại Toàn Trường & Giám Sát:**
   - **Sabotage:** *Bột Tắt Nến Tức Thì*, *Khóa Cửa Đá Colloportus (10s)*, *Nghi Thức Hắc Ám (35s ép 2 đầu lâu đài giải ấn)*, *Bùa Hỗn Loạn Bóng Đen (15s biến tất cả thành bóng áo chùng ẩn danh!)*.
   - **Giám Sát:** *Bản Đồ Đạo Tặc* (chấm chân ẩn danh theo phòng), *Tranh Chân Dung Canh Gác* (mắt tranh phát sáng vàng khi có người soi), *Đồng Hồ Cát Sinh Mệnh* tại Bệnh Thất.
5. **Hồn Ma Hogwarts & AI Phù Thủy Thông Minh (`4–12` người):**
   - Người bị loại hóa **Hồn Ma Bạc** bay xuyên tường, chat riêng Kênh Ma, phụ làm bài tập và buff khiên **Protego** cứu đồng đội!
   - Chơi ngay 1 mình cùng dàn **AI Phù Thủy** hoặc mở phòng LAN/Online `4–12` người với luồng Server lọc gói tin chống nhìn trộm cho từng người chơi.

---

## 🚀 Chạy Game & Kiểm Thử

```bash
npm run build
npm run check
npm test
npm start
```

Mở trình duyệt tại `http://localhost:3017`.
