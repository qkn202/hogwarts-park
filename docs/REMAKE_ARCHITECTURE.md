# Kiến Trúc Tái Cấu Trúc Toàn Diện (Remake Architecture Specification) — Sockbound 3.0

- **Trạng thái:** Đặc tả Kỹ thuật Thực thi (Executable Architecture Spec)
- **Phạm vi:** Hợp nhất 3 engine vật lý (`engine.cjs`, `pico-engine.cjs`, `remake-engine.cjs`), 36 bản đồ (12 Pico + 8 V2 + 8 Classic Hardcore + 8 Remake Boss), 3 bộ renderer và hệ thống mạng LAN/Supabase về một kiến trúc mô-đun ESM duy nhất.
- **Tuân thủ `AGENTS.md`:** Bảo toàn 100% gói cơ chế Hardcore (*Giant Mountain `y=270`*, *Massive Abysses `550px–650px`*, *No Dangling Jump*, *Crumbling Platforms*, *Standing Death `120 ticks`*) thông qua gói cấu hình `featurePacks.hardcore`.

---

## 1. Kiến Trúc Đích (Target Architecture)

### 1.1. Phân tích hiện trạng (As-Is State)

Hiện tại kho mã nguồn bị phân mảnh thành **3 nhánh engine độc lập** và **3 hệ thống hiển thị/âm thanh riêng rẽ**, được chọn ở runtime thông qua `room.edition` trong `server.cjs` và biến toàn cục `window.PicoEngine || window.RemakeEngine || window.ElfEngine` trong `dist/game.js`:

| Thành phần | Classic / V2 (`engine.cjs`) | Remake 2.5D (`remake-engine.cjs`) | Pico 3.0 (`pico-engine.cjs`) |
|:---|:---|:---|:---|
| **Hệ tọa độ** | 2D `(x, y)` hướng xuống (`y=570` là mặt sàn, `y<570` là trên cao, `y>570` là vực) | 3D `(x, y, z)` (`x`: tiến độ ngang, `y ∈ [-250, 250]`: chiều sâu mặt đất, `z`: độ cao, `z=0` là mặt sàn) | 2D `(x, y)` hướng lên (`y=0` là đáy sàn, `y=80` là mặt sàn chính, `y>80` là trên cao, `y<0` là vực) |
| **Kích thước nhân vật** | AABB `PW=30`, `PH=44` (góc trên-trái `(p.x, p.y)`) | Hình trụ `PR=15` (bán kính ngang), `PH=44` (tâm đáy `(p.x, p.y, p.z)`) | AABB `PW=30`, `PH=38` (tâm đáy `(p.x, p.y)`) |
| **Số lượng bản đồ** | 16 màn (`00–07`: 8 màn V2 Co-op; `08–15`: 8 màn Classic Hardcore) | 8 chương đột kích có Boss nhiều phase (`01–08`) | 12 màn giải đố cơ học vật lý (`01–12`) |
| **Bộ giải dây (Rope/Tether)** | Lò xo + 10 vòng lặp chiếu vị trí có kiểm tra va chạm chia bước (`constrainRopes`, adaptive ledge slack) | Lò xo 3D + chiếu vị trí 1 lượt + `tetherSurges` (Dây Tơ Vàng Patronus) | 6 vòng lặp Gauss-Seidel vị trí thuần túy (`wA = 0.18` khi chạm đất) |
| **Xếp chồng (Stacking)** | 2–3+ tầng (`p.stackedOn`, `p.stackHeight`) | Chồng vai 3D (`topShoulder = other.z + 38`) | N tầng cứng (Bottom-Up `carrierId`, kế thừa `stepDx`) |
| **Renderer** | Canvas 2D trong `dist/game.js` + `dist/map-scenes.js` | Canvas 2.5D Oblique `dist/remake-renderer.js` (`project3D`) | Three.js WebGL Orthographic `dist/pico-renderer-3d.js` + Fallback 2D |
| **Audio** | WebAudio nội tuyến trong `dist/game.js` | `dist/remake-audio.js` (8 thang âm biome + nhịp trống Boss) | `dist/pico-audio.js` (Marimba/Celesta ngũ cung) |

### 1.2. Cây thư mục mục tiêu (To-Be Directory Layout)

```text
hogwarts-park/
├── package.json
├── server.cjs                        # Giữ nguyên HTTP + SSE LAN server, nạp src/core qua adapter
├── vercel.json                       # Cấu hình static hosting trỏ vào dist/
├── docs/
│   ├── REMAKE_ARCHITECTURE.md        # Tài liệu kiến trúc chi tiết (Tiếng Việt)
│   ├── REMAKE_ARCHITECTURE_PT.md     # Tài liệu kiến trúc rút gọn (English)
│   └── REMAKE_ARCHITECTURE_DIAGRAM.md# Sơ đồ kiến trúc Mermaid
├── src/
│   ├── core/                         # Engine vật lý xung lực 60Hz tất định (shared Node + Browser)
│   │   ├── index.js                  # Public API: init, tick, snapshot, scoring, stepInput, cloneState, hashState
│   │   ├── constants.js              # Hằng số vật lý, profiles (pico, v2, classic_hard, remake_25d), CAST, HOUSES
│   │   ├── tuning.js                 # Bảng tham số chuẩn (central tuning tables §9 GDD) cho tuningRef validator
│   │   ├── world.js                  # Khởi tạo RoomState từ JSON Level + Feature Packs + Design Metadata
│   │   ├── rng.js                    # PRNG tất định LCG/Mulberry32 32-bit (nextRand, dailySeed)
│   │   ├── math.js                   # clamp, dist2D, dist3D, overlapAABB, pointToSegment2D, fnv1aHash
│   │   ├── physics/
│   │   │   ├── integrator.js         # Tích phân vận tốc, trọng lực (kể cả gravity_flip), coyote time, jump buffer
│   │   │   ├── collision.js          # Quét AABB/Cylinder 3D vs Platforms, Pillars, Slopes, Bridges, Gates
│   │   │   ├── stacking.js           # Giải xếp chồng N tầng (Bottom-Up Carrier Tree & StepDx inheritance)
│   │   │   ├── tether.js             # Gauss-Seidel Elastic Tether + Adaptive Ledge Slack + Hauling + Rope Fray
│   │   │   ├── impulse-blocks.js     # Khối đá nặng đếm lực [N/N] (Chain-Push Solver & Bridge Snap)
│   │   │   └── seesaw.js             # Đòn bẩy mô-men xoắn (τ = Σ r × F) + Bập bênh máy bắn (Catapult Stomp)
│   │   ├── mechanics/
│   │   │   ├── houses.js             # Hệ thống 4 Nhà Hogwarts (Perk, Counterplay, Asymmetric Ability, Mixing Bonus) & Forge Builds
│   │   │   ├── drums-gates.js        # Phiến nhịp trống (sync window 20 ticks), Rhythm Gauntlet (BPM), Rune Groups & Braziers
│   │   │   ├── elevators.js          # Thang máy giới hạn tải trọng (maxLoad), Weight-Distribution Elevator & Moving Platforms
│   │   │   ├── optics-lantern.js     # Laser Raycast + Khiên Gương + Khúc xạ 4 màu (Refraction) + Đèn Lumos & Shadow-Play
│   │   │   ├── gadgets.js            # Crystal Volley Orb, Clockwork Jump-Rope, Sync-Jump Parity, Giant/Small, Magnetic Socks
│   │   │   ├── environment.js        # Quạt gió, Băng chuyền + Phanh nút (Conveyor & Brake), Sàn băng, Vùng rút dây, Gravity-Flip
│   │   │   ├── hazards.js            # Bí ngô lăn, Cánh quạt 4 lưỡi (rotors), Sương Giám Ngục (fog), Shared-Horde & Ground-Collapse
│   │   │   ├── hardcore.js           # Quy tắc AGENTS.md: Standing Death, Crumbling Slabs, No Dangling Jump, Mountain Wind
│   │   │   ├── combat-boss.js        # Phép thuật, Patronus Tether Surge, Sóng chấn động 3D, 8 Boss Remake & Mirror-Boss
│   │   │   └── objectives.js         # Checkpoint, Bonus Socks (Carried/Banked), Vớ Snitch bay, Cổng Thoát N/N
│   │   ├── ai/
│   │   │   └── squad-bot.js          # AI đồng đội hợp nhất (Bộ tứ Dobby/Winky/Kreacher/Hokey + Còi lệnh assist/follow/hold)
│   │   └── scoring.js                # Công thức tính điểm, huy hiệu (sync, rope, surge, deathless) & xếp hạng Sao/Rank
│   ├── levels/                       # Dữ liệu màn chơi thuần JSON (Data-Driven Levels)
│   │   ├── schema.json               # JSON Schema Draft 2020-12 chuẩn hóa toàn bộ 36 màn
│   │   ├── index.js                  # Registry nạp và kiểm chứng toàn bộ 36 màn chơi
│   │   ├── pico/                     # 12 màn giải đố Pico Park (pico-01.json .. pico-12.json)
│   │   ├── v2/                       # 8 màn Co-op bắt buộc V2 (v2-01-common-room.json .. v2-08-courtyard.json)
│   │   ├── classic/                  # 8 màn Classic Extreme Hardcore (classic-09.json .. classic-16.json)
│   │   └── remake/                   # 8 màn Đột kích Boss 2.5D/3D (remake-01.json .. remake-08.json)
│   ├── render/                       # Bộ dựng hình Three.js Orthographic Diorama hợp nhất
│   │   ├── index.js                  # DioramaRenderer: quản lý WebGLRenderer, Scene, OrthographicCamera, Resize/DPI
│   │   ├── palettes.js               # Bảng màu Pastel (#fffbf4 Warm Ivory, #2b283a Ink) & 8 bảng màu Biome
│   │   ├── outline-factory.js        # Helper tạo MeshLambertMaterial + EdgesGeometry (#2b283a) + Geometries dùng chung
│   │   ├── elf-rig-3d.js             # Mô hình 3D 8 Gia tinh (CAST), phụ kiện Mũ/Áo choàng/Khăn nhà, hoạt ảnh chân/tai
│   │   ├── stage-builder.js          # Dựng hình tĩnh & instanced chunks (Platforms, Pillars, Mountains, Spires)
│   │   ├── gizmo-updaters.js         # Cập nhật động: Blocks [N], Seesaws, Drums, Lasers, Lanterns, Rotors, Pumpkins
│   │   ├── boss-rigs-3d.js           # Mô hình 3D cho 8 Boss, Khiên Cổ Ngữ, Sóng chấn động & Dây Tơ Vàng Patronus
│   │   ├── camera-controller.js      # Camera trực giao tự động đóng khung đội hình + chuyển góc 2D/2.5D mượt mà
│   │   └── fallback-2d.js            # Lớp vẽ Canvas 2D tối giản cho môi trường Headless VM Test / không có WebGL
│   ├── audio/                        # Hệ thống âm thanh WebAudio thủ tục hợp nhất
│   │   ├── index.js                  # AudioDirector: quản lý AudioContext, Master Gain, Mute/Unmute
│   │   ├── synths.js                 # Bộ phát âm Marimba, Kalimba, Celesta, Pizzicato Bass, Timpani
│   │   └── themes.js                 # Nhạc nền ngũ cung Pastel & 8 thang âm Hogwarts thích ứng trạng thái Boss
│   ├── ui/                           # Giao diện người dùng, Điều khiển & HUD
│   │   ├── index.js                  # Khởi tạo UI, gắn sự kiện DOM và đồng bộ trạng thái phòng
│   │   ├── input-manager.js          # Bàn phím 8 người 0 xung đột, Gamepad API, Cảm ứng 2 ngón & Còi AI
│   │   ├── hud.js                    # Cập nhật HUD điều tiết 10Hz, Boss HP bar, Bộ đếm Vớ & Bảng kết quả
│   │   └── modals.js                 # Hộp thoại chọn Gia tinh (Wardrobe), Hướng dẫn (<dialog> Top-Layer)
│   └── net/                          # Giao thức mạng Netcode v2 (LAN SSE + Supabase Realtime)
│       ├── index.js                  # NetworkController: giao diện thống nhất cho Local, LAN và Supabase
│       ├── ring-buffer.js            # InputRingBuffer (64 ticks) & StateRingBuffer phục vụ Prediction/Rollback
│       ├── predictor.js              # Client-Side Prediction, Server Reconciliation & Visual Error Smoothing
│       ├── lan-transport.js          # Giao tiếp HTTP POST /api/input (kèm seq/tick) & EventSource /api/events
│       └── supabase-transport.js     # Đồng bộ phòng qua Supabase Realtime + Di trú chủ phòng không mất trạng thái
└── tools/
    ├── build.mjs                     # Script đóng gói ESM tĩnh sang dist/ (không cần bundler ngoài lúc dev)
    ├── export-levels.mjs             # Công cụ chuyển đổi tự động 36 map từ 3 engine cũ sang JSON
    └── bot-solver/                   # Công cụ bot tự động kiểm chứng khả năng giải đố & chống đi lẻ (anti-solo)
        ├── index.js                  # CLI & Test Runner cho Bot Solver
        ├── planners.js               # Các chiến thuật tìm đường: soloProbe, tossProbe, stackProbe, pushProbe, bossProbe
        └── invariants.js             # Kiểm định bất biến hình học, độ chùng dây (rope slack) và par time
```

### 1.3. Chuẩn hóa Hệ Tọa Độ Không Gian 3 Chiều Chung (Canonical 3D World Space)

Để loại bỏ hoàn toàn sự xung đột tọa độ giữa 3 engine cũ và khớp trực tiếp với hệ trục của **Three.js** mà không cần hoán vị trục khi render:

- **Trục $X$ (`x` — Tiến độ ngang):** Tăng từ trái sang phải, $x \in [0, \text{level.width}]$, đơn vị `px` (world units).
- **Trục $Y$ (`y` — Độ cao thẳng đứng):** Hướng **LÊN TRÊN** (khớp với `pico-engine.cjs` và trục `Y` của Three.js).
  - Mặt phẳng sàn chuẩn (Main Floor Top Surface) nằm tại $y = 0$. (Các khối sàn nền có đỉnh tại $y = 0$, chiều dày mở rộng xuống $y = -80$).
  - Trên không trung / bục cao: $y > 0$ (ví dụ đỉnh núi Giant Mountain của Classic ở $y = +300$).
  - Dưới vực thẳm (Abyss / Chasm): $y < 0$ (ngưỡng rơi vực sâu `voidY = -195` ở Remake hoặc `voidY = -110` ở Classic/Pico).
