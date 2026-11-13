# Đề Xuất 3 Concept Game Nguyên Bản Thay Thế Sockbound (Producer Pitch & Technical Reuse Spec)

- **Vai trò soạn thảo:** Game Producer
- **Mục tiêu chiến lược:** Thay thế hoàn toàn *Sockbound* bằng một IP **nguyên bản 100% (thương mại hóa hợp pháp trên Steam / Web / Mobile, không vướng bản quyền Harry Potter hay nhân vật/bối cảnh của Pico Park, Fall Guys, Lethal Company...)**, đồng thời thoát khỏi lối mòn *"đi cảnh giải đố tuyến tính từ trái sang phải một lần rồi thuộc bài"* nhưng vẫn tái sử dụng tối đa khối tài sản kỹ thuật đã xây dựng.
- ** Căn cứ hạ tầng hiện có (Grounding từ Repo & Docs):**
  - **Code đang chạy thực tế (`Live Runtime`):** `engine.cjs` (vật lý xung lực tất định 60Hz, dây đàn hồi Gauss-Seidel + `Adaptive Ledge Slack`, `anchor` / `hauling`, chồng tháp `stacking`, bập bênh `catapult`, phiến trống đồng bộ `20 ticks`, gói Hardcore), `server.cjs` (LAN HTTP + SSE), `dist/game.js` & `dist/supabase.js` (8 người 1 bàn phím, Gamepad, cảm ứng 2 ngón mobile, WebAudio synth thủ tục, Supabase Realtime Host-Authoritative), cùng 66 bài kiểm thử & bot chứng minh khả giải (`tests/maps_v2.test.cjs`).
  - **Kiến trúc mô-đun hợp nhất (`Unified ESM Spec` trong `docs/REMAKE_ARCHITECTURE.md` & `docs/REMOKE_GAME_DESIGN.md`):** `src/core/{physics,mechanics,ai}`, `src/render/*` (Three.js Orthographic Diorama nền `#fffbf4` Warm Ivory + viền mực `#2b283a`), `src/net/*` (64-tick RingBuffer Client-Side Prediction + Rollback + Zero-Reset Host Migration), `src/audio/*`, `src/ui/*`, và `tools/bot-solver/*`.
- **Tuân thủ tuyệt đối `AGENTS.md`:** Toàn bộ gói cơ chế Hardcore (*Standing Death `120 ticks`*, *Crumbling Platforms `75 ticks`*, *No Dangling Jump*, *Mountain Wind*, *Massive Abysses*) được giữ nguyên vẹn 100% trong `src/core/mechanics/hardcore.js` dưới dạng **Chế Độ Thử Thách Tuỳ Chọn (Opt-in Chaos Mutator)** cho game mới — không xóa hay phá vỡ bất kỳ logic hoặc bài test hiện hữu nào.

---

## Concept 1: TILTPOST ISLES — Bưu Cục Đảo Nghiêng

### 1. Tên + Một câu Fantasy
**Tiltpost Isles (Bưu Cục Đảo Nghiêng):** Bạn và hội bạn hóa thân thành đàn chim sẻ bưu tá mũm mĩm trên một hòn đảo nổi chòng chành giữa biển mây, nơi mỗi bước chạy ùa về một phía để chụp kiện hàng đều làm cả hòn đảo nghiêng chúi đầu, biến mọi pha giao thư thành màn xiếc giữ thăng bằng cười ra nước mắt.

### 2. Core Loop 60 Giây (Khác biệt định nghĩa so với Sockbound)
- **`[00s–10s]` Đón hàng rơi từ trời mây:** Từ hai rìa Đông – Tây của hòn đảo bưu cục (đang lơ lửng trên một trục phao mây trung tâm), các kiện hàng đủ chủng loại (*Kiện Đá Nặng `[N]`*, *Kiện Thủy Tinh Dễ Vỡ*, *Kiện Khinh Khí Bay*) đáp dù xuống mặt sàn.
- **`[10s–25s]` Chia đội đối trọng sống (Anti-Clump Split):** Khác hẳn bản năng "cả bầy chạy chung một cục" của *Sockbound*, nếu cả 4–8 chú chim cùng lao sang mép phải nhặt hàng, tổng mô-men trọng lượng làm cả hòn đảo nghiêng gắt $25^\circ\text{–}32^\circ$, hất toàn bộ hàng hóa lẫn đồng đội trượt tuột xuống vực mây! Đội bắt buộc chia đôi ngay lập tức: một nửa chạy sang mép trái bấm `Anchor` ghì đảo cân bằng, nửa còn lại móc dây đai `Tether` kéo kiện hàng ngược dốc về tâm đảo.
- **`[25s–42s]` Đóng dấu đồng thanh & Nạp pháo bưu phẩm:** Nhóm vận chuyển tì vai đẩy kiện hàng `[N]` vào Bàn Dập Mộc ở giữa đảo; 2–4 người chơi căn nhịp nhảy giậm chân cùng lúc (`20 ticks`) lên bàn mực để đóng dấu thông quan, sau đó đẩy kiện hàng lên đầu bệ phóng bập bênh.
- **`[42s–55s]` Cứu nguy Slapstick & Bắn thư lên Khinh Khí Cầu:** Một luồng gió mây thổi tạt làm kiện hàng trượt ra mép vực — 1 bạn nhào theo chụp kịp và treo lơ lửng (`dangling`) cùng kiện hàng dưới gầm đảo; cả đội trên bờ vừa dồn sang phía đối diện để bẩy mũi đảo ngóc lên vừa bấm `Hauling` kéo cả người lẫn hàng về bệ, rồi giậm mạnh đầu bập bênh bắn kiện hàng bay vút trúng giỏ Tàu Mây đang lướt ngang.
- **`[55s–60s]` Chốt chuỗi Combo & Chuyển ca gió mới:** Chuông đồng bưu cục ngân vang cộng điểm chuỗi giao đúng hạn, mặt đảo tạm êm trước khi đợt hàng tiếp theo rơi xuống.
- **Điểm khác biệt định nghĩa với Sockbound:** Thay thế cấu trúc *"chạy vượt chướng ngại vật tuyến tính từ $X=0$ đến cửa thoát"* bằng cấu trúc **"Giữ Thăng Bằng Động & Điều Phối Trọng Lượng Trên Sân Khấu Nổi Duy Nhất"** (Urgency của *Overcooked* kết hợp vật lý mô-men xoắn *Super Monkey Ball / Heave Ho*, hoàn toàn không có công thức nấu ăn phức tạp).

### 3. Số Người Chơi & Vai Trò
- **Sĩ số:** Co-op **2–8 người** (tối thiểu 2 người thật; hỗ trợ thêm chế độ luyện tập `1 người + 1–3 Bot Bưu Tá`).
- **Vai trò:** **Đồng vai xuất phát, bất đối xứng động theo tải trọng (Dynamic Load Asymmetry)**.
  - Mọi người chơi đều vào trận với cùng một nhân vật *Chim Sẻ Bưu Tá (Puffbird)* đồng nhất về chỉ số gốc để giữ trải nghiệm pick-up-and-play tức thì (không tốn thời gian đọc bảng kỹ năng phức tạp).
  - Sự bất đối xứng nảy sinh **ngay lúc tương tác vật lý**:
    - **Người bê Kiện Đá Chì:** Khối lượng hiệu dụng tăng $2.8\times$, lực nhảy giảm còn $55\%$, trở thành "quả tạ di động" có thể một mình dằn lại góc nghiêng của 3 đồng đội bên kia đảo.
    - **Người bê Kiện Khinh Khí:** Trọng lực hiệu dụng giảm còn $0.35\times$ (nhảy lơ lửng cao gấp đôi nhưng cực dễ bị gió thổi bay khỏi đảo), cần 1 đồng đội dưới sàn giữ dây `Tether` như thả diều để bay lên hái Tem Vàng lơ lửng.
    - **Người giữ Neo Đối Trọng (Ballast Anchor):** Đứng sát rìa cao của đảo giữ `S / ↓` để tăng ma sát gấp $5\times$ và ghì mô-men hồi phục mặt sàn.
- **Nguyên tắc Co-op mới (thay cho "Không ai qua một mình"):** **"Định Luật Đối Trọng Sống" ($\sum r_i m_i g \approx 0$)** — Không một cá nhân nào tự dập mộc hay tự khiêng nổi kiện `[N]`, nhưng nếu cả đội tụ tập một chỗ mà thiếu người đứng đối trọng ở đầu kia, cả sân khấu sẽ lật nghiêng trừng phạt tức khắc.

