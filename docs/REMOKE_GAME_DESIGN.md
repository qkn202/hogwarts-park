# Sockbound — Game Design Document: Bản Remake "One Engine"

> **Trạng thái:** Bản thảo thiết kế (design intent) cho vòng rebuild: **một engine data-driven duy nhất, một renderer, và các lớp meta dựng lên trên đó.**
> Tài liệu này là nguồn sự thật cho nhóm design/engineering trong giai đoạn remake. Mọi con số trong bảng tuning là **trị số khởi điểm (starting values)** — được kiểm chứng lại bằng bot solvability trước khi khóa (kế thừa quy trình `tests/maps_v2.test.cjs` hiện tại).

---
## 0. Bối cảnh & ràng buộc (grounding)

Trước remake, repo có **3 engine** chạy song song:

| Engine | Vị trí | Nội dung | Ghi chú vật lý chính (đã đọc trong code) |
|:---|:---|:---|:---|
| `engine.cjs` (classic 2.5D) | `engine.cjs` | 8 map V2 (01–08) + 8 map cổ điển (09–16), dây thừng, trống, bập bênh, sương, boss | `tossGap 112px`, drum `window 20 ticks`, `ropeLength 185/ropeMax 300` (cổ điển), `standingDeathTicks 120`, `maxPlatformTime 75`, vực `550–650px`, đỉnh núi `y=270` |
| `pico-engine.cjs` (Pastel Pico) | `pico-engine.cjs` | **12 màn**, mỗi màn 1 mechanic: `stack, push_block, switch_relay, seesaw, crystal_volley, tether, weight_lift, laser_mirror, lantern, jump_rope, sync_jump, finale` | `GRAV 0.50, JUMP_VY 10.6, MAX_VX 3.85, COYOTE 7, JUMP_BUFFER 7, SYNC_JUMP_WINDOW 8`. AI bot "Smart Squad" hỗ trợ cả 12 mechanic, còi chỉ huy `Q` (chế độ `assist/follow/hold`). |
| `remake-engine.cjs` (3D isometric) | `remake-engine.cjs` | 8 chặng đột kích + 8 boss nhiều phase; house hiện chỉ dùng để "đứng trên bục cùng màu" + vài perk lẻ tẻ | `gravity 0.62, jumpVel 11.4, dashSpeed 10.6 (cooldown 46), spellRangeTicks 48, castSyncWindow 30 (Dây Patronus)`. Hai difficulty: `standard` (crumble 105, 6 tim) và `hardcore` (crumble 68, 3 tim, `standingDeathTicks 120`, `noDanglingJump`). |

**Nhà Hogwarts hiện chỉ là màu + vài số lẻ** (Gryffindor `rangeMult 1.12`, Slytherin `dash cd 32`, Ravenclaw `spdMult 1.24 / dmg 31`, Hufflepuff `haulBoost 6.2 + reel nhanh hơn`). Không có "hệ thống nhà" thật sự, không có meta progression, không daily, không replay, không editor.

Mục tiêu của remake:

1. **Một engine** (data-driven, 60Hz deterministic như pico-engine) chứa đủ primitive vật lý của cả ba engine hiện tại.
2. **Một renderer** (Three.js orthographic pastel) vẽ mọi map.
3. **Map = data**, không phải code thủ công (kế thừa `makePlat()` của remake-engine nhưng chuẩn hóa thành JSON schema).
4. **Lớp meta** (nhà, forge, daily, replay, trophy, accessibility tier) dựng **trên cùng một schema state** để không phá tính deterministic (yếu tố sống còn cho online Supabase/LAN host-authoritative).

Ràng buộc bất di bất dịch từ `AGENTS.md`:

- 🏔️ Núi cao `y=270`, 14 bậc thang hẹp, stacking 3–4 người.
- 🕳️ Vực sâu `550–650px`.
- 🚫 Cấm tự nhảy khi đang treo vực (bắt buộc đồng đội kéo/hauling).
- ⏳ Sàn sập khi đứng quá lâu.
- ⚡ Standing Death (đứng yên = chết).
- Không bao giờ xóa/revert thay đổi của agent khác; test mới phải *bổ trợ* cơ chế mới chứ không cắt cơ chế để pass test cũ.

---
## 1. Core loop & Design Pillars

### 1.1 Ba trụ cột thiết kế (Design Pillars)

**Pillar 1 — "Không ai qua một mình" (Mandatory Co-op).**
Mọi chướng ngại trong campaign đều được thiết kế để **1 người đơn độc không thể vượt qua** (đã chứng minh bằng bot: nhảy đơn tối đa ~94px < `tossGap` 112px; vách 140px thiếu 69.8px nếu 1 người). Nhưng điều này phải đúng ở **cả ba chiều**: (a) cần số người tối thiểu, (b) cần đúng *combo hành động* (chồng + ném + giữ nhịp), (c) cần *quyết định của người chơi* chứ không phải vận may. Bot solo phải chứng minh được điều (a)+(b); điều (c) là phần người chơi thật đóng góp.

**Pillar 2 — "Đọc ra được trong 3 giây" (Legibility).**
Mỗi mechanic phải truyền tải được cách chơi bằng *thị giác* trong ≤3 giây quan sát (đèn, màu, icon, hình dáng bẫy), không cần đọc hướng dẫn. Tiêu chí: người chơi mới xem được map mà không có AI gợi ý vẫn đoán được "đây cần mấy người, cần làm gì trước."

**Pillar 3 — "Vỡ mộng ngọt ngào" (Cozy Consequence).**
Thất bại trong Sockbound không cay xè như roguelite — nó slapstick, có nhạc, có hiệu ứng, và **hồi sinh nhanh tại checkpoint** (`respawnTimer ~0.5–0.8s`). Áp lực đến từ *tính đồng bộ* (ai trễ nhịp thì cả đội vấp), không phải từ *damage number*. Đây là ranh giới với pillar Hardcore (§8): Hardcore tăng *cường độ* áp lực nhưng vẫn giữ giọng pastel.

### 1.2 Vòng lặp phiên (Session Loop)

**Vòng 60 giây (nội tại mỗi màn):**
`Đọc bẫy (3s) → Thử phối hợp (10–20s) → Vấp ngã slapstick (2–4s) → Đọc lại (5s) → Phối hợp đúng → Mốc tiếp theo (10–30s) → Cờ nghỉ`
→ Mục tiêu: **không bao giờ có đoạn "chạy không"** (mệnh lệnh từ README V2: "map ngắn hơn nhưng không có đoạn chạy không"). Mỗi 60s phải có ít nhất 1 *điểm quyết định* (một nhịp nhảy cùng lúc, một lượt chồng, một lần giữ nút).

**Vòng 5 phút (1 màn = 1 "chương co-op"):**
Một màn remake chuẩn = **4–5 module + 1 boss/điểm cao trào** (kế thừa cấu trúc 6-chương của V2 nhưng nén còn 4–5 để giữ nhịp). Mỗi module mới = 1 mechanic *mới hoặc tổ hợp*. Boss/điểm cao trào là nơi **tất cả mechanic đã gặp của màn ấy được chơi lại cùng lúc** (như `finale` của pico đã làm với push_block + seesaw + stack).

**Vòng 45–90 phút (1 hồi/act):**
Mỗi act = ~6 màn + 1 boss chiến. Cuối act cho người chơi *nghỉ* bằng 1 màn "relax" (mechanic cũ, khó độ giảm) rồi tăng lên. Kết thúc act: màn Grand-Finale kết hợp mọi mechanic của act.

### 1.3 Rubric: thế nào là một màn "TỐT"

Đánh giá từng màn bằng 6 tiêu chí (thang 0–2, tổng 12; ≥9 mới được vào campaign chính):

| # | Tiêu chí | 0 = xấu | 2 = tốt |
|:--|:---|:---|:---|
| 1 | **Mandatory co-op** | 1 người vẫn qua được (bot solo pass) | 1 người *cứng* không qua, combo đúng *cứng* qua (bot chứng minh 2 chiều) |
| 2 | **Legibility** | Phải xem video/hướng dẫn mới hiểu | Đọc được bằng thị giác ≤3s |
| 3 | **Một ý tưởng trung tâm** | Chồng 3 mechanic lạ lẫn lộn | 1 mechanic chủ đạo + ≤1 mechanic phụ đã học rồi |
| 4 | **Nhịp 60s** | Có đoạn chạy không >8s | Mỗi 60s có ≥1 điểm quyết định |
| 5 | **Phản hồi thất bại** | Chết im lặng, phải đoán lỗi | Vấp có nguyên nhân rõ (ai trễ nhịp, ai đứng nhầm bục) |
| 6 | **Biến theo số người** | Chỉ chơi tốt đúng 2 người | Chơi được & vẫn fair từ 2→8 người (sĩ số co giãn, kế thừa `clamp(số_người,2,4)` của drum) |

Quy tắc khóa màn: chạy **bot solo (phải fail) + bot combo đúng (phải pass)** trong engine thật — *không chấp nhận "giả sử là qua được"* (kế thừa `tests/maps_v2.test.cjs` và `tests/pico.test.cjs`).

---
## 2. Bốn Nhà Hogwarts — Từ màu thành HỆ THỐNG

Hiện trạng: trong `remake-engine.cjs`, house chỉ (a) quyết định đứng được trên bục màu nào (`engine.cjs:573`), (b) một vài perk lẻ (`rangeMult/dash cd/spdMult/haulBoost`). Remake biến mỗi nhà thành một **hạng mục cơ học (mechanical identity)** với 4 thành phần: **Perk (mạnh ở đâu), Counterplay (yếu ở đâu), Asymmetric Ability (độc quyền), Co-op Interaction (ai carry được ai)**.

Nguyên tắc cân bằng bắt buộc: **bất kỳ nhà nào cũng giải được mọi map** (không có map "cần đúng 4 nhà"); và **trộn nhà > dồn 1 nhà** (mixing bonus). Để đảm bảo, mỗi map có *một* "slot không-một-nhà-nào-đơn-độc-đủ-mạnh" → bắt buộc phối hợp ≥2 nhà; nhưng không có map *bắt buộc* nhà cụ thể nào.