- **Trục $Z$ (`z` — Chiều sâu hành lang):** Hướng từ hậu cảnh ra tiền cảnh (khớp với trục `Z` của Three.js).
  - Với các màn 2D phẳng (12 màn Pico và 16 màn Classic/V2): $z$ bị khóa cứng ở $z = 0$ trong vật lý (renderer chỉ dịch nhẹ $z_{\text{visual}} \in [-3.5, +3.5]$ theo chỉ số người chơi để tránh z-fighting).
  - Với 8 màn Remake Boss 2.5D/3D: $z \in [-250, +250]$ cho phép di chuyển 8 hướng / analog $360^\circ$ trên mặt phẳng sàn $(X, Z)$ và nhảy theo trục độ cao $Y$.
- **Điểm neo Nhân vật (Player Pivot):** Tâm đáy chân `(p.x, p.y, p.z)`. Hộp va chạm của gia tinh có chiều rộng `PW = 30` ($x \pm 15$), chiều cao `PH = 44` (hoặc `38` với cấu hình `pico`), bán kính chiều sâu `PZ = 15`.

**Công thức chuyển đổi chính xác từ 3 engine cũ sang hệ tọa độ chuẩn `src/core`:**
1. **Từ `engine.cjs` (Classic/V2, mặt sàn ở $y_{\text{old}} = 570$, hướng xuống):**
   - Với người chơi (góc trên-trái $y_{\text{old}}$, cao $PH = 44$):
     $$x = x_{\text{old}} + \frac{PW}{2}, \quad y = 570 - (y_{\text{old}} + PH), \quad z = 0, \quad v_y = -v_{y,\text{old}}$$
   - Với bục/sàn `[x_old, y_old, w, h]` (bề mặt đứng tại $y_{\text{old}}$):
     $$x_{\text{plat}} = x_{\text{old}}, \quad y_{\text{top}} = 570 - y_{\text{old}}, \quad h_{\text{plat}} = h, \quad z_{\text{plat}} = -32, \quad d_{\text{plat}} = 64$$
2. **Từ `pico-engine.cjs` (mặt sàn ở $y_{\text{old}} = 80$, hướng lên):**
   - Dịch gốc độ cao $-80\text{px}$ để mặt sàn chuẩn về $y = 0$:
     $$x = x_{\text{old}}, \quad y = y_{\text{old}} - 80, \quad z = 0, \quad v_y = v_{y,\text{old}}$$
   - Với bục `{ x, y: y_bot, w, h }` (bề mặt đứng tại $y_{\text{bot}} + h$):
     $$y_{\text{top}} = (y_{\text{bot}} + h) - 80$$
3. **Từ `remake-engine.cjs` (trong đó `y_old` là chiều sâu và `z_old` là độ cao):**
   - Hoán vị $(x_{\text{old}}, y_{\text{old}}, z_{\text{old}}) \mapsto (x, y, z)$:
     $$x = x_{\text{old}}, \quad y = z_{\text{old}}, \quad z = y_{\text{old}}, \quad (v_x, v_y, v_z) = (v_{x,\text{old}}, v_{z,\text{old}}, v_{y,\text{old}})$$

---

## 2. Đặc Tả JSON Schema Cho Màn Chơi (Level JSON Schema)

### 2.1. Quy ước đơn vị đo lường (Standard Units)

Mọi thông số trong file JSON của màn chơi tuân thủ nghiêm ngặt hệ đơn vị tất định ở tần số mô phỏng **60Hz** ($\Delta t = \frac{1}{60}\text{s} \approx 16.67\text{ms}$):

| Đại lượng | Đơn vị | Ký hiệu / Kiểu dữ liệu | Ví dụ |
|:---|:---|:---|:---|
| Tọa độ & Kích thước (`x, y, z, w, h, d, r`) | Pixel thế giới (World Units) | `number` (integer hoặc float 1 chữ số thập phân) | `"width": 1120`, `"y": 140` |
| Thời gian & Chu kỳ (`window, openTicks, timer`) | Số nhịp mô phỏng (Ticks @ 60Hz) | `integer` ($60\text{ ticks} = 1.0\text{s}$) | `"windowTicks": 20` ($0.33\text{s}$) |
| Vận tốc (`vx, vy, vz, speed, launchVy`) | Pixel trên mỗi tick (`px/tick`) | `number` | `"launchVy": 17.0` |
| Gia tốc & Trọng lực (`gravity, accel, force`) | Pixel trên bình phương tick (`px/tick²`) | `number` | `"gravity": 0.85` |
| Góc & Tốc độ góc (`angle, maxAngle, omega`) | Radian (`rad`) & `rad/tick` | `number` | `"maxAngle": 0.38` |

### 2.2. Định nghĩa Cấu trúc JSON Schema (`src/levels/schema.json`) — Tổng Hợp Hai Tầng (Physical Layer + Declarative `design` Block)

> **Phản biện & Tổng hợp Kiến trúc với GDD (`docs/REMOKE_GAME_DESIGN.md` §5.4–5.5):**
> - **Vấn đề xung đột:** GDD §5.5 đề xuất schema hướng module thuần túy (`{ modules: [{ type, params, tuningRef }], houseMixRequirement, soloMinPlayers, par, checkpointCount }`), trong đó các con số tham chiếu bảng tuning trung tâm. Nếu chỉ lưu `modules[]` trừu tượng mà bỏ danh sách thực thể vật lý phẳng (`platforms`, `blocks`, `drums`...), engine sẽ **mất khả năng kiểm thử tương đương từng tick (`tests/parity.test.cjs`, sai số $< 10^{-4}$)** đối với 36 bản đồ hiện hữu, đồng thời buộc renderer 3D phải chạy hàm sinh hình học thủ tục ở runtime thay vì chia chunk tĩnh (`stage-builder.js`). Ngược lại, nếu chỉ dùng danh sách thực thể phẳng mà thiếu siêu dữ liệu thiết kế, CI validator không thể kiểm chứng tự động các luật thiết kế cấp cao của GDD (*Pillar 1 Anti-Solo*, *Mixing > Stacking `distinctHouses >= 2`*, *không có con số mồ côi ngoài bảng tuning §9*).
> - **Giải pháp Tổng hợp Hai Tầng (Two-Layer Schema Synthesis):**
>   1. **Tầng Vật Lý (Physical Entity Layer — Bắt buộc cho mọi màn):** Giữ nguyên các mảng thực thể có kiểu (`platforms`, `blocks`, `drums`, `seesaws`, `fans`, `ropes`, `orbs`, `lanterns`, `lasers`, `mirrors`, `elevators`, `hazards`, `checkpoints`, `bonusSocks`, `boss`, `key`, `door`). Chúng ánh xạ 1-1 với trạng thái `room` của `src/core` và nuôi trực tiếp `tests/parity.test.cjs`.
>   2. **Tầng Thiết Kế (`design` Block — Tùy chọn cho 36 map legacy, Bắt buộc cho các map mới Act I–IV & Daily Seed):** Thêm khối đỉnh `"design"` chứa `{ act, modules: [{ id, type, xStart, xEnd, params, tuningRef }], tuningRef, houseMixRequirement, slotRule, soloMinPlayers, houseSystem }`. Các tham số số học trong `design.modules[].params` đối chiếu trực tiếp với `src/core/tuning.js` (`§9.1..§9.3` & Phụ lục C), giúp `tools/bot-solver` kiểm tra bất biến thiết kế (anti-solo, house mixing) trên CI mà không làm trùng lặp dữ liệu hình học hay phá vỡ 36 map cũ.