### 4. Cơ Chế Vật Lý Chủ Đạo (4 Mechanics Kỹ Thuật)
1. **Sân Khấu Mô-men Xoắn Toàn Đảo (Full-Island Rigid Torque Deck):**
   - Kế thừa trực tiếp phương trình mô-men xoắn từ `src/core/physics/seesaw.js` (`τ = Σ (u_i - pivotU) * mass_i * gravity * torqueFactor`), áp dụng lên toàn bộ mặt đảo chính rộng `960px–1360px` với góc nghiêng $\theta \in [-0.42, +0.42]\text{ rad}$, hệ số cản góc `damping = 0.92` và lò xo phao hồi vị `k_restore = 0.015`.
   - Khi $|\theta| > 0.10\text{ rad}$, thành phần trọng lực trượt dọc mặt nghiêng $a_u = g \sin\theta$ cộng trực tiếp vào vận tốc ngang `vu` của mọi kiện hàng chưa chốt và người chơi không giữ `Anchor`.
2. **Dây Đai Cứu Hàng & Kéo Vực (Elastic Cargo & Rescue Tether):**
   - Tái sử dụng bộ giải ràng buộc vị trí **Gauss-Seidel 6–10 vòng lặp** kèm `Adaptive Ledge Slack` trong `src/core/physics/tether.js` (`engine.cjs:constrainRopes`).
   - Thay vì xích vĩnh viễn cả 8 người thành một dây dài gây rối giữa sân hẹp, mỗi trạm tời trên đảo cho phép móc dây đai ngắn (`restLength = 130px, maxLength = 200px`) nối 1–2 người chơi với Kiện Hàng Quý hoặc nối đôi cứu hộ. Khi bạn hoặc hàng rơi qua mép đảo (`dangling = true`), luật `No Dangling Jump` khóa tự nhảy trên không, ép đồng đội trên mặt đảo phải vừa chạy sang bờ đối diện bẩy đảo ngóc lên vừa giữ `Hauling` kéo hàng về.
3. **Kiện Hàng Đếm Lực Đẩy `[N]` Phụ Thuộc Góc Dốc (Slope-Aware Heavy Parcels):**
   - Mở rộng `src/core/physics/impulse-blocks.js` (`heavy_push [N]`): kiện hàng lớn yêu cầu `reqPushers = clamp(ceil(N * 0.5), 2, 5)` người tì vai cùng hướng để đẩy lên dốc nghiêng ($\theta > 0$); ngược lại, khi đảo nghiêng xuôi chiều trượt, kiện hàng tự lao đi như xe không phanh đòi hỏi tối thiểu 2 người đứng chặn phía trước bấm `Anchor` làm phanh sống!
4. **Bàn Dập Mộc Đồng Bộ & Máy Bắn Bưu Phẩm (Sync-Stamp Press & Catapult Launcher):**
   - Bàn Dập Mộc tái dụng nguyên khối `src/core/mechanics/drums-gates.js` (`mode: "sync_land"`, `windowTicks = 20`, số bàn đạp co giãn `clamp(N, 2, 4)`): cả nhóm phải tiếp đất lên các núm mực trong vòng `0.33s` để đóng dấu thông quan cho kiện hàng nằm ở khay giữa.
   - Bệ Phóng Bưu Phẩm tái dụng `seesaw.js` (`mode: "catapult"`, `launchVy = 17.0`, `stompWindowTicks = 20`): đặt kiện hàng đã đóng dấu ở đầu phải, 1–2 đồng đội nhảy từ bục cao (`stack2 = 95px`) dậm mạnh đầu trái để bắn kiện hàng theo quỹ đạo parabol vào rổ Tàu Mây (`elevators.js` `sine_mover` + kiểm tra vùng đích `orb.goalX/Y`).

### 5. Tận Dụng Infra Hiện Có & Chấm Điểm Reuse
- **`src/core` Physics (và `engine.cjs` hiện hữu) — Reuse `88%`:**
  - Dùng thẳng `integrator.js`, `collision.js`, `stacking.js` (Bottom-Up Carrier Tree cho phép chồng 2–3 chú chim lên đầu nhau bắt kiện hàng dù cao hoặc nhảy lấy đà dậm máy bắn), `tether.js` (`anchor`, `hauling`, `ropeFray`), `impulse-blocks.js`, `seesaw.js` (`torque` + `catapult`).
  - Dùng `drums-gates.js` (`sync_land` = Bàn Dập Mộc, `conveyor_brake` = Băng Chuyền Phân Loại Hàng), `gadgets.js` (`orb` = Kiện Thủy Tinh nảy vỡ nếu rơi quá tốc độ), `environment.js` (`updraft_fan` = Luồng Gió Nâng hai bên hông đảo, `ice` = Vệt Mưa Mây Trơn).
  - Bảo tồn 100% `hardcore.js` làm chế độ **"Ca Trực Bão Dông (Storm Shift)"**: bật `Standing Death 120 ticks` (sàn đảo tích điện mây giông, đứng yên quá 2s bị sét nhẹ hất văng!), `Crumbling Slabs 75 ticks` cho các bục mây rìa đảo, và `No Dangling Jump`.
- **Renderer Three.js Orthographic Pastel (`src/render/*`) — Reuse `82%`:**
  - **Độ phù hợp Art Direction:** Hoàn hảo tuyệt đối. Nền kem ấm `#fffbf4` (Warm Ivory) / `#f2faff` (Sky) phối cùng đường viền mực in `#2b283a` (`outline-factory.js` `EdgesGeometry`) và ánh sáng 3 điểm đổ bóng mềm (`PCFSoftShadowMap`) biến hòn đảo thành một sa bàn đồ chơi giấy gấp sắc sảo, giúp người chơi đọc góc nghiêng của đảo bằng mắt thường trong `< 0.5s`.
  - **Cần thay đổi gì:** Thay `elf-rig-3d.js` bằng `puffbird-rig-3d.js` (thân hình cầu dẹt `SphereGeometry` + mỏ nón nhỏ + túi thư đeo chéo + mũ bưu tá pastel, ít đa giác hơn cả gia tinh cũ); bỏ `boss-rigs-3d.js`; bọc toàn bộ `Mesh` tĩnh của mặt đảo trong `stage-builder.js` vào một `islandRootGroup` xoay `rotation.z = -island.angle` mỗi frame (không tốn CPU cập nhật từng viên gạch, không cần chunk culling 21,000px vì sân chơi gọn trong 1 khung hình `1400px`). Giữ nguyên `fallback-2d.js` cho test headless Node VM.
- **`tools/bot-solver` & `squad-bot.js` — Reuse `75%`:**
  - **Validate Map & Quota:** Chỉnh sửa `planners.js` và `invariants.js` để tự động kiểm định mỗi màn: (1) *Anti-Solo*: 1 người chạy ra rìa lấy hàng nặng chắc chắn làm nghiêng đảo trượt mất hàng hoặc không đủ người dập mộc (`soloPass === false`); (2) *Co-op Solvable*: đội $N \in \{2, 3, 4, 8\}$ hoàn thành định mức giao thư trong thời gian `par` mà góc nghiêng luôn kiểm soát được dưới ngưỡng lật.
  - **AI Đồng Đội (`squad-bot.js`):** Dùng còi `Q` với 3 chế độ sẵn có: `Hold` (bot tự chạy sang phía đối diện người chơi để giữ đối trọng cho đảo phẳng!), `Assist` (phụ đẩy kiện `[N]` và nhảy dập mộc cùng tick), `Follow` (chạy theo người chơi).
- **Netcode Prediction + Rollback (`src/net/*` + `server.cjs` + `dist/supabase.js`) — Reuse `95%`:**
  - Tái sử dụng nguyên vẹn `ring-buffer.js` (`64 ticks`, hash `fnv1a32`, lượng tử hóa `1/256`), `predictor.js`, LAN SSE delta (`server.cjs`) và Supabase Realtime kèm Zero-Reset Host Migration. Prediction + Rollback phát huy giá trị cao nhất ở **biến góc nghiêng chung `island.angle`** và **cửa sổ dập mộc `20 ticks`**, triệt tiêu hoàn toàn hiện tượng mặt sàn giật cục (rubber-banding) khi đồng đội ở xa nhảy sang mép đảo ở RTT `80–120ms`.
- **Điều khiển 8-Keyboard / Gamepad / Touch (`src/ui/input-manager.js`) — Reuse `90%`:**
  - Giữ **nguyên 100% sơ đồ 5 phím/người cho 8 người trên 1 bàn phím** (`Trái`, `Phải`, `Nhảy`, `Neo S/↓`, `Ôm/Ném X/`), tay cầm Gamepad và cụm cảm ứng 2 ngón cái trên Mobile Landscape (nhân vật luôn to rõ vì camera không phải zoom xa cho map dài).
