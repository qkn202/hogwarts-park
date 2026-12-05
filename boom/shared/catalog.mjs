// HOGWARTS BOOM ONLINE — Characters, Items, Modes & Balance Constants (Shared ESM)

export const GRID_W = 15;
export const GRID_H = 13;
export const MEGA_GRID_W = 31;
export const MEGA_GRID_H = 25;
export const MAX_ROYALE_PLAYERS = 20;
export const TILE_PX = 40; // Classic Boom Online 40x40px tile scale!
export const TOP_PAD = 24; // Overhead margin so row y=0 roofs/tents NEVER clip!
export const ARENA_W = GRID_W * TILE_PX; // 600px
export const ARENA_H = GRID_H * TILE_PX; // 520px
export const CANVAS_W = ARENA_W;         // 600px
export const CANVAS_H = ARENA_H + TOP_PAD; // 544px

export const TILE = Object.freeze({
  EMPTY: 0,
  SOLID: 1,
  SOFT: 2,
  SOFT_ALT: 3,
  BUSH: 4,
  CONV_R: 5,
  CONV_L: 6,
  CONV_U: 7,
  CONV_D: 8,
  FLOO_A: 9,
  FLOO_B: 10,
  SUDDEN: 11,
  REINFORCED: 12,         // 'R' — Tường Đá/Sắt Gia Cố 2 HP
  REINFORCED_CRACKED: 13, // 'r' — Tường Gia Cố Đã Nứt 1 HP
  EXPLOSIVE: 14,          // 'X' — Thùng Thuốc Nổ / Pháo Weasley nổ dây chuyền 3 ô
  ICE_WALL: 15,           // 'I' — Tường Băng Glacius vỡ tan thành sàn băng trơn
  ICE_FLOOR: 16,          // '~' — Sàn Băng Trơn tăng tốc lướt
  MAGIC_WALL: 17,         // 'M' — Rào Pha Lê Phép Thuật: chặn người nhưng tia nước xuyên thẳng qua
  BUMPER: 18              // 'U' — Trụ Đệm Bludger: bất tử, bật ngược 180° bóng đá trượt & phi tiêu
});

export const WALL_CATALOG = Object.freeze([
  {
    id: 'reinforced',
    tile: TILE.REINFORCED,
    crackedTile: TILE.REINFORCED_CRACKED,
    code: 'R',
    name: 'Tường Đá Gia Cố',
    short: '2 HP · Phá vỡ rơi vật phẩm 100%',
    desc: 'Tường đá bọc sắt chịu 2 đợt tia nước: lần 1 nứt vỡ, lần 2 sập hẳn và chắc chắn rơi vật phẩm!',
    color: '#64748b'
  },
  {
    id: 'explosive',
    tile: TILE.EXPLOSIVE,
    code: 'X',
    name: 'Thùng Pháo Weasley',
    short: 'Nổ dây chuyền chữ thập 3 ô',
    desc: 'Trúng tia nước sẽ kích nổ ngay lập tức theo hình chữ thập tầm 3 ô và tạo chuỗi nổ dây chuyền!',
    color: '#ef4444'
  },
  {
    id: 'ice_wall',
    tile: TILE.ICE_WALL,
    floorTile: TILE.ICE_FLOOR,
    code: 'I',
    name: 'Tường Băng Glacius',
    short: 'Tan thành Sàn Băng Trơn (+tốc)',
    desc: 'Vỡ tan thành sàn băng trơn giúp phù thủy chạy nhanh +24% và bóng nước đá trượt nhanh +30%!',
    color: '#38bdf8'
  },
  {
    id: 'magic_wall',
    tile: TILE.MAGIC_WALL,
    code: 'M',
    name: 'Rào Pha Lê Phép Thuật',
    short: 'Chặn người · Tia nước xuyên qua',
    desc: 'Chặn bước đi phù thủy và bóng trượt nhưng tia nước phép thuật xuyên thẳng qua không hề bị cản!',
    color: '#a855f7'
  },
  {
    id: 'bumper',
    tile: TILE.BUMPER,
    code: 'U',
    name: 'Trụ Đệm Bludger',
    short: 'Bất tử · Bật ngược 180° bóng & tiêu',
    desc: 'Trụ đệm bất tử chặn tia nước và bật ngược 180° cả bóng đá trượt lẫn phi tiêu phép thuật!',
    color: '#f59e0b'
  }
]);