Dưới đây là cấu trúc đầy đủ của một file màn chơi JSON (tương thích JSON Schema Draft 2020-12):

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://hogwarts-park.vercel.app/schemas/level-v1.json",
  "title": "SockboundUnifiedLevel",
  "type": "object",
  "required": [
    "version", "id", "code", "name", "mechanic", "palette", "width",
    "featurePacks", "platforms", "blocks", "drums", "seesaws", "fans",
    "ropes", "orbs", "lanterns", "lasers", "mirrors", "elevators",
    "hazards", "checkpoints", "key", "door"
  ],
  "properties": {
    "version": { "type": "integer", "const": 1 },
    "id": { "type": "string", "pattern": "^[a-z0-9-]+$" },
    "code": { "type": "string", "minLength": 2, "maxLength": 6 },
    "edition": { "type": "string", "enum": ["pico", "v2", "classic", "remake", "campaign_act"] },
    "name": { "type": "string" },
    "subtitle": { "type": "string" },
    "hint": { "type": "string" },
    "toast": { "type": "string" },
    "mechanic": {
      "type": "string",
      "enum": [
        "stack", "push_block", "switch_relay", "seesaw", "crystal_volley",
        "tether", "weight_lift", "laser_mirror", "lantern", "jump_rope",
        "sync_jump", "finale", "v2_coop", "classic_hardcore", "boss_raid",
        "rhythm_gauntlet", "conveyor_brake", "mirror_boss", "refraction",
        "giant_small", "spreading_collapse", "gravity_flip", "mirror_input",
        "shadow_play", "magnetic_socks", "weight_elevator", "shared_horde"
      ]
    },
    "palette": {
      "type": "string",
      "enum": [
        "peach", "mint", "lavender", "honey", "sky", "coral",
        "periwinkle", "sunlit", "twilight", "royal_pastel",
        "hearth", "hall", "cosmos", "greenhouse", "stairs", "kitchen", "chamber", "courtyard"
      ]
    },
    "width": { "type": "number", "minimum": 600 },
    "depth": { "type": "number", "default": 64 },
    "par": { "type": "integer", "default": 180 },
    "physicsProfile": {
      "type": "string",
      "enum": ["pico", "classic_v2", "classic_hard", "remake_25d"]
    },
    "featurePacks": {
      "type": "object",
      "required": ["stacking", "tethers", "bosses", "hardcore"],
      "properties": {
        "stacking": { "type": "boolean" },
        "tethers": { "type": "boolean" },
        "bosses": { "type": "boolean" },
        "hardcore": { "type": "boolean" },
        "houses": { "type": "boolean", "default": false, "description": "Bật hệ thống 4 Nhà Hogwarts (Perk, Counterplay, Asymmetric Ability, Mixing Bonus)" },
        "forge": { "type": "boolean", "default": false, "description": "Bật hệ thống Build trang bị có đánh đổi (Feather / Anvil / Gale)" },
        "cosmetics": { "type": "boolean", "default": true, "description": "Hiển thị Mũ, Khăn choàng, Áo choàng & Màu vớ từ Xưởng Gia Tinh" },
        "zAxis3D": { "type": "boolean", "default": false },
        "spells": { "type": "boolean", "default": false },
        "toss": { "type": "boolean", "default": false }
      }
    },
    "design": {
      "type": "object",
      "description": "Tầng siêu dữ liệu thiết kế (Optional cho 36 map legacy; Bắt buộc trên CI cho các map mới Act I-IV & Daily Seed)",
      "required": ["modules", "tuningRef", "houseMixRequirement", "soloMinPlayers", "houseSystem"],
      "properties": {
        "act": { "type": "integer", "minimum": 1, "maximum": 4 },
        "tuningRef": { "type": "string", "description": "Tham chiếu bảng tuning gốc trong src/core/tuning.js (ví dụ 'GDD-v1')" },
        "houseMixRequirement": {
          "type": "string",
          "enum": ["none", "distinctHouses >= 2", "distinctHouses >= 3", "distinctHouses == 4"],
          "default": "distinctHouses >= 2"
        },
        "slotRule": { "type": "string", "description": "Mô tả vai trò phối hợp bắt buộc (ví dụ 'needs 1 hauler + 1 tempo-keeper')" },
        "soloMinPlayers": { "type": "integer", "minimum": 2, "maximum": 8, "default": 2 },
        "checkpointCount": { "type": "integer", "minimum": 0 },
        "houseSystem": {
          "type": "object",
          "properties": {
            "enabled": { "type": "boolean", "default": true },
            "mixingBonus": { "type": "boolean", "default": true },
            "stackingPenaltySameHouse4": { "type": "boolean", "default": true },
            "favoredRoles": {
              "type": "array",
              "items": { "type": "string", "enum": ["momentum_toss", "friction_anchor", "range_radar", "grip_haul"] }
            }
          }
        },
        "modules": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["type", "params", "tuningRef"],
            "properties": {
              "id": { "type": "string" },
              "type": {
                "type": "string",
                "enum": [
                  "stack", "push_block", "switch_relay", "seesaw", "crystal_volley",
                  "tether", "weight_lift", "laser_mirror", "lantern", "jump_rope",
                  "sync_jump", "finale", "rhythm_gauntlet", "conveyor_brake", "mirror_boss",
                  "refraction", "giant_small", "spreading_collapse", "gravity_flip",
                  "mirror_input", "shadow_play", "magnetic_socks", "weight_elevator", "shared_horde"
                ]
              },
              "xStart": { "type": "number" },
              "xEnd": { "type": "number" },
              "params": { "type": "object" },
              "tuningRef": { "type": "string", "pattern": "^§[0-9]+(\\.[0-9]+)?|Appendix-C$" }
            }
          }
        }
      }
    },
    "spawn": {
      "type": "object",
      "required": ["x", "y", "z", "spacingX"],
      "properties": {
        "x": { "type": "number" },
        "y": { "type": "number" },
        "z": { "type": "number" },
        "spacingX": { "type": "number" }
      }
    },
    "platforms": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "x", "y", "w", "h"],
        "properties": {
          "id": { "type": "string" },
          "x": { "type": "number" },
          "y": { "type": "number", "description": "Toạ độ Y của mặt phẳng ĐỈNH (top surface) theo chuẩn Y-up" },
          "z": { "type": "number", "default": -32 },
          "w": { "type": "number" },
          "h": { "type": "number", "description": "Độ dày khối hướng xuống từ mặt đỉnh (y - h .. y)" },
          "d": { "type": "number", "default": 64 },
          "kind": {
            "type": "string",
            "enum": ["solid", "carpet", "wood", "ice", "conveyor", "crumble", "house", "ghost", "toggle", "bridge", "wall_bastion", "gravity_tile", "shadow_wall", "deco"]
          },
          "color": { "type": "string" },
          "house": { "type": "integer", "minimum": -1, "maximum": 3 },
          "parity": { "type": "integer", "enum": [0, 1] },
          "crumbleTicks": { "type": "integer" },
          "conveyorVx": { "type": "number" },
          "conveyorPeriod": { "type": "integer", "description": "Nếu > 0, vận tốc băng chuyền đảo chiều theo sin(ticks / period)" },
          "gateId": { "type": "string" },
          "helperUnderPlayers": { "type": "integer", "description": "Bệ phụ trợ tự hiện khi số người chơi < N (ví dụ N=3 cho Bastion Wall)" }
        }
      }
    },
    "blocks": {
      "type": "array",
      "description": "Gồm cả Khối đá nặng đếm lực đẩy [N] (Pico), Bục cao co-op thích ứng theo sĩ số (V2) và Cổng/Bùa Giant-Small",
      "items": {
        "type": "object",
        "required": ["id", "kind", "x", "y", "w", "h"],
        "properties": {
          "id": { "type": "string" },
          "kind": { "type": "string", "enum": ["heavy_push", "coop_ledge", "giant_small_altar", "mirror_axis_divider"] },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": -32 },
          "w": { "type": "number" },
          "h": { "type": "number" },
          "d": { "type": "number", "default": 64 },
          "reqPushers": { "type": ["integer", "string"], "description": "Số người cần đẩy, hoặc 'team_size' để tự gán bằng N" },
          "holeX": { "type": "number", "description": "Toạ độ X của hố vực để khối đá rơi xuống làm cầu" },
          "ledgeMode": { "type": "string", "enum": ["stack2", "stack3_adaptive", "toss", "catapult"] },
          "heightByPlayers": {
            "type": "object",
            "properties": { "2": { "type": "number" }, "3+": { "type": "number" } }
          },
          "color": { "type": "string" }
        }
      }
    },
    "drums": {
      "type": "array",
      "description": "Cơ quan phiến nhịp trống V2, nút bấm cầu nối Pico (buttons), ấn chú Rune/Brazier Remake, Trống BPM (Rhythm Gauntlet) & Phanh băng chuyền (Conveyor Brake)",
      "items": {
        "type": "object",
        "required": ["id", "mode", "plates"],
        "properties": {
          "id": { "type": "string" },
          "mode": { "type": "string", "enum": ["sync_land", "hold_switch", "latch_switch", "rune_group", "rhythm_bpm", "conveyor_brake", "shadow_switch"] },
          "windowTicks": { "type": "integer", "default": 20 },
          "minActive": { "type": "integer", "default": 2 },
          "maxActive": { "type": "integer", "default": 4 },
          "openDurationTicks": { "type": "integer", "default": 0, "description": "0 = mở vĩnh viễn; >0 = đóng lại sau N ticks khi không ai đứng trong cổng" },
          "plates": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["x", "y", "w"],
              "properties": {
                "x": { "type": "number" },
                "y": { "type": "number" },
                "z": { "type": "number", "default": 0 },
                "w": { "type": "number" },
                "d": { "type": "number", "default": 46 },
                "attachBlockId": { "type": "string" }
              }
            }
          },
          "braziers": {
            "type": "array",
            "items": {
              "type": "object",
              "required": ["id", "x", "y", "z"],
              "properties": {
                "id": { "type": "string" },
                "x": { "type": "number" },
                "y": { "type": "number" },
                "z": { "type": "number" },
                "arenaWard": { "type": "boolean", "default": false }
              }
            }
          },
          "gate": {
            "type": "object",
            "properties": {
              "id": { "type": "string" },
              "kind": { "type": "string", "enum": ["vertical_gate", "slide_bridge", "recall_lift"] },
              "x": { "type": "number" },
              "y": { "type": "number" },
              "z": { "type": "number", "default": -32 },
              "w": { "type": "number" },
              "h": { "type": "number" },
              "d": { "type": "number", "default": 64 },
              "targetId": { "type": "string" }
            }
          }
        }
      }
    },
    "seesaws": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "mode", "x", "y", "w"],
        "properties": {
          "id": { "type": "string" },
          "mode": { "type": "string", "enum": ["torque", "catapult", "sine_bridge"] },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": 0 },
          "w": { "type": "number" },
          "h": { "type": "number", "default": 16 },
          "maxAngle": { "type": "number", "default": 0.38 },
          "torqueFactor": { "type": "number", "default": 0.0048 },
          "damping": { "type": "number", "default": 0.90 },
          "launchVy": { "type": "number", "default": 17.0 },
          "stompWindowTicks": { "type": "integer", "default": 20 },
          "color": { "type": "string" }
        }
      }
    },
    "fans": {
      "type": "array",
      "description": "Gồm Quạt gió bật/tắt (V2/Classic), Cột gió Wingardium (Remake), Gió đỉnh núi (Mountain Wind) & Đệm lò xo (Springs)",
      "items": {
        "type": "object",
        "required": ["id", "kind", "x", "y", "w", "h"],
        "properties": {
          "id": { "type": "string" },
          "kind": { "type": "string", "enum": ["updraft_fan", "geyser_3d", "mountain_wind_zone", "spring_pad"] },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": -32 },
          "w": { "type": "number" },
          "h": { "type": "number" },
          "d": { "type": "number", "default": 64 },
          "pushVx": { "type": "number", "default": 0 },
          "liftVy": { "type": "number", "default": 1.2 },
          "pulsePeriodTicks": { "type": "integer", "default": 0 },
          "springVy": { "type": "number", "default": 13.5 }
        }
      }
    },
    "ropes": {
      "type": "array",
      "description": "Cấu hình dây buộc đội hình (Tether), vùng bùa rút dây (Shrink Zones) và Kim đồng hồ nhảy dây (Jump-Rope)",
      "items": {
        "type": "object",
        "required": ["id", "kind"],
        "properties": {
          "id": { "type": "string" },
          "kind": { "type": "string", "enum": ["team_tether", "shrink_zone", "jump_rope_sweeper"] },
          "restLength": { "type": "number", "default": 140 },
          "maxLength": { "type": "number", "default": 220 },
          "frayTicks": { "type": "integer", "default": 150 },
          "adaptiveLedgeSlack": { "type": "boolean", "default": true },
          "patronusSurge": { "type": "boolean", "default": false },
          "xStart": { "type": "number" },
          "xEnd": { "type": "number" },
          "sweeperY": { "type": "number" },
          "speed": { "type": "number" },
          "targetClears": { "type": "integer" }
        }
      }
    },
    "orbs": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "spawnX", "spawnY", "r", "goalX", "goalY"],
        "properties": {
          "id": { "type": "string" },
          "spawnX": { "type": "number" },
          "spawnY": { "type": "number" },
          "r": { "type": "number", "default": 20 },
          "gravityScale": { "type": "number", "default": 0.42 },
          "bounceVy": { "type": "number", "default": 6.6 },
          "goalX": { "type": "number" },
          "goalY": { "type": "number" },
          "unlocksKey": { "type": "boolean", "default": true }
        }
      }
    },
    "lanterns": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "x", "y", "radius"],
        "properties": {
          "id": { "type": "string" },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "radius": { "type": "number", "default": 205 },
          "tossVx": { "type": "number", "default": 6.4 },
          "tossVy": { "type": "number", "default": 6.2 }
        }
      }
    },
    "lasers": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "emitterX", "emitterY", "targetX", "targetY", "unlockGateId"],
        "properties": {
          "id": { "type": "string" },
          "emitterX": { "type": "number" },
          "emitterY": { "type": "number" },
          "targetX": { "type": "number" },
          "targetY": { "type": "number" },
          "chargeTicks": { "type": "integer", "default": 12 },
          "unlockGateId": { "type": "string" }
        }
      }
    },
    "mirrors": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "x", "y", "reflectToleranceX"],
        "properties": {
          "id": { "type": "string" },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "reflectToleranceX": { "type": "number", "default": 34 }
        }
      }
    },
    "elevators": {
      "type": "array",
      "description": "Gồm Thang máy giới hạn tải trọng (Pico Lift), Thang máy cân bằng mô-men 4 góc (Weight-Distribution Elevator) và Bục di động tuần hoàn (Classic/Remake Mover)",
      "items": {
        "type": "object",
        "required": ["id", "mode", "x", "y", "w", "h"],
        "properties": {
          "id": { "type": "string" },
          "mode": { "type": "string", "enum": ["weight_limit", "moment_balance", "sine_mover"] },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": -32 },
          "w": { "type": "number" },
          "h": { "type": "number" },
          "d": { "type": "number", "default": 64 },
          "minY": { "type": "number" },
          "maxY": { "type": "number" },
          "maxLoadRule": { "type": "string", "enum": ["half_team_ceil", "fixed"] },
          "maxLoadFixed": { "type": "integer" },
          "ampX": { "type": "number", "default": 0 },
          "ampY": { "type": "number", "default": 0 },
          "ampZ": { "type": "number", "default": 0 },
          "periodTicks": { "type": "number", "default": 80 },
          "phase": { "type": "number", "default": 0 }
        }
      }
    },
    "hazards": {
      "type": "array",
      "description": "Gồm Bí ngô lăn (pumpkin/roller), Cánh quạt 4 lưỡi (rotor/spinner), Sương Giám Ngục đuổi (dementor_fog), Gai nhọn (spike), Cột đá chắn (pillar), Đất lũi loang (spreading_collapse), Vớ nam châm (magnetic_sock) & Bầy chong chóng (shared_horde)",
      "items": {
        "type": "object",
        "required": ["id", "kind", "x", "y"],
        "properties": {
          "id": { "type": "string" },
          "kind": { "type": "string", "enum": ["pumpkin_osc", "roller_patrol", "rotor_4blade", "dementor_fog", "stone_pillar", "spike", "spreading_collapse", "magnetic_sock", "shared_horde"] },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": 0 },
          "r": { "type": "number" },
          "h": { "type": "number" },
          "amp": { "type": "number" },
          "periodTicks": { "type": "number" },
          "angularSpeed": { "type": "number" },
          "knockbackVy": { "type": "number" },
          "fogStartX": { "type": "number" },
          "fogEndX": { "type": "number" },
          "fogSpeedByPlayers": {
            "type": "Array",
            "items": { "type": "number" },
            "description": "[speed_2p, speed_4p, speed_8p], mặc định [1.6, 1.9, 2.2]"
          }
        }
      }
    },
    "checkpoints": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "x", "y"],
        "properties": {
          "id": { "type": "string" },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": 0 },
          "label": { "type": "string" },
          "instruction": { "type": "string" }
        }
      }
    },
    "bonusSocks": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "x", "y"],
        "properties": {
          "id": { "type": "string" },
          "x": { "type": "number" },
          "y": { "type": "number" },
          "z": { "type": "number", "default": 0 },
          "kind": { "type": "string" },
          "attachBlockId": { "type": "string" }
        }
      }
    },
    "boss": {
      "type": ["object", "null"],
      "properties": {
        "kind": {
          "type": "string",
          "enum": ["knight", "pumpkin_golem", "astral_sentinel", "mandrake_queen", "gargoyle_warden", "cauldron_boss", "basilisk_conduit", "arch_wraith", "mirror_boss"]
        },
        "name": { "type": "string" },
        "title": { "type": "string" },
        "triggerX": { "type": "number" },
        "arenaCenter": {
          "type": "object",
          "required": ["x", "y", "z"],
          "properties": { "x": { "type": "number" }, "y": { "type": "number" }, "z": { "type": "number" } }
        },
        "maxHp": { "type": "integer" },
        "phases": { "type": "integer", "enum": [2, 3] },
        "radius": { "type": "number" },
        "shieldedOnPhaseShift": { "type": "boolean" }
      }
    },
    "key": {
      "type": "object",
      "required": ["x", "y", "spawnedByDefault"],
      "properties": {
        "x": { "type": "number" },
        "y": { "type": "number" },
        "z": { "type": "number", "default": 0 },
        "spawnedByDefault": { "type": "boolean" },
        "snitchOrbit": {
          "type": ["object", "null"],
          "properties": {
            "ax": { "type": "number" },
            "ay": { "type": "number" },
            "az": { "type": "number", "default": 0 },
            "periodX": { "type": "number", "default": 90 },
            "periodY": { "type": "number", "default": 47 }
          }
        }
      }
    },
    "door": {
      "type": "object",
      "required": ["x", "y", "w", "h"],
      "properties": {
        "x": { "type": "number" },
        "y": { "type": "number" },
        "z": { "type": "number", "default": 0 },
        "w": { "type": "number", "default": 60 },
        "h": { "type": "number", "default": 78 }
      }
    }
  }
}
```

### 2.3. Biểu diễn 12 Cơ chế Pico Park + 16 Map Classic/V2 + 8 Boss Remake bằng JSON Schema

#### A. Biểu diễn 12 Cơ chế Giải đố Pico Park (`src/levels/pico/pico-01.json` .. `pico-12.json`)
Tất cả 12 màn dùng `"physicsProfile": "pico"`, `"depth": 64`, `"featurePacks": { "stacking": true, "tethers": false, "bosses": false, "hardcore": false }`:

| Màn | Mã & Tên | `mechanic` | Khối JSON đặc trưng (Feature Blocks) |
|:---:|:---|:---|:---|
| **01** | `01` Tháp Chồng Gia Tinh | `stack` | `platforms`: sàn chính `y=0` + bệ vòm cao `high_ledge` có `y = 78 + min(3, n-1)*34`. `key` đặt trên đỉnh vòm. |
| **02** | `02` Khối Đá Khắc Số [N] | `push_block` | `blocks`: `[{ "id": "b_main", "kind": "heavy_push", "x": 370, "y": 0, "w": 84, "h": 80, "reqPushers": "team_size", "holeX": 542 }]`. Khi rơi vào `holeX` ở `y=-80`, khối khóa cứng thành mặt sàn tại `y=0`. |
| **03** | `03` Trạm Công Tắc Tiếp Sức | `switch_relay` | `drums`: 2 phần tử (`mode: "hold_switch"` tại `x=250` điều khiển cầu `br1`; `mode: "latch_switch"` tại đảo giữa `x=590` mở khóa cả `br1` và `br2`). |
| **04** | `04` Đòn Bẩy Mô-men Xoắn | `seesaw` | `seesaws`: `[{ "id": "see_1", "mode": "torque", "x": 530, "y": 46, "w": 340, "h": 16, "maxAngle": 0.38, "torqueFactor": 0.0048 }]`. |
| **05** | `05` Ngọc Tiên Tri Không Chạm Đất | `crystal_volley` | `orbs`: `[{ "id": "orb_1", "spawnX": 250, "spawnY": 145, "r": 20, "goalX": 842, "goalY": 42, "unlocksKey": true }]` + tường chắn giữa sân `v_wall` (`x=530, y=64, w=28, h=64`). |
| **06** | `06` Sợi Dây Vỏ Gối Chung Vận Mệnh | `tether` | `featurePacks.tethers = true`, `ropes`: `[{ "id": "tether_main", "kind": "team_tether", "restLength": 104, "maxLength": 104 }]` qua 4 đảo đá chênh độ cao. |
| **07** | `07` Thang Máy Giới Hạn Tải Trọng | `weight_lift` | `elevators`: `[{ "id": "lift_1", "mode": "weight_limit", "x": 475, "y": 0, "minY": 0, "maxY": 130, "w": 140, "h": 18, "maxLoadRule": "half_team_ceil" }]` + nút gọi thang `btn_recall` ở `y=130`. |
| **08** | `08` Khiên Gương Khúc Xạ Tia Nắng | `laser_mirror` | `lasers`: `[{ "id": "ls_1", "emitterX": 410, "emitterY": 250, "targetX": 835, "targetY": 130, "chargeTicks": 12, "unlockGateId": "laser_stairs" }]` + `mirrors`: `[{ "id": "mr_1", "x": 230, "y": 18, "reflectToleranceX": 34 }]`. |
| **09** | `09` Đom Đóm Soi Bậc Vô Hình | `lantern` | `platforms`: 3 bậc `kind: "ghost"` (`lan_ghost_1..3`) chỉ đặc (solid) khi khoảng cách tới `lanterns[0]` $\le \text{radius} = 205\text{px}$. Bấm `E` ném đèn qua vực (`tossVx: 6.4, tossVy: 6.2`). |
| **10** | `10` Kim Đồng Hồ Nhảy Dây | `jump_rope` | `ropes`: `[{ "id": "jr_1", "kind": "jump_rope_sweeper", "xStart": 280, "xEnd": 760, "sweeperY": 18, "speed": 4.2, "targetClears": 6 }]`. Đủ 6 lượt nhảy không vấp sẽ triệu hồi `key`. |
| **11** | `11` Nhảy Đồng Thanh Đảo Gạch | `sync_jump` | `platforms`: 4 bục `kind: "toggle"` với `"parity": 0` (Coral) và `"parity": 1` (Mint). Nhảy trong cửa sổ `SYNC_JUMP_WINDOW = 8 ticks` chỉ đảo `room.toggleParity` đúng 1 lần. |
| **12** | `12` Đại Tháp Tự Do Gia Tinh | `finale` | Kết hợp `blocks` (`heavy_push` tại `x=335, holeX=492`), `seesaws` (`torque` tại `x=813`) và `platforms` (`fin_crown_ledge` ở `y=128`) đòi hỏi chồng tháp. |

#### B. Biểu diễn 16 Map Classic & V2 (`src/levels/v2/*.json` và `src/levels/classic/*.json`)

1. **8 Map V2 "Đồng đội bắt buộc" (`v2-01` .. `v2-08`):**
   - Dùng `"physicsProfile": "classic_v2"`, `"featurePacks": { "stacking": true, "tethers": true, "bosses": false, "hardcore": false, "toss": true }`.
   - **Vực ném (`tossGap = 112px`):** Biểu diễn bằng khoảng hở giữa hai `platforms` sàn (`xEnd` của sàn trước cách `xStart` của sàn sau `112px`) kèm một `bonusSocks` ở `y = -52` (`y_old = 622`) dưới hố sâu để mỏ neo thả bạn xuống nhặt.
   - **Phiến nhịp trống & Cổng hẹn giờ (`drums`):** Mỗi cụm trống có `"mode": "sync_land"`, `"windowTicks": 20`, `"openDurationTicks": 110..150` (hoặc `0`), mảng `plates` gắn dưới sàn (`y=0`) hoặc gắn trên `blocks` (`attachBlockId`) với khoảng hở chân bục `25px` và khoảng cách tâm sàn `105px`.
   - **Bục cao chuyên dụng (`blocks` với `kind: "coop_ledge"`):**
     - `ledgeMode: "stack2"` $\rightarrow y = 95\text{px}$.
     - `ledgeMode: "stack3_adaptive"` $\rightarrow$ `"heightByPlayers": { "2": 95, "3+": 140 }`.
     - `ledgeMode: "toss"` $\rightarrow y = 115\text{px}$.
     - `ledgeMode: "catapult"` $\rightarrow y = 160\text{px}$ đi kèm `seesaws` (`mode: "catapult"`, `w: 150`, `launchVy: 17.0`).
   - **Cầu màu nhà (`platforms` với `kind: "house"`):** Sinh sẵn các bục `house: 0..3` cách nhau `houseSpacing = 160px` ở độ cao `y = 40` và `y = 90`.
   - **Quạt bật/tắt (`fans`):** `"kind": "updraft_fan"`, `"pulsePeriodTicks": 150`, `"pushVx": 1.5`, `"liftVy": 1.2`.
   - **Vùng bùa rút dây (`ropes`):** `"kind": "shrink_zone"`, `"xStart"`, `"xEnd"`, `"restLength": 80`, `"maxLength": 120`.
   - **Sương Giám Ngục đuổi (`hazards`):** `"kind": "dementor_fog"`, `"fogStartX"`, `"fogEndX"`, `"fogSpeedByPlayers": [1.6, 1.9, 2.2]`.
   - **Vớ Snitch bay (Màn 08):** Trong `key.snitchOrbit`: `{ "ax": 140, "ay": 25, "periodX": 90, "periodY": 47 }` tại tâm `y = 170` (`y_old = 400`).

2. **8 Map Cổ điển Extreme Hard Mode (`classic-09` .. `classic-16`):**
   - Dùng `"physicsProfile": "classic_hard"`, `"featurePacks": { "stacking": true, "tethers": true, "bosses": false, "hardcore": true, "toss": true }`.
   - **Núi khổng lồ (`steps` — Giant Mountain):** 14 bậc `platforms` hẹp (`w` giảm từ `80px` xuống `32px`), leo từ $y = 0$ lên đỉnh $y = +300$ (`y_old = 270`), đi kèm `fans` có `"kind": "mountain_wind_zone"` (`pushVx: 1.2`).
   - **Vách tường 3 tầng (`wall` — Bastion Wall):** `platforms` có `"kind": "wall_bastion"`, `w: 55, h: 140, y: 140` (`y_old = 430`), kèm bục phụ trợ `"helperUnderPlayers": 3` tại `y = 65` (`y_old = 505`) chỉ hiện khi phòng có 2 người.
   - **Vực sâu mở rộng (`550px – 650px`):** Khoảng cách giữa các `platforms` mặt đất đúng bằng `580px – 650px`, điểm xuyết các bậc đá hẹp `w = 40..50px` và `crumbling` (`crumbleTicks: 75`).
   - **Bẫy cổ điển:** `hazards` gồm `"kind": "pumpkin_osc"` (bí ngô dao động hình sin) và `"kind": "rotor_4blade"` (cánh quạt 4 lưỡi kiểm tra khoảng cách đoạn thẳng `pointToSegment2D`).

#### C. Biểu diễn 8 Màn Đột kích Boss Remake (`src/levels/remake/remake-01.json` .. `remake-08.json`)
- Dùng `"physicsProfile": "remake_25d"`, `"depth": 500`, `"featurePacks": { "stacking": true, "tethers": true, "bosses": true, "hardcore": false, "zAxis3D": true, "spells": true, "toss": true }` (khi người chơi chọn độ khó *Ác Mộng Azkaban* ở sảnh, runtime bật ghi đè `featurePacks.hardcore = true`).
- Các `platforms` sử dụng đầy đủ tọa độ 3 chiều `(x, y, z, w, h, d)` với $z \in [-245, +167]$.
- Khu vực Sanctum (Zone 2, `x = 1235..2050`) chứa `drums` (`mode: "rune_group"`, 4 đĩa Rune + 2 `braziers` thắp lửa bằng đạn phép hoặc Dây Patronus) để mở cầu rút `gateId: "sanctum_bridge"`.
- Khu vực Đấu trường Boss (Zone 3, `x = 2050..2910`) chứa 4 cột đá `hazards` (`kind: "stone_pillar"`, `r: 24, h: 95`), 2 ban công cao (`y = 58`), 2 đệm nấm `spring_pad`, 2 chậu lửa `braziers` (`arenaWard: true`) và cấu hình `boss` cho 8 trùm:
  1. `knight` (Sir Cadogan — 260 HP, 2 phases)
  2. `pumpkin_golem` (Đại Quản Gia Bí Ngô — 420 HP, 2 phases, `shieldedOnPhaseShift: true`)
  3. `astral_sentinel` (Tinh Thể Sao Bắc Đẩu — 340 HP, 2 phases, `shieldedOnPhaseShift: true`)
  4. `mandrake_queen` (Nữ Hoàng Mandrake — 480 HP, 2 phases, hét siêu âm đẩy lùi `vortex`)
  5. `gargoyle_warden` (Thạch Tượng Gargoyle — 410 HP, 2 phases)
  6. `cauldron_boss` (Nồi Độc Dược Tự Hành — 520 HP, 2 phases)
  7. `basilisk_conduit` (Hóa Thân Xà Vương — 540 HP, 2 phases)
  8. `arch_wraith` (Ảo Ảnh Giám Ngục Tối Cao — 680 HP, 3 phases, hút lốc xoáy + rơi Vớ Snitch bay 3D).

---

## 3. Kế Hoạch Di Trú 36 Bản Đồ & Hệ Thống Feature Packs (Migration Plan)

### 3.1. Công cụ chuyển đổi tự động không mất dữ liệu (`tools/export-levels.mjs`)

Thay vì chép tay dễ sai số tọa độ, quá trình chuyển đổi 36 map từ 3 file `.cjs` sang JSON được thực hiện tự động bằng script `tools/export-levels.mjs`:

1. **Bước 1 — Trích xuất AST/Runtime:**
   - Nạp trực tiếp `const Classic = require('../engine.cjs')`, `const Pico = require('../pico-engine.cjs')`, `const Remake = require('../remake-engine.cjs')`.
   - Với `Classic.levels` (16 phần tử): 8 phần tử đầu (`lv.v2 === true`) xuất vào `src/levels/v2/v2-01..08.json`; 8 phần tử sau (`lv.classic === true`) xuất vào `src/levels/classic/classic-09..16.json`.
   - Với `Pico.levels` (12 phần tử): Gọi `Pico.init(dummyRoom)` cho từng `level = 0..11` để lấy toàn bộ cấu trúc hình học (`platforms, blocks, buttons, bridges, seesaws, lifts, togglePlatforms, orb, laser, lantern, jumpRope, key, door`) và xuất vào `src/levels/pico/pico-01..12.json`.
   - Với `Remake.levels` (8 phần tử): Xuất trực tiếp cấu trúc 3D đã sinh từ `buildLevel(spec, idx)` vào `src/levels/remake/remake-01..08.json`.
2. **Bước 2 — Chuẩn hóa hệ trục (Coordinate Normalization):**
   - Áp dụng phép biến đổi tọa độ ở Mục 1.3 để toàn bộ 36 file JSON đều dùng chung gốc mặt sàn $y = 0$ (hướng lên) và chiều sâu $z$.
3. **Bước 3 — Kiểm định JSON Schema & Bất biến Vật lý:**
   - Chạy bộ kiểm định `schema.json` và đối chiếu tổng số đối tượng (`platforms.length`, `bonusSocks.length`, `checkpoints.length`, vị trí `key` và `door`) khớp 100% với bản gốc.

### 3.2. Ma trận Feature Packs & Physics Profiles trong `src/core`

Một hàm `tick(room)` duy nhất trong `src/core` tái tạo chính xác hành vi của cả 3 engine thông qua sự kết hợp giữa **`physicsProfile`** (hằng số động lực học) và **`featurePacks`** (các mô-đun ràng buộc bật/tắt theo màn hoặc theo độ khó):

#### Bảng 1: Bốn Physics Profiles chuẩn trong `src/core/constants.js`

| Thông số | `pico` (`pico-engine.cjs`) | `classic_v2` (`engine.cjs` V2) | `classic_hard` (`engine.cjs` Classic) | `remake_25d` (`remake-engine.cjs`) |
|:---|:---:|:---:|:---:|:---:|
| `playerWidth` / `playerHeight` | `30` / `38` | `30` / `44` | `30` / `44` | `30` (`PR=15`) / `44` |
| `gravity` (`px/tick²`) | `0.50` | `0.85` | `0.85` | `0.62` |
| `maxFallSpeed` (`px/tick`) | `15.0` | `14.0` | `14.0` | `15.5` |
| `jumpVy` (`px/tick`) | `10.6` | `10.5` | `10.5` (`-12` ở README) | `11.4` |
| `springVy` (`px/tick`) | `14.5` | `13.5` | `13.5` | `16.2` |
| `moveAccelGround` / `Air` | `0.78` / `0.52` | `1.30` / `1.30` | `1.30` / `1.30` | `1.05` / `0.68` |
| `groundFriction` / `airDrag` | `0.74` / `0.90` | `0.52` / `0.52` | `0.52` / `0.52` | `0.76` / `0.90` |
| `maxVx` (`px/tick`) | `3.85` | `5.50` | `5.50` | `4.55` |
| `coyoteTicks` / `jumpBufTicks`| `7` / `7` | `4` / `0` | `4` / `0` | `8` / `8` |
| `respawnTicks` | `42` | `40` | `65` | `42` (`48` ở Hardcore) |

#### Bảng 2: Sáu Feature Packs cốt lõi (`stacking`, `tethers`, `bosses`, `hardcore`, `houses`, `forge` / `cosmetics`)

1. **`featurePacks.stacking` (Hệ thống chồng tháp gia tinh):**
   - Hợp nhất thuật toán **Bottom-Up Carrier Tree** của `pico-engine.cjs` (cho phép chồng từ 2 đến 8 tầng vững chắc, kế thừa dịch chuyển ngang `stepDx` của người đứng dưới) với kiểm tra mặt cắt 3D `(x, z)` của `remake-engine.cjs`.
   - Khi gia tinh dưới nhảy hoặc di chuyển trên băng chuyền/thang máy, toàn bộ các tầng trên tự động dịch chuyển theo mà không bị trượt chân.
2. **`featurePacks.tethers` (Hệ thống Dây Thừng Ma Thuật & Giải cứu):**
   - Hợp nhất bộ giải **Gauss-Seidel Positional Constraint** (6–10 vòng lặp kèm chia bước chống xuyên tường `movePlayerClamped` từ `engine.cjs`) và **Adaptive Ledge Slack** ($\text{rest} = \max(\text{baseRest}, \text{ hypot}(110, \Delta y))$ khi $\Delta y > 70\text{px}$ và không ai rơi vực).
   - Hỗ trợ đầy đủ: **Mỏ neo (`anchor`)** tăng ma sát gấp 5 lần, **Kéo đồng đội (`hauling`)** nâng `vy` của bạn đang treo vực, **Đu dây con lắc (`pendulum kickX`)**, và **Dây sờn đứt (`ropeFray`)** sau `150 ticks` treo vực.
3. **`featurePacks.bosses` (Hệ thống Chiến đấu 2.5D/3D & Dây Patronus):**
   - Kích hoạt trục chiều sâu $Z$, bắn tia phép (`spell`), lướt pháp thuật (`dash` có i-frames), **Dây Tơ Vàng Patronus (`tetherSurges`)** khi 2 người nối dây cùng bắn phép trong cửa sổ `30 ticks` (0.5s), và máy trạng thái AI của 8 Boss Remake + `mirror_boss`.
4. **`featurePacks.hardcore` (Bảo tồn tuyệt đối Quy tắc Vàng `AGENTS.md`):**
   - Khi `hardcore = true` (mặc định trên toàn bộ 8 màn Classic `09–16`, và kích hoạt khi chọn chế độ *Khốc Liệt / Ác Mộng Azkaban* trên các màn Pico, V2, Remake):
     - ⚡ **Standing Death (Đứng yên = Chết):** Bộ đếm `p.standingTicks` tăng mỗi tick khi đứng trên mặt đất mà dịch chuyển $|\Delta x| \le 0.25, |\Delta y| \le 0.25$. Quá `120 ticks` (2.0 giây) lập tức kích hoạt `teamWipe(room, 'standing_death')`. Miễn trừ chính xác cho: người đang làm đế tháp (`carryingPlayer`), người đang kéo dây (`hauling`/`anchor`), người đang giữ phanh băng chuyền (`holdingBrake`), thời gian bất tử mới hồi sinh (`invincible > 0`), và người đứng đợi ở cửa khi đã có vớ (`atDoor`).
     - 🚫 **No Dangling Jump (Cấm nhảy giữa không trung dưới vực):** Khi `p.dangling || (p.y < -8 && !p.onGround)`, khóa cứng lệnh nhảy tự thân (`blockedDangleJump = true`), bắt buộc phải đu con lắc hoặc nhờ đồng đội trên bờ kéo (`hauling`) lên.
     - ⏳ **Crumbling Platforms (Sàn sập ma thuật):** Mọi phiến đá `kind === 'crumble'` (hoặc các bục hẹp $\le 230\text{px}$ trong Pico Hardcore) rung lắc ngay khi đặt chân lên và sập hoàn toàn sau `68–75 ticks` (~1.13–1.25s); tự động khôi phục khi hồi sinh.
     - 🏔️ **Giant Mountain & Massive Abysses:** Bảo toàn nguyên vẹn độ cao đỉnh núi $y = +300$ (`y_old = 270`, 14 bậc hẹp kèm gió bão `mountainWindForce = 1.2`, giảm tốc chạy `0.6x` và giảm lực nhảy `0.75x`) cùng các vực sâu `550px–650px`.
5. **`featurePacks.houses` (Hệ thống 4 Nhà Hogwarts — Thực thi trong `src/core/mechanics/houses.js`):**
   - Thay vì chỉ đổi màu bục đứng như bản cũ, gói `houses` biến 4 Nhà Hogwarts thành một hệ thống cơ học bất đối xứng tất định (theo GDD §2). Mặc định `false` trên 12 map Pico và 16 map Classic/V2 khi chạy `tests/parity.test.cjs` để giữ quỹ đạo bit-exact với engine cũ; bật `true` trên toàn bộ chiến dịch Act I–IV và Remake.
   - **Phản biện kỹ thuật với GDD §2.1 & §2.7:** GDD đề xuất Gryffindor có counterplay *"bệ rung `+2px jitter` ở tầng ≥3, không được đứng làm bệ đỡ tầng ≥3"*. Nếu dùng nhiễu vị trí ngẫu nhiên (`jitter`) lên chân đế, bộ giải chồng tháp `stacking.js` sẽ bị rớt tầng ngẫu nhiên (phá vỡ tính deterministic của Rollback Netcode) và gây kẹt cứng ở Bastion Wall (`140px`) nếu đội có Gryffindor đứng đáy. **Giải pháp kiến trúc:** Thực thi counterplay tầng $\ge 3$ của Gryffindor bằng hàm dao động ngang tất định $\Delta x_{\text{sway}} = 2.0 \cdot \sin(\text{ticks} \times 0.25)$ kèm bộ đếm mỏi vai `stackStaminaTicks = 90` (đủ 1.5s để đồng đội nhảy vọt qua bằng *Charge Toss*, nhưng nếu đứng lì quá 90 ticks trên tháp $\ge 3$ tầng thì tháp mới trượt).
   - **Bảng hệ số thực thi trong `src/core/mechanics/houses.js`:**
     - **🦁 Gryffindor (`house = 0`):** Perk: `tossHorizMult = 1.18` (`8.4 -> 9.9`), `spellDmgMult = 1.12`. Counterplay: `headwindDragMult = 1.15`, `seesawTorqueMult = 0.85`, mỏi vai ở tầng $\ge 3$ sau `90 ticks`. Asymmetric Ability (**Charge Toss**): khi làm đế đỡ đồng đội nhảy, ban tặng đồng đội xung lực ném cộng thêm `+1.6 px/tick` ngang và `+0.9 px/tick` dọc (~`+30px` tầm xa).
     - **🐍 Slytherin (`house = 1`):** Perk: `dashCooldownTicks = 23` (giảm nửa từ `46`), `iceFriction = 0.82` (bám băng). Counterplay: `spellRangeMult = 0.85`; dùng `dash` trong cửa sổ chờ đồng bộ (`sync_jump` / `rhythm_bpm`) sẽ làm lệch pha cá nhân (`syncLockoutTicks = 15`). Asymmetric Ability (**Slip Slide**): khi giữ `anchor` trên sàn `ice` hoặc `conveyor`, miễn nhiễm vận tốc trượt để làm trụ neo cho đồng đội.
     - **🦅 Ravenclaw (`house = 2`):** Perk: `spellRangeTicks = 66` (từ `48`), `spellSpeedMult = 1.24`, bật radar hiển thị hitbox bẫy trong bán kính `300px`. Counterplay: `seesawTorqueMult = 0.85` (nhẹ cân trên bập bênh/thang máy). Asymmetric Ability (**Lighthouse**): khi giữ phím bắn phép hướng lên (`spell + up`), chiếu luồng sáng đánh dấu đường đi an toàn (`lighthouseTargetId`) và làm lộ sớm góc nảy của tia khúc xạ/bẫy nhịp cho cả đội.
     - **🦡 Hufflepuff (`house = 3`):** Perk: `anchorFrictionMult = 7.0` (từ `5.0`), `haulBoostVy = 6.2`, `reelSpeed = 6.8`, `standingDeathRate = 0.6` (đồng hồ Standing Death chạy chậm hơn 40%). Counterplay: `moveAccelMult = 0.90`, `maxVxMult = 0.92`. Asymmetric Ability (**Lifeline**): khi giữ `anchor`, Hufflepuff kéo đồng thời **tất cả** đồng đội đang `dangling` dưới vực thay vì chỉ 1 người liền kề.
   - **Mixing Bonus & Stacking Penalty:** Đầu mỗi tick, `houses.js` tính `room.distinctHouses = new Set(players.map(p => p.house)).size`. Nếu `distinctHouses >= 2`, bật `room.houseMixingBonus = true` (tăng ổn định góc bập bênh `+15%`, nới cửa sổ nhịp đồng bộ `+2 ticks`). Nếu $\ge 4$ người dồn cùng 1 nhà (`sameHouseCount >= 4`), kích hoạt `room.houseStackPenalty = true` (không nhận Mixing Bonus và chia sẻ chung điểm mù counterplay của nhà đó).
6. **`featurePacks.forge` & `featurePacks.cosmetics` (Hệ thống Xưởng Tùy Biến Gia Tinh — GDD §3):**
   - `cosmetics` (`boolean`, mặc định `true`): chỉ tác động lên `src/render/elf-rig-3d.js` và HUD (tối đa `1 Hat + 1 Scarf + 1 Cloak + 1 SockColor`), **tuyệt đối không thay đổi hitbox hay vật lý**.
   - `forge` (`boolean`, mặc định `false` ở map legacy parity, `true` ở campaign): áp dụng đúng 1 trong 3 gói **Build có đánh đổi (Trade-off Builds)** trong `src/core/mechanics/houses.js`:
     - `feather`: `jumpVyMult = 1.08`, `seesawTorqueMult *= 0.90`.
     - `anvil`: `seesawTorqueMult *= 1.12`, `pushForceMult = 1.12`, `tossHorizMult *= 0.92`, `dashCooldownMult = 1.15`.
     - `gale`: `tossHorizMult *= 1.10`, `syncWindowPenaltyTicks = 1` (`-5%` cửa sổ đồng bộ).
   - **Các trường trạng thái mỗi người chơi (`room.players[i]`) cần bổ sung cho `houses` & `forge`:**
     ```js
     {
       house: 0, // 0: Gryffindor, 1: Slytherin, 2: Ravenclaw, 3: Hufflepuff
       build: 'standard', // 'standard' | 'feather' | 'anvil' | 'gale'
       cosmetics: { hat: 'none', scarf: 'house_default', cloak: 'none', sockColor: 'warm_gold' },
       scaleMode: 'normal', // 'normal' | 'giant' (2.0x) | 'small' (0.55x) — phục vụ mechanic #3 Giant/Small
       gravityDir: 1, // +1 (chuẩn hướng xuống Y-) | -1 (đảo trọng lực hướng lên Y+) — phục vụ mechanic #6
       houseState: {
         chargeTossReady: false,
         slipSlideLocked: false,
         lighthouseActive: false,
         lighthouseTargetX: 0,
         lifelineHaulCount: 0,
         stackSwayTicks: 0,
         syncLockoutTicks: 0
       }
     }
     ```

---

## 4. Hợp Nhất Bộ Dựng Hình (Renderer Unification)

### 4.1. Kiến trúc `src/render` — Một Renderer Three.js Orthographic Diorama Duy Nhất

Toàn bộ 36 bản đồ sẽ được dựng bởi một lớp duy nhất `DioramaRenderer` trong `src/render/index.js` (nâng cấp từ `dist/pico-renderer-3d.js`), giữ trọn vẹn định hướng nghệ thuật **Pastel Monument Valley × Harry Potter**:

1. **Bảng màu & Đường nét Mực in (Pastel & Ink Art Direction):**
   - **Nền chuẩn:** Warm Ivory `#fffbf4` (cùng các biến thể Pastel theo `palette` của màn chơi: `#fff9f2` Peach, `#f3fcf8` Mint, `#f8f6ff` Lavender, `#fffdf2` Honey, `#f2faff` Sky, `#fff5f6` Coral). Với các màn hầm ngầm/đấu trường tối (`chamber`, `courtyard`, `twilight`), vẫn dùng bảng màu phấn trầm có độ tương phản cao để nổi bật nhân vật và đường viền.
   - **Viền mực in (`#2b283a`):** Mọi khối hình học kiến trúc (`BoxGeometry`, `CylinderGeometry`, `ConeGeometry`) được tạo qua `outline-factory.js`, tự động đính kèm `THREE.LineSegments(new THREE.EdgesGeometry(geo, 15), inkLineMat)` với `inkLineMat = new THREE.LineBasicMaterial({ color: 0x2b283a })`.
   - **Hệ thống ánh sáng 3 điểm & Đổ bóng mềm:**
     - `THREE.HemisphereLight(0xfffdf7, 0xd8c8ff, 1.35)` tạo độ chuyển màu phấn dịu giữa mặt đỉnh và mặt đáy khối.
     - `THREE.DirectionalLight(0xfff5e4, 1.15)` tại `(-220, 460, 360)` bật `castShadow = true` với `THREE.PCFSoftShadowMap` (`1024×1024` trên Desktop, `512×512` trên Mobile).
     - `THREE.DirectionalLight(0xfbcfe8, 0.38)` tại `(340, -120, 220)` làm đèn bù sáng (fill light) hồng phấn cho các mặt khuất.

2. **Chế độ Camera Trực Giao Đa Chế Độ (`src/render/camera-controller.js`):**
   - Dùng một `THREE.OrthographicCamera` duy nhất với góc nhìn xiên kiến trúc *Monument Valley* (offset vị trí camera `(+86, +96, +520)` nhìn về tâm `(camX, camY, camZ)`).
   - **Với màn 2D Corridors (Pico 01–12, V2 01–08, Classic 09–16):** Khóa `camZ = 0`, tự động tính `spanX = (maxX - minX) + 380` và `spanY` (mở rộng khi leo Giant Mountain `y = 300`), nội suy `camZoom ∈ [0.66, 1.16]` để cả đội 2–8 gia tinh luôn nằm gọn trong khung hình.
   - **Với màn 2.5D/3D Boss Arenas (Remake 01–08):** Nâng góc pitch của camera lên `(camX + 110, camY + 185, camZ + 480)` để hiển thị rõ mặt phẳng sàn rộng `depth = 500` ($z \in [-250, +250]$), vòng sóng chấn động 3D trên mặt đất và bóng tròn thẳng đứng dưới chân mỗi gia tinh.

3. **Tối ưu hiệu năng, Culling theo Chunk & Tương thích Mobile:**
   - Với các bản đồ dài tới `21,000px` (Classic 09–16), `stage-builder.js` chia các vật thể tĩnh thành các **Spatial Chunks** rộng `1200px` (`chunkIdx = Math.floor(x / 1200)`). Mỗi frame, chỉ các `THREE.Group` của chunk giao với khoảng `[viewLeft - 240, viewRight + 240]` mới bật `chunkGroup.visible = true`.
   - Bảo toàn đối tượng chẩn đoán `window.sockboundPerformance` (`{ fps, drawMs, quality, resolution, engine, simulationHz: 60 }`) và cơ chế tự động hạ độ phân giải xuống `720px @ 30 FPS` trên thiết bị di động nếu FPS trung bình trong cửa sổ 2 giây tụt xuống dưới `42 FPS`.

### 4.2. Số phận của 3 Renderer hiện tại (Disposition of Existing Renderers)

| File hiện tại | Vai trò hiện tại | Quyết định trong kiến trúc mới |
|:---|:---|:---|
| `dist/pico-renderer-3d.js` | Three.js 3D renderer cho 12 màn Pico | **Nâng cấp & Tách mô-đun** thành `src/render/*`. Bổ sung các gizmo còn thiếu của V2/Classic/Remake (cánh quạt 4 lưỡi `rotors`, bí ngô `pumpkins`, sương Giám Ngục `fogs`, cột đá `pillars`, chậu lửa `braziers` và 8 mô hình Boss 3D). |
| `dist/remake-renderer.js` | Canvas 2.5D Oblique renderer cho 8 màn Remake | **Ngừng sử dụng (Retire)** sau khi hoàn tất Pha P3. Toàn bộ bảng màu `BIOME_PALETTES` và hình học Boss được chuyển sang Three.js trong `src/render/palettes.js` và `src/render/boss-rigs-3d.js`. |
| `dist/game.js` (phần vẽ 2D) & `dist/map-scenes.js` | Canvas 2D renderer cho 16 màn Classic/V2 | **Ngừng sử dụng (Retire)** cho hiển thị chính. Chỉ giữ lại một lớp mỏng `src/render/fallback-2d.js` (~120 dòng) phục vụ chạy kiểm thử tự động trong Node `vm` (`tests/mobile-render.test.cjs`) nơi không có ngữ cảnh WebGL. |

---

## 5. Kiến Trúc Mạng Thế Hệ 2 (Netcode v2)

### 5.1. Giới hạn của mô hình SSE / Broadcast Snapshot hiện tại

Qua phân tích `server.cjs` và `dist/game.js`, mô hình mạng hiện tại có 4 điểm nghẽn kỹ thuật:

1. **Độ trễ điều khiển 1-RTT cho người chơi khách (Input Lag):**
   - Khách (non-host) gửi trạng thái phím qua `POST /api/input` (LAN) hoặc `roomChannel.send({ event: 'input' })` (Supabase) với chu kỳ chặn `110ms–120ms` khi phím giữ nguyên. Nhân vật của khách **chỉ di chuyển sau khi gói tin tới máy chủ, máy chủ chạy `tick()` và phát ngược `snapshot` về khách**. Với mạng Wi-Fi/Internet có RTT `40–80ms`, thao tác nhảy qua kim đồng hồ hoặc nhảy nhịp trống bị trễ `3–6 ticks`, gây trượt nhịp.
2. **Tần suất phát Snapshot giảm nửa & Thiếu nén Delta:**
   - Trong `server.cjs` (dòng 315) và `dist/game.js` (dòng 1158), snapshot chỉ được gửi mỗi 2 ticks (`30Hz`), mỗi gói chứa toàn bộ mảng `platforms`, `blocks`, `players` dạng JSON thô (~3.5 KB – 8 KB/gói, tốn `~1.5 Mbps` cho phòng 8 người + khán giả).
3. **Không có Rollback khi sai lệch vật lý tương tác (Tether / Block Push):**
   - `buildInterpolatedState(dt)` trong `dist/game.js` chỉ làm mượt vị trí hiển thị bằng hàm mũ `blend = 1 - Math.exp(-18 * dt)` mà không chạy mô phỏng vật lý cục bộ trên máy khách.
4. **Mất tiến độ màn chơi khi đổi chủ phòng (Host Migration Bug):**
   - Trong `dist/game.js` (dòng 675), hàm `SupabaseNet.becomeHost()` gọi thẳng `if (this.onlineRoom.status === 'playing') E.init(this.onlineRoom);`, khiến cả đội bị **reset về đầu màn chơi**, mất toàn bộ tiến độ Boss và số vớ đã nhặt nếu chủ phòng cũ bị rớt mạng giữa trận!

### 5.2. Thiết kế Netcode v2: Client-Side Prediction + Rollback + Authority Migration

Vì `src/core` hoàn toàn tất định (deterministic, dùng PRNG LCG `room._seed` và không phụ thuộc `Date.now()` hay `Math.random()` trong `tick()`), mọi máy khách đều chạy bản sao `src/core` ở **60Hz** song song với máy chủ:

```mermaid
sequenceDiagram
    participant C as Client (Non-Host)
    participant S as Authority (server.cjs / Supabase Host)

    Note over C: Tick t=100: Đọc phím, gán seq=42, tick=100
    C->>C: Lưu Input[100] vào InputRingBuffer(64)
    C->>C: Chạy core.tick(localState) -> Lưu StateRingBuffer[100]
    C->>S: POST /api/input (hoặc Broadcast) { tick: 100, seq: 42, keys }
    Note over C: Tick t=101, 102: Tiếp tục dự đoán cục bộ tức thì (0ms input lag!)
    S->>S: Nhận input, chạy core.tick(authRoom) tại t=100
    S-->>C: SSE / Broadcast Snapshot { tick: 100, ackSeq: 42, hash: 0x9f3a1c02, delta }
    C->>C: So khớp hash(StateRingBuffer[100]) với 0x9f3a1c02
    alt Khớp tuyệt đối (Sai số < 0.05px)
        C->>C: Giữ nguyên localState hiện tại (t=102)
    else Lệch trạng thái (Do bạn cùng phòng vừa ném/kéo dây ở t=100)
        C->>C: Khôi phục StateRingBuffer[100] từ Snapshot chuẩn
        C->>C: Replay nhanh core.tick() cho t=101, t=102 với InputRingBuffer[101..102]
        C->>C: Cộng vector sai số vào visualErrorOffset (giảm dần 0.65x mỗi frame vẽ)
    end
```

#### 1. Cấu trúc bộ đệm vòng (`src/net/ring-buffer.js` — `BUFFER_SIZE = 64` ticks $\approx 1.06\text{s}$):
- **`InputFrame`:** `{ tick: number, seq: number, keysMask: uint16, moveX: int8, moveY: int8 }`
  - Mã hóa 9 nút điều khiển (`left, right, up, down, jump, spell, toss, dash, anchor`) vào 1 số nguyên 16-bit `keysMask` để giảm kích thước gói tin và so sánh tức thì.
- **`StateRingBuffer`:** Lưu bản chụp gọn (`core.cloneState(room)`) tại mỗi tick $t \pmod{64}$ kèm mã băm `stateHash = fnv1a32(state)` (băm tọa độ `x, y, z, vx, vy, vz` đã làm tròn đến $0.01\text{px}$ của mọi người chơi, khối đá, thang máy và máu Boss).

#### 2. Thuật toán Rollback & Reconciliation (`src/net/predictor.js`):
1. Mỗi nhịp 60Hz tại máy khách (tick cục bộ $t_{\text{local}}$):
   - Thu thập phím của người chơi cục bộ, ghi vào `inputRing.set(t_local, myInput)`.
   - Với đồng đội từ xa $p_j$, sử dụng trạng thái phím cuối cùng đã biết `lastKnownInput[p_j]` (Input Decay: tự động tắt cờ cạnh lên `jump/toss/spell` sau 1 tick).
   - Gọi `core.tick(predictedRoom)` và ghi `stateRing.set(t_local, core.cloneState(predictedRoom))`.
2. Khi nhận gói Snapshot xác thực từ máy chủ tại tick $t_{\text{auth}}$ ($t_{\text{auth}} \le t_{\text{local}}$):
   - Kiểm tra `predSnap = stateRing.get(t_auth)`.
   - Nếu `predSnap.stateHash === authSnap.stateHash` (hoặc độ lệch vị trí tối đa $\max_i \|\mathbf{p}_i^{\text{pred}} - \mathbf{p}_i^{\text{auth}}\| < 0.05\text{px}$): **Không cần Rollback**.
   - Nếu sai lệch $\ge 0.05\text{px}$:
     - Lưu vị trí hiển thị hiện tại của nhân vật: $\mathbf{pos}_{\text{before}} = \mathbf{p}_{\text{local}}(t_{\text{local}})$.
     - Nạp trạng thái xác thực `core.applySnapshot(predictedRoom, authSnap)` tại $t = t_{\text{auth}}$.
     - Chạy vòng lặp mô phỏng lại (Re-simulate) từ $t = t_{\text{auth}} + 1$ đến $t_{\text{local}}$ (tối đa 30 ticks, mất $< 0.25\text{ms}$ CPU):
       ```js
       for (let t = authSnap.tick + 1; t <= localTick; t++) {
         applyBufferedInputs(predictedRoom, t);
         core.tick(predictedRoom);
         stateRing.set(t, core.cloneState(predictedRoom));
       }
       ```
     - Tính độ lệch hình ảnh $\Delta \mathbf{v}_{\text{err}} = \mathbf{pos}_{\text{before}} - \mathbf{p}_{\text{local}}(t_{\text{local}})$ và suy giảm mượt $\Delta \mathbf{v}_{\text{err}} \leftarrow 0.65 \cdot \Delta \mathbf{v}_{\text{err}}$ trong mỗi frame render để mắt người chơi không bao giờ thấy hiện tượng giật hình (rubber-banding).

#### 3. Di trú Quyền Chủ Phòng Không Gián Đoạn (Zero-Reset Authority Migration):
- Trong chế độ **Supabase Realtime**:
  - Mỗi gói `state` broadcast từ Host đều mang `tick`, `stateHash`, và toàn bộ trạng thái động của `room` (`crumblingState`, `drumState`, `boss`, `socksBanked`, `socksCarried`, `_seed`).
  - Khi Supabase Presence phát hiện Host cũ ngắt kết nối, khách có thứ tự `joinedAt` nhỏ nhất (`players[0].id === this.playerId`) thực thi `becomeHost()`:
    - Thay vì gọi `E.init(this.onlineRoom)`, chủ phòng mới lấy trực tiếp bản chụp xác thực mới nhất `stateRing.get(lastAuthTick)` (hoặc `predictedRoom` hiện tại), cập nhật `onlineRoom.host = this.playerId`, loại bỏ peer đã mất kết nối khỏi danh sách cần vào cửa, và **tiếp tục gọi `core.tick(this.onlineRoom)` từ đúng tick hiện tại**. Trận đấu (kể cả khi Boss còn 5% máu) diễn ra liền mạch không mất 1 giây tiến độ.
- **Giữ nguyên `server.cjs` (Backward-Compatible LAN Server):**
  - Giữ nguyên toàn bộ các endpoint HTTP hiện có (`/api/health`, `/api/levels`, `/api/create`, `/api/join`, `/api/spectate`, `/api/start`, `/api/retry`, `/api/next`, `/api/lobby`, `/api/leave`, `/api/input`, `/api/events`).
  - Mở rộng `sanitizeInput(body)` trong `server.cjs` để chấp nhận thêm `seq` (số nguyên) và `clientTick` (số nguyên), đồng thời đính kèm `ackSeq: p.lastSeq` và `stateHash` vào dữ liệu phát qua SSE `push(r)`.
  - Tách dữ liệu tĩnh của màn chơi (`platforms` tĩnh) khỏi luồng SSE `push(r)` mỗi 2 ticks: dữ liệu tĩnh chỉ gửi 1 lần khi vào màn (`event: level_init`), còn sự kiện `message` định kỳ chỉ gửi trạng thái động (`players, blocks, lifts, seesaws, drums, boss, events`), giảm **78% băng thông SSE**.

---

## 6. Quy Trình Đóng Gói & Nạp Mô-đun (Build Pipeline & Browser Module Loading)

### 6.1. Nguyên tắc: Native ES Modules + Import Map (Không phụ thuộc Bundler khi phát triển)

Hiện tại `package.json` chỉ dùng `fs.copyFileSync('engine.cjs', 'dist/engine.js')`, khiến mọi logic phải nhồi vào các file `.cjs` khổng lồ 1,600–2,000 dòng dùng biến toàn cục `window.*`. Kiến trúc mới chuyển hoàn toàn sang **Chuẩn ES Modules (`import` / `export`) gốc của trình duyệt và Node.js**:

1. **Cách trình duyệt nạp mô-đun mà không cần Bundler:**
   - Trong `index.html`, khai báo `<script type="importmap">` ánh xạ gói `'three'` và các thư mục con của `src/`:
     ```html
     <script type="importmap">
       {
         "imports": {
           "three": "./vendor/three/three.module.js",
           "#core/": "./src/core/",
           "#levels/": "./src/levels/",
           "#render/": "./src/render/",
           "#audio/": "./src/audio/",
           "#ui/": "./src/ui/",
           "#net/": "./src/net/"
         }
       }
     </script>
     <script type="module" src="./src/main.js"></script>
     ```
   - Trình duyệt hiện đại (Chrome, Safari, Firefox, Edge) tải trực tiếp cây mô-đun ESM qua HTTP/2 mà không cần Webpack/Vite/Rollup can thiệp lúc phát triển.
   - Các file dữ liệu màn chơi `.json` được nạp qua một mô-đun tổng hợp `src/levels/index.js` (sinh tự động bởi bước build hoặc nạp qua `fetch('./src/levels/...')` có bộ nhớ đệm) để tương thích 100% với mọi trình duyệt mà không phụ thuộc vào cú pháp `with { type: 'json' }` trên các bản Safari cũ.

### 6.2. Thay thế `npm run build` bằng `tools/build.mjs`

Script `npm run build` gọi `node tools/build.mjs` (chỉ dùng thư viện chuẩn `node:fs`, `node:path`, `node:crypto` của Node.js, không cần cài thêm devDependencies nặng) thực hiện 5 bước tất định trong `< 400ms`:

1. **Kiểm tra cú pháp & JSON Schema:** Quét toàn bộ `src/**/*.js` bằng `node --check` và kiểm chứng 36 file `src/levels/**/*.json` khớp với `src/levels/schema.json`.
2. **Sinh bảng chỉ mục Level (`src/levels/bundle-data.js`):** Đóng gói 36 file JSON thành một mô-đun JS xuất hằng số `export const ALL_LEVELS = Object.freeze([...])` để cả `server.cjs` (Node.js) và trình duyệt đều đọc tức thì với độ trễ 0ms.
3. **Đồng bộ thư viện Three.js vào `dist/vendor/three/`:** Sao chép `three.module.js` và `three.core.js` từ `node_modules/three/build/` vào `dist/vendor/three/` để bản deploy tĩnh trên Vercel hoạt động độc lập hoàn toàn (offline-ready, không phụ thuộc CDN ngoài).
4. **Xuất cây mô-đun sang `dist/`:** Sao chép nguyên vẹn cây `src/{core,levels,render,audio,ui,net}` sang `dist/src/...` kèm `dist/index.html`, `dist/style.css`, `dist/favicon.svg`, `dist/supabase.js`.
5. **Tạo cầu nối tương thích ngược (Legacy Shims cho `server.cjs` và Test cũ):** Sinh `dist/engine.js`, `dist/pico-engine.js`, `dist/remake-engine.js` bọc quanh `src/core/index.js` để mọi bài test hiện có (`tests/*.test.cjs`) và `server.cjs` chạy mượt mà không cần sửa đổi đột ngột.

### 6.3. Cấu trúc thư mục `dist/` sau khi chạy `npm run build`

```text
dist/
├── index.html                        # Entrypoint với <script type="importmap"> & <script type="module" src="./src/main.js">
├── style.css                         # Giao diện Pastel Desktop + Mobile Landscape
├── favicon.svg
├── supabase.js                       # SDK Supabase local
├── vendor/
│   └── three/
│       ├── three.module.js           # Đóng gói sẵn cho Vercel static hosting & server.cjs
│       └── three.core.js
├── src/
│   ├── main.js                       # Khởi tạo UI, Renderer, Audio, Netcode và vòng lặp 60Hz
│   ├── core/                         # Các mô-đun vật lý tất định
│   ├── levels/                       # bundle-data.js + 36 file .json
│   ├── render/                       # Three.js Orthographic Diorama Renderer
│   ├── audio/                        # WebAudio Synth
│   ├── ui/                           # DOM, HUD, Input, Dialogs
│   └── net/                          # Prediction, Rollback, LAN SSE & Supabase
└── (engine.js, pico-engine.js, remake-engine.js) # Shim tương thích ngược trong giai đoạn chuyển giao
```

---

## 7. Chiến Lược Kiểm Thử & Bot-Solver (Test Strategy & CI)

### 7.1. Kiểm thử Tương đương Vật lý (Engine Parity Test Suite — `tests/parity.test.cjs`)

Để chứng minh `src/core` tái tạo chính xác 100% hành vi của `engine.cjs`, `pico-engine.cjs` và `remake-engine.cjs`:

1. **Differential Trace Testing (Kiểm thử đối chiếu quỹ đạo từng tick):**
   - Với mỗi bản đồ trong 36 bản đồ (12 Pico + 8 V2 + 8 Classic + 8 Remake), bộ test khởi tạo song song một phòng trên engine cũ (`LegacyEngine.init(rOld)`) và một phòng trên engine mới (`CoreEngine.init(rNew, levelJson)`).
   - Cung cấp cùng một chuỗi đầu vào kịch bản (seeded input tape gồm 600 ticks: chạy, nhảy coyote, xếp tháp 3–4 người, đẩy khối `[N]`, dậm trống, ném bạn, giữ mỏ neo kéo dây, bắn phép Patronus vào Boss).
   - Ở mỗi tick $t \in [1..600]$, sau phép biến đổi hệ tọa độ chuẩn (Mục 1.3), kiểm tra:
     $$|x_{\text{new}} - x_{\text{old}}| < 10^{-4}, \quad |y_{\text{new}} - y_{\text{old}}| < 10^{-4}, \quad |z_{\text{new}} - z_{\text{old}}| < 10^{-4}$$
     cùng trạng thái `ground`, `dangling`, `stackHeight`, `drumState.open`, `blocks[0].bridged`, `boss.hp`, `boss.shield`, `socksCarried`, `socksBanked` và `scoring(r).total`.
2. **Bảo toàn 100% bộ 80 bài test hiện có:**
   - Toàn bộ các file test hiện tại (`audit.test.cjs`, `game.test.cjs`, `maps_v2.test.cjs`, `mobile-render.test.cjs`, `online.test.cjs`, `pico.test.cjs`, `remake.test.cjs`, `score.test.cjs`, `socks.test.cjs`, `spectate.test.cjs`) phải đạt **100% PASS** khi chạy qua adapter của `src/core`.

### 7.2. Công cụ `tools/bot-solver` — Trình Kiểm Chứng Bản Đồ Tự Động (Automated Map Validator)

Mở rộng triết lý của `tests/maps_v2.test.cjs` thành công cụ dòng lệnh độc lập `node tools/bot-solver/index.js`, đóng vai trò cổng kiểm duyệt bắt buộc cho mọi file JSON trong `src/levels/`:

1. **Bất biến 1 — Chống đi lẻ (Anti-Solo Invariant):**
   - Bot chạy tìm kiếm không gian trạng thái (BFS / Beam Search theo các thời điểm bấm phím `jump`, `toss`, `dash` cách nhau mỗi `2 ticks`) với chỉ 1 người chơi hoạt động (các người chơi khác đứng yên tại điểm xuất phát).
   - **Yêu cầu bắt buộc:** 1 người đơn độc **KHÔNG THỂ** tự nhảy qua `tossGap` (`soloCrossGap === false`), **KHÔNG THỂ** tự nhảy lên các bục `stack2`, `stack3_adaptive`, `toss`, `catapult` (`reachSolo === false`), **KHÔNG THỂ** tự đẩy khối đá nặng `reqPushers >= 2`, và **KHÔNG THỂ** tự mở cổng trống `drums` hoặc phá khiên Boss Phase 2.
2. **Bất biến 2 — Khả giải Đồng đội cho mọi sĩ số $N \in [2..8]$ và chế độ `1 + AI` (Co-op Solvability Invariant):**
   - Với mỗi sĩ số đội $N \in \{2, 3, 4, 8\}$ và chế độ `1 người + AI`:
     - **Chướng ngại V2 & Classic:** Chứng minh tồn tại tổ hợp đầu vào `(takeoffOffset, holdTicks, tossTick, stompTick)` để vượt qua mọi `tossGap`, leo lên mọi bục cao (kể cả Bastion Wall 140px bằng tháp 3 người hoặc bệ phụ trợ 2 người, và Giant Mountain 14 bậc), vượt qua mọi cầu màu `houseBridges`, kịp thoát mọi đoạn sương đuổi `dementor_fog` với thời gian dư $\ge 15\%$, và nhặt được 100% `bonusSocks`.
     - **Chướng ngại Pico & Remake Boss:** Đội hình `1 + 3 AI` (`updateSquadBots`) và `1 + Winky AI` (`updateBotInputs`) hoàn thành trọn vẹn từ điểm `spawn` tới khi lấy `key` và bước vào `door` (`status === 'won'`) trong số tick $\le \text{par} \times 60$.
3. **Bất biến 3 — An toàn Độ chùng dây & Điểm hồi sinh (Zero-Tension Idle & Safe Spawn Audit):**
   - Kiểm tra mọi điểm `spawn` và `checkpoints`: mặt sàn đặc liên tục trong khoảng $[x_{\text{cp}} - 140, x_{\text{cp}} + 280]$ và không chồng lấn với bất kỳ `hazards`, `rotors` hay `gates` nào.
   - Kiểm tra mọi cụm `drums` có phiến đặt trên bục cao: khi đội đứng vào vị trí toàn bộ các phiến, khoảng cách dây giữa 2 người liền kề phải $\le \text{limits}(a, b)[0]$ (**Zero Tension Idle** — không ai bị dây kéo giật khỏi phiến trước khi nhảy).

### 7.3. Quy trình Tích hợp Liên tục (CI Pipeline)

Tất cả các bước kiểm tra được gắn vào `package.json` scripts và thực thi tự động trong `< 25 giây`:

| Lệnh CLI | Nội dung kiểm tra | Ngưỡng đạt (Pass Criteria) |
|:---|:---|:---|
| `npm run check` | Kiểm tra cú pháp ESM/CJS toàn bộ `server.cjs`, `src/**/*.js`, `tools/**/*.mjs` | 0 lỗi cú pháp |
| `npm run validate:levels` | Kiểm tra 36 file `src/levels/**/*.json` theo `src/levels/schema.json` + kiểm tra trùng `id` | 36/36 file hợp lệ |
| `npm test` | Chạy toàn bộ unit tests, regression tests (80 bài) + `tests/parity.test.cjs` | 100% test xanh, sai số quỹ đạo $< 10^{-4}$ |
| `npm run verify:maps` | Chạy `tools/bot-solver` trên cả 36 màn cho $N \in \{2, 3, 4, 8\}$ | Anti-solo = `true`, Co-op Solvable = `100%` |
| `npm run build` | Đóng gói sang `dist/` và kiểm tra kích thước gói + hiệu năng render mobile giả lập | Build `< 1s`, `drawMs < 8ms` ở 60Hz |

---

## 8. Ước Lượng Nỗ Lực Theo Pha (P0–P5), Phụ Thuộc & Sổ Đăng Ký Rủi Ro

### 8.1. Lộ trình Thực thi P0 – P5 & Đồ thị Phụ thuộc

```mermaid
flowchart LR
    P0["P0: JSON Schema &<br/>Level Exporter (36 Maps)<br/>[2.0 PD]"] --> P1["P1: src/core Unified<br/>60Hz Physics & Packs<br/>[4.5 PD]"]
    P0 --> P2["P2: tools/bot-solver &<br/>Parity Test Suite<br/>[2.5 PD]"]
    P1 --> P2
    P1 --> P3["P3: src/render Three.js<br/>Diorama + Audio + UI<br/>[4.0 PD]"]
    P1 --> P4["P4: src/net Prediction,<br/>Rollback & Migration<br/>[3.0 PD]"]
    P2 --> P5["P5: ESM Build Pipeline,<br/>CI & Legacy Retirement<br/>[1.5 PD]"]
    P3 --> P5
    P4 --> P5