- **WebAudio Procedural (`src/audio/*`) — Reuse `90%`:**
  - Giữ nguyên `AudioDirector` và `synths.js`: Marimba/Kalimba chơi giai điệu gió mây ngũ cung vui tươi, Timpani tạo tiếng dập mộc trầm ấm đồng bộ, Celesta ngân vang khi kiện hàng lọt giỏ Tàu Mây, bổ sung thêm 1 oscillator trượt cao độ cảnh báo khi góc đảo vượt $22^\circ$.
- **Chấm điểm Reuse tổng thể:** **`85%`**

### 6. Rủi Ro Kỹ Thuật TOP 3 (Và phần Engine cần viết mới)
1. **Va chạm AABB trên hệ sàn nghiêng nhiều bậc (CHƯA CÓ trong engine hiện tại):**
   - *Hiện trạng:* `collision.js` chỉ giải va chạm hộp chữ nhật thẳng đứng trục thế giới `(x, y)`, còn `seesaw.js` chỉ tính cao độ mặt phẳng đơn cho 1 thanh ván mỏng. Nếu xoay các khối bục và kiện hàng `[N]` trong không gian thế giới, hộp va chạm AABB sẽ bị biến dạng thành OBB không tương thích với `stacking.js`.
   - *Cần viết mới:* Mô-đun `src/core/physics/island-frame.js` (~180 dòng) thực thi toàn bộ tích phân và va chạm trên đảo trong **Hệ quy chiếu cục bộ của Đảo $(u, v)$** (nơi mặt đảo và các bục con luôn vuông góc phẳng phiu!), chỉ biến đổi véc-tơ trọng lực thành $\mathbf{g}_{\text{local}} = (g \sin\theta, -g \cos\theta)$. Chỉ khi thực thể rơi ra khỏi biên $|u| > W_{\text{island}}/2$ mới chuyển sang tọa độ thế giới. Giữ trọn 100% tính tất định của AABB và `stacking.js`!
2. **Xoắn ốc "Lật Đảo Dây Chuyền" ở phòng đông 6–8 người:**
   - *Hiện trạng:* `seesaw.js` hiện dùng hằng số `torqueFactor = 0.0048` cố định cho 2–4 người. Với 8 người + 3 kiện hàng nặng cùng dồn một bên, mô-men xoắn tăng vọt gấp 4 lần gây chạm trần góc nghiêng tức khắc.
   - *Cần viết mới:* Hàm co giãn mô-men quán tính đảo theo sĩ số $I(N) = I_0 (0.65 + 0.35 N)$ kèm lực đệm phao phi tuyến ở biên góc ($|\theta| > 0.32\text{ rad}$) để đảo nghiêng kịch tính báo động nhưng vẫn cho đội `~2.5s` chạy cứu vãn.
3. **Đồng bộ trạng thái "Bê Kiện Hàng Động" (`Grab/Carry Link`) qua Rollback:**
   - *Hiện trạng:* Engine cũ chỉ có `toss` tức thời hoặc nhặt `lantern`/`bonusSocks` không khối lượng; chưa có liên kết cầm nắm hai chiều làm thay đổi khối lượng & lực nhảy của người cầm kéo dài nhiều tick.
   - *Cần viết mới:* Quản lý trạng thái ràng buộc `carryingParcelId` / `holderId` (~120 dòng trong `src/core/mechanics/parcels.js`), đưa cặp khóa này vào chuỗi băm `fnv1a32` của `StateRingBuffer` để Rollback khôi phục chính xác trạng thái rơi/chụp hàng.

### 7. MVP Scope 6–8 Tuần Solo Dev (IN vs. STRICT CUT)
- **Thời gian mục tiêu:** **6.5 tuần** (4 tuần core + 12 màn chơi, 1.5 tuần rig/UI/audio, 1 tuần polish + bot-solver + test online).
- **PHẠM VI GIỮ LẠI & LÀM MỚI (IN SCOPE):**
  - Hệ tọa độ đảo nghiêng `island-frame.js` + đồng hồ con lắc báo góc nghiêng trực quan ngay tâm đảo.
  - 4 loại bưu kiện (*Kiện Thường*, *Kiện Đá Nặng `[N]`*, *Kiện Thủy Tinh `orb`*, *Kiện Khinh Khí*) + 4 cơ quan (*Bàn Dập Mộc*, *Máy Bắn Bập Bênh*, *Trạm Dây Đai Cứu Hàng*, *Quạt Gió Tạt*).
  - Mô hình 3D *Chim Sẻ Bưu Tá* (8 màu pastel + 4 mũ cơ bản), **12 Ca Trực (Stages)** chia 3 vùng thời tiết mây, tích hợp sẵn chế độ khó *Ca Trực Bão Dông* (`hardcore.js`) và đủ chơi Local 8 phím / LAN / Supabase.
- **DANH SÁCH CẮT BỎ DỨT KHOÁT (STRICT CUT LIST):**
  - **CUT 1:** Bỏ hoàn toàn hệ trục chiều sâu 3D `Z` (`remake_25d`), đạn phép, thanh máu và toàn bộ 8 Boss nhiều phase (`combat-boss.js`, `boss-rigs-3d.js`).
  - **CUT 2:** Bỏ hệ thống 4 Nhà/Phái bất đối xứng và Xưởng rèn Build chỉ số (`houses.js`, `forge`) — giữ nhân vật xuất phát đồng nhất 100%.
  - **CUT 3:** Bỏ toàn bộ cơ chế quang học laser/gương khúc xạ (`optics-lantern.js`), gạch đảo trọng lực (`gravity_flip`), đội hình phản chiếu gương (`mirror_input`).
  - **CUT 4:** Bỏ Daily Seeded Map, Ghost Replay, hệ thống tiền tệ mở khóa cửa hàng và bảng Trophies (chỉ giữ chấm 1–3 Sao theo định mức bưu kiện + Huy hiệu cuối ca).

### 8. Vì Sao Game Này THAY THẾ Được Sockbound Chứ Không Phải Remake
*Sockbound* bản chất là một **game giải đố vượt chướng ngại vật theo kịch bản cố định** — khi cả đội đã giải xong bài toán "xếp tháp 3 người leo tường ở mét thứ 900", màn chơi đó gần như hết giá trị khám phá ở lần chơi thứ hai. *Tiltpost Isles* thay thế hoàn toàn định nghĩa vui chơi đó bằng **"Hài Kịch Thăng Bằng Hệ Thống & Phối Hợp Khẩn Cấp (Systemic Physics Party Game)"**: không có hành trình A-đến-B, không có cửa thoát, và đảo ngược phản xạ tụ tập của *Pico Park* thành bài toán chia người đối trọng liên tục biến thiên theo từng kiện hàng rơi xuống, mang lại vòng đời chơi lại (replayability) dài gấp nhiều lần với chi phí sản xuất nội dung thấp hơn hẳn.

---

## Concept 2: QUILTKIN — Khâu Mây: Bầy Cuộn Len

### 1. Tên + Một câu Fantasy
**Quiltkin (Khâu Mây: Bầy Cuộn Len):** Bạn và đồng đội là những cuộn len đan tay tròn trịa nhảy nhót trên thảo nguyên chăn bông ấm nắng, tự căng sợi chỉ nối giữa thân mình thành tấm bạt lò xo, giương ná thun bắn đồng đội bay vút qua khe vải rách và khép vòng lưới vây đàn cừu bông tinh nghịch về chuồng.