### 2.1 Gryffindor 🦁 — "KẸO & ĐẨY" (Momentum)
- **Perk:** +18% tầm ném đồng đội (`tossHoriz` ×1.18) và +12% sát thương tia phép (kế thừa `rangeMult 1.12` → nâng có chủ đích).
- **Counterplay (yếu):** Gió ngược mạnh hơn (giảm `MAX_VX` khi đối mặt quạt/gió: hiệu ứng "bị tụt"), và **không được đứng làm bệ đỡ tầng ≥3** (bệ Gryffindor rung nhiều hơn ở tháp cao → hạn chế stacking carry).
- **Asymmetric Ability — "Charge Toss":** khi 1 Gryffindor đứng làm bệ và đồng đội đứng trên vai, cú nhảy của đỉnh tháp có đà +1 (bay xa hơn ~30px). Đây là *tài sản co-op* của Gryffindor: họ *mạnh lên khi bạn cần họ làm bệ*, không phải khi họ một mình.
- **Co-op Interaction:** Gryffindor carry được *việc vượt vực bằng ném* nhưng **không carry được việc giữ nhịp/trọng lượng**. Nếu cả team Gryffindor: đẩy được khối [N] (cần số người) nhưng *chọn bục màu* sẽ thiếu Slytherin/Ravenclaw/Hufflepuff → vẫn kẹt. Không carry một mình.

### 2.2 Slytherin 🐍 — "TRƯỢT & LÚT" (Friction)
- **Perk:** Hồi chiêu Lướt Pháp Thuật (Arcane Dash) nhanh gấp đôi (`dashCooldown 46 → 23`), và ma sát trên mặt trơn/băng *giảm* (đi trên ice/conveyor ổn định hơn).
- **Counterplay (yếu):** Dash là hành động *tốn nhịp đồng bộ* — dùng dash khi cả đội đang chờ nhịp nhảy thì Slytherin dễ "bay ra khỏi đội hình". Họ *yếu trong nhịp đồng đội*, mạnh khi được *tự do di chuyển cá nhân*.
- **Asymmetric Ability — "Slip Slide":** trên bề mặt trượt/băng/chuyền, Slytherin giữ được hướng + không bị văng đuôi (giữ đà). Cho phép 1 Slytherin "neo" giữa sàn trơn để làm điểm tựa cho người khác nhảy.
- **Co-op Interaction:** Slytherin carry được *việc giữ vị trí trên sàn nguy hiểm*, nhưng **không carry việc ném/đẩy/tầm xa** (không bonus toss, spell tầm ngắn hơn chuẩn −15%). Mix với Gryffindor (Gryffindor ném, Slytherin neo) → combo vượt vực.

### 2.3 Ravenclaw 🦅 — "TIA XA & CHỌN LỐI" (Range & Riddle)
- **Perk:** Tia phép nhanh + tầm xa (`spellRangeTicks 48 → 66`, `spdMult 1.24`), và **nhìn xa bẫy** (radar: hiện thị hitbox/điểm nguy hiểm của module kế tiếp — hỗ trợ legibility, tie vào Pillar 2).
- **Counterplay (yếu):** Tầm xa = *cách xa mặt đất*, nên Ravenclaw **yếu trong cơ chế bám sàn/stacking/chồng** (bệ của họ nhẹ, giảm mô-men trên bập bênh: đóng góp mô-men ×0.85). Họ *không carry việc nặng*.
- **Asymmetric Ability — "Lighthouse":** khi giữ tia phép khóa lên, 1 Ravenclaw *chỉ điểm*: đánh dấu con đường an toàn (đường đi sáng) cho cả đội. Đây là *tài sản chỉ đạo* — Ravenclaw mạnh khi cả đội *nghe họ chọn đường*, không khi họ một mình leo.
- **Co-op Interaction:** Ravenclaw carry được *việc mở đường/tầm xa*, nhưng **không carry việc đẩy/trọng lượng/bám sàn**. Mix với Hufflepuff (Hufflepuff đẩy nặng, Ravenclaw chiếu hướng) → vượt module weight.

### 2.4 Hufflepuff 🦡 — "GÌ CHẮC & KÉO" (Grip & Haul)
- **Perk:** Mỏ neo bám cực chắc (ma sát ×5 → ×7) và **tốc độ kéo đồng đội khỏi vực nhanh nhất** (kế thừa `haulBoost 6.2, reel 6.8`), + miễn nhiễm đứng yên một chút (standing death timer chạy chậm ×0.6) — *vì bản chất họ là "trụ đỡ"*.
- **Counterplay (yếu):** Di chuyển chậm nhất (giảm `MOVE_ACCEL` ×0.9, `MAX_VX` ×0.92) — họ *không phải sprinter*. Hufflepuff yếu trong *việc chạy/trốn/chuột đồng hồ*.
- **Asymmetric Ability — "Lifeline":** 1 Hufflepuff neo cố định tự động trở thành **điểm kéo (haul) cho cả đội cùng lúc**, không chỉ 1 (kế thừa hauling song song trong remake). Làm "mỏ neo sống" cho cả đội.
- **Co-op Interaction:** Hufflepuff carry được *việc cứu/kéo/giữ* (giải cứu treo vực, giữ nút), nhưng **không carry việc tầm xa/nhịp nhanh**. Mix với ai cũng hợp vì họ là "bộ giảm chấn" của đội hình.

### 2.5 Quy tắc trộn (Mixing > Stacking)
- **Mixing Bonus (đội hình ≥2 nhà khác nhau):** +1 "điểm co-op" cho module (ví dụ: module bập bênh cần mô-men — đội trộn có *cả* nặng *cả* nhẹ → điều khiển góc bập bênh tốt hơn đội đồng nhất).
- **Stacking Penalty (đội 4+ cùng 1 nhà):** không được *vượt ngưỡng* — cùng 1 nhà thì module bục màu của nhà khác vẫn khóa, và 1 counterplay chung (ví dụ team Slytherin toàn bị văng đuôi, team Hufflepuff toàn chậm) tạo "điểm mù" cả đội.
- **Slot không-một-nhà-đủ (per-map):** mỗi map có ≥1 module yêu cầu phối hợp *khác nhà* (bục màu 4 nhà = cần đủ 4 khăn; module "mạnh + kéo" = cần 1 đẩy/1 neo). Không có map yêu cầu đúng nhà → **bất kỳ cấu hình 4 nhà nào cũng pass mọi map**; chỉ *cách phối hợp* thay đổi.

> **Kiểm chứng cân bằng (bot):** chạy 4 đội hình: (i) 4 nhà trộn, (ii) 4 Gryffindor, (iii) 4 Slytherin, (iv) 4 Hufflepuff trên cùng 1 map. (i) phải **pass với ít ngã hơn** (ii)–(iv), và (ii)–(iv) mỗi cái phải **fail đúng 1 module đặc thù** (chứng minh counterplay thật) nhưng *không* kẹt vĩnh viễn (vẫn có đường thay thế). Đây là test tự động thêm vào `tests/`.

### 2.6 Ma trận tương thích House × Module (tham chiếu nhanh)

Dấu ● = mạnh / ○ = trung tính / ✗ = yếu (bị counterplay). Module "slot không-một-nhà-đủ" chọn 1 dòng có ≥2 ô ● khác nhà:

| Module / cơ chế | Gryffindor | Slytherin | Ravenclaw | Hufflepuff | Ghi chú |
|:---|:--:|:--:|:--:|:--:|:---|
| Vực ném (tossGap) | ● | ○ | ○ | ○ | Chỉ GF boost tầm ném; cần 1 GF để "ném + kéo" |
| Bập bênh / weight | ✗ (mô-men ×0.85) | ○ | ✗ (mô-men ×0.85) | ● (nặng + giữ) | Cần ≥1 nhà "nặng" (HU/SL) |
| Giữ nhịp trống (rhythm) | ○ | ✗ (dash phá nhịp) | ● (radar đọc nhịp) | ● (timer chậm) | Module "slot" nếu team toàn SL |
| Đứng bục màu (4 nhà) | ● (màu mình) | ● (màu mình) | ● (màu mình) | ● (màu mình) | Cần đủ 4 khăn → slot trộn nhà tự nhiên |
| Kéo vực (hauling) | ✗ (không boost) | ✗ | ✗ | ● | Module vực sâu "slot" 1 HU |
| Tầm xa / mở đường (lantern, refraction) | ✗ (cách sàn) | ○ | ● | ✗ (chậm) | Cần 1 RC |
| Sàn trượt / băng | ○ | ● | ○ | ✗ (chậm, trượt) | Cần 1 SL |

→ Kết quả thiết kế: **mỗi module "slot" yêu cầu 1–2 vai trò**, và vai trò *luôn* có ≥2 nhà có thể đảm nhận (không khóa nhà cụ thể) → bất kỳ cấu hình 4 nhà nào cũng pass, nhưng đội trộn khai thác tốt hơn (mixing bonus).

### 2.7 Bảng số nhà Hogwarts (cho engineer — giá trị khởi điểm)

Mọi perk/counterplay là **nhân (multiplier) hoặc offset** áp lên primitive §2.8, *không phải* system riêng (đảm bảo 1 engine, map vẫn fair mọi nhà).

| Nhà | Perk (mạnh) | Giá trị khởi điểm | Counterplay (yếu) | Giá trị khởi điểm | Asymmetric ability |
|:---|:---|:---|:---|:---|:---|
| 🦁 Gryffindor | Tầm ném +18% | `tossHoriz 8.4 → 9.9` | Gió ngược giảm vận tốc; bệ rung tầng ≥3 | `windDrag ×1.15`; bệ rung `+2px jitter` ở tầng 3 | **Charge Toss**: đỉnh tháp bay +~30px |
| 🐍 Slytherin | Dash cd ÷2 | `dashCooldown 46 → 23` | Dash phá nhịp đồng bộ (dễ lệch đội hình) | sync-đóng-gạch: SL dash khi cả hội chờ nhịp → văng ra | **Slip Slide**: giữ đà trên ice/conveyor |
| 🦅 Ravenclaw | Tia xa/nhanh + radar | `spellRange 48 → 66 tick`, radar 300px | Mô-men bập bênh ×0.85 (nặng kém) | đóng góp τ −15% | **Lighthouse**: đánh dấu đường an toàn |
| 🦡 Hufflepuff | Neo/kéo siêu chắc | `friction ×7`, `haulBoost 6.2`, standing-death ×0.6 | Chạy chậm nhất | `MOVE_ACCEL ×0.9`, `MAX_VX ×0.92` | **Lifeline**: kéo nhiều người cùng lúc |