```

### 8.2. Bảng Chi tiết Nỗ lực, Phụ thuộc & Tiêu chí Nghiệm thu từng Pha

| Pha | Tên Pha & Hạng mục công việc | Phụ thuộc | Nỗ lực (Person-Days) | Tiêu chí Nghiệm thu (Exit Criteria) |
|:---:|:---|:---:|:---:|:---|
| **P0** | **Chuẩn hóa Schema & Trích xuất 36 Map sang JSON**<br>- Viết `src/levels/schema.json`.<br>- Viết `tools/export-levels.mjs` chuyển đổi tự động 12 map Pico, 8 map V2, 8 map Classic, 8 map Remake sang hệ trục Y-up chuẩn.<br>- Kiểm định toàn bộ thông số hình học, bonus socks và checkpoints. | Không | **2.0 PD** | 36 file JSON được sinh tự động, vượt qua 100% kiểm định `schema.json` và khớp số lượng vật thể với 3 engine gốc. |
| **P1** | **Xây dựng `src/core` Unified 60Hz Engine & Feature Packs**<br>- Triển khai bộ giải vật lý 60Hz tất định (`integrator`, `collision`, `stacking`, `tether`, `impulse-blocks`, `seesaw`).<br>- Tích hợp 4 Physics Profiles và 4 Feature Packs (`stacking`, `tethers`, `bosses`, `hardcore` tuân thủ `AGENTS.md`).<br>- Hợp nhất AI đồng đội (`squad-bot.js`) và `scoring.js`. | P0 | **4.5 PD** | `src/core` nạp được cả 36 file JSON, chạy mượt trong Node.js và trình duyệt, bảo toàn 100% quy tắc Hardcore của `AGENTS.md`. |
| **P2** | **Xây dựng `tools/bot-solver` & Kiểm thử Tương đương (`parity.test.cjs`)**<br>- Viết bộ test đối chiếu từng tick giữa `src/core` và 3 engine cũ.<br>- Đóng gói các bộ dò tìm đường (`soloProbe`, `tossProbe`, `stackProbe`, `pushProbe`, `bossProbe`) vào `tools/bot-solver/`. | P0, P1 | **2.5 PD** | `tests/parity.test.cjs` đạt sai số $< 10^{-4}$ trên 36 map; `bot-solver` xác nhận 36/36 map đạt chuẩn Anti-Solo & Co-op Solvable. |
| **P3** | **Hợp nhất `src/render` (Three.js Diorama), `src/audio` & `src/ui`**<br>- Tách mô-đun `dist/pico-renderer-3d.js` thành `src/render/`.<br>- Bổ sung dựng hình 3D cho cánh quạt 4 lưỡi, bí ngô, sương Giám Ngục, chậu lửa, cột đá và 8 Boss Remake.<br>- Giữ màu nền `#fffbf4`, viền mực `#2b283a` (`EdgesGeometry`), chunk culling & `fallback-2d.js`.<br>- Hợp nhất `src/audio/` và `src/ui/`. | P1 | **4.0 PD** | Một renderer Three.js duy nhất hiển thị trọn vẹn cả 36 màn ở 60 FPS (Desktop) / 30–60 FPS (Mobile); pass toàn bộ `mobile-render.test.cjs`. |
| **P4** | **Triển khai `src/net` (Netcode v2: Prediction + Rollback + Host Migration)**<br>- Cài đặt `InputRingBuffer`, `StateRingBuffer`, `fnv1aHash`.<br>- Cài đặt Client-Side Prediction & Rollback/Reconciliation.<br>- Sửa `becomeHost()` để di trú chủ phòng không reset màn chơi; giữ nguyên `server.cjs` API. | P1 | **3.0 PD** | Độ trễ điều khiển cục bộ của khách = 0ms; chịu được độ trễ mạng giả lập `120ms RTT` mà không trượt nhịp trống; đổi chủ phòng giữa trận không mất trạng thái. |
| **P5** | **Đóng gói ESM (`tools/build.mjs`), Tích hợp CI & Dọn dẹp Legacy**<br>- Thay thế `copyFileSync` trong `package.json` bằng `tools/build.mjs`.<br>- Cấu hình `<script type="importmap">` nạp ESM gốc + vendor Three.js.<br>- Chạy toàn bộ CI pipeline (check, validate, test, bot-solver, build). | P2, P3, P4 | **1.5 PD** | `npm run check && npm test && npm run verify:maps && npm run build` xanh 100%; deploy tĩnh lên Vercel hoạt động không cần bundler ngoài. |
| **Tổng** | **Toàn bộ chương trình tái cấu trúc (P0 – P5)** | — | **17.5 PD** | **Kiến trúc hợp nhất hoàn chỉnh, 0 hồi quy tính năng.** |