### 2. Core Loop 60 Giây (Khác biệt định nghĩa so với Sockbound)
- **`[00s–12s]` Vết rách chỉ mở toác & Đàn Cừu Bông xổng chuồng:** Trên thảo nguyên ghép vải 2.5D `(X, Y, Z)` rực nắng, đường chỉ khâu giữa hai mảnh Đảo Vải bất ngờ bung ra làm đàn *Cừu Bông Mây (Cloud-Puffs)* nảy tưng tưng tứ tán về phía mép vực.
- **`[12s–28s]` Căng dây hình học vây đàn (Living Fence & Polygon Corral):** Một người chạy bộ đuổi theo chỉ làm Cừu Bông nảy trốn nhanh hơn! 3–4 người chơi lập tức chạy bọc sườn và cắm chốt `Anchor`, kéo căng các đoạn sợi len nối giữa cơ thể tạo thành hàng rào đàn hồi bật ngược đàn Cừu quay đầu, rồi khép thành hình tam giác/tứ giác dắt cả đàn lăn êm về chuồng gỗ.
- **`[28s–44s]` Hóa thân thành Bạt Nhún & Ná Thun Người (Human Elastic Contraption):** Một chú Cừu Vàng nhảy vọt lên bục gối cao bên kia khe rách; P1 và P2 đứng trụ hai bên kéo căng sợi len ngang sườn làm **đệm bạt nhún sống** để P3 nhảy dậm lên giữa sợi dây bật vọt lên cao (hoặc P3 nắm giữa sợi dây lùi về sau kéo căng như **ná cao su** phóng mình bay vút sang mảnh đảo trôi bên kia!).
- **`[44s–56s]` Khâu liền hai hòn đảo (Co-op Island Stitching):** Đáp sang đảo bên kia, P3 móc đầu chỉ vào Khuy Áo Gỗ rồi hô lớn; cả đội bên đảo chính đồng loạt ghì `Anchor + Hauling` kéo tời tổng lực (`[N]` người) để khâu hai mảnh chăn bông trượt xích lại gần nhau cho tới khi khớp khóa *"TÁCH!"* thành một thảo nguyên liền lạc.
- **`[56s–60s]` Chốt sổ Cừu Bông & Ngân tiếng đàn dây:** Những chú cừu cuối cùng lăn qua đường khâu mới vào chuồng, sợi len cả đội rung lên hợp âm Kalimba ấm áp mở sang mảnh chăn kế tiếp.
- **Điểm khác biệt định nghĩa với Sockbound:** Trong *Sockbound*, sợi dây là **xiềng xích thụ động trừng phạt người đi lệch** trên hành lang hẹp; trong *Quiltkin*, sợi dây chính là **vũ khí hình học chủ động trong không gian 2.5D** — người chơi không đi tìm công cụ trên bản đồ mà *dùng chính vị trí đứng của đội hình để tạo thành công cụ vật lý* (tường chắn, bạt lò xo, ná thun, lưới vây, dây tời).

### 3. Số Người Chơi & Vai Trò
- **Sĩ số:** Co-op **2–8 người** (tối thiểu 2 người; rực rỡ nhất ở 3–6 người khi khép đa giác linh hoạt; ở phòng 2 người bản đồ tự động trồi lên các *Cọc Khuy Áo Phụ Trợ* để nối tam giác).
- **Vai trò:** **Bất đối xứng nhẹ theo Chất Liệu Sợi (4 Yarn Archetypes — kế thừa cấu trúc nhân hệ số của `houses.js` nhưng mang bản sắc thủ công hoàn toàn mới)**:
  - **Len Bông Xù (Puff Wool):** Đoạn dây nối từ thân có hệ số bật nảy $+35\%$ — chuyên đứng làm trụ đệm bạt nhún và ná thun.
  - **Chỉ Dù Bện (Canvas Twine):** Ma sát khi cắm `Anchor` tăng $7\times$ và lực kéo tời khâu đảo $+25\%$, đổi lại tốc độ lăn giảm $10\%$ — chuyên làm cọc góc giữ lưới.
  - **Tơ Lụa Mượt (Silk Thread):** Hồi chiêu lướt (`dash`) nhanh gấp đôi để bọc đầu đàn Cừu Bông chạy trốn, đổi lại sức căng bạt nhún yếu hơn $15\%$.
  - **Len Nhung Ấm (Cozy Felt):** Tỏa vòng hơi ấm bán kính `140px` làm đàn Cừu Bông giảm tốc độ hoảng loạn đi $30\%$ khi lại gần.
- **Nguyên tắc Co-op mới (thay cho "Không ai qua một mình"):** **"Định Luật Hình Học Đồng Đội — 1 Người Là Chấm, 2 Người Mới Thành Dây, 3+ Người Mới Thành Lưới"** — Về mặt toán học, 1 người đi lẻ có diện tích chắn bằng $0$ (không tạo nổi đoạn thẳng bật nảy, không giương được ná thun, không khép được đa giác gom bầy).

### 4. Cơ Chế Vật Lý Chủ Đạo (4 Mechanics Kỹ Thuật)
1. **Va Chạm Đoạn Dây Căng Chủ Động (Active Tether-Segment Impulse):**
   - Tận dụng bộ giải dây `src/core/physics/tether.js` kết hợp hàm khoảng cách điểm – đoạn thẳng `pointToSegment2D` trong `src/core/math.js` (hiện đang dùng cho cánh quạt 4 lưỡi `rotors` của `engine.cjs`).
   - Khi hai người chơi $P_a, P_b$ bấm `Anchor` kéo căng đoạn dây $AB$ đạt ngưỡng $L \ge 0.85 L_{\text{rest}}$, đoạn $AB$ bật cờ `activeCollider = true`: mọi đồng đội $P_c$ hoặc Cừu Bông va vào đoạn $AB$ sẽ nhận xung lực bật nảy vuông góc `J = clamp(k_elastic * tension, 11.5, 17.5)`, đồng thời truyền phản lực giật ngược nhẹ lên hai trụ $P_a, P_b$ tạo cảm giác đàn hồi chân thật.
2. **Ná Thun Ba Đỉnh (3-Body Human Slingshot):**
   - Trên mặt phẳng `(X, Z)`, khi $P_a$ và $P_b$ cắm chốt `Anchor` cách nhau `140px–220px`, người chơi $P_c$ giữ phím tương tác nắm trung điểm sợi dây và đi lùi kéo giãn hai nhánh dây tới `maxLength = 260px`. Khi $P_c$ buông phím, véc-tơ tổng hợp lực căng $\mathbf{F} = k (\mathbf{u}_{ca} + \mathbf{u}_{cb})$ phóng $P_c$ bay vút qua trung điểm $AB$ với tầm xa gấp $2.4\times$ bước nhảy thường.
3. **Đa Giác Vây Đàn & Đàn Cừu Bông Tất Định (Polygon Corral & Deterministic Flock):**
   - Mỗi chú Cừu Bông kết hợp vật lý nảy tròn của `orb` (`gadgets.js`, `gravityScale = 0.45`) với trạng thái cảnh giác chung của `shared_horde` (`hazards.js`, đảo ngược từ quái đuổi sang thú chạy trốn người đi lẻ nhưng bật nảy êm ái khi chạm đoạn dây căng).
   - Khi $k \ge 3$ đỉnh (người chơi hoặc Cọc Khuy Áo nối chỉ) tạo thành chu trình khép kín bao quanh đàn Cừu (kiểm tra bằng thuật toán `pointInPolygon` trên mặt phẳng `(X, Z)`), đàn Cừu lập tức đổi sang trạng thái *"An Tâm Theo Đàn"* và tự lăn theo tâm trọng học của đa giác về thẳng cổng chuồng.
4. **Tời Khâu Đảo Vải `[N]` (Quilt-Patch Winch & Bridge Snap):**
   - Kết hợp `elevators.js` (`sine_mover` cho đảo vải trôi) và `impulse-blocks.js` (bộ đếm lực `[N]` + khóa khớp `bridge snap`). Sau khi bắn ná 1 người sang đảo trôi để móc chỉ vào Khuy Neo, tối thiểu `N` người bên bờ chính phải cùng giữ `Anchor + Kéo lùi` (`hauling`) thắng lực gió trôi để kéo hai mép vải khâu sập vào nhau thành mặt sàn cố định.

### 5. Tận Dụng Infra Hiện Có & Chấm Điểm Reuse
- **`src/core` Physics (và `engine.cjs` / `remake-engine.cjs`) — Reuse `68%`:**
  - Tái sử dụng không gian 3 chiều `(X, Y, Z)` của cấu hình `remake_25d` (`depth = 500`, `zAxis3D = true`), `math.js` (`pointToSegment2D`, `dist3D`, `fnv1aHash`), `rng.js` (`mulberry32` giữ hướng chạy của Cừu Bông tất định 100% qua mạng), `tether.js` (Gauss-Seidel + `anchor` + `hauling` + `ropeFray`), `stacking.js` (chồng vai nâng độ cao sợi dây để chắn Cừu Vàng nhảy cao), `impulse-blocks.js` (đếm lực kéo `[N]` & khớp nối đảo).
  - Kế thừa bộ khung nhân hệ số của `houses.js` (đổi thành 4 Chất Liệu Sợi trong bản mở rộng), `gadgets.js` (`orb`), `environment.js` (`updraft_fan` làm quạt hong chăn), và bảo tồn nguyên vẹn `hardcore.js` làm chế độ **"Gió Bấc Bung Chỉ"** (đứng yên quá `120 ticks` bị rối chỉ đóng băng tại chỗ, căng dây quá `150 ticks` bị đứt chỉ `ropeFray`, mép vải mục sập sau `75 ticks`).