export const ULTIMATE_ARCHETYPES = Object.freeze({
  apparate: Object.freeze({
    id: 'apparate',
    name: 'Độn Thổ',
    cooldown: 14,
    color: '#a855f7',
    desc: 'Dịch chuyển tức thời 3–4 ô xuyên tường & bom kèm khiên bất tử ngắn.'
  }),
  patronus: Object.freeze({
    id: 'patronus',
    name: 'Thần Hộ Mệnh',
    cooldown: 15,
    color: '#38bdf8',
    desc: 'Sóng bạc đẩy văng mọi bom xung quanh ra xa, giải băng & bất tử 1.1s.'
  }),
  protego: Object.freeze({
    id: 'protego',
    name: 'Khiên Protego',
    cooldown: 16,
    color: '#22d3ee',
    desc: 'Tạo ngay +1 Khiên Phép bảo hộ (tối đa 2) chặn 1 đòn nổ hoặc phi tiêu.'
  }),
  fiendfyre: Object.freeze({
    id: 'fiendfyre',
    name: 'Lửa Quỷ 8 Hướng',
    cooldown: 16,
    color: '#f97316',
    desc: 'Đặt hoặc cường hóa bom siêu cấp nổ 8 hướng (+ & ×) với tầm nổ +2!'
  }),
  leviosa: Object.freeze({
    id: 'leviosa',
    name: 'Ném Phép & Bứt Tốc',
    cooldown: 13,
    color: '#facc15',
    desc: 'Ném bom bay 4 ô vượt tường gây choáng địch kèm tăng tốc +28% trong 2.2s!'
  })
});

function makeUltimate(archetypeId, name, shortName, desc) {
  const base = ULTIMATE_ARCHETYPES[archetypeId];
  return Object.freeze({
    id: base.id,
    name,
    shortName,
    cooldown: base.cooldown,
    color: base.color,
    desc: desc || base.desc
  });
}

