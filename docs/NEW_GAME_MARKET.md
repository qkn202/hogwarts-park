# NEW_GAME_MARKET.md — Phân tích thị trường & Đề xuất Concept Game Co-op Mới

> **Trạng thái:** Tài liệu định hướng sản phẩm (product direction) cho vòng "thay thế Sockbound bằng 1 game co-op original mới", TÁI DỤNG 100% hạ tầng kỹ thuật hiện có (không phải game Harry Potter, không phải IP có sẵn).
>
> **Ngôn ngữ:** Tiếng Việt, giữ thuật ngữ kỹ thuật tiếng Anh. Không dùng số liệu thị trường bịa — toàn bộ là lập luận định tính (qualitative reasoning).
>
> **Ràng buộc:** Tài liệu này KHÔNG sửa/xóa file nào khác trong repo.

---

## 0. Tóm tắt điều hành (Executive Summary)

- **Bài toán:** Team có hạ tầng mạnh (engine vật lý 60Hz tất định, bot-solver chứng minh khả giải, renderer pastel Three.js, netcode prediction/rollback, input 8 người, WebAudio thủ tục) nhưng Sockbound bị khóa trong thế giới Harry Potter (IP không sở hữu, rủi ro thương hiệu).
- **Kết luận chính:** Trong 3 hướng candidate, nên theo đuổi **hướng (B) "shared-craft" — cùng vận hành một cỗ máy/thú khổng lồ để hoàn thành nghi thức** vì nó tái dụng ~70–80% hạ tầng, là khác biệt hóa rõ nhất so với Sockbound (vui đến từ *cùng dựng nên thứ gì đó* thay vì *cùng không chết*), và hook retention tự nhiên nhất (nghi thức có thể seed hằng ngày, như daily challenge).
- **MVP 6–8 tuần:** 1–2 màn nghi thức, 2–4 người, giữ physics/impulse + stacking + tether + renderer + 8-key input + WebAudio; CẮT: netcode rollback, boss, hardcore, forge, campaign, Supabase.

---

## 1. Thị trường & vị thế (Market & Positioning)

### 1.1. Phân tích nhanh các game co-op party/vật lý thành công

| Game | Kiểu co-op | Vì sao người chơi mua & LẶP LẠI (retention hook) |
|:---|:---|:---|
| **Pico Park** (2018, Switch) | 1–8 người, puzzle vật lý cùng 1 màn | Hook = *độ khó đồng bộ* (1 người sai là cả hội vấp) + màn *ngắn* (1–3 phút/màn) → "chơi thêm 1 màn nữa" rất dễ. Content là màn, không phải câu chuyện. |
| **Moving In** (2018, Switch eShop) | 1–8, vật lý cồng kềnh (mang đồ vào chung cư) | Hook = *vô thường (chaos)*: mỗi lần chơi, ai nâng cái gì, ai vấp là khác → "không ai chơi 2 lần y hệt nhau". Dễ vào (easy to start), khó thành thạo (hard to master). |
| **Pummel Party** (2018, Switch) | Party minigame 1–8 | Hook = *nhiều mini-game ngắn* (arcade-rotation) + thi đấu (ai điểm cao) → cạnh tranh nhẹ trong bạn bè, mỗi vòng mới là "round khác". |
| **Spaceteam** (2013, mobile) | Mỗi người cầm MỘT bảng nút khác nhau, nói to để phối hợp | Hook = *bất đối xứng bắt buộc giao tiếp*: không ai có đủ nút để tự làm → *phải hét/nhắn* → trò chơi trở thành sự kiện xã hội, người ta chơi LẠI để thử lại nhịp giao tiếp. |
| **Cuphead (local co-op / The High)** | 2 người, platformer roguelite | Hook = *thử thách + progression* (chọn trang bị, speedrun) nhưng co-op chỉ là phụ; phần "định nghĩa vui chơi" ở đây là *skill mastery*, không phải *cùng nhau*. → Dạy: co-op thuần túy ≠ skill game, đừng trộn 2 mục tiêu. |
| **It Takes Two (2021)** | 2 người, mỗi người MỘT nhân vật khác (bất đối xứng) | Hook = *mỗi mechanic chỉ hoạt động khi CẢ HAI vai trò phối hợp* (1 người bắn, 1 người bay). Dạy: *asymmetric role* tạo ra "cần nhau thật sự", không chỉ "cùng giẫm nhịp". |
| **Overcooked (2016/2018)** | 1–4, "co-op chaos" — cùng làm việc, càng đông càng loạn | Hook = *chaos tích cực* + *thời gian*: mỗi level là một "ca làm việc" 3–5 phút, thắng/mất theo sao → "thử level khó hơn / đông người hơn" là động lực lặp lại. Dạy: *đồng hồ + vô tư (cozy consequence)* giữ người chơi quay lại chứ không cay. |

### 1.2. 5 "Lesson" — vì sao người chơi MUA / LẶP LẠI party co-op

1. **L1 — Màn NGẮN + "chơi thêm 1 màn" (short loop, "one more round"):** Mọi game trên có unit cơ bản 1–5 phút, không campaign dài. Người ta quay lại vì *bắt đầu nhanh, kết thúc nhanh, thấy được kết quả*. → Game mới phải có unit 2–4 phút, không phải "chương".
2. **L2 — Chaos vô thường (run-to-run novelty):** Moving In / Overcooked: cùng 1 map nhưng *trật tự ai làm gì* thay đổi mỗi lần → không bao giờ chán, dễ quay lại. Hook retention mạnh nhất của thể loại, **đặc biệt khi kết hợp với seed daily** (cùng seed cho cả hội → thi đua).
3. **L3 — Bất đối xứng vai trò (asymmetric roles → "cần nhau"):** Spaceteam (nút khác nhau), It Takes Two (năng lực khác nhau). Khi mỗi người *thật sự thiếu* người khác, co-op mới "định nghĩa vui chơi" chứ không phải "đứng cạnh nhau giẫm". → Đây là insight quan trọng nhất khi chọn concept mới.
4. **L4 — Dễ vào, khó thành thạo (easy in, hard to master):** Party game sống nhờ "ai cũng chơi được ngay, nhưng giỏi thật thì khó". Ngưỡng vào phải thấp (mở ra là chơi), skill ceiling cao (nhảy đồng bộ, căn nhịp, phối vai trò).
5. **L5 — Cozy consequence + cạnh tranh nhẹ (vui mà không cay):** Overcooked/Pico Park: thất bại = cười, không phải trừng phạt; nhưng có *sao/điểm/thời gian* để "thử làm tốt hơn" → retention đến từ *self-improvement + so với hội*, không phải từ nỗi sợ. Đây đúng là "Vỡ mộng ngọt ngào" (Pillar 3) team đã có — giữ nguyên.