- **Renderer Three.js Orthographic Pastel (`src/render/*`) — Reuse `80%`:**
  - **Độ phù hợp Art Direction:** Rất cao. Camera xiên 2.5D của `camera-controller.js` (`offset +110, +185, +480`) kết hợp bảng màu `#fffbf4` Warm Ivory, `#f8f6ff` Lavender, `#f3fcf8` Mint và đường viền mực `#2b283a` tạo cảm giác như **đường chỉ khâu viền trên mô hình vải dạ thủ công (felt diorama)**.
  - **Cần thay đổi gì:** Thay `elf-rig-3d.js` bằng `yarnling-rig-3d.js` (cuộn len tròn + mắt khuy gỗ + khăn tai thỏ) và mesh Cừu Bông (`IcosahedronGeometry` bo tròn trắng xốp); nâng cấp bộ vẽ dây trong `gizmo-updaters.js` thành dải ruy-băng len đổi màu sáng rực khi dây đạt độ căng đàn hồi, kèm **bóng đổ dải dây thẳng đứng xuống mặt đất** để người chơi dễ căn trục chiều sâu `Z`.
- **`tools/bot-solver` & `squad-bot.js` — Reuse `60%`:**
  - **Validate Map:** Dùng `bot-solver` kiểm chứng bất biến 1 người không thể gom đủ định mức Cừu Bông hoặc kéo đảo `[N >= 2]`, đồng thời xác nhận số lượng Cọc Khuy Áo phụ trợ đủ để đội 2 người khép kín tam giác trên mọi màn.
  - **AI Đồng Đội (`squad-bot.js`):** Khi chơi ít người, còi `Q (Hold)` biến Bot thành "Cọc Len Thông Minh" tự chạy ra giữ góc đối xứng và cắm `Anchor` để người chơi thật rảnh tay giương ná hoặc khép vòng vây.
- **Netcode Prediction + Rollback (`src/net/*`) — Reuse `90%`:**
  - Dùng nguyên vẹn `InputRingBuffer(64)` + `StateRingBuffer(64)` + Rollback. Va chạm bật nảy vào dây căng và góc phóng ná thun phụ thuộc trực tiếp vào tọa độ tức thời của 2 đồng đội giữ đầu dây, nên Rollback + làm mượt `visualErrorOffset * 0.65` là chìa khóa giúp pha bắn ná online mượt như chơi offline.
- **Điều khiển 8-Keyboard / Gamepad / Touch (`src/ui/input-manager.js`) — Reuse `72%`:**
  - Chơi Online, Gamepad và cảm ứng 2 ngón trên Mobile hoạt động hoàn hảo với di chuyển 8 hướng `(X, Z)`.
  - **Điểm cần điều chỉnh cho Local 1 bàn phím:** Sơ đồ 8 người trên 1 bàn phím của `README.md` chỉ cấp 5 phím/người (1 trục ngang + Nhảy + Neo + Hành động), không đủ phím đi sâu/ra ngoài trục `Z` cho cả 8 người mà không kẹt mạch phím (keyboard ghosting). Giải pháp: trên 1 bàn phím vật lý mở tối đa **4 người** (đủ cụm phím 4 hướng), còn người chơi thứ **5–8 tại phòng khách** kết nối tay cầm Gamepad hoặc quét QR vào `server.cjs` LAN để dùng điện thoại làm tay cầm cảm ứng!
- **WebAudio Procedural (`src/audio/*`) — Reuse `88%`:**
  - Kết nối trực tiếp độ căng sợi len vào bộ phát âm `Pizzicato / Kalimba` của `synths.js`: mỗi lần người chơi hoặc Cừu Bông nảy vào dây căng sẽ gảy lên nốt nhạc có tần số tỷ lệ với lực căng dây, biến cả cánh đồng thành cây đàn hạc sống.
- **Chấm điểm Reuse tổng thể:** **`72%`**

### 6. Rủi Ro Kỹ Thuật TOP 3 (Và phần Engine cần viết mới)
1. **Xuyên hầm (Tunneling) khi vật thể bay nhanh va vào đoạn dây đang di chuyển trong 2.5D (CHƯA CÓ trong engine hiện tại):**
   - *Hiện trạng:* `pointToSegment2D` trong `engine.cjs` chỉ kiểm tra cánh quạt quay quanh trục cố định trên mặt phẳng 2D; chưa có giải va chạm liên tục giữa một quả cầu rơi nhanh (`vy = -14 px/tick`) với một đoạn dây mà cả hai đầu mút $P_a, P_b$ cũng đang di chuyển trong `(X, Y, Z)`.
   - *Cần viết mới:* Mô-đun `src/core/physics/active-string.js` (~240 dòng) chạy kiểm tra **Swept Sphere-vs-Capsule** chia 3 sub-steps cho các đoạn dây đang căng, đi kèm vùng hút căn trục nhẹ (**Z-Snap Magnetism `±22px`**) khi đồng đội rơi từ trên xuống gần dây để nhảy bạt nhún luôn trúng, không ức chế vì lệch góc nhìn xiên.
2. **AI Đàn Cừu Bông (`Flock/Boids`) dễ kẹt góc hoặc tản mác gây ức chế:**
   - *Hiện trạng:* Engine chỉ mới có `orb` nảy đơn lẻ và `shared_horde` bay theo hàm lượng giác cố định, chưa có hành vi bầy đàn tương tác với rào chắn động của người chơi.
   - *Cần viết mới:* Mô-đun `src/core/mechanics/fluff-flock.js` (~220 dòng) cài đặt lực Boids tất định (Cohesion gom đàn nhẹ + né người đi lẻ + phản xạ gương khi chạm dây căng + tự cuốn vào tâm khi lọt trong đa giác khép kín), lượng tử hóa vị trí `1/256` cuối mỗi tick để bảo toàn 100% tính deterministic cho Rollback.
3. **Độ phức tạp tô-pô nếu nhiều sợi dây vắt chéo nhau ở phòng 8 người:**
   - *Hiện trạng:* `tether.js` hiện nối chuỗi tuyến tính `P[0]—P[1]—...—P[n-1]`. Nếu cho phép 8 người nối chéo tùy ý thành đồ thị đầy đủ $K_8$, số cạnh lên tới 28 đoạn gây rối mắt và nặng bộ giải ràng buộc.
   - *Cần viết mới:* Luật nối chỉ thông minh `Near-Neighbor Ring Topology` (~90 dòng): mỗi người chỉ nối tối đa 2 đầu chỉ với 2 đồng đội (hoặc Cọc Khuy) gần nhất khi bấm giữ nút Căng Chỉ, giới hạn số đoạn dây hoạt động $\le N$ đoạn rõ ràng, dễ đọc.

### 7. MVP Scope 6–8 Tuần Solo Dev (IN vs. STRICT CUT)
- **Thời gian mục tiêu:** **7.5 tuần** (3.5 tuần `active-string` + `fluff-flock` + tời khâu đảo, 2 tuần 10 màn chơi + Cọc Khuy thích ứng, 2 tuần 3D textile art + QR LAN controller + polish).
- **PHẠM VI GIỮ LẠI & LÀM MỚI (IN SCOPE):**
  - Vật lý dây chủ động `active-string.js` (hàng rào chắn Cừu, bạt nhún người, ná thun 3 đỉnh, Z-Snap + bóng dây trên đất).
  - Đàn Cừu Bông `fluff-flock.js` với 2 chủng loại (*Cừu Trắng Lăn Đất* & *Cừu Vàng Nhảy Cao*) + cơ chế khép đa giác dẫn đàn về chuồng + Tời Khâu Đảo Vải `[N]`.
  - **10 Thảo Nguyên Chăn Bông (Meadows)**, mô hình 3D *Búp Len* & *Cừu Bông*, giao diện tay cầm cảm ứng LAN cho người chơi thứ 5–8 tại chỗ, cùng chế độ thử thách *Gió Bấc Bung Chỉ* (`hardcore.js`).
- **DANH SÁCH CẮT BỎ DỨT KHOÁT (STRICT CUT LIST):**
  - **CUT 1:** Cắt toàn bộ 4 Chất Liệu Sợi bất đối xứng khỏi MVP (mọi cuộn len dùng chung 1 bộ thông số chuẩn trong MVP; đẩy `yarn-perks` sang bản cập nhật 1.1 sau khi cân bằng xong vật lý dây gốc).
  - **CUT 2:** Cắt cơ chế đan mạng nhện đa nút giao cắt vật lý dây-với-dây (2 đoạn dây đi xuyên qua nhau bình thường, chỉ tương tác với người chơi, Cừu Bông và Cọc Khuy).
  - **CUT 3:** Cắt sạch Boss chiến đấu, tia laser, gương khúc xạ, thang máy tải trọng, bập bênh mô-men.
  - **CUT 4:** Cắt trình sinh thảo nguyên ngẫu nhiên (Daily Seed), Ghost Replay, cửa hàng trang phục và Trophies.