export const CHARACTERS = Object.freeze([
  {
    id: 'harry',
    name: 'Harry · Gryffindor',
    shortName: 'Harry',
    house: 'Gryffindor',
    role: 'Cân Bằng (kiểu Bé Bỏng)',
    primary: '#c92a2a',
    secondary: '#facc15',
    hair: '#221814',
    skin: '#f6cba4',
    glasses: true,
    start: { bombs: 2, power: 2, speed: 5, needle: 0, dart: 0, kick: false },
    max: { bombs: 7, power: 8, speed: 8 },
    perk: 'Khởi đầu 2 bóng tia 2 chuẩn mực, trần chỉ số 7/8/8 cực cân bằng!',
    ultimate: makeUltimate('patronus', 'Thần Hộ Mệnh Hươu', 'Hộ Mệnh', 'Triệu hồi Hươu bạc đẩy bật mọi bom quanh thân, xóa băng & bất tử 1.1s!')
  },
  {
    id: 'hermione',
    name: 'Hermione · Gryffindor',
    shortName: 'Hermione',
    house: 'Gryffindor',
    role: 'Tia Dài (kiểu Mắt Biếc)',
    primary: '#a61e4d',
    secondary: '#fde047',
    hair: '#6b3f23',
    skin: '#f7cfb0',
    glasses: false,
    start: { bombs: 1, power: 3, speed: 6, needle: 0, dart: 0, kick: false },
    max: { bombs: 6, power: 8, speed: 7 },
    perk: 'Tia nước khởi đầu 3 ô kèm tốc chạy 6 — càn quét hành lang cực sớm!',
    ultimate: makeUltimate('protego', 'Protego Maxima', 'Protego', 'Dựng ngay +1 Khiên Phép bảo hộ (tối đa 2) hấp thụ trọn vẹn tia nổ hoặc phi tiêu!')
  },
  {
    id: 'ron',
    name: 'Ron · Gryffindor',
    shortName: 'Ron',
    house: 'Gryffindor',
    role: 'Đa Bóng (kiểu Mật Ngọt)',
    primary: '#d9480f',
    secondary: '#ffd43b',
    hair: '#d95b1e',
    skin: '#f8d2b4',
    glasses: false,
    start: { bombs: 3, power: 1, speed: 5, needle: 0, dart: 0, kick: false },
    max: { bombs: 7, power: 7, speed: 8 },
    perk: 'Đặt ngay 3 Bóng Nước từ giây đầu, áp đảo mở hộp và vây góc sớm!',
    ultimate: makeUltimate('leviosa', 'Cú Ném Bóng Phép', 'Ném Phép', 'Wingardium Leviosa ném bóng bay 4 ô vượt tường gây choáng & tăng tốc +28%!')
  },
  {
    id: 'draco',
    name: 'Draco · Slytherin',
    shortName: 'Draco',
    house: 'Slytherin',
    role: 'Siêu Tốc (kiểu Khò Khò)',
    primary: '#166534',
    secondary: '#cbd5e1',
    hair: '#f3e59e',
    skin: '#f7d8c1',
    glasses: false,
    start: { bombs: 1, power: 1, speed: 7, needle: 0, dart: 0, kick: false },
    max: { bombs: 6, power: 7, speed: 9 },
    perk: 'Tốc chạy khởi đầu 7 cao nhất trường, lả lướt vượt mặt né tia!',
    ultimate: makeUltimate('fiendfyre', 'Hắc Ám Khai Hỏa', 'Khai Hỏa', 'Đặt hoặc cường hóa bom siêu cấp nổ 8 hướng (+ & ×) với tầm nổ +2!')
  },
  {
    id: 'luna',
    name: 'Luna · Ravenclaw',
    shortName: 'Luna',
    house: 'Ravenclaw',
    role: 'Bậc Thầy Kim Chích',
    primary: '#1d4ed8',
    secondary: '#93c5fd',
    hair: '#f7e6a1',
    skin: '#f9d8c0',
    glasses: true,
    specColors: true,
    start: { bombs: 1, power: 2, speed: 5, needle: 1, dart: 1, kick: false },
    max: { bombs: 5, power: 7, speed: 7 },
    perk: 'Có sẵn 1 Kim Chích thoát bóng + 1 Phi Tiêu & tia nước 2 ô từ đầu trận!',
    ultimate: makeUltimate('apparate', 'Bước Chân Linh Hồn', 'Linh Hồn', 'Lướt độn thổ 3–4 ô xuyên tường & bom kèm bất tử ngắn thoát mọi vòng vây!')
  },
  {
    id: 'hagrid',
    name: 'Hagrid · Người Giữ Khóa',
    shortName: 'Hagrid',
    house: 'Hogwarts',
    role: 'Đá Bom & Hỏa Lực Mạnh',
    primary: '#6b4226',
    secondary: '#f59e0b',
    hair: '#2b1b12',
    skin: '#efc09b',
    beard: true,
    start: { bombs: 2, power: 2, speed: 4, needle: 0, dart: 0, kick: true },
    max: { bombs: 6, power: 9, speed: 7 },
    perk: 'Có sẵn Găng Đá Bom + 2 bóng tia 2, tối đa vươn tới tia 9 cực uy lực!',
    ultimate: makeUltimate('leviosa', 'Sức Mạnh Khổng Lồ', 'Khổng Lồ', 'Ném phăng bóng nước bay 4 ô vượt tường gây choáng địch & lao tới +28% tốc!')
  },
  {
    id: 'neville',
    name: 'Neville · Gryffindor',
    shortName: 'Neville',
    house: 'Gryffindor',
    role: 'Kiên Cường · Kim Chích',
    primary: '#b91c1c',
    secondary: '#fbbf24',
    hair: '#5c3c28',
    skin: '#f6ceb0',
    glasses: false,
    start: { bombs: 1, power: 2, speed: 5, needle: 1, dart: 0, kick: false },
    max: { bombs: 7, power: 7, speed: 8 },
    perk: 'Sẵn 1 Kim Chích bảo hộ cùng trần chỉ số 7/7/8 bền bỉ về cuối trận!',
    ultimate: makeUltimate('protego', 'Kiếm Gryffindor', 'Thánh Kiếm', 'Rút Kiếm Gryffindor nhận ngay +1 Khiên Phép (tối đa 2) che chắn đòn hiểm!')
  },
  {
    id: 'ginny',
    name: 'Ginny · Gryffindor',
    shortName: 'Ginny',
    house: 'Gryffindor',
    role: 'Truy Thủ Quidditch #7',
    primary: '#dc2626',
    secondary: '#facc15',
    hair: '#e85d1a',
    skin: '#f9d4b8',
    glasses: false,
    start: { bombs: 1, power: 2, speed: 6, needle: 0, dart: 0, kick: false },
    max: { bombs: 6, power: 7, speed: 9 },
    perk: 'Tốc độ Truy Thủ Quidditch cực bén kèm tia nước khởi đầu 2 ô!',
    ultimate: makeUltimate('leviosa', 'Bùa Dơi Ma Quỷ', 'Dơi Ma Quỷ', 'Tung bóng phép bay 4 ô vượt tường làm choáng địch và bứt tốc Truy Thủ +28%!')
  },
  {
    id: 'cedric',
    name: 'Cedric · Hufflepuff',
    shortName: 'Cedric',
    house: 'Hufflepuff',
    role: 'Quán Quân Tam Pháp Thuật',
    primary: '#ca8a04',
    secondary: '#1f2937',
    hair: '#6b442a',
    skin: '#f6d1b6',
    glasses: false,
    start: { bombs: 2, power: 2, speed: 6, needle: 0, dart: 0, kick: false },
    max: { bombs: 6, power: 7, speed: 8 },
    perk: 'Khởi đầu 2 bóng tia 2 cùng tốc chạy 6 chuẩn Quán Quân Tam Pháp Thuật!',
    ultimate: makeUltimate('patronus', 'Ánh Sáng Tam Pháp', 'Tam Pháp', 'Tỏa sóng ánh sáng đẩy văng mọi bom quanh người, giải băng & bất tử 1.1s!')
  },
  {
    id: 'cho',
    name: 'Cho · Ravenclaw',
    shortName: 'Cho',
    house: 'Ravenclaw',
    role: 'Tầm Thủ Ravenclaw',
    primary: '#1d4ed8',
    secondary: '#93c5fd',
    hair: '#1c1c28',
    skin: '#f9d8c4',
    glasses: false,
    start: { bombs: 1, power: 1, speed: 6, needle: 0, dart: 2, kick: false },
    max: { bombs: 6, power: 6, speed: 9 },
    perk: 'Lướt nhanh như Tầm Thủ và có sẵn 2 Phi Tiêu bắn tỉa & cứu bồ từ xa!',
    ultimate: makeUltimate('patronus', 'Thiên Nga Hộ Mệnh', 'Thiên Nga', 'Thiên Nga bạc quét bật toàn bộ bom xung quanh, xóa làm chậm & bất tử 1.1s!')
  },
  {
    id: 'fred',
    name: 'Fred · Pháo Thủ Weasley',
    shortName: 'Fred',
    house: 'Gryffindor',
    role: 'Bậc Thầy Bẫy Bóng',
    primary: '#6d28d9',
    secondary: '#fb923c',
    hair: '#ea580c',
    skin: '#f8d2b4',
    glasses: false,
    start: { bombs: 2, power: 1, speed: 6, needle: 0, dart: 0, kick: false },
    max: { bombs: 9, power: 6, speed: 8 },
    perk: 'Chủ tiệm Phù Thủy Quậy: tốc chạy 6 và đặt tối đa tới 9 Bóng Nước kín sân!',
    ultimate: makeUltimate('fiendfyre', 'Pháo Hoa Weasley', 'Pháo Hoa', 'Kích hoạt Pháo Hoa Rồng nổ tung 8 hướng (+ & ×) tăng +2 tầm cực đã mắt!')
  },
  {
    id: 'george',
    name: 'George · Tiệm Quậy Weasley',
    shortName: 'George',
    house: 'Gryffindor',
    role: 'Vua Đá Bom Tốc Độ',
    primary: '#15803d',
    secondary: '#fb923c',
    hair: '#ea580c',
    skin: '#f8d2b4',
    glasses: false,
    start: { bombs: 1, power: 2, speed: 5, needle: 0, dart: 0, kick: true },
    max: { bombs: 8, power: 7, speed: 8 },
    perk: 'Có sẵn Găng Đá Bom từ giây đầu, tối đa 8 bóng phối hợp Trụ Đệm cực hiểm!',
    ultimate: makeUltimate('fiendfyre', 'Đầm Lầy Pháo Nổ', 'Pháo Nổ', 'Đặt hoặc cường hóa bom pháo nổ 8 hướng (+ & ×) với sức công phá +2 tầm!')
  },
  {
    id: 'dumbledore',
    name: 'Dumbledore · Hiệu Trưởng',
    shortName: 'Dumbledore',
    house: 'Hogwarts',
    role: 'Đại Pháp Sư · Đũa Cơm Nguội',
    primary: '#4338ca',
    secondary: '#fde047',
    hair: '#e2e8f0',
    skin: '#f7d6be',
    glasses: true,
    beard: true,
    tallHat: true,
    start: { bombs: 1, power: 4, speed: 5, needle: 0, dart: 0, kick: false },
    max: { bombs: 5, power: 9, speed: 7 },
    perk: 'Đũa Cơm Nguội khởi đầu tia 4 ô dài nhất trường, vươn tới cực đại 9 ô!',
    ultimate: makeUltimate('apparate', 'Phượng Hoàng Độn Thổ', 'Phượng Hoàng', 'Bùng lửa Fawkes độn thổ 3–4 ô xuyên tường & bom kèm bất tử ngắn!')
  },
  {
    id: 'snape',
    name: 'Snape · Bậc Thầy Độc Dược',
    shortName: 'Snape',
    house: 'Slytherin',
    role: 'Độc Dược & Phi Tiêu',
    primary: '#1e293b',
    secondary: '#34d399',
    hair: '#111827',
    skin: '#f5e1d4',
    glasses: false,
    start: { bombs: 1, power: 3, speed: 5, needle: 0, dart: 1, kick: false },
    max: { bombs: 6, power: 8, speed: 7 },
    perk: 'Tia phép dài 3 ô sắc lẹm cùng 1 Phi Tiêu kết liễu chuẩn xác!',
    ultimate: makeUltimate('protego', 'Bế Quan Bí Thuật', 'Bế Quan', 'Vận Bế Quan Trí Thuật tạo +1 Khiên Phép (tối đa 2) hóa giải đòn tấn công!')
  },
  {
    id: 'mcgonagall',
    name: 'McGonagall · Biến Hình',
    shortName: 'McGonagall',
    house: 'Gryffindor',
    role: 'Giáo Sư Biến Hình',
    primary: '#166534',
    secondary: '#dc2626',
    hair: '#cbd5e1',
    skin: '#f5d2bc',
    glasses: true,
    tallHat: true,
    start: { bombs: 2, power: 2, speed: 5, needle: 1, dart: 0, kick: false },
    max: { bombs: 5, power: 8, speed: 7 },
    perk: 'Khởi đầu 2 bóng tia 2 kèm sẵn 1 Kim Chích tự giải vây chuẩn mực!',
    ultimate: makeUltimate('protego', 'Biến Hình Hộ Giáp', 'Hộ Giáp', 'Triệu hồi hộ giáp đá Hogwarts nhận +1 Khiên Phép (tối đa 2) cực vững!')
  },
  {
    id: 'dobby',
    name: 'Dobby · Gia Tinh Tự Do',
    shortName: 'Dobby',
    house: 'Hogwarts',
    role: 'Siêu Lướt Độn Thổ',
    primary: '#b45309',
    secondary: '#fde047',
    hair: '#eab89a',
    skin: '#f2be9f',
    glasses: false,
    smallElf: true,
    start: { bombs: 1, power: 1, speed: 6, needle: 1, dart: 0, kick: false },
    max: { bombs: 6, power: 6, speed: 9 },
    perk: 'Thân hình nhỏ gọn, tốc độ tối đa 9 + 1 Kim Chích bảo vệ chiếc tất!',
    ultimate: makeUltimate('apparate', 'Độn Thổ Gia Tinh', 'Độn Thổ', 'Búng tay độn thổ gia tinh 3–4 ô xuyên mọi tường & bom kèm bất tử ngắn!')
  },
  {
    id: 'sirius',
    name: 'Sirius · Hội Phượng Hoàng',
    shortName: 'Sirius',
    house: 'Gryffindor',
    role: 'Chiến Binh Xung Kích',
    primary: '#374151',
    secondary: '#b91c1c',
    hair: '#261e1c',
    skin: '#f3cbb0',
    glasses: false,
    start: { bombs: 1, power: 2, speed: 6, needle: 0, dart: 0, kick: true },
    max: { bombs: 6, power: 7, speed: 8 },
    perk: 'Tốc chạy nhanh 6 + sẵn Găng Đá Bom càn lướt mọi chiến tuyến!',
    ultimate: makeUltimate('patronus', 'Chó Mực Hộ Mệnh', 'Chó Mực', 'Xung kích đẩy văng mọi bóng nước quanh thân, giải làm chậm & bất tử 1.1s!')
  },
  {
    id: 'tonks',
    name: 'Tonks · Thần Sáng',
    shortName: 'Tonks',
    house: 'Hufflepuff',
    role: 'Thần Sáng Đa Năng',
    primary: '#db2777',
    secondary: '#38bdf8',
    hair: '#ff5e9c',
    skin: '#f8d3bc',
    glasses: false,
    start: { bombs: 1, power: 1, speed: 6, needle: 1, dart: 1, kick: false },
    max: { bombs: 5, power: 6, speed: 8 },
    perk: 'Tốc chạy 6 + đầy đủ 1 Kim Chích & 1 Phi Tiêu chuẩn Thần Sáng cơ động!',
    ultimate: makeUltimate('leviosa', 'Đột Kích Biến Hình', 'Đột Kích', 'Biến hình ném bom 4 ô vượt tường gây choáng địch kèm bứt tốc +28%!')
  },
  {
    id: 'bellatrix',
    name: 'Bellatrix · Hắc Ám',
    shortName: 'Bellatrix',
    house: 'Slytherin',
    role: 'Hỏa Lực Cuồng Bạo',
    primary: '#312e81',
    secondary: '#c4b5fd',
    hair: '#18181b',
    skin: '#f6ded4',
    glasses: false,
    start: { bombs: 2, power: 3, speed: 4, needle: 0, dart: 0, kick: false },
    max: { bombs: 7, power: 9, speed: 7 },
    perk: 'Khởi đầu áp đảo với 2 Bóng Nước tia 3 ô — càn quét góc cực rát!',
    ultimate: makeUltimate('fiendfyre', 'Lửa Quỷ Fiendfyre', 'Fiendfyre', 'Giải phóng Lửa Quỷ nổ tung 8 hướng (+ & ×) với tầm nổ +2 hủy diệt!')
  },
  {
    id: 'newt',
    name: 'Newt · Sinh Vật Huyền Bí',
    shortName: 'Newt',
    house: 'Hufflepuff',
    role: 'Nhà Sinh Vật Huyền Bí',
    primary: '#0f766e',
    secondary: '#facc15',
    hair: '#9a4f2c',
    skin: '#f7d2b8',
    glasses: false,
    start: { bombs: 2, power: 2, speed: 5, needle: 0, dart: 1, kick: false },
    max: { bombs: 6, power: 7, speed: 8 },
    perk: 'Mang vali phép với 2 Bóng Nước tia 2 và sẵn 1 Phi Tiêu chi viện!',
    ultimate: makeUltimate('apparate', 'Chui Va-li Phép', 'Va-li Phép', 'Lách qua va-li dịch chuyển 3–4 ô xuyên tường & bom kèm bất tử ngắn!')
  }
]);