> **Ghi chú quan trọng (liên kết với task):** 5 lesson trên cho thấy *retention hook* của party co-op KHÔNG phải "hài" đơn thuần (hài là *tone*, không phải *hook*). Hook thật = **L1 (màn ngắn) + L2 (chaos/seed) + L3 (vai trò cần nhau) + L5 (cạnh tranh nhẹ "làm tốt hơn")**. Task yêu cầu mỗi hướng phải nêu hook retention "không phải chỉ hài" → bám đúng vào L1–L5.

### 1.3. 3 "Lesson" — điều NÊN TRÁNH (scope, co-op death penalty, mode lẻ)

1. **A1 — Scope creep / trộn genre (tránh "nồi lẩu"):** Overcooked thất bại khi thêm "thi đấu online, meta, skin, season" làm loãng "mọt bếp" (vòng 2 bị cộng đồng chê loãng, dù game vẫn bán). Cuphead co-op chỉ là phụ của skill game. → Game mới phải **1 trụ cột rõ ràng**, không thêm meta/season/grind (đúng §7.6 GDD "Anti-Fatigue"). Tránh biến party game thành mobile-grind.
2. **A2 — Co-op death penalty nặng (trừng phạt cá nhân/hội):** Party game chết vì "ai vấp thì cả hội mất 5 phút reload, một người giữ lại cả hội, rage". → Thất bại phải *slapstick, hồi sinh nhanh tại checkpoint, lùi 1 module chứ không wipe toàn màn* (Pillar 3). Không có damage number, không có "ai gây mất". Đây là ranh giới với hardcore roguelite.
3. **A3 — Mode lẻ (solo) yếu / "co-op giả tạo":** (a) Solo phải chơi được & vui (1 + bot), không phải "game co-op nhưng 1 người thì vô dụng" → mất 50% thời gian người chơi. (b) Bot "giải hộ" làm co-op trở nên giả (risk R6 trong GDD). (c) Đừng ép *cần đúng 4 người* — phải co giãn 2–8 người (rubric #6 GDD "Biến theo số người"). → Solo-mode là *một phần của sản phẩm*, không phải phụ lục; và "1 người cứng không qua, combo đúng cứng qua" (Pillar 1) phải giữ 2 chiều.

### 1.4. Bản đồ định vị (positioning map)

Trục 1 = **mức độ "cần nhau thật sự"** (asymmetric role / mandatory co-op, lesson L3);
Trục 2 = **cảm giác thắng** (tránh hiểm *không chết* / dựng nên *thứ gì đó* / thi đấu *về trước* / lén lút *thoát ra*).

| | Thắng = **cùng không chết** | Thắng = **cùng dựng nên** | Thắng = **về trước (thi đấu)** | Thắng = **thoát ra (lén lút)** |
|:---|:---|:---|:---|:---|
| Cần nhau **cao** (L3) | **Sockbound (hiện tại)** | **→ Ritual (B)** ← đề xuất | (vùng trống — chưa ai sở hữu) | **Crewe (C)** |
| Cần nhau **thấp** | Overcooked (chaos, không bắt buộc) | Moving In (mang đồ, "cứu vãn" nhau) | **Gust (A)** | Spaceteam (giả: role cao nhưng "thắng" = hoàn thành nhiệm vụ chung) |

Đọc vị thế:
- **Sockbound hiện nằm ở ô "cùng không chết + cần nhau cao"** — đúng ô Pico Park, ô này đã có chủ về hình ảnh ("vấp ngã pastel").
- **Ritual (B) chiếm ô trống "cùng dựng nên + cần nhau cao"**: đây là khoảng trống thật sự trên bản đồ — It Takes Two có "cần nhau cao" nhưng thắng kiểu *câu chuyện/platform*, không phải *cùng vận hành 1 hệ thống vật lý theo nhịp*. Không game co-op vật lý 2–8 người nào "thắng bằng cách làm cho cỗ máy chạy".
- **Gust (A)** rơi vào ô "về trước + cần nhau thấp" — là ô Fall Guys đang chiếm (8 người, bẫy ngẫu nhiên, hạng). Trùng cạnh tranh nhất.
- **Crewe (C)** rơi vào ô "thoát ra + cần nhau cao" — đúng ô stealth co-op (Payday, L.A. Noire: The Score), ô này đòi hỏi *guard AI + cảnh giác* — thứ không có trong hạ tầng hiện tại.

→ Về mặt *khoảng trống thị trường* lẫn *chi phí kỹ thuật*, **ô "cùng dựng nên" (Ritual)** là lựa chọn tối ưu: chưa có đối thủ trực tiếp cùng thể loại "vật lý + nhiều người + pastel", và mọi thứ để làm nó đã nằm sẵn trong `src/core`.

---

## 2. Định vị Concept Mới — 3 Hướng Candidate

> Quy tắc đặt tên: đặt tên theo **tính chất**, KHÔNG dùng IP (không Harry Potter, không tên nhân vật/thế giới có sẵn). 3 tên dưới chỉ là "tên tính chất" nội bộ: **Gust**, **Ritual**, **Crewe**.

---

### Hướng (A) — "CHAOS-RACE": *Gust* (nhiều người đua/vượt chướng ngại, "Fall Guys but original theme")

- **Core fantasy (3 câu):**
  1. Cả hội lao vào một đường đua pastel đầy bẫy, ai (hoặc ai *kéo ai*) về trước được ăn sao.
  2. Càng đông càng loạn: va chạm, đẩy, kéo dây làm đường đua *thay đổi mỗi lần chạy*.
  3. Không có kẻ địch thật — đối thủ là *bạn đồng đội và chính con đường*.

- **Vì sao "định nghĩa vui chơi" KHÁC Sockbound:** Sockbound = *cùng sống sót/giải đố* (co-op thuần, một thắng một thua). *Gust* = *cùng đua* (co-op-competitive, có hạng 1–2–3). Vui đến từ **hạ gục/đuổi kịp đồng đội** chứ không phải **cứu đồng đội**. Đây là trục hoàn toàn khác: "co-op" vs "chaos-race".

- **Target player:** Đám 3–8 người thích *cùng cười & cạnh tranh nhẹ* (Fall Guys/Tetris 99 party crowd, Overcooked-competitor). Thích "ai là vô địch tối nay".

- **Vì sao 2–8 người vẫn co-op được:** Race co-op không *bắt buộc* cần nhau để thắng — nhưng "co-op" ở đây thể hiện qua **giao tiếp + chaos** (đẩy bạn, nhường đường, cứu bạn khỏi bẫy rồi cùng tiếp tục). Tuy nhiên, *rủi ro*: nếu quá thiên về competitive, mất "cần nhau" (L3). → *Gust* yếu nhất về "co-op thật sự", mạnh nhất về *easy-in (L4)* và *vô thường (L2)*.

- **Hook retention (không phải chỉ "hài"):** **L2 + L1** — mỗi lượt chạy có *seed + vị trí ngẫu nhiên bẫy* → "chạy thêm 1 lượt"; unit 2–3 phút; bảng hạng nội tại ("ai vô địch tối nay"). Đây là hook *vô thường*, rất mạnh nhưng *không gắn với skill mastery của team*.

- **Đánh giá nhanh:** Dễ làm *vui ngay lập tức* (easy-in), nhưng **ít khác biệt nhất về co-op** (rủi ro trùng "chaos-race" đã có Fall Guys), và *competitive* làm loãng "co-op thuần" — trái với định vị "vui chơi *cùng* nhau" của Sockbound.

---

### Hướng (B) — "SHARED-CRAFT": *Ritual* (cùng chế tạo/vận hành 1 cỗ máy hoặc 1 con thú khổng lồ để hoàn thành nghi thức, "co-op ritual")

- **Core fantasy (3 câu):**
  1. Cả hội không đi *qua* màn — mà *cùng dựng nên* một thứ: một cỗ máy nghi lễ, một con thú khổng lồ, một ngọn đèn thành thị, từ những mảnh ghép vật lý (bập bênh, tháp người, dây kéo, khối nặng).
  2. Mỗi bộ phận cần đúng vai trò (ai làm bệ, ai giữ nhịp, ai kéo, ai đẩy nặng) — *thiếu 1 người là cỗ máy không chạy*.
  3. Khi nghi thức thành, cả thành phố pastel "thắp sáng" — phần thưởng đến từ *cùng làm ra*, không phải *cùng không chết*.

- **Vì sao "định nghĩa vui chơi" KHÁC Sockbound:** Sockbound = *cùng tránh cái chết* (hazard-avoidance, "đồng đội bắt buộc" theo hướng *nguy hiểm*). *Ritual* = *cùng xây dựng/hoàn thành* (creation/goal-oriented, "đồng đội bắt buộc" theo hướng *cần nhau để tạo ra*). Vui đến từ **sự ra đời của thứ gì đó** (nghi thức thành) chứ không phải **sống sót**. Chuyển trục "nguy hiểm" → "nghề tay + nghi lễ".

- **Target player:** Đám 2–4 người thích *cùng làm một việc thật sự cần nhau* (It Takes Two / Spaceteam crowd), thích "cùng hoàn thành thứ gì đó". Ít cạnh tranh, nhiều *thỏa hiệp & phân vai*.

- **Vì sao 2–8 người vẫn co-op được:** Cỗ máy được thiết kế có **N socket vai trò** (giới hạn tải, số bệ, số tay kéo) — 2 người thì 2 socket hoạt động, 8 người thì 8 socket → *vật lý tự co giãn sĩ số* (trùng cơ chế `clamp(số_người,2,4)` + `reqPushers: "team_size"` + `maxLoadRule: half_team_ceil` team đã có). Mỗi người *thực sự cần* người khác (L3) vì thiếu vai trò = cỗ máy đứng im.

- **Hook retention (không phải chỉ "hài"):** **L3 + L1 + L5** — *cùng hoàn thành 1 nghi thức* (màn ngắn), có *skill ceiling* ("làm cỗ máy chạy mượt hơn / ít vấp hơn"), và — quan trọng nhất — **nghi thức có thể seed hằng ngày**: "hôm nay cả thành thị dùng *cỗ máy này / con thú này* (chọn từ thư viện module)" → daily ritual, thi đua "hội nào hoàn thành nghi thức nhanh / gọn nhất". Đây là hook *creation + daily*, rất khác "hài".

- **Đánh giá nhanh:** Khác biệt nhất về co-op (cần nhau thật sự), hook retention tự nhiên nhất (nghi thức + daily seed), và **tái dụng hạ tầng nhiều nhất** (giữ nguyên engine vật lý, stacking, tether, seesaw, block[N], bot-solver). Rủi ro chính: *cần viết mới "cỗ máy/động cơ" + "nghi thức (goal state)"* và *vòng lặp sáng tạo*.

---

### Hướng (C) — "HEIST / CREW": *Crewe* (đội nhỏ cùng phá vào 1 nơi, mỗi người 1 vai trò bất đối xứng, "stealth co-op")

- **Core fantasy (3 câu):**
  1. Một "đội trộm" nhỏ chui vào 1 công trình pastel (bảo tàng, đồng hồ khổng lồ, nhà máy đèn), mỗi người 1 vai (ai giữ nhịp, ai mở khóa, ai canh cửa, ai mang đồ).
  2. Càng đông càng khó *giấu* — đồng đội là cả *đồng minh lẫn chướng ngại*, mọi bước sai đều bị "phát hiện".
  3. Mục tiêu: *thoát ra* với đồ, không bị bắt, và *không ai để lại dấu vết*.

- **Vì sao "định nghĩa vui chơi" KHÁC Sockbound:** Sockbound = *cùng giải đố dưới áp lực* (không có "đối phương canh"). *Crewe* = *cùng lén lút & phân vai trước một hệ thống canh gác/bẫy* (stealth, có "ai đó" phát hiện). Vui đến từ **giật mình & phối hợp vai trò** (tension + role play), không phải **vật lý sinh tồn**. Trục mới: *stealth/asymmetric role*, khác "party-hazard".

- **Target player:** Đám 3–4 người thích *phân vai + kịch bản* (heist/stealth co-op, "am I evil" crowd, It Takes Two asymmetric), thích "ai là kẻ phát hiện / ai là kẻ mở khóa".

- **Vì sao 2–8 người vẫn co-op được:** Vai trò *mở rộng theo sĩ số* (2 người: giữ + mở khóa; 8 người: thêm canh cửa, mang đồ, gây nhiễu). Tuy nhiên, *rủi ro*: stealth co-op **thường khó nhất ở nhiều người** (8 người lén lút = rất khó căn), và "đối phương canh" (guard AI) là thứ **chưa có trong hạ tầng** (engine hiện tại là co-op *thắng*, không có *trốn AI*).

- **Hook retention (không phải chỉ "hài"):** **L3 + L5** — *mỗi người 1 vai (asymmetric, cần nhau)* + *skill mastery* ("lần sau không bị phát hiện"); có thể làm *campaign heist* (1–2 công trình ngắn, không phải 44 màn) + *daily heist seed* (công trình + bố trí guard sinh từ seed). Hook = *tension + role mastery*.

- **Đánh giá nhanh:** Khác biệt nhất về *giọng (tone)* (stealth, kịch bản, role play) và *asymmetric role* (L3), nhưng **tái dụng hạ tầng ít nhất**: phải viết mới (i) AI canh/bẫy phát hiện (guard/horde — chỉ có "shared_horde" chưa phải stealth guard), (ii) trạng thái "bị phát hiện/cảnh giác" (mới, chưa có), (iii) điều phối vai trò + kịch bản. Rủi ro cao nhất trong 3 hướng.

---

## 3. Chọn 1 (Recommendation)

> **Đề xuất: theo đuổi HƯỚNG (B) — "SHARED-CRAFT / Ritual" (nội bộ gọi là *Ritual*).**

### 3.1. 3 lý do KỸ THUẬT (reuse hạ tầng được bao nhiêu %, module nào reuse)

1. **Tái dụng được ~70–80% hạ tầng hiện có (cao nhất trong 3 hướng).**
   - *Physics/impulse (60Hz deterministic):* dùng **nguyên vẹn** (`integrator`, `collision`).
   - *Stacking N-tier + elastic tether:* dùng **nguyên vẹn** (cỗ máy = "cần chồng tháp để với tới khớp/bộ phận" + "dùng dây kéo để kéo từng bộ phận vào vị trí").
   - *Seesaw/τ + block[N] + weight_lift + button/bridge + drum_row:* dùng **nguyên vẹn** — đây CHÍNH là "động cơ" của cỗ máy nghi thức (bập bênh = khớp nối, khối [N] = cần đủ người tì, nút giữ = công tắc, phiến nhịp = bộ đánh lửa). Không cần viết "động cơ" mới — chỉ cần **ghép primitive có sẵn thành "cỗ máy" + 1 "goal state" (nghi thức thành)**.
   - *Renderer pastel ortho (Three.js, #fffbf4/#2b283a):* dùng **gần nguyên vẹn** (chỉ thêm "hiệu ứng thắp sáng thành phố khi nghi thức thành").
   - *Bot-solver:* dùng **gần nguyên vẹn** — chỉ đổi "bất biến anti-solo" (1 người không qua) thành "bất biến anti-solo-AND-anti-craft" (1 người không *dựng được cỗ máy*, combo đúng *dựng được*).
   - *8-keyboard input + WebAudio (marimba/celesta):* dùng **nguyên vẹn** (nhịp nghi thức = trống/celesta, "cỗ máy chạy" = motif hợp âm).
   - (Netcode rollback, Supabase, host migration: **KHÔNG cần cho MVP** → cắt, xem §4.)

2. **Không phải viết "loại engine" mới — chỉ viết "1 hệ thống goal state + 1 thư viện cỗ máy" trên primitive có sẵn.** So với (C) phải viết *guard AI + cảnh giác + kịch bản* (3 hệ thống mới) và (A) phải viết *hệ thống hạng/đua + bẫy ngẫu nhiên* (2 hệ thống mới), (B) có **rủi ro kỹ thuật thấp nhất** vì gần như là "tổ hợp" (composition) của những gì đã được kiểm chứng (12 mechanic pico + seesaw + stacking + tether + block[N]).

3. **Hook retention "nghi thức daily" khớp sẵn với hạ tầng có sẵn (seed + thư viện module + bot-solver).** (B) là hướng **duy nhất** trong 3 mà hook retention *tự sinh ra từ chính kiến trúc*: mỗi "nghi thức" = 1 cách ghép module (đã có `daily seed` + `thu viện module` trong GDD §7.1), và bot-solver *đã chứng minh* tổ hợp module nào "fair". → Daily = "hôm nay thành thị nhận nghi thức số N, cả hội thi đua hoàn thành" — *không cần viết thêm hệ thống retention*.

### 3.1.1. Ma trận tái dụng theo hướng (reuse estimate, % module có thể dùng lại)

| Module hạ tầng | (A) Gust | (B) Ritual ← đề xuất | (C) Crewe |
|:---|:--:|:--:|:--:|
| Physics/impulse 60Hz (integrator, collision) | 90% | **100%** | 80% (thêm "trốn AI") |
| Stacking N-tier + elastic tether + hauling | 40% (thưa: race không cần tháp) | **100%** (tháp = bệ với tới bộ phận) | 50% |
| Seesaw/τ + block[N] + button/bridge + drum_row | 50% | **100%** (= động cơ cỗ máy) | 30% (khóa cửa heist, không phải vận hành) |
| Renderer pastel ortho + chunk culling + fallback-2d | 90% | **95%** (+1 hiệu ứng "thắp sáng") | 85% |
| Bot-solver (2 chiều + 3 seed) | 70% (đổi bất biến thành "hạng") | **90%** (đổi thành anti-craft) | 50% (phải mô phỏng guard AI) |
| 8-keyboard input + gamepad + touch | 100% | **100%** | 100% (nhưng "nhiều người lén lút" = UX khó hơn) |
| WebAudio marimba/celesta | 80% (nhạc đua) | **100%** (nhịp nghi thức = trống/celesta) | 70% (nhạc tension, khác marimba pastel) |
| Netcode v2 (prediction + rollback + migration + Supabase) | 60% (cắt ở MVP) | **0% ở MVP (cắt — giữ làm vòng 2)** | 0% ở MVP |
| Hệ nhà Hogwarts / Forge / Sock Points | 0% (bỏ IP) | **0% (bỏ IP)** | 0% (bỏ IP) |
| **Tổng ước lượng "reuse cho hướng này"** | **~55–65%** | **~70–80% (cao nhất)** | **~45–55%** |

> Con số là ước lượng **định tính** (module × module), không phải % code. "100%" nghĩa là *không cần viết mới module đó* — chỉ *ghép/chỉnh tuning*.

### 3.2. 3 RỦI RO (feature nào phải viết mới HOÀN TOÀN)

1. **R1 — "Cỗ máy / động cơ" (Machine / Engine system):** Phải viết mới *một "vật thể ghép được"* — một cỗ máy có *socket, khớp, trạng thái chạy/chết* mà các module vật lý hiện có chưa mô tả (hiện tại có "block rơi vào hố = cầu", "seesaw phóng", nhưng chưa có "cỗ máy có nhiều bộ phận, 1 bộ phận sai = cả cỗ máy dừng"). Đây là **primitive mới thứ nhất**, là rủi ro lớn nhất về *design + code*.
   - *Mitigation:* "Cỗ máy" chỉ là *ghép primitive có sẵn* (seesaw=khớp, block[N]=nặng, button=công tắc, drum=bộ đánh lửa, tether=dây kéo) + **1 cấu trúc `machine = { parts[], goal, running }`** đọc *trên cùng state schema* (không phá deterministic — đúng ràng buộc "lớp meta dựng trên cùng state schema").

2. **R2 — "Nghi thức / goal state" (Ritual / Completion system):** Phải viết mới *cơ chế "hoàn thành nghi thức"* — khác "lấy key mở cửa" hiện có: đây là *trạng thái "cỗ máy chạy = thành thị thắp sáng = thắng"*, có "mốc" (nghi thức chạy từng bước, sai bước = cả hội đọc lại) chứ không phải "chạm key". Là **primitive mới thứ hai**, liên quan *điều kiện thắng* (hiện `status: 'won'` = chạm cửa, ở đây phải là `cỗ máy chạy đủ N bước`).
   - *Mitigation:* Reuse `scoring.js` + `events[]` (append-only) để mô tả "nghi thức thành" là 1 event cuối; *mốc* dùng cùng `drum`/`checkpoint` có sẵn. Giữ trong 1 cấu trúc `ritual` không đụng state vật lý (để netcode/deterministic không rớt).

3. **R3 — "Vòng lặp sáng tạo + daily nghi thức" (Creation loop + Daily Ritual):** Phải viết mới *vòng lặp "chọn/giải 1 nghi thức, so với hội, thử nhanh hơn"* và *hệ thống seed "nghi thức hằng ngày"* — GDD §7.1 đã có "daily seed" nhưng chưa có "so với hội / thử nhanh hơn" (chỉ có điểm). Đây là **hệ thống mới thứ ba**, rủi ro về *phạm vi (scope creep — A1)* nếu thêm bảng xếp hạng/season.
   - *Mitigation:* Cắt hẳn *thi đấu / bảng xếp hạng / season* khỏi MVP (A1); chỉ giữ "nghi thức seed hằng ngày + điểm tự so (fastest/cleanest run của chính hội)". Không grind (đúng §7.6).

> **Xác nhận 3 rủi ro ở trên KHÔNG vi phạm AGENTS.md:** *Ritual* là game **new, thay thế** Sockbound, không đụng 8 map Classic/Hardcore hiện có → không bắt buộc giữ 5 cơ chế Hardcore (Giant Mountain, Standing Death, No Dangling Jump…). Tuy nhiên, khi nào "Ritual" được tích hợp lại vào kho chung, *bảo tồn 100%* các map cũ + không revert thay đổi của agent khác vẫn là ràng buộc. (Xem §5.)

### 3.3. So sánh nhanh 3 hướng (decision matrix)

| Tiêu chí (cân nặng) | (A) Gust | **(B) Ritual** | (C) Crewe |
|:---|:--:|:--:|:--:|
| Khác biệt về *co-op "cần nhau"* (L3) | Thấp (thiên competitive) | **Cao** (thiếu vai = cỗ máy đứng) | Cao (role bất đối xứng) |
| Hook retention *không phải "hài"* | L2 (vô thường) | **L3+L5 (cùng hoàn thành + mastery + daily)** | L5 (mastery lén lút) |
| % reuse hạ tầng (mục 3.1.1) | 55–65% | **70–80%** | 45–55% |
| Feature phải **viết mới hoàn toàn** | Hệ hạng đua + bẫy ngẫu nhiên | Cỗ máy + nghi thức + daily loop | Guard AI + cảnh giác + kịch bản heist |
| Mức "đã có đối thủ trùng" | Cao (Fall Guys) | **Thấp (khoảng trống "vận hành vật lý co-op")** | Trung (stealth co-op) |
| Rủi ro kỹ thuật (1–5, 5=cao) | 2 | **2** | 4 |
| Giữ "tone pastel cozy" (Pillar 3) | Dễ | **Dễ (nghi thức = thắp sáng, không chết)** | Khó (stealth = tension, lệch tone pastel) |
| Điểm tổng hợp (định tính) | 6/10 | **9/10** | 6.5/10 |

**Vì sao KHÔNG (A):** *Gust* trùng Fall Guys về hình ảnh "chaos-race + hạng", và thiên về competitive → **mất L3 ("cần nhau thật sự")** — chính thứ làm co-op party khác với "8 người chạy". Dễ làm vui ngay, nhưng *ít khác biệt nhất* về co-op (rủi ro "ai cũng từng chơi Fall Guys").

**Vì sao KHÔNG (C):** *Crewe* có L3 cao (asymmetric role) nhưng **đòi viết mới guard AI + cảnh giác + kịch bản** (3 hệ thống, rủi ro 4/5), và tone "stealth tension" **trật khỏi pastel cozy** (Pillar 3) — 8 người lén lút cùng lúc cũng là UX rất khó căn. Tốt nhất nếu team *chịu làm game 4 người kịch bản*, chứ không phải party 2–8 người.

→ **Ritual thắng tổng hợp**: khác biệt về co-op (L3), hook retention tự nhiên nhất (L1+L3+L5+daily), tái dụng hạ tầng cao nhất, rủi ro kỹ thuật thấp nhất, và giữ đúng tone pastel "cùng không chết → cùng dựng nên".

---

## 4. Danh sách CUT cho MVP 6–8 tuần (1–2 màn, 2–4 người)

> Nguyên tắc: MVP = "1–2 nghi thức (màn) + 1 cỗ máy mẫu + 2–4 người + bot-solver chứng minh + renderer + WebAudio". Mục tiêu: *playable demo "cùng dựng nên 1 thứ"*, KHÔNG phải campaign, KHÔNG online.

### 4.1. GIỮ (KEEP)

| Module | Lý do giữ | Ghi chú |
|:---|:---|:---|
| `src/core` physics/impulse 60Hz (integrator, collision) | Trái tim của "cỗ máy" | Dùng nguyên vẹn |
| Stacking N-tier + elastic tether + hauling | "Chồng để với tới khớp + kéo bộ phận" | Dùng nguyên vẹn |
| Seesaw/τ + block[N] + button/bridge + drum_row | "Động cơ" của cỗ máy | Dùng nguyên vẹn |
| Renderer pastel ortho Three.js (#fffbf4/#2b283a) + chunk culling + fallback-2d | Diện mạo | Thêm "hiệu ứng thắp sáng" |
| 8-keyboard input (giảm về 2–4 người ở MVP) + gamepad + touch | Điều khiển | Dùng nguyên vẹn |
| WebAudio marimba/celesta (motif "cỗ máy chạy" + trống nhịp) | Âm thanh | Dùng nguyên vẹn |
| Bot-solver (chứng minh "1 người không dựng được, combo dựng được") | Kiểm chứng màn | Đổi bất biến sang "anti-craft" |
| 1–2 màn nghi thức (mẫu "cỗ máy đèn" + "con thú khổng lồ") | Nội dung demo | Ghép từ thư viện module |

### 4.2. CẮT (CUT) cho MVP — làm sau / không làm

| Cắt | Lý do | Có thể làm lại khi nào |
|:---|:---|:---|
| **Netcode v2 (prediction + rollback + host migration) + Supabase + SSE LAN** | 2–4 người *local/chung bàn phím* đủ cho demo; netcode là *rủi ro cao nhất*, không cần cho 1–2 màn single-player+bot | Sau khi demo "nghi thức" được xác nhận vui (P4) |
| **Boss (8 trùm + khiên Patronus + mirror-boss)** | Không liên quan "dựng nghi thức"; boss thuộc Sockbound, không thuộc *Ritual* | Không (khác hướng) |
| **Hardcore (AGENTS.md: Standing Death, Crumbling, No Dangling Jump, Giant Mountain)** | *Ritual* là game mới, tone "cozy creation", không phải "nguy hiểm hardcore" (xem §3.2) | Nếu sau này muốn "nghi thức khó" (opt-in) |
| **4 House Hogwarts + Forge + 3 Build (feather/anvil/gale) + Sock Points** | Hệ thống IP Harry Potter + meta progression — MVP là game *original*, bỏ hệ nhà, bỏ forge | Không (IP) / sau (meta) |
| **Campaign 44 màn + Grand Finale + seamless auto-advance** | 1–2 màn nghi thức đủ demo; campaign = scope creep (A1) | Sau khi 2–4 nghi thức mẫu xong |
| **Solo-bot behavior tree 12 năng lực (còi chỉ huy `Q`)** | MVP cần "1 + bot" tối thiểu; không cần cả 12 năng lực | Nâng cấp sau (giữ "bot giữ neo/bệ/giữ nhịp" tối thiểu) |
| **Daily seed + ghost replay + trophies + emote + lobby** | Là "retention hook" *vòng 2* (R3) — demo trước, retention sau | Sau MVP (khuyến nghị ngay vòng kế tiếp, vì là hook chính) |
| **zAxis3D / màn 2.5D (độ sâu ±250px) / boss arena** | Nghi thức MVP chạy trên mặt phẳng 2D (z=0) cho đơn giản | Nếu cần "con thú khổng lồ" có trục sâu |

> **Kết quả MVP:** 1–2 nghi thức (2–4 người + bot), dựng bằng *seesaw + block[N] + stacking + tether + drum* trên engine 60Hz có sẵn, vẽ bằng renderer pastel, nghe bằng marimba/celesta, và **bot-solver chứng minh "1 người không dựng được"**. Chơi được *offline/local* — chưa cần mạng.

### 4.3. Kịch bản theo tuần (6–8 tuần)

| Tuần | Mục tiêu | "Đón nhận xong (done)" | Rủi ro chính |
|:--:|:---|:---|:---|
| **W1** | Thiết kế cấu trúc `machine` (R1): `parts[]`, `running`, `goalSteps` đứng trên state schema có sẵn | Sơ đồ "cỗ máy đèn thành thị": 4 bộ phận (bập bênh=khớp, block[N]=trọng tâm, button=công tắc, drum=bộ đánh lửa) | R1 (cấu trúc goal state) |
| **W2** | Engine: bộ phận "dừng cả cỗ máy" + điều kiện "nghi thức thành" (R2) | Nghi thức chạy trên `src/core`, deterministic (3 seed → cùng tick thắng) | R2 |
| **W3** | Nghi thức #1 "Đèn thành thị" (2–4 người + bot) | Bot-solver pass 2 chiều (solo fail / combo pass) + người thật pass đầu ≤ 90s | Tuning nhịp |
| **W4** | Nghi thức #2 "Con thú khổng lồ thức giấc" (4 người, có stacking 3–4 tầng) | Bot-solver pass + không "chạy không" > 8s (rubric #4) | R1 (ghép bộ phận phức tạp hơn) |
| **W5** | Renderer: "hiệu ứng thắp sáng" khi nghi thức thành + hoạt ảnh cỗ máy | Nghi thức thành = cả diorama pastel "sáng lên" (PCFSoftShadow + EdgesGeometry giữ nguyên) | R3 (presentation) |
| **W6** | WebAudio: motif "cỗ máy chạy" (marimba) + nhịp nghi thức (celesta/timpani) | Nghe *dự báo* nhịp trước khi "đánh lửa" (Pillar 2 legibility + Pillar 3 cozy consequence) | — |
| **W7** | Playtest nội bộ 2–4 người + sửa "đọc được trong 3s" (Pillar 2) | Người lạ pass nghi thức #1 trong ≤ 60s mà không cần đọc hướng dẫn | L3 (role đọc được chưa) |
| **W8** | Đóng gói demo (local) + 2 nghi thức + bảng "mốc nghi thức" | **Playable demo 6–8 tuần hoàn thành** (1–2 màn, 2–4 người, offline) | Scope creep (A1) — *cắt bất cứ gì ngoài nghi thức + demo* |

### 4.4. Bảng tuning khởi điểm (cho engineer W1–W3)

> Đơn vị: px & tick (60Hz). Trị số *khởi điểm*, khóa bằng bot-solver trước khi vào demo (không "giả sử qua được" — đúng quy trình GDD §4.1).

**4.4.1. Cỗ máy nghi thức (machine / ritual)**
| Tham số | Giá trị khởi điểm | Ghi chú |
|:---|:---|:---|
| `machine.partCount` | 3–4 bộ phận | Cỗ máy = 3–4 primitive ghép lại (seesaw + block[N] + button + drum) |
| `machine.stepWindow` | ±8 tick | Cửa sổ "1 bộ phận đúng nhịp" trước khi bộ phận kế nhận xung |
| `machine.stepFail` | cả hội lùi 1 bộ phận (không chết) | Giữ "cozy consequence" (Pillar 3), không punish |
| `machine.igniteWindow` | 20 tick (giống `drum.windowTicks`) | "Bộ đánh lửa" = phiến nhịp trống V2, cùng primitive |
| `machine.igniteBy` | `team_size` (cần đủ người tì vai, dùng `block[N]` `reqPushers:"team_size"`) | Co giãn 2–4 người |
| `machine.goalSteps` | 2–3 mốc "thắp sáng" | Nghi thức thành = đủ mốc → event `ritual_complete` |

**4.4.2. Cỗ máy "thú khổng lồ" (nghi thức #2)**
| Tham số | Giá trị khởi điểm | Ghi chú |
|:---|:---|:---|
| `beast.stackHeight` | 3–4 tầng (dùng stacking có sẵn, kiểu `y=270`) | Đỉnh thú = cần tháp 3–4 người để với tới "khớp cuối" |
| `beast.tetherRest` | `140px` (giữ adaptive ledge slack có sẵn) | Kéo "bộ phận lưng/thân" vào khớp |
| `beast.limbTorque` | `τ` từ seesaw `torqueFactor 0.0048` (khớp tay/chân) | 1 người nặng làm bệ, 1 người nhẹ dậm (như bập bênh máy bắn) |

> Nguyên tắc: *mọi con số phải tham chiếu `tuningRef`* (kế thừa §5.5 GDD) — không có con số "cô lập". Nghi thức = *1 ý tưởng trung tâm* (rubric #3): "cùng đánh lửa cỗ máy", không nhồi 3 mechanic lạ.

### 4.5. Tiêu chí "demo thành công" (definition of done — MVP)

1. 2 nghi thức (2–4 người + bot) chạy trên `src/core`, **deterministic** (3 seed → cùng kết quả).
2. Bot-solver chứng minh **1 người KHÔNG dựng được** (anti-craft) và **combo đúng SỐ người Dựng được** (2 chiều, như `tests/maps_v2.test.cjs`).
3. Người lạ **pass nghi thức #1 ≤ 60s** mà không đọc hướng dẫn (Pillar 2 — "đọc được trong 3s").
4. Không có đoạn "chạy không" > 8s (rubric #4); mọi bẫy có *tick âm thanh dự báo* (Pillar 3 "vỡ mộng ngọt ngào" + phụ lục D GDD — âm thanh *dự báo*, không trừng phạt).
5. **Cắt sạch** netcode/rollback, boss, hardcore, house/forge, campaign, daily → demo chạy *offline/local* trên 1 màn hình, 2–4 người, pastel ortho + marimba/celesta.

---

## 5. Rủi ro thương hiệu / bản quyền (IP & Trademark)

> **Xác nhận: cả 3 hướng (A, B, C) đều ORIGINAL — không dùng nhân vật/thế giới/nhân vật IP có sẵn; chỉ lấy cảm hứng *cơ chế (genre mechanics)*, điều này được phép.**

| Hướng | IP? | Phân tích bản quyền |
|:---|:---|:---|
| (A) *Gust* (chaos-race) | ✅ Original | Chỉ mượn *loại game* (fall/race party). Không dùng "Fall Guys" nhân vật/thế giới. Tên "Gust" = tính chất, không trùng IP. |
| (B) *Ritual* (shared-craft) | ✅ Original | "Cùng dựng cỗ máy/thú khổng lồ để thắp sáng thành thị" là *thiết kế nguyên sinh* của team, không gắn bất kỳ thương hiệu/loại hình có bản quyền. "Con thú khổng lồ / nghi thức" = fantasy chung (không phải IP). |
| (C) *Crewe* (heist/crew) | ✅ Original | Chỉ mượn *loại game* (stealth co-op / heist). Không dùng nhân vật/hoàng gia/kịch bản heist có sẵn. "Vai trò bất đối xứng" = cơ chế genre (như It Takes Two), không phải nội dung của game đó. |

**Ràng buộc cụ thể:**
1. **KHÔNG dùng Harry Potter / Hogwarts / Dobby / vớ / nhà trường** trong game mới — đó là IP của Wizarding World (Warner). Sockbound hiện tại *đang dùng* IP này (rủi ro thương hiệu) → *Ritual/Gust/Crewe* **phải hoàn toàn bỏ thế giới & nhân vật HP** (mới "original" thật sự).
   - *Ngoại lệ:* cơ chế *genre* (puzzle vật lý, co-op, seesaw, stacking) KHÔNG được bảo hộ — chỉ "thế giới/nhân vật/tên gọi" mới có bản quyền. Việc "mượn cơ chế" của Pico Park / Moving In / Overcooked là **chuẩn trong ngành** (mechanics not copyrightable), nhưng **không được copy tên, art, âm thanh, nhân vật** của game nào.
2. **Tên "Ritual", "Gust", "Crewe"** chỉ là *tên nội bộ* — khi ra mắt phải kiểm tra *trademark* (tên game) trước khi đăng ký; hiện tại giữ làm "tên theo tính chất" nội bộ, chưa đăng ký thương hiệu.
3. **Rủi ro còn lại khi tích hợp:** nếu *Ritual* sau này được **gộp lại vào repo Sockbound hiện có** (vẫn dùng HP), phải *tách rõ "world/character IP" khỏi "game mới original"* để tránh "mê-ta IP". Khi chạy song song, không sửa/revert map HP của agent khác (AGENTS.md).

---

## 6. Định vị & Go-to-Market (khi demo *Ritual* đã được xác nhận vui)

> Mục này trả lời "bán cho ai, bán bằng câu nào, và giữ chân bằng gì" — tách khỏi §4 (cắt MVP). Chưa chạy cho tới khi có demo.

**Câu định vị (one-liner):**
> *"Cả 2–4 người của bạn cùng dựng một cỗ máy pastel khổng lồ và thắp sáng một thành thị — mỗi bộ phận cần đúng vai, thiếu 1 người là cỗ máy đứng im."*

- **Mạnh (điểm bán):** co-op *cần nhau thật sự* (không "chạy cùng nhau giẫm") + **nghi thức daily** (hôm nay thành thị nhận cỗ máy số N — cả hội thi "làm gọn/nhanh nhất") + **pastel cozy, dễ vào**.
- **Điểm khác với Sockbound (phải nói rõ khi marketing):** Sockbound = "cùng không chết dưới áp lực"; *Ritual* = "cùng dựng nên thứ gì đó". Cùng hạ tầng, **trục vui chơi khác hẳn** → đây là "thế hệ kế tiếp" chứ không phải "remake".
- **Channel / nhịp phát hành:**
  1. **Local-first (1–2 màn hình / 1 máy 2–8 người)** — đúng DNA party game (Switch-style), *không cần mạng* → rào cản vào thấp nhất, dễ demo tại sự kiện/bàn bạn bè (đúng "định nghĩa vui chơi" = xã hội).
  2. **Daily ritual (seeded)** là *trụ cột retention* (R3) — "cùng seed cho cả hội → thi đua" (L2), không phải "chơi hết campaign rồi hết".
  3. **Online co-op (netcode v2) là vòng 3, KHÔNG phải MVP** — chỉ bật khi demo local đã xác nhận; khi đó mới chạy prediction/rollback/host-migration (đã có trong spec §5 kiến trúc).
- **Anti-scope marketing (tránh A1):** *không hứa* "season, bảng xếp hạng toàn cầu, skin, grind" trong 12 tháng đầu — giữ "charming, không grind" (§7.6 GDD). Daily + cosmetic nhẹ là trần retention; thêm gì nữa là phạm Overcooked-vòng-2.

---

## 6.1. Lộ trình vòng 2–3 (sau MVP — để demo không chết sau 2 màn)

| Vòng | Nội dung | Dùng hạ tầng gì | Cắt gì |
|:--:|:---|:---|:---|
| **Vòng 2 (retention)** | Daily ritual (seeded, thi "nghi thức gọn nhất") + 3–4 nghi thức mẫu + điểm tự-so (fastest/cleanest run của chính hội) | `rng.js` (mulberry32 seed) + `thu viện module` GDD §7.1 + `scoring.js` | Không thêm bảng xếp hạng *toàn cầu* (tránh A1) |
| **Vòng 3 (social)** | Online co-op 2–4 người (prediction + rollback + host migration) + lobby chọn nghi thức | `src/net` (Netcode v2, spec §5) | Cắt Supabase "toàn cầu" nếu chưa cần; giữ LAN SSE trước |
| **Vòng 4 (content)** | Thư viện 8–12 nghi thức + "con thú" đa dạng + 1 màn relax | Thư viện module (đã có) + bot-solver gate | Không campaign 44 màn (đó là Sockbound, không phải *Ritual*) |

> Mỗi vòng chỉ mở khi vòng trước *pass* tiêu chí "demo thành công" (§4.5) — tránh scope creep (A1) đúng quy tắc "không bắt đầu MS(n+1) khi MS(n) chưa pass CI".

---

## 7. Kết luận & Bước tiếp theo (Next Steps)

1. **Quyết định:** Chọn **hướng (B) "shared-craft / Ritual"** — khác biệt nhất về co-op (cần nhau thật sự), hook retention tự nhiên nhất (nghi thức + daily seed), và tái dụng hạ tầng nhiều nhất (~70–80%).
2. **MVP 6–8 tuần:** 1–2 nghi thức (2–4 người), dựng từ *seesaw + block[N] + stacking + tether + drum* trên engine 60Hz có sẵn; renderer pastel + WebAudio + 8-key input giữ nguyên; **CẮT** netcode/rollback, boss, hardcore, house/forge, campaign, daily (vòng 2).
3. **Viết mới (3 hệ thống, theo thứ tự rủi ro):** (R1) `machine` (cỗ máy/động cơ) → (R2) `ritual` (goal state/nghi thức) → (R3) vòng lặp "nghi thức daily + so với hội". Mỗi hệ thống **đứng trên cùng state schema** để không phá deterministic (yếu tố sống còn cho netcode sau này).
4. **Bot-solver gate (CI):** mọi "nghi thức" mới phải pass *anti-craft 2 chiều* — "1 người không dựng được (fail)" + "combo N người dựng được (pass)" + "3 seed khác nhau cùng kết quả (deterministic)". (Kế thừa quy trình `tools/bot-solver` + `tests/` hiện có.)
5. **Rủi ro thương hiệu:** 3 hướng đều original; bỏ hoàn toàn thế giới/nhân vật Harry Potter; chỉ giữ "cơ chế genre" (được phép). Kiểm tra *trademark* tên game trước khi ra mắt.

> **Tuyên bố ngắn nhất:** *"Ritual" = Pico Park (vật lý co-op) × It Takes Two (cần nhau thật sự) × Monument Valley (pastel ortho), nhưng vui đến từ **cùng dựng nên một nghi thức** chứ không phải **cùng không chết** — và nó chạy trên đúng hạ tầng 60Hz/rollback/pastel team đã có.*

---
*Tài liệu định hướng sản phẩm — NEW_GAME_MARKET.md. Không sửa file nào khác trong repo. Mọi kết luận thị trường là lập luận định tính, không phải số liệu bịa.*