**Mixing bonus (đội ≥2 nhà):** +1 "điểm co-op" (ví dụ: τ điều khiển góc tốt hơn) — *không* là +damage. **Stacking penalty (4+ cùng nhà):** module bục màu nhà khác vẫn khóa + 1 "điểm mù" chung (bảng §2.6).

### 2.8 Unified Engine — Danh mục primitive (catalog cho nhóm engineering)

Một engine duy nhất phải có đủ *primitive* sau để sinh được **mọi** map của 3 engine cũ + 12 mechanic mới. Nhóm engine chỉ cần viết *một lần* mỗi primitive; map JSON chỉ là cách ghép chúng.

| Nhóm | Primitive (tên kỹ thuật đề xuất) | Nguồn (engine hiện tại) | Ghi chú |
|:---|:---|:---|:---|
| **Sàn/bệ** | `plat` (stone/wood/carpet/ice) | cả 3 | ice dùng `frictionIce 0.955` (remake) |
| | `crumble_plat` (ticking → sập) | classic `maxPlatformTime 75` / hardcore `68` | timer reset khi revive (đúng README) |
| | `conveyor` (vx/vy, `brake` hook) | remake `kind:'conveyor'` + mechanic mới #7 | brake = nút giữ (§9.2) |
| | `elevator` (giới hạn tải, cân mô-men) | pico `weight_lift` + mechanic mới #8 | 2 chế độ: over-load / moment-balance |
| | `house_plat` (chỉ nhà nào đứng được) | remake `house` plat + V2 "bục màu" | gắn `distinctHouses` requirement |
| | `gravity_tile` (lật trọng lực, solo/team) | mechanic mới #6 | team-flip dùng `SYNC_JUMP_WINDOW`-style |
| **Tương tác vật** | `block[N]` (đẩy theo số người tì vai) | pico `push_block` | N co giãn theo sĩ số |
| | `seesaw` (mô-men `τ = Σ r×F`) | pico + V2 "bập bênh máy bắn" | thêm chế độ "máy bắn" (`launchVy -17`) |
| | `button` (hold/latch, mở bridge/gate) | pico `switch_relay` | latch = 1 người giữ, bridge giữ 120 tick |
| | `bridge` (động, gate-controlled) | pico + V2 | trạng thái: mở/đóng/hẹn giờ (1.8–2.5s) |
| | `drum_row` (phiến nhịp + cổng) | V2 `drum` + pico `jump_rope` | chung một primitive, 2 flavor (nhịp BPM / quét kim) |
| | `orb` (tâng bóng pha lê) | pico `crystal_volley` | đầu/tròn, `orb.vy -= GRAV*0.42` |
| **Ánh sáng/tia** | `mirror` (gương xoay, khúc xạ theo màu nhà) | pico `laser_mirror` + mechanic mới #2 | tia màu ↔ bục màu: 1 primitive, 2 tầng độ khó |
| | `lantern` (đèn cứng hóa bậc tàng hình, chuyền `E`) | pico `lantern` | phiên bản "bóng" (mechanic mới #10) dùng cùng primitive shadow-caster |
| **Dây/cứu** | `tether` (dây đàn hồi chung, hauling) | pico `tether` + classic rope + remake haul | *phải* giữ adaptive ledge slack (fix gần nhất trong git) |
| | `anchor` (neo giữ, hauling) | cả 3 (phím S/↓) | Hufflepuff boost đọc từ `house` của player |
| | `rope_fray` (dây sờn, 150 tick) | V2 | gắn vào `tether` như state flag |
| **Bùa/đội hình** | `giant_small` (thu nhỏ/thương lớn, 2 người) | mechanic mới #3 | 2 thể: thể to (2×, không chui khe) / thể nhỏ (chui khe, không đẩy) |
| | `mirror_team` (input phản chiếu) | mechanic mới #9 | bản sao dùng *cùng* key state, offset theo trục gương |
| | `horde` (bầy, shared-alertness) | mechanic mới #12 | 1 state cảnh giác, không phải N AI độc lập |
| | `collapse_field` (loang sập bán kính) | mechanic mới #5 (standing death 2.0) | bán kính +4px/tick sau chạm, trần 4s |
| **Môi trường** | `fan` (gió bật/tắt, knockback) | V2 + classic `rotorKnockback -11.5` | gió = force liên tục, rotor = impulse khi chạm cánh |
| | `fog` (sương đuổi, tốc độ theo sĩ số) | V2 `fogSpeed 1.6/1.9/2.2` | chạm sương = cả hội lùi checkpoint (không chết) |
| | `chasm` (vực, wiping cả đội khi *cả* rơi) | cả 3, `550–650px` | noDanglingJump = flag difficulty tier |
| **Boss** | `boss` (phases, khiên, shockwave) | remake 8 boss | state: `idle/phase1..n/ward/defeated`; khiên cần Patronus surge |
| | `mirror_boss` (boss giải song song) | mechanic mới #4 | reuse `boss` + offset lead-ticks (§9.3) |
| | `snitch` (vớ bay, cần chộp) | V2 + classic | thể hiện là `orb` + `flying` flag, catch = chồng tháp + toss |

**State schema chuẩn (mọi engine cũ phải map được về đây):**
`room = { ticks, players[{x,y,z,vx,vy,vz,onGround,dangling,anchor,hauling,house,build,socks}], platforms[], blocks[], buttons[], bridges[], drums[], orbs[], mirrors[], lanterns[], tether, boss?, horde?, collapseField?, events[] }`
— events là queue append-only (kế thừa `room.events` của remake) để renderer/âm thanh/ghost replay đọc không cần snapshot trung gian.

**Nguyên tắc deterministic:** mọi thứ tính bằng `ticks` (60Hz), không dùng `Date.now()`; RNG (horde, daily seed) = `mulberry32(seed + tick)`; vật lý dùng *sequential impulse* như pico-engine. Online: host (Supabase/LAN) chạy engine, client gửi input, snapshot 10Hz — đúng kiến trúc hiện tại của `server.cjs`/README.

---
## 3. The Customization Forge (Xưởng Tùy Biến Gia Tinh)

Gia tinh là **avatar** (Dobby, Winky, Kreacher, Hokey + Pitts, Pokey, Mimsy, Pip). Forge cho phép cá nhân hóa *không phá* cân bằng.

### 3.1 Phân loại: COSMETIC vs MECHANICAL

Nguyên tắc cốt: **90% Forge là cosmetic (thư giãn, không grind), 10% là "tinh chỉnh gameplay nhẹ" có chủ đích** và *bắt buộc có trade-off* (không có option "mạnh hơn tất cả").

**Vòng cosmetic (thay đổi NHƯNG không thay đổi hitbox/số):**
- **Mũ (Hats):** Nón Phù Thủy, Mũ Len Ấm Trà, Vương Miện Snitch, Mũ Bếp Trưởng, Mũ Thần Sáng, Tai Dài (kế thừa `HATS`).
- **Khăn choàng (Scarves):** Khăn nhà 4 màu + 8 hoa văn (chỉ đổi màu phát sáng + hiệu ứng hạt).
- **Áo choàng (Cloaks/Capes):** Sao Đêm, Đai Đựng Vớ, Áo Mộc (kế thừa `CAPES`) — đổi hình vạt bay + trail.
- **Màu vớ (Sock Colors):** bộ màu vớ riêng (đặc sản của Sockbound!) — đổi màu vớ khi bay/đặt.

**Vòng mechanical-NẸ (mỗi item có trade-off, giới hạn chọn 1 trong 3 "Build"):**
| Build | Mạnh | Đổi giá (trade-off) |
|:---|:---|:---|
| **Feather** (Nhẹ) | Nhảy cao hơn 8% (`JUMP_VY +8%`) | Mô-men bập bênh giảm 10% (đóng góp nặng kém hơn) |
| **Anvil** (Nặng) | Mô-men bập bênh/đẩy +12%, làm bệ chắc | Tầm ném giảm 8%, dash chậm hơn |
| **Gale** (Đa dụng) | Tầm ném +10%, không đổi nhảy | Điểm "đồng bộ" (sync bonus) −5% (dễ lệch nhịp hơn) |

→ Không Build nào thắng tuyệt đối; người chơi *chọn vai trò* (đẩy/nhẹ/đồng đều) chứ không "up gear".

### 3.2 Tiền & mở khóa (Progression Currency)
- **Tiền chính: "Sock Points" (vớ)** — thu được theo điểm hoàn thành map (kế thừa `+100/vớ, +300 đủ bộ, +500 vớ đích, +1000 về đích`). Không drop ngẫu nhiên, không pay-to-win, không loot-box.
- **Mở khóa:** Cosmetic đầu (khăn, màu vớ) **mở ngay từ act 1** (không gate sau); các build mechanical mở theo *thành tựu kỹ năng* (đánh dấu "đã nhảy đồng bộ 50 lần"), không theo số tiền → tránh grind.
- **Giới hạn chống bloat:** mỗi người chơi tối đa **1 Hat + 1 Scarf + 1 Cloak + 1 SockColor + 1 Build** (không stack item). Forge có *giới hạn trang bị hữu hình* để giữ đọc được (Pillar 2: không ai nhìn bạn mà không biết bạn "vai trò gì").

### 3.3 Giữ "charming, không grind"
- Không daily-grind để mở khóa cốt lõi; daily (§7) thưởng *màu/hoa văn phụ* (cosmetic sâu) không thưởng *build mạnh hơn*.
- Mọi item cốt lõi đạt được trong **1 campaign playthrough** (giới hạn số item mở bằng số màn, không phải "1000 giờ").

---
### 3.4 Ví dụ trang bị hoàn chỉnh (để artist/UX hình dung)

**"Dobby bản Anvil — Vệ sĩ Nhà Bếp"**
- Hat: *Mũ Bếp Trưởng* (cosmetic). Scarf: *Khăn Hufflepuff hoa văn mật ong* (cosmetic). Cloak: *Đai Đựng Vớ* (cosmetic + slot vớ nhìn rõ hơn trên HUD). SockColor: *Vàng mật* (cosmetic, trail màu khi bay).
- Build: **Anvil** → mô-men bập bênh +12% (đóng vai "trọng lượng" của đội), đổi giá: tầm ném −8%, dash chậm.
- Kết quả đọc được: đồng đội nhìn thấy *nón bếp + đai vớ* → "để Dobby làm bệ/bập bênh, đừng nhờ nó ném xa". (Tie trực tiếp vào Pillar 2 — trang bị là *giao tiếp vai trò*, không chỉ là vẻ đẹp.)

---
## 4. 10–12 cơ chế MỚI đáng xây (beyond 12 pico + 16 classic)

Mỗi mechanic: tên, fantasy 1 dòng, cách hoạt động (2 câu), vì sao cần co-op, và màn ra mắt. Số liệu tuning nằm ở §9 (cho 3 mechanic đầu).

1. **🎼 Rhythm Gauntlet ("Trống Đồng Nhà")**
   - Fantasy: cả hội hóa thành dàn nhạc, nhịp = sinh tồn.
   - Cách hoạt động: chuỗi bục phát sáng theo *nhịp* (BPM cố định); mỗi bục chỉ "cứng" trong 1 ô nhịp, đứng sai nhịp là trượt. BPM tăng dần theo module.
   - Co-op: mọi người **bắt buộc cùng 1 nhịp** (1 người sai = cả hàng trượt). Số bục co giãn theo sĩ số (kế thừa `clamp(người,2,4)`).
   - Ra mắt: *Màn 04 · Nhà kính Thảo dược* (gió làm "trống tự nhiên").

2. **🌈 Light-Refraction Split ("Kính Khúc Xạ Tách Đội")**
   - Fantasy: tách 1 tia sáng thành nhiều tia cho mỗi nhà.
   - Cách hoạt động: 1 lăng kính chiếu tia; mỗi tia màu **chỉ mở bục màu nhà tương ứng** (mở rộng cơ chế "bục màu" hiện có thành *vật lý tia* cần căn góc gương).
   - Co-op: mỗi người giữ 1 gương → mỗi gương phải ở góc đúng *đồng thời* để đủ 4 tia cùng bật; thiếu 1 người = thiếu 1 tia = kẹt.
   - Ra mắt: *Màn 03 · Lớp học Bùa chú* (thư viện, ánh sáng).

3. **🐘🐜 Asymmetric Giant/Small ("Bùa Thu Nhỏ")**
   - Fantasy: một bạn to, một bạn nhỏ — khác nhau thật sự.
   - Cách hoạt động: 1 "Bùa Thu Nhỏ" biến 1 gia tinh thành *bản to (2× kích thước, nhảy thấp hơn nhưng đẩy được)* và 1 thành *bản nhỏ (nhỏ, lọt khe, nhưng không đẩy được vật nặng)*.
   - Co-op: chỉ to mới đẩy được khối [4], chỉ nhỏ mới chui được lỗ; cần *cả hai trạng thái cùng lúc* → 2 người, mỗi người 1 vai trò.
   - Ra mắt: *Màn 05 · Cầu thang Hogwarts* (không gian hẹp + khối nặng).

4. **🪞 Mirror-Boss ("Boss Giải Cùng Bạn")**
   - Fantasy: boss chơi *cùng một game puzzle* với bạn, và **giải nhanh hơn**.
   - Cách hoạt động: boss (ví dụ Nồi Độc Dược) chạy song song trong *bản mirror* của cùng module; boss có "trợ giúp" (bot mạnh) nên đến trước và *khóa lối* khi bạn trễ. Bạn phải giải *nhanh* hơn bản mirror.
   - Co-op: cả đội giải cùng lúc; nếu 1 người kẹt, boss mirror tiến và chặn toàn bộ → *áp lực đồng bộ*.
   - Ra mắt: *Màn 06 · Nhà bếp gia tinh* (Boss: Nồi Độc Dược Tự Hành).

5. **🌪️ Spreading Ground-Collapse ("Đất Lũi Loang" — Standing Death 2.0)**
   - Fantasy: nền *loang* sập từ một điểm, như mực thấm giấy.
   - Cách hoạt động: khi 1 người chạm "điểm yếu", vùng sàn bắt đầu *xói loang* theo bán kính tăng dần (không phải sập tức thì như `maxPlatformTime 75`). Toàn bộ vùng trong bán kính sẽ sập sau ~4s.
   - Co-op: phải *dọn khu vực* cùng lúc — 1 người đi tắt, người khác *nhảy trước* để kéo theo (kế thừa hauling). Không ai đứng yên chờ ( Standing Death vẫn áp dụng).
   - Ra mắt: *Màn 07 · Phòng Chứa Bí mật* (cống ngầm).

6. **🧲 Gravity-Flip Tiles ("Gạch Đảo Trọng")**
   - Fantasy: lật hướng trọng lực để "trần thành sàn".
   - Cách hoạt động: đứng lên tile + giữ hướng thì *trọng lực của cả đội* (hoặc chỉ người đó, tùy phiên bản) đảo lên; "trần" phía trên thành đường đi. Có 2 phiên bản: **solo-flip** (1 người) và **team-flip** (cả đội cùng rơi lên).
   - Co-op: team-flip yêu cầu **cùng đứng trên tile flip đúng tick** (sync, như `sync_jump`), không đồng bộ = người này lên người kia xuống.
   - Ra mắt: *Màn 08 · Sân lâu đài* (không gian mở, có trần).

7. **⚙️ Conveyor & Brake ("Băng Chuyền Phanh Nút")**
   - Fantasy: băng chuyền đẩy bạn về phía chết; cần ai đó "phanh".
   - Cách hoạt động: băng chuyền di động (kế thừa `kind: 'conveyor'`) đẩy toàn đội về phía vực; các "phanh" là nút mà **giữ liên tục để dừng băng chuyền 1 đoạn**.
   - Co-op: mỗi phanh cần 1 người giữ; có 3 phanh + 1 người phải *đi tắt để bấm chốt* → phân vai rõ ràng, không ai ngồi yên (thỏa Standing Death).
   - Ra mắt: *Màn 02 · Đại Sảnh Đường* (sàn băng chuyền tiệc).

8. **⚖️ Weight-Distribution Elevator ("Thang Máy Phân Phối")**
   - Fantasy: thang chỉ chạy khi **cân bằng theo nhiều vị trí**, không chỉ tổng.
   - Cách hoạt động: mở rộng `weight_lift` (hiện chỉ "quá tải thì sụt") thành *thang cân bằng mô-men theo trục*: đứng lệch 1 bên quá → thang nghiêng kẹt, phải phân bố đều 4 góc để lên.
   - Co-op: cần ≥4 người chia đúng góc, và *giữ nguyên vị trí* khi thang chạy (1 người đổi chỗ = kẹt).
   - Ra mắt: *Màn 07 · Phòng Chứa Bí mật* (cổng nặng).

9. **👯 Mirror-Team Input ("Bản Gương Đội")**
   - Fantasy: đội *bản sao* của bạn phản chiếu input và đi trước.
   - Cách hoạt động: một nửa module là "bản gương" — input của bạn *đồng thời điều khiển 1 gia tinh mirror* ở bản sao; bạn phải tự *khớp* mình với bản mirror (không lệch đường).
   - Co-op: 2 người *chia input* — 1 điều khiển "thật", 1 điều khiển "gương" ở nửa khác; nếu lệch pha = cả hai cùng kẹt.
   - Ra mắt: *Màn 05 · Cầu thang Hogwarts* (cầu thang chuyển dịch đối xứng).

10. **🌗 Shadow-Play ("Vui Bóng & Ánh")**
    - Fantasy: cái *bóng* của bạn trên tường mới là người chơi.
    - Cách hoạt động: có những "khe" chỉ bóng (chiếu thẳng) mới mở được; bạn phải đứng đúng vị trí để *bóng* chạm nút, không phải người bạn.
    - Co-op: bóng của người *nằm dưới* thì chạm được khe *cao* (bóng kéo dài khi nắng thấp); cao/thấp phối hợp → 1 cao + 1 thấp cùng tạo đủ bóng.
    - Ra mắt: *Màn 04 · Nhà kính Thảo dược* (ánh sáng qua kính).

11. **🧲🧦 Magnetic Socks ("Vớ Nam Châm")**
    - Fantasy: vớ hút nhau như nam châm — cả đội bị "ghé" vào vớ.
    - Cách hoạt động: 1 "vớ nam châm" đặt giữa vực *hút* toàn bộ gia tinh trong bán kính về phía nó (như boss vortex hiện có). Hút có *gia tốc tăng dần*, nên đứng xa = an, đứng gần = bị kéo.
    - Co-op: phải *đồng loạt tránh* hoặc *đồng loạt dùng làm cầu* (ghé vào vớ để được "câu" qua vực như `tether`). Một người bị hút → kéo cả dây theo.
    - Ra mắt: *Màn 08 · Sân lâu đài* (vớ Snitch bay).

12. **🐝 Shared-Horde ("Đám Mây Chong Chóng")**
    - Fantasy: 1 bầy chong chóng ma thuật truy đuổi — cả đội né cùng 1 bầy.
    - Cách hoạt động: bầy (N bẫy nhỏ) di chuyển theo pattern (sin, đuổi, vòng tròn); **tất cả bẫy chia sẻ 1 "trạng thái cảnh giác"** — né được 1 thì bầy *tập trung hơn vào người còn lại*.
    - Co-op: không thể chia đều "mỗi người né của mình" — bầy *chọn mục tiêu*, nên phải *gọi nhau* (emote §7) để né cùng nhịp. Đứng yên = bị tập trung (Standing Death).
    - Ra mắt: *Màn 06 · Nhà bếp gia tinh* (trước boss nồi).

> **Thứ tự ưu tiên xây (engineering):** 1 (Rhythm) → 4 (Mirror-Boss) → 7 (Conveyor-Brake) → 5 (Ground-Collapse) → 8 (Weight Elevator) → còn lại. Lý do: 1 & 7 tái dụng `drum`/`conveyor` hiện có (ít rủi ro nhất), 4 & 5 là "điểm bán" co-op mạnh nhất, 8 mở rộng `weight_lift` tự nhiên.

---
## 4.1 Quy trình làm 1 mechanic mới (pipeline cho designer + engineer)

1. **Giấy (1 ngày):** 1 trang A4 — fantasy, cách hoạt động, vì sao cần co-op, *vì sao không phải 1 người* (luật "1-người-fail"). Viết sẵn điều kiện khóa màn: "solo bot phải fail, combo N người phải pass".
2. **Primitive (2–5 ngày):** engineer viết 1 primitive trong engine (mục §2.8) + 1 module test riêng. *Không viết map thật ở bước này.*
3. **Map prototype (1–2 ngày):** ghép primitive vào 1 map thật (màn ra mắt ở §4), chạy bot solvability 2 chiều (Pillar 1 + rubric #1).
4. **Tuning (1 ngày):** điền bảng số như §9 cho mechanic đó; chạy `tests/` toàn bộ (regression — *không được* cắt cơ chế cũ để pass, AGENTS.md).
5. **Playable test với người thật (30 phút):** 1 cặp 2 người *không biết mechanic* → đo thời gian tới lần pass đầu tiên. Mục tiêu: **pass đầu ≤ 60s** cho module đơn, **≤ 90s** cho module tổ hợp (Pillar 2 — "đọc ra được trong 3 giây").
6. **Khóa:** chỉ khi cả 5 bước pass. Map vào campaign ở act đã xếp (§5).

---
## 5. Cấu trúc Campaign (36 màn có + màn mới)

### 5.1 Sắp xếp 36 màn hiện có + ~8 màn mới = 4 Act (≈ 44 màn)

| Act | Tên | Màn (có → mới) | Cơ chế ra mắt trong act | Boss kết act |
|:---|:---|:---|:---|:---|
| **Act I — "Tiếp Sức"** | Học cơ chế co-op căn bản | 4 pico (stack, push_block, switch_relay, seesaw) + 2 classic (01, 02) + **Conveyor-Brake (7)** + **Rhythm Gauntlet (1)** | conveyor-brake, rhythm, (review: stack/seesaw) | **Boss giải-cùng: Trống Trần Nhà** (mirror-boss nhẹ) |
| **Act II — "Ánh Sáng"** | Ánh sáng, trọng lực, bùa | 4 pico (crystal_volley, laser_mirror, lantern, jump_rope) + 2 classic (03, 04) + **Light-Refraction (2)** + **Shadow-Play (10)** | refraction, shadow, (review: laser/lantern) | **Boss: Nồi Độc Dược (Mirror-Boss)** |
| **Act III — "Sâu & Nặng"** | Vực, trọng lượng, sụp | 4 pico (tether, weight_lift, sync_jump, finale) + 2 classic (07, 08) + **Ground-Collapse (5)** + **Weight-Elevator (8)** + **Giant/Small (3)** | collapse, elevator, giant/small, (review: tether/sync) | **Boss: Xà Vương + Hàm Tử Xà** (vực + hauling) |
| **Act IV — "Đại Chiến"** | Kết hợp, đảo chiều, horde | 2 classic (15, 16 tổng hợp) + 2 remake boss stages (arch_wraith, cauldron) + **Gravity-Flip (6)** + **Magnetic Socks (11)** + **Shared-Horde (12)** + **Mirror-Team (9)** | gravity-flip, magnetic, horde, mirror-team | **FINAL: Giám Ngục Tối Cao + Vớ Snitch** (3 phase, kế thừa `arch_wraith`) |

> Các mechanic pico còn lại chưa lên bảng (`sync_jump` review ở Act III, `finale` review) và các classic 05,06,09,10,11,12,13,14 được chèn làm "relax/review" giữa act (mỗi act có 1 màn relax). Tổng ≈ 44 màn.

### 5.2 Chi tiết từng Act (module bằng tên, để level designer lập kế hoạch ngay)

**Act I — "Tiếp Sức" (dễ, học co-op căn bản):**
1. *Tháp Chồng Nhập Môn* (stack review, pico 01) — 1 ý tưởng: đứng lên vai.
2. *Tì Vai Khối Đá* (push_block review, pico 02) — học "đủ N người".
3. *Băng Tràn Nhà Bếp* (conveyor-brake #7) — học "phân vai giữ".
4. *Nhịp Đồng Hồ Nhập Môn* (rhythm #1, BPM 90, 2 phiến) — học "cùng nhịp".
5. *Trạm Công Tắc* (switch_relay review, pico 03) — học "giữ nút cho bạn".
6. **BOSS ACT I: Trống Trần Nhà** (mirror-boss nhẹ, `mirror.leadTicks` lớn = deadline lỏng) — tổ hợp: conveyor + rhythm trước khi boss.
- *Màn relax đầu act:* pico 04 seesaw (dễ, "giải trí") đặt trước màn 1 để người chơi mới *thấy* co-op vui trước khi bị yêu cầu.

**Act II — "Ánh Sáng" (trung, ánh sáng & góc):**
1. *Tâng Pha Lê* (crystal_volley review, pico 05).
2. *Lăng Kính 4 Nhà* (refraction #2 — mở rộng "bục màu" V2 thành tia; cần 4 gương đồng thời).
3. *Kính Gương Tia Nắng* (laser_mirror review, pico 08).
4. *Bóng Rối Nhà Kính* (shadow-play #10 — đứng để *bóng* chạm nút).
5. *Đom Đóm Soi Đường* (lantern review, pico 09) — relax-ish (1 ý tưởng: chuyền đèn).
6. **BOSS ACT II: Nồi Độc Dược (Mirror-Boss đầy đủ, 3 phase)** — tổ hợp refraction + shadow + volley.
- Relax giữa act: classic 03 (Lớp học Bùa chú, review quạt/cầu).

**Act III — "Sâu & Nặng" (khó, vực & trọng lượng):**
1. *Dây Vỏ Gối Chung* (tether review, pico 06) — học hauling + noDanglingJump (hardcore flag).
2. *Đất Lũi Loang* (ground-collapse #5) — học "dọn khu vực cùng lúc".
3. *Thang Máy 4 Góc* (weight-elevator #8) — học "cân mô-men theo trục".
4. *Bùa Thu Nhỏ* (giant/small #3) — học "vai trò khác nhau cùng lúc".
5. *Nhảy Đồng Thanh Đảo Gạch* (sync_jump review, pico 11) — relax nhịp (cơ chế đã quen).
6. **BOSS ACT III: Hàm Tử Xà + Vực 550–650px** — tổ hợp collapse + elevator + hauling (thể hiện AGENTS.md massif abyss).

**Act IV — "Đại Chiến" (khó + kết hợp, đảo chiều):**
1. *Gạch Đảo Trọng* (gravity-flip #6, team-flip).
2. *Vớ Nam Châm* (magnetic-socks #11 — né hoặc dùng làm cầu).
3. *Đội Bản Gương* (mirror-team #9 — chia input thật/gương).
4. *Mây Chong Chóng* (shared-horde #12 — bầy chia sẻ cảnh giác, dùng emote 🥁/📣).
5. *Cổ Điển Tổng Hợp 15* (relax-nguy hiểm: bão tuyết + bơ + quạt + lò xo — review).
6. **FINAL BOSS: Ảo Ảnh Giám Ngục + Vớ Snitch (3 phase, kế thừa `arch_wraith`)** — phase 1: horde + vớ nam châm; phase 2: khiên Patronus surge (2 người đồng pha, `castSyncWindow 30`); phase 3: gravity-flip đảo ngược sân + chộp Snitch bằng tower-toss.

**Nhịp par theo act (để bảng thưởng tốc độ có gốc):** Act I par 180–240s/màn, Act II 240–300s, Act III 300–360s, Act IV 300–420s (boss +60s). Kế thừa công thức thưởng hiện có: `max(0, 1000 - max(0, giây - par) * 3)`.

### 5.3 Độ khó & boss
- **Đường cong:** Act I (dễ, học) → Act II (trung, ghép) → Act III (khó, áp lực vực/trọng lượng) → Act IV (khó + kết hợp). Mỗi act có 1 màn relax đặt *sau* màn khó nhất (đỉnh → thung lũng → lên) để reset fatigue (Pillar 3).
- **Boss luôn nằm cuối act** và *chỉ* dùng mechanic act đó (không có "giới thiệu mechanic mới ở boss"). Boss Act IV mới là bản tổng hợp.
- **Vị trí hardcore (AGENTS.md):** không đặt làm *gate* giữa act; là **bản song song opt-in** của từng act (§8) — "Hội Phượng Hoàng" (chuẩn) luôn mở, "Ác Mộng Azkaban" (hardcore) mở khi muốn.

### 5.4 Data-driven map format (một engine)
Mỗi màn = 1 file JSON: `{ id, act, mechanicTags[], modules[{type, params}], boss?, houseMixRequirement, soloMinPlayers, par, checkpointCount }`. Renderer 3D đọc `modules[]` và spawn `makePlat()/button/block` tương ứng — không code thủ công từng map (kế thừa `makePlat` của remake-engine, chuẩn hóa thành schema).

### 5.5 Ví dụ schema map (1 module, đủ để engineer viết validator)

```json
{
  "id": "act1-03",
  "act": 1,
  "name": "Băng Tràn Nhà Bếp",
  "mechanicTags": ["conveyor_brake", "rhythm"],
  "modules": [
    {
      "type": "conveyor_brake",
      "params": { "length": 600, "speed": 1.4, "brakes": 3, "brakeSpan": 150 },
      "tuningRef": "§9.2"
    },
    {
      "type": "rhythm_gauntlet",
      "params": { "plates": 4, "bpm": 104, "beatWindow": 4, "plateGap": 90 },
      "tuningRef": "§9.1"
    }
  ],
  "houseMixRequirement": "distinctHouses >= 2",
  "slotRule": "needs 1 hauler + 1 tempo-keeper",
  "soloMinPlayers": 4,
  "par": 210,
  "checkpointCount": 3
}
```

Quy tắc: mọi `params` *phải* tham chiếu `tuningRef` (bảng §9 hoặc bảng chung) — không có con số "cô lập" trong file map. Validator CI (kế thừa `tests/` hiện có) từ chối map thiếu tuning ref, thiếu `houseMixRequirement`, hoặc bot solo *pass* được (vi phạm Pillar 1).

### 5.6 Nguyên tắc "relax" giữa các act

Mỗi act có đúng 1 màn relax: chỉ dùng mechanic *đã ra mắt trước đó*, khó độ giảm 1 bậc, par ngắn hơn 20%. Tác dụng: (1) reset fatigue (Pillar 3), (2) cho người chơi *khóa phản xạ* của act trước khi act mới, (3) là màn "đăng ký bot" — bot solo ở đây chạy chế độ `follow` hoàn toàn tự động để solo-learner *nhìn* co-op hoạt động trước khi tự chơi.

---
## 6. Solo (1 người) vs Co-op

### 6.1 Trải nghiệm solo: 1 người chơi thật + 3 bot AI
Kế thừa "Smart Squad AI" của pico-engine (`updateSquadBots`) nhưng nâng từ "chạy theo leader" lên **hỗ trợ có chủ đích theo mechanic**. Bot KHÔNG thay bạn thắng; nó làm *bệ/neo/giữ nhịp* để bạn là "chốt" (kế thừa còi chỉ huy `Q` = `assist/follow/hold`).

- **Chế độ "Hold" (bot neo giữ):** 1 bot giữ nút/bệ cố định, 2 bot khác "đứng chờ" → bạn giải *phần di chuyển* (dùng khi module switch_relay/weight).
- **Chế độ "Assist" (bot phối hợp):** bot tự xếp tháp, giữ nút mở cầu, cùng đẩy khối [N], tâng bóng (đúng như pico hiện làm cho 12 mechanic).
- **Chế độ "Follow" (bot đuôi theo):** 3 bot bám bạn thành hàng, tự đồng bộ nhảy theo tick bạn nhảy (kế thừa `sync_jump` bot: "jump đúng tick leader").

### 6.2 Danh sách năng lực Behavior Tree (bot PHẢI làm được)
Đây là checklist để *mọi* bot solo mới được test:

1. **Bám theo có khoảng cách an toàn** (không xếp đè, giữ offset 34px×index như pico).
2. **Tự xếp tháp (stacking)**: leo lên bot trước thành bậc (kế thừa `stack` bot: `bIdx*11 tick` stagger jump).
3. **Giữ nút (hold button)**: di chuyển tới nút giữ rồi đứng yên (kế thừa `switch_relay` bot0).
4. **Làm bệ/mỏ neo (anchor)**: giữ phím `S/↓` khi leader cần (kế thừa anchor mechanic).
5. **Cùng đẩy khối [N]**: đứng đúng vị trí push (`blk.x - PW*0.6 - bIdx*PW*0.86`) rồi đẩy (kế thừa `push_block` bot).
6. **Cùng nhảy nhịp (sync)**: nhảy đúng tick leader (kế thừa `sync_jump` bot — *chỉ* nhảy khi leader nhảy).
7. **Haul/kéo người treo vực lên** (kế thừa hauling, đặc biệt Hufflepuff).
8. **Tâng/chuyền bóng pha lê vào vùng** (kế thừa `crystal_volley` bot: đứng zone `(bIdx+1)*195`).
9. **Ném bạn (toss) đúng lúc**: khi leader ra tín hiệu (kế thừa `tossGap` mechanic).
10. **Không gây nhiễu**: bot không "giật" dây (tuân adaptive ledge slack), không xuyên người, tự hồi vị trí khi module reset.
11. **Nhận "còi chỉ huy" (Q)**: chuyển chế độ `assist/follow/hold` theo lệnh.
12. **Sống sót tự động (hardcore)**: khi standing death kích hoạt, bot *tự nhảy đổi hướng* để không chết (kể cả trong hardcore tier).

Quy tắc vàng: **bot phải fail đúng chỗ bạn cũng fail.** Không cho bot "giải hộ" — bot chỉ *giảm tải* (giữ nút, làm bệ) để *bạn* là người giải quyết phần quan trọng. (Test: bot + người "không làm gì" vẫn phải fail.)

---
## 7. Xã hội & Giữ chân (Social & Retention)

### 7.1 Daily Seeded Challenge
- Mỗi ngày 1 map **seeded** (cùng seed cho cả thế giới): sinh ra từ *thư viện module* (không phải map tay vẽ) → vô tận, fair, không phải vẽ hàng ngày.
- Seed hôm nay = map cố định cho mọi người → **bảng xếp hạng ngày** (theo thời gian + số ngã). Reset 00:00 (giờ địa phương người chơi).
- Thưởng: **màu vớ phụ / hoa văn khăn** (cosmetic sâu, §3), *không* thưởng build mạnh (tránh grind).

**Thuật toán sinh seed (concrete, để engineer viết được ngay):**
```
seed = hash("sockbound" + YYYYMMDD)          // cùng ngày, cùng map cho cả thế giới
rng  = mulberry32(seed)
act  = rng() % 4                              // chọn act (chỉ act đã giải khóa cho người chơi — chưa mở → act 1)
modules[4..5] = pickFromLibrary(act, rng, distinctNewMechanic=true)   // 1 mechanic MỚI của act + 3 review
blacklist = [cặp module bị bot chứng minh "dead" (solo pass hoặc combo fail)]
if comboPass(seed) == false: seed += 1        // retry tới khi fair (trần 8 lần, sau đó dùng map "an toàn")
```
Nguyên tắc: sinh ra *từ thu viện module đã qua rubric §1.3*, không vẽ mới → chất lượng ổn định mà vẫn vô tận (4 act × ~10 module × 4–5 slot = hàng trăm tổ hợp).

### 7.2 Ghost Replay
- Ghi lại **input stream** của run hoàn thành (deterministic 60Hz → chỉ lưu input, không lưu state — cực nhỏ, ~vài KB/màn).
- Cho phép "chạy lại cùng bạn": ghost 3 đồng đội hiện như bóng mờ, bạn *chạy song song ghost* để tự so thành tích (speedrun-friendly).
- Top-10 ghost của mỗi map lưu được xem trực tiếp.

### 7.3 Trophies / Achievements
- Nhóm theo *kỹ năng*, không theo *số tiền*: "Nhảy đồng bộ 100 lần", "Không treo dây suốt 1 act", "Giải Act III mà không chết", "Mở khóa đủ 4 build".
- Mỗi trophy = 1 *badge pastel* + 1 *item cosmetic phụ* (không cơ học).

### 7.4 Party Lobby + Emotes
- Lobby chọn nhà/build/forge trước khi vào (kế thừa Supabase room hiện có).
- **Emote co-op** (thao tác không tốn input di chuyển — phím riêng hoặc nút, không chiếm 4 phím cơ bản):
  - 📣 *"Nhảy cùng nhau!"* — gọi đồng bộ; khi cả đội emote này, cộng đồng nhảy cùng tick có `SYNC_JUMP_WINDOW` nới rộng +4 tick (phần thưởng cho "gọi hội").
  - ⚓ *"Tôi neo đây!"* — broadcast anchor state (giúp người khác biết ai đang làm mỏ neo).
  - 🧦 *"Cầm vớ giùm!"* — request: vớ đang carry chuyển giao cho người gần nhất (chống chết mất vớ, kế thừa `socksCarried`).
  - 🥁 *"Coi chừng nhịp!"* — highlight bục trống kế tiếp trên HUD cho cả đội (đỡ đọc nhịp sai).
  - ✨ *"Xinh!"* — thuần xã hội (không mechanic).
  Emote hiện trong HUD (icon) + 3D (đường nói trên đầu). Giới hạn: emote spam không làm mất input (bấm 1 lần = 1 emote, không giữ).
- **Slot "khách xem" (spectate):** người vào phòng khi đang chơi được *đặt làm bot hỗ trợ* (chế độ `hold`) hoặc xem — không phá room (kế thừa "khán giả" trong test hiện có).

### 7.5 Trophies — danh sách khởi điểm (mỗi trophy = 1 badge + 1 item cosmetic phụ)

| Nhóm | Trophý (ví dụ) | Điều kiện |
|:---|:---|:---|
| **Nhịp** | 🥁 *Nhịp Thánh* | 50 module rhythm pass không trượt |
| | *Cùng 1 Beat* | 1 module 8 người đồng bộ hoàn hảo |
| **Vực** | ⚓ *Mỏ Neo Vàng* | Haul 30 đồng đội khỏi vực |
| | *Không Dây Sờn* | Chạy Act III không đứt dây 1 lần |
| **Nặng** | ⚖️ *Thợ Săn Mô-men* | 20 lần cân elevator 4 góc đúng |
| **Ánh sáng** | 🌈 *Kiến Trúc Tia Sáng* | Giải 10 module refraction không tắt tia |
| **Boss** | 🪞 *Ghét Kịp Deadline* | Beat mirror-boss cả 3 phase |
| | *Giám Ngục Rút Lùi* | Beat final boss mà không 1 ai chết |
| **Solo** | 🎓 *Huấn Luyện Viên* | Dạy bot (solo) pass Act IV lần đầu |
| **Forge** | 🧵 *Trang Phục Kỳ Lạ nhất* | Trang bị 4 nhà khác nhau trong 1 đội |

Không có trophy "chạy đủ X giờ" (tránh grind). Trophý = *kỹ năng*, không *thời gian* (đúng §7.3).

### 7.6 Chống Mệt (Anti-Fatigue — những gì KHÔNG thêm)
Rõ ràng từ chối, để game không biến thành mobile-grind:
- ❌ Không **gacha/loot-box**, không **pay-to-win** (tiền chỉ mở cosmetic + build có trade-off).
- ❌ Không **season pass** ép theo thời gian (daily thưởng cosmetic nhẹ, bỏ lỡ = không mất, không "catch-up penalty nặng").
- ❌ Không **energy/stamina** chặn chơi; không **daily login reward** dồn ép.
- ❌ Không **leaderboard toàn thời gian** (chỉ daily + top-ghost mỗi map, tránh "chạy mãi không hết").
- ❌ Không **microtransaction** (game miễn phí, cosmetic tự đạt được).
- ❌ Không **tăng map vô hạn** theo tuần (daily dùng *thu viện module* để sinh; không phải vẽ mới hàng tuần).

---
## 8. Accessibility & Độ Khó (tầng Hardcore opt-in)

### 8.1 Ba tầng (tất cả mở song song, không gate)
| Tầng | Tên | Mô tả (số từ code hiện có) |
|:---|:---|:---|
| **🌱 Dễ** | "Trà Chiều" | standing death tắt, sàn sập chậm (crumble ×2), vực *hẹp hơn 20%*, 8 tim chung, revive nhanh. Cho 2 người mới. |
| **✦ Chuẩn** | "Hội Phượng Hoàng" | crumble 105, 6 tim, `ropeRest 165/ropeMax 245`, không standing death (đúng `standard`). Mặc định. |
| **💀 Hardcore** | "Ác Mộng Azkaban" | Giữ nguyên AGENTS.md: standing death 120 ticks, sàn sập nhanh (crumble 68), `noDanglingJump`, vực 550–650px, 3 tim, thưởng +25% điểm. |

### 8.2 Framing Hardcore = cảm giác, không phải cổng
- Hardcore là **chọn "độ cay" của cùng 1 món ăn**, không phải *cổng* chặn phần sau. Mọi act đều chơi được ở Chuẩn; Hardcore là "chơi lại act đó khó hơn".
- **Mọi cơ chế hardcore đều có "vanilla" tương đương** (không có map *chỉ* tồn tại ở hardcore): đứng yên chết = *áp lực*, không phải *bắt buộc phải di chuyển để sống sót* ở tầng Dễ.
- **Trưởng thưởng (thưởng), không trừng phạt (chặn):** hardcore = +25% điểm + badge "Azkaban" + vớ độc quyền, nhưng *không* khóa nội dung (nội dung khóa theo *thành tựu*, không theo độ khó).

### 8.3 Accessibility (khả năng tiếp cận) ngoài difficulty
- **Điều khiển**: 2–8 người 1 bàn phím (không xung đột, kế thừa bảng phím README), tay cầm (Xbox/PS/Switch), cảm ứng 2 ngón mobile.
- **Nhìn**: "Radar Ravenclaw" (§2.3) = toggle *hiện hitbox/điểm nguy hiểm* cho người khó đọc bẫy; màu không phải *duy nhất* (kèm hình + icon), font lớn được.
- **Động**: *không* có cơ chế *bắt buộc* phản xạ nhanh trong Chuẩn (Chỉ Hardcore mới standing death); có *đồng hồ* (không phải *cài nổ* tức thì) cho mọi bẫy đếm giờ.
- **Nghe**: âm thanh *dự báo* (trống phát "tick" trước nhịp, sương có tiếng "rì") cho người khiếm thị; emote có *hiệu ứng thị giác*, không chỉ tiếng.
- **Solo-bot luôn có sẵn** ở *mọi* tầng (kể cả Hardcore) — chơi 1 người vẫn được trải nghiệm co-op đầy đủ.

---
## 9. Bảng Tuning — 3 cơ chế mới đầu tiên (cho engineer khởi động)

Đơn vị: pixel (px), tick (60 tick = 1s), tick là đơn vị thời gian chuẩn của engine (deterministic 60Hz). Trị số là **khởi điểm**, phải qua bot solvability trước khi khóa.

### 9.1 🎼 Rhythm Gauntlet (Trống Đồng)
| Tham số | Giá trị khởi điểm | Ghi chú |
|:---|:---|:---|
| `gauntlet.bpm` | 90 (module 1) → 120 (module 4) | Tăng dần theo module |
| `gauntlet.beatWindow` | ±4 tick quanh đỉnh nhịp = "cứng" | (0.066s) ngoài cửa sổ → trượt |
| `gauntlet.plateWidth` | 70 px | Khoảng cách giữa 2 phiến = 1 nhịp (90px bước → nhảy đơn qua được) |
| `gauntlet.plateGap` | 90 px (đường tâm) | < `tossGap 112` nên 1 người *vẫn* qua đơn lẻ nếu đúng nhịp — *nhưng* số phiến = `clamp(người,2,4)` nên phải cùng lúc |
| `gauntlet.slipKnock` | văng −6 px/s (không chết) | Trượt = lùi, không wipe (giữ Pillar 3) |
| `gauntlet.slipWipe` | 3 trượt liên tiếp = cả hội lùi 1 module | Áp lực đồng bộ, không tức chết |

### 9.2 ⚙️ Conveyor & Brake
| Tham số | Giá trị khởi điểm | Ghi chú |
|:---|:---|:---|
| `conveyor.speed` | 1.4 px/tick (≈84 px/s) đẩy về phía vực | Nhẹ hơn `MAX_VX 3.85` nên vẫn thắng bằng cách đứng, nhưng *chống* phải có phanh |
| `conveyor.brakeHold` | giữ 45 tick để dừng 1 đoạn | (0.75s) đủ bấm, không spam |
| `conveyor.brakeCount` | 3 phanh / đoạn | Mỗi phanh = 1 người giữ → module 3 người; người thứ 4 đi tắt chốt |
| `conveyor.brakeSpan` | mỗi phanh che 150 px đường chuyền | 3×150=450 px đoạn "an toàn" giữa 2 vực |
| `conveyor.fallGrace` | 20 tick sau khi rời phanh = bắt đầu bị đẩy mạnh | Dư lượng phản hồi |
| `conveyor.standingDeath` | Hardcore: đứng yên trên truyền *không tính* chết (đang "làm việc") | Miễn trừ hauling/holding (đúng README) |

### 9.3 🪞 Mirror-Boss (Boss Giải Cùng Bạn)
| Tham số | Giá trị khởi điểm | Ghi chú |
|:---|:---|:---|
| `mirror.leadTicks` | boss mirror đi trước bạn 180 tick (3s) | Bạn có "deadline" 3s để giữ kịp trước khi boss khóa lối |
| `mirror.lockWindow` | khi boss đến đầu module, "khóa" 120 tick (2s) | Bạn phải xong trong 2s sau đó (không vô hạn) |
| `mirror.speedFactor` | boss mirror = 1.25× nhịp "lý tưởng" của bạn | Không cheat vô đối, chỉ *nhanh hơn bạn* (fair-frustrating) |
| `mirror.retryOnLock` | khóa xong = cả hội lùi 1 module (không chết) | Giữ co-op, không punishing |
| `mirror.phaseCount` | 3 phase (giống boss 3-phase hiện có) | Mỗi phase = 1 module mới boss mirror chạy trước |
| `mirror.assistBot` | bot đồng đội vẫn Assist (§6) nhưng *không* giải hộ mirror | Bạn + bot thật giải, boss mirror là "deadline" |

> Sau khi khóa 3 mechanic này, engine phải **bot solo fail + bot combo pass** từng cái trước khi vào campaign (kế thừa quy trình test hiện có).

---
## 10. Top 10 Rủi ro của bản Remake & Cách Giảm

| # | Rủi ro | Ảnh hưởng | Mitigation |
|:--|:---|:---|:---|
| 1 | **Thua deterministic khi gộp 3 engine** (nét "host-authoritative" của Supabase/LAN) | Online desync, replay gãy | Giữ *một* engine 60Hz (pico là gốc), map=JSON, mọi thứ *thay thế* chứ không *cộng* state; test replay bằng ghost input (§7.2). |
| 2 | **Cơ chế nhà mới phá cân bằng co-op** (1 nhà carry hết) | Người chơi dồn 1 nhà, hệ thống chết | "Mixing > Stacking" (§2.5) + test 4 đội hình (4 trộn vs 4 cùng nhà) bắt buộc; *slot không-một-nhà-đủ* mỗi map. |
| 3 | **Forge biến thành grind** (mất "charming") | Mất giọng pastel, bỏ game | 90% cosmetic, build có trade-off, item cốt lõi đạt 1 playthrough, daily chỉ thưởng phụ (§3, §7.5). |
| 4 | **12 mechanic mới overload** (không ai học nổi) | Màn khó = "nhồi nhét", không fair | Mỗi act ≤2 mechanic *mới* + chỉ "review" mechanic cũ (§5); rubric #3 "1 ý tưởng trung tâm" (mỗi màn 1 mechanic chủ). |
| 5 | **Hardcore thành cổng (gate) thay vì lựa chọn** | Người mới sợ, bỏ game giữa act | Hardcore là *bản song song opt-in*, nội dung khóa theo thành tựu (không theo độ khó), Dễ luôn mở (§8). |
| 6 | **Bot "giải hộ" → co-op giả tạo** (solo = bot làm thay) | Co-op mất ý nghĩa | Bot chỉ *giảm tải* (giữ neo/bệ), *fail đúng chỗ bạn fail*; chế độ còi chỉ huy để bạn quyết (§6.2). |
| 7 | **Renderer 3D nặng, mobile tụt** (3 engine cũ + Three.js) | Tụt FPS, mobile bỏ | Kế thừa tối ưu mobile của README (culling ngoài camera, sprite cache 48 màu, giới hạn hạt, giảm 720px/30FPS khi <42FPS), *một* renderer duy nhất (không 2 song song). |
| 8 | **Map=JSON dễ "vẽ sai" không phát hiện** (bắt buộc 1-người-fail) | Màn không fair / không mandatory-coop | Bot solvability 2 chiều (solo fail + combo pass) *chạy CI* với mọi file JSON map mới (kế thừa `tests/maps_v2.test.cjs`). |
| 9 | **Daily seeded "vô tận" nhưng chất lượng không ổn định** | Map dở → giảm retention | Thu viện module *đã kiểm chứng* (mỗi module qua rubric) + *blacklist* tổ hợp "dead" (bot chứng minh pass/fail khi build seed); seed reject nếu combo không fair. |
| 10 | **Scope creep: gộp 3 engine chưa xong đã build meta** | Chậm, vỡ | **Thứ tự khóa: (1) 1 engine + renderer + map JSON, (2) hệ thống nhà, (3) forge/retention, (4) daily/replay** — không làm meta trước khi engine 1 duy nhất chạy *mọi* màn hiện có. |

---
## 11. Lộ trình (Milestones) — để nhóm không bị "scope creep" (§10.10)

| MS | Nội dung | Điều kiện "xong" (definition of done) | Ước lượng |
|:---|:---|:---|:---|
| **MS0 — Gộp engine** | 1 engine + 1 renderer + schema map JSON (mục §2.7–2.8) | Cả 36 màn cũ (12 pico + 8 V2 + 8 cổ điển + 8 remake) chạy bằng cùng engine từ file JSON; **test regression hiện có (66+ test) pass không cắt cơ chế cũ** (AGENTS.md) | 3–4 tuần |
| **MS1 — Nhà thành hệ thống** | Perk/counterplay/ability của 4 nhà (mục §2) | Test 4 đội hình (4 trộn vs 4 cùng nhà) trên 3 map mẫu: trộn *pass ít ngã hơn*, cùng nhà *fail đúng 1 module* nhưng không kẹt; mọi map vẫn solvable mọi nhà | 2 tuần |
| **MS2 — 3 mechanic mới đầu** | Rhythm, Conveyor-Brake, Mirror-Boss (mục §9) + map prototype (mục §4.1 pipeline) | Bot solo fail + bot combo pass từng mechanic; playable test người thật: pass đầu ≤ 90s | 3 tuần |
| **MS3 — Forge + progression** | Avatar, build có trade-off, Sock Points (mục §3) | Không có option "mạnh hơn tất cả" (test: build Anvil fail module tầm xa mà build Feather pass, ngược lại); mọi item cốt lõi đạt trong 1 campaign | 2 tuần |
| **MS4 — Solo bot nâng cấp** | Behavior tree đầy đủ (mục §6.2, 12 năng lực) | Solo (1+3 bot) pass Act I mà người chơi *không giữ phím* vẫn fail ở ≥1 module (chứng minh bot không giải hộ) | 2–3 tuần |
| **MS5 — Retention** | Daily seed, ghost replay, trophies, lobby+emote (mục §7) | Daily map sinh bằng seed pass bot solvability trước khi publish; ghost replay file ≤ 50KB/màn; 8 trophies khởi động (mục §7.5) | 3 tuần |
| **MS6 — Accessibility + 3 tier** | Easy/Standard/Hardcore (mục §8) | Hardcore chỉ kích hoạt khi người chơi *chọn chủ động*; tier Dễ pass được bởi 2 người mới chưa biết cơ chế | 1–2 tuần |
| **MS7 — Act II–IV + boss** | Đủ 12 mechanic mới (mục §4), campaign 44 màn | Mỗi act: ≤2 mechanic mới, 1 màn relax, boss chỉ dùng mechanic của act (mục §5); tổng số màn = 44, bot solvability 100% | 4–6 tuần |

Quy tắc: **không bắt đầu MS(n+1) khi MS(n) chưa pass "definition of done" trên CI** (bot + test regression). Nếu 1 mechanic mới (MS2/MS7) chưa pass pipeline mục §4.1, nó *không* vào campaign — để trong "sandbox module library" (daily seed chỉ dùng module *đã khóa*).

---
## Phụ lục A — Map tham chiếu hiện có (để không trùng lặp)
- **Pico 12:** stack, push_block, switch_relay, seesaw, crystal_volley, tether, weight_lift, laser_mirror, lantern, jump_rope, sync_jump, finale.
- **Classic V2 8 + Cổ điển 8:** vực ném, trống, bục cao (chồng/tháp/ném/bắn), bập bênh máy bắn, bục màu nhà, quạt, bùa rút dây, sương Giám Ngục, dây sờn, vớ Snitch.
- **Remake boss 8:** knight, pumpkin_golem, astral_sentinel, mandrake_queen, gargoyle_warden, cauldron_boss, basilisk_conduit, arch_wraith.

Mọi mechanic mới ở §4 *cố tình* không trùng bất kỳ cái nào ở trên; chúng *mở rộng* (refraction ⊃ bục màu, elevator ⊃ weight_lift, ground-collapse ⊃ sàn sập) chứ không copy.

---
## Phụ lục B — Test automation (CI, kế thừa `tests/` hiện có)

Để "một engine, nhiều màn, 12 mechanic mới" không thành nợ kỹ thuật, CI bắt buộc có 4 lớp test (cùng chạy với `npm test` hiện tại, không thay thế):

1. **`tests/regression-old.test.cjs`** — 36 màn cũ (pico 12 + classic 16 + remake 8) chạy bằng engine mới từ JSON: state cuối (vô địch/door) *khớp hành vi* (không cần khớp bit, nhưng kết quả & số tick par ±20% phải khớp). **Không cắt cơ chế cũ để pass (AGENTS.md).**
2. **`tests/solvability.test.cjs`** (kế thừa `maps_v2` + `pico`) — với MỖI file JSON map: (a) bot solo (1 người thật "không làm gì" + 3 bot assist) **phải fail** (Pillar 1), (b) bot combo đúng số người **phải pass**, (c) chạy 3 lần với 3 seed RNG khác nhau → cùng kết quả (deterministic).
3. **`tests/house-balance.test.cjs`** (mới, mục §2.5) — 4 đội hình trên 3 map mẫu: trộn < ngã hơn cùng nhà; mỗi đội cùng nhà fail đúng "slot" riêng của họ nhưng không kẹt vĩnh viễn.
4. **`tests/new-mechanics.test.cjs`** (mới, mục §4.1) — 12 mechanic mới: solo fail + combo pass + playable time-to-pass (thước đo bằng tick bot thay cho người thật, ngưỡng ≤ 90s).

Quy tắc vàng CI: *một map JSON mới vào repo phải pass lớp 1–3 trước khi merge; lớp 4 chạy mỗi đêm (đắt hơn).* Không bao giờ sửa test để pass — sửa map/mechanic (AGENTS.md).

---
## Phụ lục C — Tham số nhanh cho 9 cơ chế mới còn lại (khởi điểm)

(§9 chi tiết cho 3 cơ chế đầu; bảng này là *khung* để engineer không chờ design. Mọi giá trị là trị số khởi động, khóa bằng bot solvability pipeline §4.1.)

| Cơ chế | Tham số chính | Giá trị khởi điểm | Ghi chú |
|:---|:---|:---|:---|
| **#3 Giant/Small** | `giant.scale`, `giant.jump`, `small.passableGap` | To: kích thước ×2, `JUMP_VY 10.6 → 8.2`, đẩy ×2; Nhỏ: lọt khe 36px, không đẩy | Vai trò gắn vào 2 người *cố định* (không đổi trong module) → đọc được |
| **#5 Ground-Collapse** | `collapse.radiusGrow`, `collapse.life` | +4px/tick bán kính, trần 240 tick (4s) sau chạm điểm yếu | Standing Death vẫn áp dụng *bên ngoài* vùng loang |
| **#6 Gravity-Flip** | `flip.holdTicks`, `flip.settleTicks` | team-flip: đồng bộ `SYNC_JUMP_WINDOW 8` để lật; 30 tick (0.5s) ổn định mỗi hướng | Solo-flip (thẻ nâng cao) = 1 người, giữ phím 20 tick |
| **#9 Mirror-Team** | `mirror.axis`, `mirror.leak` | trục gương dọc (trái↣phải); lệch >40px = "đứt gương" (cả 2 kẹt 2s) | Input thật + input gương song song; bot không được điều khiển gương |
| **#10 Shadow-Play** | `shadow.length`, `shadow.need` | Bóng kéo dài ×3 (nắng thấp); nút bóng cần 2 bóng chồng (cao + thấp) | Dùng chung primitive shadow-caster với `lantern` |
| **#11 Magnetic Socks** | `sock.pullR`, `sock.pullA` | Bán kính hút 260px, gia tốc hút 0.05 px/tick² (tăng dần) | Dùng làm "cầu" = kéo cả dây về vớ (kế thừa hauling) |
| **#12 Shared-Horde** | `horde.count`, `horde.alert` | 5–9 con; alert 0→1 (0.15/tick khi chạm người, −0.05/tick khi né) | alert cao = bầy co cụm truy 1 người (không rải đều) |
| **#2 Light-Refraction** | `refr.beams`, `refr.angleStep` | 4 tia (4 nhà), gương xoay bước 15°/tick giữ-phím | Cần 4 gương đồng thời = 4 người; <4 người → chỉ 4 tia trong 2 màu (sĩ số co giãn) |
| **#8 Weight-Elevator** | `elevator.tol`, `elevator.runTicks` | Chênh mô-men ±10% = chạy; vượt = kẹt + rung 30 tick; chạy 60 tick lên/xuống | Mở rộng `weight_lift` (overload) thành cân-trục |

---
## Phụ lục D — HUD, âm thanh & presentation (nguyên tắc giữ "pastel")

**HUD (đọc trong 1 giây, Pillar 2):**
- Vớ: `🧦 [đã cất]/[tổng] (+[đang giữ])` (kế thừa README). Tim chung: 6 chuẩn / 3 hardcore.
- **Bar đồng bộ** mới: thanh "cùng nhịp" hiện % đồng bộ của đội trong 1.5s qua (giảm "ai trễ nhịp" — tie vào emote 🥁).
- **Góc radar** (Ravenclaw + accessibility toggle): hitbox bẫy module kế, kích cỡ thật, đường viền `#2b283a` (mực in pastel).
- Hardcore chỉ khác *màu* HUD (vàng → đỏ ấm), không thêm panel mới — giữ "cùng 1 món ăn, khác độ cay".

**Âm thanh (dự báo, không trừng phạt):**
- Mọi bẫy đếm giờ *phải* có tick âm thanh trước (trống tick 3 nhịp trước khi bục cứng; sương "rì" trước khi chạm; collapse "lạch cạch" khi bán kính đến chân).
- Thất bại slapstick (vấp, trượt) dùng nhạc vui ngắn ≤1.5s; *không* có "buzzer" trừng phạt (Pillar 3).
- Boss: mỗi phase 1 motif ngắn (2 nốt), patronus surge = hợp âm "bùng" (kế thừa hitstop).

**Hiệu ứng (giới hạn để giữ mobile, kế thừa README):**
- Sprite cache 48 màu, hạt ≤48 (mobile) / ≤140 (desktop), blur HUD giới hạn — không thêm layer post-processing mới.
- Ghost replay (§7.2) render như *bóng mờ pastel* (alpha 0.35), không "bóng ma xanh lá" game cũ.

**Văn phong UI (giữ giọng gia tinh):**
- Toast thất bại = hài nhẹ ("Oải hương! Nhịp lệch, thử lại nhé."), không dạy đời; hướng dẫn = 1 câu + icon (≤3s đọc).

---
*Bản thảo Sockbound Remake GDD — khởi điểm design cho một engine duy nhất. Mọi con số là trị số khởi động, khóa lại bằng bot solvability trước khi release.*