### 8.3. Sổ Đăng Ký Rủi Ro Kỹ Thuật (Technical Risk Register)

| Mã | Rủi ro kỹ thuật | Khả năng | Mức độ ảnh hưởng | Giải pháp phòng ngừa & Giảm thiểu cụ thể (Concrete Mitigation) |
|:---:|:---|:---:|:---:|:---|
| **R1** | **Sai lệch quỹ đạo nhảy hoặc độ căng dây khi đổi hệ trục Y-down (`engine.cjs`) sang Y-up (`src/core`)** khiến các bài test trong `tests/maps_v2.test.cjs` hoặc `tests/socks.test.cjs` bị trượt vài pixel. | Cao | Cao | Chuẩn hóa công thức biến đổi $y_{\text{core}} = 570 - (y_{\text{old}} + PH)$ và giữ nguyên thứ tự thực thi trong `tick()`: (1) Rơi sàn sập $\rightarrow$ (2) Sương đuổi $\rightarrow$ (3) Quạt/Băng chuyền $\rightarrow$ (4) Tích phân X & Chặn tường $\rightarrow$ (5) Tích phân Y & Chạm sàn/Chồng vai $\rightarrow$ (6) Máy bắn $\rightarrow$ (7) Kéo dây `constrainRopes`. Kiểm chứng bằng `tests/parity.test.cjs` ở từng tick. |
| **R2** | **Vi phạm quy tắc bảo tồn tính năng Hardcore trong `AGENTS.md`** khi gộp chung engine với Pico Park và V2 (vốn tắt Standing Death ở chế độ chuẩn). | Trung bình | Nghiêm trọng | Đóng gói toàn bộ 5 cơ chế của `AGENTS.md` (*Giant Mountain `y=270`*, *Massive Abysses `550–650px`*, *No Dangling Jump*, *Crumbling Platforms*, *Standing Death `120 ticks`*) vào mô-đun độc lập `src/core/mechanics/hardcore.js`, luôn bật mặc định cho 8 map Classic (`09–16`) và mọi phòng chọn `difficulty: 'hardcore'`, có bài test bảo vệ riêng trong `tests/audit.test.cjs`. |
| **R3** | **Sụt giảm FPS trên thiết bị di động khi vẽ các màn Classic dài `21,000px` bằng Three.js + `EdgesGeometry`.** | Trung bình | Cao | Không tạo hàng trăm `Mesh` rời rạc cho từng viên gạch trang trí; chia cảnh tĩnh thành các **Spatial Chunks `1200px`** và ẩn hoàn toàn các chunk nằm ngoài `[viewLeft - 240, viewRight + 240]`. Dùng chung (cache) các đối tượng `BoxGeometry`, `EdgesGeometry` và `MeshLambertMaterial` trong `outline-factory.js`. |
| **R4** | **Hiện tượng trôi trạng thái số thực dấu phẩy động (Floating-Point Drift)** giữa các kiến trúc CPU khác nhau khi chạy Rollback Netcode. | Thấp | Trung bình | Lượng tử hóa (quantize) các biến trạng thái cốt lõi (`x, y, z, vx, vy, vz, angle`) về bội số của `1/256` (`Math.round(v * 256) / 256`) ở cuối mỗi `tick()`, và định kỳ đồng bộ với `stateHash` 32-bit FNV-1a từ Host/Server mỗi 2 ticks. |
| **R5** | **Môi trường kiểm thử tự động Node.js (`tests/mobile-render.test.cjs`) không có GPU/WebGL** nên `THREE.WebGLRenderer` ném ngoại lệ khi khởi tạo trong `vm`. | Cao | Trung bình | Trong `DioramaRenderer.tryInitThree()`, bọc khởi tạo WebGL trong khối `try/catch`; khi chạy trong Node `vm` không có WebGL, tự động chuyển mượt sang `src/render/fallback-2d.js` sử dụng `canvas.getContext('2d')` và giữ nguyên giao diện `window.sockboundPerformance`. |
| **R6** | **Chi phí CPU khi Rollback & Replay nhiều ticks trên máy khách cấu hình yếu** khi mạng giật cục (jitter Spike). | Thấp | Thấp | Giới hạn cửa sổ Rollback tối đa `MAX_ROLLBACK_TICKS = 30` (0.5 giây); nếu gói tin trễ quá 30 ticks, thực hiện hard-snap về trạng thái xác thực của Server thay vì chạy vòng lặp replay quá dài. |
| **R7** | **Chi phí mở rộng Schema & Primitive cho 12 cơ chế mới của GDD §4** (`rhythm_gauntlet`, `conveyor_brake`, `mirror_boss`, `refraction`, `giant_small`, `spreading_collapse`, `gravity_flip`, `mirror_input`, `shadow_play`, `magnetic_socks`, `weight_elevator`, `shared_horde`) gây phình to `schema.json` hoặc làm gãy tương thích ngược với 36 map cũ. | Trung bình | Cao | **Tái sử dụng 75% các khối thực thể hiện hữu bằng cờ `mode`/`kind`** thay vì tạo thêm 12 mảng cấp cao mới: (1) `rhythm_gauntlet`, `conveyor_brake`, `shadow_switch` dùng chung mảng `drums[]` với `mode` mới; (2) `refraction` và `shadow_play` mở rộng `lasers[]`, `mirrors[]`, `lanterns[]`; (3) `weight_elevator` dùng `elevators[]` (`mode: "moment_balance"`); (4) `spreading_collapse`, `magnetic_socks`, `shared_horde` dùng `hazards[]`; (5) `gravity_flip` dùng `platforms[]` (`kind: "gravity_tile"`); (6) `giant_small` và `mirror_input` dùng `blocks[]` (`giant_small_altar`, `mirror_axis_divider`) kết hợp trường `p.scaleMode` và `p.gravityDir`; (7) `mirror_boss` mở rộng `boss` (`kind: "mirror_boss"`). Khối `design.modules[]` đóng vai trò lớp khai báo tham số tuning (`tuningRef`), tách biệt hoàn toàn với 36 map cũ. |