### 8. Vì Sao Game Này THAY THẾ Được Sockbound Chứ Không Phải Remake
*Sockbound* ép người chơi chịu đựng sợi dây như một hình phạt trên đường chạy vượt chướng ngại vật. *Quiltkin* biến chính sợi dây đó thành **trung tâm sáng tạo của một game Sandbox Chăn Dắt & Hình Học Đàn Hồi 2.5D** — nơi niềm vui không đến từ việc giải một câu đố khóa/mở duy nhất, mà đến từ những pha ứng biến vật lý cười ngất ngưởng (*"Căng bạt nhún đón tao!", "Khép góc tam giác lại cừu sổng kìa!", "Giương ná bắn nó sang đảo bên kia móc khuy!"*), tạo ra những khoảnh khắc viral tự nhiên trên mạng xã hội với bản sắc thẩm mỹ chăn bông đan len hoàn toàn độc lập.

---

## Concept 3: KETTLEWALKER — Lữ Quán Ấm Trà Cót

### 1. Tên + Một câu Fantasy
**Kettlewalker (Lữ Quán Ấm Trà Cót):** Bạn và cả hội là những tinh linh gốm sứ tý hon sống nhộn nhịp bên trong mặt cắt ngang (cutaway dollhouse) của một Cỗ Máy Ấm Trà Hai Chân khổng lồ, vừa chạy lăng xăng giữa 3 tầng lầu vừa giậm bễ chân trái – chân phải theo nhịp nhạc để lái cả ngôi nhà ấm áp bước qua thung lũng sương mù đi thắp sáng những ngọn hải đăng ngủ quên.

### 2. Core Loop 60 Giây (Khác biệt định nghĩa so với Sockbound)
- **`[00s–15s]` Giậm bễ sải bước theo phách nhạc (Cadence Piloting):** Màn hình hiển thị mặt cắt ngang ngôi nhà búp bê 3 tầng nằm gọn trong Ấm Trà Sứ khổng lồ đang bước đi giữa đồi cỏ pastel. Ở Tầng 1, 2 người chơi nhảy giậm luân phiên lên *Bễ Chân Trái* và *Bễ Chân Phải* khớp tiếng trống Marimba/Timpani (`Trái – Phải – Trái – Phải`) để cỗ máy sải từng bước êm ái tiến về phía trước.
- **`[15s–30s]` Hào đá bất ngờ & Pha vấp chân Slapstick:** Người quan sát trên Gác Mái (Tầng 3) nhìn qua kính viễn vọng thấy hào nước rộng phía trước liền hét lớn: *"Chuẩn bị Nhảy Đôi!"* — yêu cầu 2 người dưới Tầng 1 phải giậm cả hai bễ cùng một tick để Ấm Trà bật nhảy qua hào. Chẳng may 1 bạn giậm trễ nửa nhịp: cỗ máy ngoài đời vấp mép hào chúi mũi, tạo lực quán tính hất văng cả 8 người bên trong khoang lăn lông lốc chồng đống lên nhau!
- **`[30s–48s]` Chạy loạn đa tầng cứu áp suất & vạc trà (Multi-Floor Scramble):** Cú vấp làm Vạc Trà Hoa Cúc ở Tầng 2 trượt khỏi bếp đổ trà trơn láng ra sàn, đồng thời kim áp suất lò hơi tụt đỏ! Cả đội chia việc tức thì: 2 người bật ống khói hơi nước bay vọt lên Tầng 2 tì vai đẩy Viên Đường Phèn `[N]` vào lò đốt, 1 người cắm `Anchor` móc dây giữ Vạc Trà lại, trong khi 2 người chồng vai leo lên Gác Mái xoay Gương Nắng chiếu tan đám Mây Ngủ Gật đang che mù kính lái.
- **`[48s–60s]` Cặp bến Hải Đăng & Hòa tấu rót trà:** Ấm Trà khổng lồ bước tới chân Ngọn Hải Đăng cuối chặng; cả đội tụ về dây chuông vòi ấm giật đồng bộ rót dòng trà vàng ấm thắp sáng ngọn đèn biển, nhận huy hiệu Nhịp Bước Hoàn Hảo trước khi lên đường sang thung lũng mới.
- **Điểm khác biệt định nghĩa với Sockbound:** Xóa bỏ hoàn toàn khái niệm *"mỗi người tự điều khiển nhân vật của mình đi cảnh từ đầu map đến cuối map"* — ở *Kettlewalker*, **cả 8 người chơi chung sống bên trong và cùng điều khiển MỘT cơ thể cơ khí khổng lồ duy nhất** (tinh thần phối hợp kíp lái của *Lovers in a Dangerous Spacetime* giao thoa với vật lý nhịp điệu slapstick ấm áp).

### 3. Số Người Chơi & Vai Trò
- **Sĩ số:** Co-op **2–8 người** (hỗ trợ `1 người + 2–3 Bot Phụ Bếp` điều phối bằng còi `Q`).
- **Vai trò:** **Bất đối xứng linh hoạt theo Trạm Trực Chiến (Station-Based Dynamic Asymmetry)** — không khóa cứng class lúc vào phòng; người chơi tự do chạy đổi trạm giữa 3 tầng bất kỳ lúc nào tùy tình huống khẩn cấp:
  - **Trạm Bễ Bước Chân (Tầng 1 — 1 đến 2 người):** Giậm Bễ Trái / Bễ Phải theo phách để cỗ máy bước đi hoặc giậm đồng bộ cả 2 bễ để cỗ máy nhảy qua hào (khi phòng chỉ có 2 người, hai bễ tự động thu hẹp khoảng cách còn `85px` để 1 người khéo léo có thể nhảy qua lại kiêm cả hai chân lúc bạn mình lên tầng trên nạp đường!).
  - **Trạm Lò Đường & Giữ Vạc (Tầng 2 — 1 đến 3 người):** Cùng đẩy Viên Đường Phèn `[N]` vào buồng đốt duy trì hơi nước và dùng `Anchor + Tether` ghì chặt Vạc Trà khi thân máy chao đảo.
  - **Trạm Vận Chuyển Giếng Trời (Giữa Tầng 1–2–3 — 1 đến 2 người):** Vận hành thang máy giới hạn tải trọng hoặc đứng làm đế chồng tháp người giúp đồng đội nhảy tắt qua sàn giếng trời.
  - **Trạm Hoa Tiêu & Gương Nắng (Gác Mái Tầng 3 — 1 đến 2 người):** Quan sát trước chướng ngại địa hình bên ngoài cách `400px` để hô khẩu lệnh (*"Nhảy Đôi / Phanh Gấp / Bước Nhanh!"*) cho Tầng 1, đồng thời xoay Gương Nắng (`laser_mirror`) xua đám mây mù cản đường.
- **Nguyên tắc Co-op mới (thay cho "Không ai qua một mình"):** **"Một Cơ Thể Chung — Lệch Nhịp Chân Là Ngã Cả Nhà" (Shared Giant Body Law)** — Không ai có thể "chạy trước tới đích đợi bạn" vì toàn đội đang ngồi chung trong bụng một cỗ máy; mọi sai số phối hợp giữa Tầng 1 (chân bước), Tầng 2 (năng lượng/trọng tâm) và Tầng 3 (tầm nhìn) đều tác động vật lý tức thì lên cả 8 người.

### 4. Cơ Chế Vật Lý Chủ Đạo (4 Mechanics Kỹ Thuật)
1. **Máy Trạng Thái Bước Đi Hai Chân Theo Nhịp (Rhythm-Driven Bipedal Walker Kinematics):**
   - Tái sử dụng trực tiếp `src/core/mechanics/drums-gates.js` (`mode: "rhythm_bpm"` & `sync_land`, cửa sổ khớp phách `±6 ticks` chuẩn / `±10 ticks` dễ).
   - Mỗi cú giậm đúng phách luân phiên `plateLeft` $\leftrightarrow$ `plateRight` cộng xung lực bước đi `walker.vx += strideImpulse` trên trục hành trình ngoài trời `walker.worldX`; giậm đồng thanh cả hai bễ trong cửa sổ `12 ticks` kích hoạt `walker.vy = walkerJumpVy` để cả cỗ máy phóng qua hào sâu bên ngoài; giậm sai chân 2 lần liên tiếp hoặc vấp chướng ngại làm bật `walker.stumbleTicks = 45`.