const charByIdMap = Object.create(null);
for (const c of CHARACTERS) charByIdMap[c.id] = c;
export const CHAR_BY_ID = Object.freeze(charByIdMap);

export const ITEMS = Object.freeze({
  bomb: {
    id: 'bomb',
    name: '+Bóng Nước',
    color: '#38bdf8',
    weight: 26
  },
  power: {
    id: 'power',
    name: '+Độ Dài Tia',
    color: '#facc15',
    weight: 26
  },
  speed: {
    id: 'speed',
    name: 'Giày Chổi',
    color: '#4ade80',
    weight: 22
  },
  max_power: {
    id: 'max_power',
    name: 'Bình Cực Đại',
    color: '#ef4444',
    weight: 5
  },
  kick: {
    id: 'kick',
    name: 'Găng Đá Bom',
    color: '#fb923c',
    weight: 10
  },
  needle: {
    id: 'needle',
    name: 'Kim Chích [E]',
    color: '#f472b6',
    weight: 10
  },
  dart: {
    id: 'dart',
    name: 'Phi Tiêu [Q]',
    color: '#c084fc',
    weight: 8
  },
  mount: {
    id: 'mount',
    name: 'Thú Cưỡi Phép',
    color: '#fde047',
    weight: 7
  },
  glove: {
    id: 'glove',
    name: 'Găng Ném Bóng',
    color: '#f59e0b',
    weight: 8
  },
  shield: {
    id: 'shield',
    name: 'Khiên Phép',
    color: '#22d3ee',
    weight: 7
  },
  remote: {
    id: 'remote',
    name: 'Bom Điều Khiển [X]',
    color: '#e879f9',
    weight: 7
  }
});