### 8.4. Pha II (Meta & Mở rộng Nội dung) — Ánh xạ Lộ trình GDD (`MS1..MS7`) lên Kiến trúc Mô-đun

> **Phản biện Lộ trình & Mạng với GDD (`docs/REMOKE_GAME_DESIGN.md` §2.8 & §11):**
> 1. **Về giả định mạng 10Hz trong GDD §2.8:** GDD ghi *"client gửi input, snapshot 10Hz"*. Ở tốc độ vật lý 60Hz, nếu máy khách không chạy dự đoán cục bộ mà chỉ nhận snapshot 10Hz (cách nhau 100ms = 6 ticks), cơ chế mới số #1 **`Rhythm Gauntlet` (`beatWindow = ±4 ticks = ±66ms`)** và **`Team Gravity-Flip` (`8 ticks`)** sẽ **bất khả thi về mặt toán học** đối với người chơi khách (non-host). Do đó, Pha **P4 (Netcode v2: 60Hz Client-Side Prediction + 64-Tick Rollback + 20–30Hz Delta Snapshot)** trong kiến trúc này là **điều kiện tiên quyết bắt buộc** trước khi bước vào `MS2`.
> 2. **Quan hệ giữa `P0–P5` (17.5 PD) và `MS0–MS7`:** Toàn bộ lộ trình `P0–P5` (17.5 PD) chính là nền móng kỹ thuật hoàn chỉnh của **`MS0 — Gộp Engine + Netcode v2 + ESM Build`**. Các cột mốc **`MS1..MS7`** của GDD thuộc **Pha II (Meta Systems, 12 New Mechanics & 4-Act Campaign)** được xây dựng trực tiếp trên cây thư mục `src/*` đã khóa ở `P5`:

| Cột mốc GDD | Nội dung Trọng tâm (Meta & Content) | Các Mô-đun Kiến trúc Tác động (`src/*` & `tools/*`) | Ước lượng (PD / Tuần) | Tiêu chí Nghiệm thu Kỹ thuật (CI Gate) |
|:---:|:---|:---|:---:|:---|
| **MS0**<br>*(P0–P5)* | **Hợp nhất Engine 60Hz, Renderer 3D, Netcode v2 & 36 Map JSON** | Toàn bộ khung `src/core`, `src/levels`, `src/render`, `src/audio`, `src/ui`, `src/net`, `tools/export-levels.mjs`, `tools/bot-solver`, `tools/build.mjs` | **17.5 PD**<br>*(~3.5 tuần)* | 36/36 map cũ chạy trên `src/core`; `tests/parity.test.cjs` sai số $< 10^{-4}$; 80 bài test cũ xanh 100%. |
| **MS1** | **Hệ thống 4 Nhà Hogwarts (`featurePacks.houses`)** | - `src/core/mechanics/houses.js` (Perk, Counterplay, Charge Toss, Slip Slide, Lighthouse, Lifeline, Mixing Bonus).<br>- `src/render/gizmo-updaters.js` (Radar Ravenclaw 300px, tia chỉ điểm Lighthouse).<br>- `tools/bot-solver/planners.js` + `tests/house-balance.test.cjs`. | **8.0 PD**<br>*(2 tuần)* | Đội trộn ($\ge 2$ nhà) vượt qua 3 map mẫu với số lần ngã thấp hơn đội đồng nhất (4 người cùng 1 nhà); mọi cấu hình nhà đều solvable 100%. |
| **MS2** | **3 Cơ chế Mới Đầu tiên (`rhythm_gauntlet`, `conveyor_brake`, `mirror_boss`)** | - `src/core/tuning.js` (bảng §9.1–§9.3).<br>- `src/core/mechanics/drums-gates.js` (`rhythm_bpm`, `conveyor_brake`).<br>- `src/core/mechanics/combat-boss.js` (`mirror_boss` chạy trước `leadTicks = 180`).<br>- `src/audio/themes.js` (âm báo trước 3 nhịp trống). | **12.0 PD**<br>*(3 tuần)* | `bot-solver` chứng minh Solo Fail + Combo Pass cho cả 3 cơ chế; `design.modules[].tuningRef` khớp 100% với `src/core/tuning.js`. |
| **MS3** | **The Customization Forge & Tiến trình Sock Points (`featurePacks.forge`, `cosmetics`)** | - `src/core/mechanics/houses.js` (3 Build có đánh đổi: `feather`, `anvil`, `gale`).<br>- `src/core/scoring.js` (tích lũy Sock Points & mở khóa theo kỹ năng).<br>- `src/render/elf-rig-3d.js` (mesh Mũ, Khăn, Áo choàng, Vệt màu vớ).<br>- `src/ui/modals.js` (hộp thoại Xưởng Gia Tinh). | **8.0 PD**<br>*(2 tuần)* | Không Build nào mạnh toàn diện (`anvil` thắng module mô-men nhưng thua `feather` ở module nhảy cao); cosmetic tốn 0ms CPU vật lý. |
| **MS4** | **Nâng cấp Solo Squad AI (Behavior Tree 12 Năng lực)** | - `src/core/ai/squad-bot.js` (nâng cấp từ máy trạng thái sang Behavior Tree 12 năng lực GDD §6.2: xếp tháp, giữ phanh, tâng bóng, ném bạn, né Standing Death).<br>- `src/ui/input-manager.js` (còi chỉ huy `Q`: `assist / follow / hold`). | **10.0 PD**<br>*(2–3 tuần)* | Chế độ `1 + 3 AI` vượt qua toàn bộ Act I khi người chơi chủ động điều phối, nhưng **bắt buộc fail** nếu người chơi đứng yên thả tay (`idle leader test`). |
| **MS5** | **Social & Retention (Daily Seeded Challenge, Ghost Replay, Trophies, Emotes)** | - `src/core/rng.js` (`mulberry32` + bộ ghép module `DailySeedGenerator`).<br>- `src/net/ring-buffer.js` (xuất/nhập luồng `InputFrame` nén $< 50\text{KB}$ cho Ghost Replay).<br>- `src/render/elf-rig-3d.js` (vẽ bóng mờ Ghost `alpha = 0.35` & bong bóng 5 Emote co-op 📣/⚓/🧦/🥁/✨). | **12.0 PD**<br>*(3 tuần)* | Map Daily sinh từ seed tự động vượt qua kiểm định `bot-solver` trong $< 200\text{ms}$ trước khi mở; Ghost Replay phát lại khớp 100% tick cuối. |
| **MS6** | **Accessibility & 3 Tầng Độ Khó (`Trà Chiều / Hội Phượng Hoàng / Ác Mộng Azkaban`)** | - `src/core/constants.js` & `src/core/mechanics/hardcore.js` (3 preset độ khó).<br>- `src/ui/hud.js` (Thanh đồng bộ nhịp 1.5s, chế độ chữ lớn, biểu tượng phân biệt màu bục, bật/tắt Radar hitbox).<br>- `src/audio/synths.js` (tín hiệu âm thanh dự báo bẫy cho người khiếm thị). | **6.0 PD**<br>*(1.5 tuần)* | Tầng *Ác Mộng Azkaban* bảo toàn 100% quy tắc `AGENTS.md`; tầng *Trà Chiều* tắt Standing Death và nhân đôi thời gian sàn sập. |
| **MS7** | **9 Cơ chế Mới Còn lại & Chiến dịch 4 Act (44 Bản đồ)** | - `src/core/mechanics/{optics-lantern,gadgets,environment,hazards}.js` (9 cơ chế GDD Phụ lục C: `refraction`, `giant_small`, `spreading_collapse`, `gravity_flip`, `mirror_input`, `shadow_play`, `magnetic_socks`, `weight_elevator`, `shared_horde`).<br>- `src/levels/act1..act4/*.json` (8 màn mới + sắp xếp 36 màn cũ thành 44 màn). | **22.0 PD**<br>*(5 tuần)* | Toàn bộ 44/44 file JSON đạt chuẩn Schema 2 tầng (`Physical + design`), pass 100% trên 4 tầng kiểm thử CI (`regression`, `solvability`, `house-balance`, `new-mechanics`). |