2. **Ghép Nối Quán Tính Ngoài – Trong (Exterior-to-Interior Inertial Coupling):**
   - Toàn bộ vật lý bên trong 3 tầng khoang máy chạy trên mặt phẳng 2D chuẩn (`Z = 0`) của `collision.js` và `stacking.js`. Mỗi khi cỗ máy bên ngoài tăng tốc, tiếp đất sau cú nhảy, phanh gấp (`conveyor_brake`), hoặc vấp ổ gà (`stumble`), một **gia tốc quán tính giả** $\mathbf{a}_{\text{cabin}} = \text{clamp}(-k \Delta \mathbf{v}_{\text{walker}}, -3.2, +3.2)$ cộng thẳng vào `integrator.js` của mọi người chơi và vật thể rời trong phòng, hất tung những ai không kịp bấm `Anchor` bám tay vịn!
3. **Chuỗi Vật Lý Hậu Cần Nội Thất (Sugar Blocks `[N]`, Tea-Spill Ice & Elevator/Updraft):**
   - Phối hợp nhịp nhàng 5 primitive sẵn có trong một không gian nén: `impulse-blocks.js` (Viên Đường Phèn `[N]` đẩy vào lò), `tether.js` (dây neo Vạc Trà; nếu tuột dây khi máy vấp, trà tràn ra biến mặt sàn Tầng 2 thành sàn trơn `kind: "ice"` trong `180 ticks`), `elevators.js` (`weight_limit` chở người & đường lên tầng), `environment.js` (`updraft_fan` làm Ống Hơi Nước thổi vọt người từ Tầng 1 lên Tầng 3), và `stacking.js` (chồng vai leo giếng trời).
4. **Tháp Gương Nắng Xua Mây (Attic Sun-Mirror Optics):**
   - Tái dụng `src/core/mechanics/optics-lantern.js` (`lasers` + `mirrors`): trên Gác Mái, 1–2 người chơi đẩy/xoay Gương Đồng hứng tia nắng chiếu qua cửa sổ làm tan các *Đám Mây Ngủ Gật* hoặc *Cơn Gió Bồ Công Anh* đang cản bước cỗ máy bên ngoài (tái dụng máy trạng thái phase của `combat-boss.js` và `dementor_fog`, chuyển hóa 100% thành thiên nhiên thơ mộng, không chiến đấu bạo lực hay kinh dị).

### 5. Tận Dụng Infra Hiện Có & Chấm Điểm Reuse
- **`src/core` Physics (và `engine.cjs` / `pico-engine.cjs`) — Reuse `65%`:**
  - Tái sử dụng rộng nhất kho mô-đun cơ học của `REMAKE_ARCHITECTURE.md`: `integrator.js`, `collision.js`, `stacking.js`, `tether.js`, `impulse-blocks.js`, `drums-gates.js` (`rhythm_bpm`, `sync_land`, `conveyor_brake`), `elevators.js`, `optics-lantern.js`, `environment.js` (`ice`, `updraft_fan`).
  - Bảo tồn trọn vẹn `hardcore.js` làm chế độ **"Chuyến Giao Trà Đêm Bão Tuyết"**: bật `Standing Death 120 ticks` dưới dạng *Cóng Lạnh Sương Tuyết* nếu đứng yên xa hơi ấm lò đốt quá 2s (miễn trừ chuẩn xác cho người đang giữ Phanh/Neo), sàn gỗ giếng trời sập `Crumbling Slabs 75 ticks`, và sức cản `Mountain Wind` ngoài trời.
- **Renderer Three.js Orthographic Pastel (`src/render/*`) — Reuse `70%`:**
  - **Độ phù hợp Art Direction:** Độc đáo và sang trọng bậc nhất. Camera trực giao `THREE.OrthographicCamera` của `DioramaRenderer` dựng nên một **Mặt Cắt Nhà Búp Bê 3D (Cutaway Porcelain Dollhouse)** tuyệt đẹp: vỏ ấm trà men sứ `#fffbf4` Warm Ivory viền mực `#2b283a` mở mặt trước để lộ 3 căn phòng gỗ mật ong `#fffdf2` ấm cúng, trong khi ở lớp hậu cảnh (`z = -180`) các đồi cỏ `#f3fcf8` Mint và Hải Đăng cuộn ngang theo `walker.worldX`.
  - **Cần thay đổi gì:** Thay `elf-rig-3d.js` bằng `chimefolk-rig-3d.js` (tinh linh chuông sứ nhỏ có chìa khóa dây cót xoay sau lưng); tạo khung vỏ Ấm Trà 3 tầng kèm 2 chân khớp bản lề cơ học dưới gầm (`walker-shell-3d.js`) thay cho `boss-rigs-3d.js`. Vì khoang nội thất đứng cố định quanh gốc `(0, 0, 0)`, chi phí render trên Mobile cực thấp, đạt chuẩn 60 FPS dễ dàng.
- **`tools/bot-solver` & `squad-bot.js` — Reuse `62%`:**
  - **Validate Map & Quỹ thời gian (Commute Budget Validator):** `bot-solver` kiểm chứng: (1) 1 người không thể tự mình vừa giậm bễ Tầng 1 vừa đẩy Đường Phèn `[N >= 2]` ở Tầng 2 trước khi lò tắt (`soloPass === false`); (2) Đội $N \in \{2..8\}$ luôn kịp di chuyển giữa các tầng để vừa nhảy qua hào vừa nạp lò với dư lượng áp suất $\ge 20\%$.
  - **AI Đồng Đội (`squad-bot.js`):** Cực kỳ hữu dụng cho đội nhỏ 2 người — bấm còi `Q` giao 1 Bot Phụ Bếp đứng giậm đều nhịp Bễ Chân Phải để 2 người chơi thật tự do phối hợp giậm Bễ Trái, nạp lò và xoay gương.
- **Netcode Prediction + Rollback (`src/net/*`) — Reuse `95%`:**
  - **Yếu tố sống còn của thiết kế!** Giậm bễ theo nhịp nhạc BPM (`cửa sổ ±6 ticks = ±100ms`) đòi hỏi độ trễ điều khiển cục bộ bằng `0ms`. Nhờ `InputRingBuffer(64)` + `StateRingBuffer(64)` + Rollback trong `predictor.js` (đúng như phản biện kỹ thuật tại `REMAKE_ARCHITECTURE.md §8.4`), khách online dậm chân khớp ngay tiếng phách trên máy mình mà không bị trễ mạng làm hỏng nhịp bước của cả tàu.
- **Điều khiển 8-Keyboard / Gamepad / Touch (`src/ui/input-manager.js`) — Reuse `85%`:**
  - Nhờ mặt cắt khoang nội thất khóa phẳng ở `Z = 0`, **cả 8 người chơi đều chơi chung trên 1 bàn phím duy nhất mượt mà 100%** với đúng 5 phím hiện hữu (`Trái`, `Phải`, `Nhảy`, `Neo/Giữ Trạm`, `Đẩy/Xoay Gương`), đồng thời tương thích nguyên bản với Gamepad và cảm ứng 2 ngón trên điện thoại!
- **WebAudio Procedural (`src/audio/*`) — Reuse `95%`:**
  - Khai thác 100% công suất của `AudioDirector`, `synths.js` (Timpani giữ nhịp bước chân Trái – Phải, Marimba/Kalimba hòa âm theo tốc độ hành quân, Celesta vang lên khi thắp Hải Đăng) và `themes.js`.
- **Chấm điểm Reuse tổng thể:** **`68%`**

### 6. Rủi Ro Kỹ Thuật TOP 3 (Và phần Engine cần viết mới)
1. **Mô phỏng Không Gian Kép & Truyền Quán Tính Ngoài – Trong (Dual-Space Coupling — CHƯA CÓ trong engine hiện tại):**
   - *Hiện trạng:* Engine chỉ quản lý một tập `platforms[]` tĩnh duy nhất; chưa có lớp phương tiện mẹ bước đi trên địa hình ngoài trời rồi truyền gia tốc giật lắc vào bên trong mà không làm tuột tháp chồng vai `stacking.js` hay xuyên vách `collision.js`.
   - *Cần viết mới:* Mô-đun `src/core/physics/walker-chassis.js` (~260 dòng) tách biệt địa hình ngoài trời thành dải dữ liệu 1D nhẹ `trackSegments[]` (cao độ, hào, dốc, đám mây) và truyền xung lực quán tính đã kẹp biên an toàn vào `integrator.js` của khoang nội thất.