export const ITEM_LIST = Object.freeze(Object.values(ITEMS));

export const BOSSES = Object.freeze([
  Object.freeze({
    id: 'basilisk',
    name: 'Tử Xà Basilisk',
    emoji: '🐍',
    hp: 24,
    defaultMapIndex: 3,
    color: '#22c55e',
    desc: 'Phun bóng độc & trườn phá tường, nổi giận dưới 50% HP!'
  }),
  Object.freeze({
    id: 'dementor',
    name: 'Giám Ngục Dementor',
    emoji: '👻',
    hp: 26,
    defaultMapIndex: 4,
    color: '#38bdf8',
    desc: 'Sương băng tạo sàn trơn làm chậm & độn thổ băng giá pha 2!'
  }),
  Object.freeze({
    id: 'horntail',
    name: 'Rồng Đuôi Gai Hungary',
    emoji: '🐉',
    hp: 28,
    defaultMapIndex: 6,
    color: '#f97316',
    desc: 'Khạc tia lửa dọc hàng dài & thả thùng pháo nổ dây chuyền!'
  }),
  Object.freeze({
    id: 'voldemort',
    name: 'Chúa Tể Voldemort',
    emoji: '⚡',
    hp: 32,
    defaultMapIndex: 7,
    color: '#a855f7',
    desc: 'Độn thổ Avada Kedavra chữ thập & cầu phép hắc ám pha 2!'
  })
]);

