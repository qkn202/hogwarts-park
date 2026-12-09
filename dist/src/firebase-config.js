// HOGWARTS BOOM ONLINE — Firebase & Remote Server Configuration (Drop-In Ready)
// Điền thông tin firebaseConfig của dự án Firebase (vd: hpvn-archive.net) vào bên dưới
// để bật chế độ Phòng Online nhiều người chơi xuyên mạng (4G/5G/Wi-Fi khác vị trí) trên hosting tĩnh.
//
// Khuyến nghị bật Firebase Realtime Database (điền `databaseURL`) để có kết nối WebSocket trực tiếp
// ~30-60ms, tự dọn phòng khi thoát trình duyệt (`onDisconnect`) và xuyên mọi loại NAT/tường lửa.
// Nếu dự án chỉ bật Cloud Firestore (không điền `databaseURL`), game sẽ tự động dùng
// Firestore (Sảnh + Signaling) kết hợp WebRTC DataChannel 30Hz (có tự động fallback Firestore).
//
// Ngoài ra, trang nhúng (vd: hpvn-archive.net) có thể tiêm trực tiếp qua biến toàn cục:
//   window.HOGWARTS_BOOM_FIREBASE_CONFIG = { apiKey: '...', databaseURL: '...', projectId: '...' };

export const FIREBASE_SDK_VERSION = '11.6.1';
export const FIREBASE_ROOM_ROOT = 'hogwarts_boom_rooms';

export const FIREBASE_CONFIG = {
  apiKey: '',
  authDomain: '',
  databaseURL: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
};

const STORAGE_KEY = 'hogwarts_boom_firebase_cfg_v1';

function cleanStr(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || /^YOUR_|^<|^\.\.\.$|^REPLACE_/i.test(trimmed)) return '';
  return trimmed;
}

function normalizeConfigObject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const apiKey = cleanStr(raw.apiKey);
  const projectId = cleanStr(raw.projectId);
  const databaseURL = cleanStr(raw.databaseURL);
  if (!apiKey || (!projectId && !databaseURL)) return null;
  return {
    apiKey,
    authDomain: cleanStr(raw.authDomain) || (projectId ? `${projectId}.firebaseapp.com` : ''),
    databaseURL,
    projectId,
    storageBucket: cleanStr(raw.storageBucket),
    messagingSenderId: cleanStr(raw.messagingSenderId),
    appId: cleanStr(raw.appId)
  };
}

export function resolveFirebaseConfig() {
  // 1. Runtime global injection (cho phép hpvn-archive.net truyền config sẵn vào iframe/trang)
  let raw = null;
  try {
    if (typeof window !== 'undefined' && window.HOGWARTS_BOOM_FIREBASE_CONFIG) {
      raw = window.HOGWARTS_BOOM_FIREBASE_CONFIG;
    }
  } catch (_) {}

  // 2. Hardcoded file config (điền trực tiếp trong boom/src/firebase-config.js)
  if (!normalizeConfigObject(raw)) {
    raw = FIREBASE_CONFIG;
  }

  // 3. Optional localStorage override (tiện thử nghiệm nhanh mà không cần sửa file)
  if (!normalizeConfigObject(raw)) {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) raw = JSON.parse(saved);
      }
    } catch (_) {}
  }

  const config = normalizeConfigObject(raw);
  if (!config) {
    return { enabled: false, transportMode: null, config: null };
  }
  const transportMode = config.databaseURL ? 'rtdb' : 'firestore';
  return { enabled: true, transportMode, config };
}

export function resolveRemoteServerOrigin() {
  try {
    if (typeof window !== 'undefined') {
      if (typeof window.HOGWARTS_BOOM_SERVER === 'string' && /^https?:\/\//i.test(window.HOGWARTS_BOOM_SERVER.trim())) {
        return window.HOGWARTS_BOOM_SERVER.trim().replace(/\/+$/, '');
      }
      if (typeof location !== 'undefined' && location.search) {
        const q = new URLSearchParams(location.search).get('server');
        if (q && /^https?:\/\//i.test(q.trim())) {
          return q.trim().replace(/\/+$/, '');
        }
      }
    }
  } catch (_) {}
  return '';
}