2. **Trôi pha giữa Đồng hồ Âm thanh WebAudio và Nhịp Vật lý 60Hz (Audio-Tick Drift):**
   - *Hiện trạng:* `AudioContext.currentTime` chạy trên phần cứng âm thanh độc lập với bộ đếm `room.ticks`, nên khi trình duyệt rớt nhịp hoặc vừa Rollback mạng vài tick, tiếng trống phách có thể lệch khỏi cửa sổ `rhythm_bpm` khiến người chơi cảm thấy "bấm đúng nhạc mà bị tính trượt".
   - *Cần viết mới:* Bộ đếm phách khóa theo tick **`TickLockedMetronome`** trong `src/audio/index.js` (~110 dòng) lập lịch phát nốt trực tiếp từ `predictedRoom.ticks % beatPeriodTicks`, đi kèm **Đèn Nhịp Hơi Nước chạy dọc ống dẫn vào 2 Bễ Chân** để người chơi căn nhịp chuẩn xác bằng cả mắt lẫn tai (hỗ trợ cả người khiếm thính hoặc tắt loa mobile).
3. **Quá tải thị giác (Information Overload) trên mặt cắt 3 tầng khi đông người:**
   - *Hiện trạng:* HUD cũ chỉ báo số vớ và máu Boss đơn giản; nếu vừa phải nhìn 3 tầng nội thất vừa phải canh hào ngoài đường ngay từ phút đầu, người chơi mới dễ choáng ngợp.
   - *Cần viết mới:* Hệ thống **Đồng Hồ Cơ Học Nội Cảnh (Diegetic Cabin Gauges)** trong `gizmo-updaters.js` (ống thủy ngân áp suất lò hơi, còi hơi trên vòi ấm thổi báo trước 3 giây khi sắp tới hào ngoài trời) và khóa dần các tầng trong 3 chặng đầu để hướng dẫn tự nhiên không cần chữ.

### 7. MVP Scope 6–8 Tuần Solo Dev (IN vs. STRICT CUT)
- **Thời gian mục tiêu:** **8.0 tuần** (4 tuần `walker-chassis` + `TickLockedMetronome` + ghép 3 tầng, 2 tuần dựng mặt cắt Ấm Trà 3D & 8 chặng Hải Đăng, 2 tuần cân bằng nhịp độ bằng `bot-solver` & test mạng).
- **PHẠM VI GIỮ LẠI & LÀM MỚI (IN SCOPE):**
  - Động học Ấm Trà 2 chân `walker-chassis.js` + `TickLockedMetronome` + đèn dẫn nhịp trực quan trên ống bễ.
  - Duy nhất **1 thiết kế Ấm Trà 3 tầng chuẩn mực** (*Tầng 1: 2 Bễ Chân + Phanh Tay; Tầng 2: Lò Đường `[N]` + Vạc Trà Trượt; Tầng 3: Kính Vọng Cảnh + 1 Gương Nắng*), nối bằng 1 Thang máy tải trọng & 1 Ống khói hơi nước.
  - Mô hình *Tinh Linh Gốm* + **8 Tuyến Đường Hải Đăng**, Bot Phụ Bếp hỗ trợ đội 2 người, và chế độ thử thách *Đêm Bão Tuyết* (`hardcore.js`).
- **DANH SÁCH CẮT BỎ DỨT KHOÁT (STRICT CUT LIST):**
  - **CUT 1:** Cắt toàn bộ tính năng chọn nhiều loại phương tiện khác nhau hoặc mua sắm/nâng cấp mở rộng phòng ốc giữa các chặng (Meta Ship-Builder).
  - **CUT 2:** Cắt hoàn toàn việc cho phép người chơi rời khỏi Ấm Trà nhảy ra đi bộ ngoài mặt đất (100% gameplay diễn ra bên trong khoang cắt ngang để tiết kiệm 50% khối lượng code đồng bộ va chạm).
  - **CUT 3:** Cắt toàn bộ chiến đấu bắn phép thuật, thanh máu quái vật và Boss nhiều chiêu thức phức tạp (mọi thử thách bên ngoài đều là địa hình, thời tiết và mây mù).
  - **CUT 4:** Cắt Class/Perk riêng của nhân vật, tủ đồ Cosmetic, Daily Seed và Ghost Replay.

### 8. Vì Sao Game Này THAY THẾ Được Sockbound Chứ Không Phải Remake
*Sockbound* thuộc nhóm platformer giải đố cá nhân nối dây đã rất đông đúc trên thị trường. *Kettlewalker* đưa toàn bộ tài sản vật lý 60Hz, âm thanh thủ tục và đồ họa diorama pastel của đội sang một **đại dương xanh hoàn toàn khác: Co-op Vận Hành Cỗ Máy Khổng Lồ Cắt Ngang Theo Nhịp Điệu (Rhythm-Physics Shared-Vessel Crew)**. Nó biến trải nghiệm co-op từ *"chờ người nhảy kém nhất qua hố"* thành dàn giao hưởng hỗn loạn đầy tiếng cười trong một căn bếp di động ấm áp, đủ sức đứng độc lập như một tựa game indie chủ lực trên Steam và Nintendo Switch / Web.

---

## Bảng So Sánh Tổng Hợp 3 Concept & Khuyến Nghị Của Producer

| Tiêu chí đánh giá | Concept 1: **Tiltpost Isles**<br>*(Bưu Cục Đảo Nghiêng)* | Concept 2: **Quiltkin**<br>*(Khâu Mây: Bầy Cuộn Len)* | Concept 3: **Kettlewalker**<br>*(Lữ Quán Ấm Trà Cót)* |
|:---|:---|:---|:---|
| **Định nghĩa vui chơi mới** | Giữ thăng bằng mô-men xoắn toàn đảo & giao hàng slapstick 1 màn hình | Kiến tạo hình học bằng dây đàn hồi (bạt nhún, ná thun, lưới vây cừu) 2.5D | Vận hành chung 1 Cỗ Máy Ấm Trà 3 tầng cắt ngang bước đi theo nhịp nhạc |
| **Nguyên tắc Co-op cốt lõi** | **Định Luật Đối Trọng Sống** (tụ tập 1 bên = lật đảo; luôn phải chia hai đầu) | **Định Luật Đa Giác Sống** (1 người = chấm, 2 người = dây, 3+ người = lưới) | **Một Cơ Thể Chung** (lệch nhịp bễ chân là cả khoang ngã nhào cùng nhau) |
| **Tỷ lệ Reuse Infra (`0–100%`)** | **`85%`** *(Cao nhất — khớp gần trọn vẹn `seesaw`, `tether`, `blocks`, `drums`)* | **`72%`** *(Khá cao — tận dụng trục 2.5D, `tether`, `orb`, `pointToSegment2D`)* | **`68%`** *(Trung bình khá — tận dụng sâu `rhythm`, `optics`, `elevators`, `net`)* |
| **Rủi ro Kỹ thuật** | **Thấp** *(Chỉ cần ~180 dòng hệ quy chiếu trọng lực xoay `island-frame.js`)* | **Trung bình** *(Cần giải Swept-Segment 2.5D chống xuyên dây + AI Bầy Cừu)* | **Trung bình – Cao** *(Cần ghép quán tính 2 không gian + khóa phách Audio-Tick)* |
| **Scope MVP (Solo Dev)** | **6 – 7 tuần** *(Gọn nhất, 12 ca trực, ra bản chơi thử thương mại cực nhanh)* | **7 – 8 tuần** *(10 thảo nguyên, cần thêm thời gian tinh chỉnh cảm giác bắn ná/lùa cừu)* | **8 tuần căng tay** *(8 tuyến đường, tốn công dựng mặt cắt 3 tầng & cân bằng nhịp)* |
| **Hỗ trợ 8 người / 1 phím & Mobile** | **100% nguyên bản** *(5 phím/người chạy ngay cho cả 8 người; Mobile to rõ)* | **4 người/1 phím + 4 Gamepad/QR LAN** *(Do cần di chuyển chiều sâu trục `Z`)* | **100% nguyên bản** *(Mặt cắt phẳng `Z=0`, đủ 8 người 1 bàn phím & Mobile)* |
| **Độ khác biệt so với Sockbound** | **Rất Cao** *(Đảo ngược phản xạ đi theo bầy, bỏ hẳn đường chạy tuyến tính)* | **Rất Cao** *(Biến dây trừng phạt thành công cụ hình học sandbox mở)* | **Đột Phá Thể Loại** *(Chuyển hẳn từ platformer cá nhân sang lái phương tiện chung)* |

### Gợi Ý Quyết Định Của Producer

**Nên chọn Concept 1 (*Tiltpost Isles — Bưu Cục Đảo Nghiêng*)** vì nó đạt tỷ lệ tái sử dụng hạ tầng cao nhất (`85%`), bảo toàn trọn vẹn thế mạnh 8 người trên một bàn phím lẫn mobile với rủi ro kỹ thuật thấp nhất để solo dev hoàn thành MVP chắc chắn trong 6–7 tuần, đồng thời lật ngược hoàn toàn bản năng "đi theo cụm" của *Sockbound* thành một party game giữ thăng bằng có giá trị chơi lại vô hạn và sạch bản quyền 100%.