const bossByIdMap = Object.create(null);
for (const b of BOSSES) bossByIdMap[b.id] = b;
export const BOSS_BY_ID = Object.freeze(bossByIdMap);

export function getDefaultBossForMap(mapIndex) {
  const idx = Number(mapIndex);
  if (idx === 3) return 'basilisk';
  if (idx === 4 || idx === 5) return 'dementor';
  if (idx === 0 || idx === 6) return 'horntail';
  if (idx === 1 || idx === 2 || idx === 7) return 'voldemort';
  return 'basilisk';
}

export const EMOTES = Object.freeze([
  Object.freeze({ id: 'sos', label: 'Cứu tôi!', text: 'Cứu tôi!', emoji: '🆘', color: '#ef4444' }),
  Object.freeze({ id: 'haha', label: 'Haha!', text: 'Haha!', emoji: '😂', color: '#facc15' }),
  Object.freeze({ id: 'warn', label: 'Coi chừng!', text: 'Coi chừng!', emoji: '⚠️', color: '#f97316' }),
  Object.freeze({ id: 'gg', label: 'Đỉnh quá!', text: 'Đỉnh quá!', emoji: '🔥', color: '#38bdf8' })
]);

const emoteByIdMap = Object.create(null);
for (const e of EMOTES) emoteByIdMap[e.id] = e;
export const EMOTE_BY_ID = Object.freeze(emoteByIdMap);

export const MOUNTS = Object.freeze([
  { id: 'owl', name: 'Cú Tuyết Hedwig', bonusSpeed: 1.0, color: '#f8fafc' },
  { id: 'broom', name: 'Chổi Mini Tia Chớp', bonusSpeed: 1.5, color: '#b45309' },
  { id: 'niffler', name: 'Niffler Siêu Tốc', bonusSpeed: 1.2, color: '#27272a' }
]);

export const GAME_MODES = Object.freeze({
  ffa: { id: 'ffa', name: 'Đấu Tự Do (4 Người)', desc: 'Mỗi phù thủy một chiến tuyến — sống sót cuối cùng thắng!' },
  team: { id: 'team', name: 'Chia Đội 2v2 (Cứu Bồ)', desc: '2 Nhà hợp sức! Chạm đồng đội trong Bóng Nước để cứu sống!' },
  boss: { id: 'boss', name: 'Săn Trùm Tử Xà (Co-op)', desc: 'Cùng đồng đội hạ Trùm Tử Xà Basilisk 3×3 khổng lồ!' },
  royale: { id: 'royale', name: 'Đại Chiến 20 Người (Mega)', desc: 'Đấu trường khổng lồ 31×25 cho 20 phù thủy Hogwarts — sống sót cuối cùng vô địch!' },
  adventure: { id: 'adventure', name: 'Phiêu Lưu 777 Màn (Solo)', desc: 'Chơi 1 mình vượt 777 tầng Hogwarts — diệt quái, tìm cổ vật, đấu 4 Đại Trùm & chọn bùa nâng cấp!' }
});
