'use strict';

// ============================================================================
// HOGWARTS 3D TOY-DIORAMA RENDERER v2.0 (AAA Indie Visual Overhaul)
// - ACESFilmic ToneMapping + SRGBColorSpace + 2048px PCFShadowMap
// - Procedural PBR Stone Masonry & Bespoke 7-Room Floor Textures + BumpMaps
// - Detailed 3D Castle Furniture (Bookcases, Potion Racks, Beds, House Banners,
//   Gothic Columns, Wall Torches, Bubbling Cauldron Particles, Floating Candles)
// - Articulated Chibi Hogwarts Wizards (Animated Boots, Open Robe, Tie, Scarf,
//   Hair, GlossySparkle Eyes, Round Glasses, Crooked buckled Wizard Hat & Wand)
// - Soft Feathered Lightmap Fog-of-War + Illustrated 2D Suspect Portraits
// ============================================================================

(function () {
  const S = 0.1; // 2400x1680 world -> 240x168 Three.js diorama units

  function wxTo3D(wx) {
    return (wx - 1200) * S;
  }

  function wyTo3D(wy) {
    return (wy - 840) * S;
  }

  // Deterministic hash for per-character hair/glasses variety & stone variation
  function hashStr(str) {
    const s = String(str || 'wiz');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const HAIR_COLORS = ['#1e1b18', '#5c3317', '#b45309', '#e2e8f0', '#7f1d1d', '#92400e', '#312e81'];

  // ==========================================================================
  // PROCEDURAL HIGH-RES CASTLE TEXTURES (Zero flat untextured surfaces!)
  // ==========================================================================
  function makeStoneWallTextures(THREE) {
    const c = document.createElement('canvas');
    const b = document.createElement('canvas');
    c.width = b.width = 512;
    c.height = b.height = 512;
    const g = c.getContext('2d');
    const bg = b.getContext('2d');
    if (!g || !bg) return {};

    // Mortar base
    g.fillStyle = '#1b1829';
    g.fillRect(0, 0, 512, 512);
    bg.fillStyle = '#202020';
    bg.fillRect(0, 0, 512, 512);

    const rows = 8;
    const rowH = 512 / rows;
    const tones = ['#5c537d', '#695f8f', '#4e466c', '#74699c', '#564d76'];

    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      let x = (r % 2) * -48;
      let col = 0;
      while (x < 512) {
        const seed = (r * 31 + col * 17) % 97;
        const w = 84 + (seed % 44);
        const pad = 3;
        g.fillStyle = tones[seed % tones.length];
        g.fillRect(x + pad, y + pad, w - pad * 2, rowH - pad * 2);

        // Chiseled top highlight & bottom shadow bevel
        g.fillStyle = 'rgba(255, 245, 214, 0.22)';
        g.fillRect(x + pad, y + pad, w - pad * 2, 6);
        g.fillStyle = 'rgba(8, 6, 18, 0.36)';
        g.fillRect(x + pad, y + rowH - pad - 6, w - pad * 2, 6);

        // Bump height
        const bh = 165 + (seed % 55);
        bg.fillStyle = `rgb(${bh},${bh},${bh})`;
        bg.fillRect(x + pad + 2, y + pad + 2, w - pad * 2 - 4, rowH - pad * 2 - 4);

        x += w;
        col++;
      }
    }

    // Warm gothic wainscoting band along bottom
    const grad = g.createLinearGradient(0, 390, 0, 512);
    grad.addColorStop(0, 'rgba(24, 18, 38, 0)');
    grad.addColorStop(1, 'rgba(12, 9, 22, 0.55)');
    g.fillStyle = grad;
    g.fillRect(0, 390, 512, 122);

    const colorTex = new THREE.CanvasTexture(c);
    const bumpTex = new THREE.CanvasTexture(b);
    colorTex.wrapS = colorTex.wrapT = THREE.RepeatWrapping;
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) colorTex.colorSpace = THREE.SRGBColorSpace;
    return { colorTex, bumpTex };
  }

  function makeFloorTexture(THREE, style) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const g = c.getContext('2d');
    if (!g) return null;

    if (style === 'hospital') {
      // Diamond/Square polished marble checkerboard
      const n = 8;
      const sz = 512 / n;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          g.fillStyle = (x + y) % 2 === 0 ? '#33495e' : '#1d2b3a';
          g.fillRect(x * sz, y * sz, sz, sz);
          g.strokeStyle = 'rgba(148, 197, 235, 0.12)';
          g.strokeRect(x * sz + 1, y * sz + 1, sz - 2, sz - 2);
        }
      }
    } else if (style === 'library' || style === 'filch_office') {
      // Warm aged Hogwarts oak floorboards
      g.fillStyle = style === 'library' ? '#3a2229' : '#35261e';
      g.fillRect(0, 0, 512, 512);
      const planks = 12;
      const pw = 512 / planks;
      for (let i = 0; i < planks; i++) {
        g.fillStyle = i % 2 === 0 ? 'rgba(255, 220, 170, 0.05)' : 'rgba(0, 0, 0, 0.14)';
        g.fillRect(i * pw, 0, pw - 2, 512);
        g.fillStyle = 'rgba(10, 6, 4, 0.45)';
        g.fillRect(i * pw - 1, 0, 2, 512);
        // Wood grain knots
        const ky = ((i * 137) % 440) + 30;
        g.fillStyle = 'rgba(0, 0, 0, 0.22)';
        g.fillRect(i * pw + 4, ky, pw - 8, 3);
      }
    } else if (style === 'greenhouse') {
      // Warm mossy terracotta tiles
      g.fillStyle = '#1e2e20';
      g.fillRect(0, 0, 512, 512);
      const sz = 64;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          g.fillStyle = (x + y) % 2 === 0 ? '#2b3f2b' : '#354931';
          g.fillRect(x * sz + 3, y * sz + 3, sz - 6, sz - 6);
          g.fillStyle = 'rgba(163, 230, 53, 0.08)';
          g.fillRect(x * sz + 6, y * sz + 6, sz - 18, 6);
        }
      }
    } else {
      // Flagstone castle pavers (Great Hall, Potions, Staircase, Corridors)
      const palette =
        style === 'potions'
          ? ['#1a3c34', '#224a40', '#16332c', '#28574b']
          : style === 'great_hall'
            ? ['#4a3a63', '#564472', '#403257', '#5f4b7d']
            : style === 'staircase'
              ? ['#2d3354', '#363d63', '#262b47', '#3f4773']
              : ['#322d4b', '#3b3557', '#2b2740', '#423c61'];

      g.fillStyle = '#110e1c';
      g.fillRect(0, 0, 512, 512);
      const rows = 8;
      const rh = 512 / rows;
      for (let r = 0; r < rows; r++) {
        let x = (r % 2) * -32;
        let cIdx = 0;
        while (x < 512) {
          const w = 64 + ((r * 19 + cIdx * 23) % 48);
          g.fillStyle = palette[(r + cIdx) % palette.length];
          g.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
          g.fillStyle = 'rgba(255, 238, 200, 0.06)';
          g.fillRect(x + 3, r * rh + 3, w - 6, 4);
          x += w;
          cIdx++;
        }
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ==========================================================================
  // 2D CHIBI WIZARD PORTRAIT PAINTER (For Lobby, Suspect Cards & Unmasking!)
  // ==========================================================================
  function drawWizardPortrait2D(canvas, spec = {}) {
    if (!canvas || !canvas.getContext) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width;
    const h = canvas.height;
    g.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const robe = spec.robeColor || '#dc2626';
    const houseIdx = (spec.house || 0) % 4;
    const houseColors = [
      ['#b91c1c', '#fbbf24'],
      ['#15803d', '#e2e8f0'],
      ['#1d4ed8', '#f59e0b'],
      ['#ca8a04', '#1e293b']
    ][houseIdx];
    const seed = hashStr(spec.name || 'Harry');
    const hairColor = HAIR_COLORS[seed % HAIR_COLORS.length];
    const hasGlasses = seed % 3 === 0 || String(spec.name || '').toLowerCase().includes('harry');
    const isDead = spec.alive === false;

    // Magical circular backdrop aura
    const bgGrad = g.createRadialGradient(cx, h * 0.52, w * 0.08, cx, h * 0.52, w * 0.48);
    bgGrad.addColorStop(0, isDead ? '#475569' : robe);
    bgGrad.addColorStop(1, '#120e24');
    g.fillStyle = bgGrad;
    g.beginPath();
    g.arc(cx, h * 0.52, w * 0.45, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = Math.max(2, w * 0.04);
    g.strokeStyle = isDead ? '#64748b' : houseColors[1];
    g.stroke();

    // Shoulders / Robe Cloak
    g.fillStyle = isDead ? '#64748b' : robe;
    g.beginPath();
    g.moveTo(cx - w * 0.3, h * 0.92);
    g.quadraticCurveTo(cx, h * 0.58, cx + w * 0.3, h * 0.92);
    g.closePath();
    g.fill();

    // Striped House Scarf
    g.fillStyle = isDead ? '#94a3b8' : houseColors[0];
    g.beginPath();
    if (g.roundRect) g.roundRect(cx - w * 0.19, h * 0.63, w * 0.38, h * 0.11, 6);
    else g.rect(cx - w * 0.19, h * 0.63, w * 0.38, h * 0.11);
    g.fill();
    g.fillStyle = isDead ? '#cbd5e1' : houseColors[1];
    g.fillRect(cx - w * 0.1, h * 0.63, w * 0.05, h * 0.11);
    g.fillRect(cx + w * 0.06, h * 0.63, w * 0.05, h * 0.11);

    // Chibi Head
    g.fillStyle = isDead ? '#cbd5e1' : '#fde2c4';
    g.beginPath();
    g.arc(cx, h * 0.49, w * 0.19, 0, Math.PI * 2);
    g.fill();

    // Hair Bangs
    g.fillStyle = isDead ? '#64748b' : hairColor;
    g.beginPath();
    g.arc(cx, h * 0.44, w * 0.195, Math.PI * 1.05, Math.PI * 1.95);
    g.fill();

    // Glossy Chibi Eyes (or X stone eyes if Petrified)
    if (isDead) {
      g.strokeStyle = '#334155';
      g.lineWidth = 2;
      for (const ox of [-w * 0.07, w * 0.07]) {
        g.beginPath();
        g.moveTo(cx + ox - 3, h * 0.48 - 3);
        g.lineTo(cx + ox + 3, h * 0.48 + 3);
        g.moveTo(cx + ox + 3, h * 0.48 - 3);
        g.lineTo(cx + ox - 3, h * 0.48 + 3);
        g.stroke();
      }
    } else {
      for (const ox of [-w * 0.068, w * 0.068]) {
        g.fillStyle = '#1e1b4b';
        g.beginPath();
        g.arc(cx + ox, h * 0.5, w * 0.032, 0, Math.PI * 2);
        g.fill();
        // Catchlight sparkle
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(cx + ox - w * 0.01, h * 0.488, w * 0.012, 0, Math.PI * 2);
        g.fill();
      }
      // Rosy blush
      g.fillStyle = 'rgba(244, 114, 182, 0.36)';
      g.beginPath();
      g.arc(cx - w * 0.11, h * 0.54, w * 0.028, 0, Math.PI * 2);
      g.arc(cx + w * 0.11, h * 0.54, w * 0.028, 0, Math.PI * 2);
      g.fill();

      if (hasGlasses) {
        g.strokeStyle = '#fbbf24';
        g.lineWidth = Math.max(1.4, w * 0.024);
        g.beginPath();
        g.arc(cx - w * 0.068, h * 0.5, w * 0.052, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.arc(cx + w * 0.068, h * 0.5, w * 0.052, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.moveTo(cx - w * 0.016, h * 0.5);
        g.lineTo(cx + w * 0.016, h * 0.5);
        g.stroke();
      }
    }

    // Pointed Witch/Wizard Hat + Golden Buckle
    g.fillStyle = isDead ? '#475569' : '#1e1938';
    g.beginPath();
    g.ellipse(cx, h * 0.34, w * 0.28, h * 0.06, 0, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = isDead ? '#64748b' : robe;
    g.beginPath();
    g.moveTo(cx - w * 0.17, h * 0.34);
    g.quadraticCurveTo(cx - w * 0.02, h * 0.08, cx + w * 0.16, h * 0.06);
    g.lineTo(cx + w * 0.17, h * 0.34);
    g.closePath();
    g.fill();

    // Hatband & Gold Buckle
    g.fillStyle = houseColors[1];
    g.fillRect(cx - w * 0.15, h * 0.29, w * 0.3, h * 0.045);
  }

  class HogwartsRenderer3D {
    constructor() {
      this.webglReady = false;
      this.initAttempted = false;
      this.renderer = null;
      this.scene = null;
      this.camera = null;

      this.castleGroup = null;
      this.dynamicGroup = null;
      this.wizardMeshes = new Map();
      this.bodyMeshes = new Map();
      this.doorMeshes = new Map();
      this.portraitEyeMeshes = [];
      this.floatingCandles = [];
      this.flooFlames = [];
      this.torchFlames = [];
      this.cauldronBubbles = [];
      this.roomLights = [];

      this.cauldronLiquid = null;
      this.bridgeGroup = null;
      this.mandrakeGroup = null;
      this.ambientLight = null;
      this.moonLight = null;
      this.sunLight = null;
      this.playerLight = null;

      // Soft Lightmap Fog-of-War offscreen buffer
      this.fogCanvas = null;
      this.fogCtx = null;

      this.camX = 1200;
      this.camY = 840;
      this.shakeMag = 0;
    }

    init(canvas3d) {
      if (this.webglReady) return true;
      const THREE = window.THREE;
      if (!THREE || !canvas3d) return false;
      if (this.initAttempted) return this.webglReady;
      this.initAttempted = true;

      try {
        this.renderer = new THREE.WebGLRenderer({
          canvas: canvas3d,
          antialias: true,
          powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        if (THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        if (THREE.ACESFilmicToneMapping) {
          this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
          this.renderer.toneMappingExposure = 1.38;
        }
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.setClearColor(0x0b081d, 1);

        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x0d0a22, 0.0028);

        // Intimate Toy-Diorama 36° FOV Camera (characters are 2.4x larger & crisper!)
        this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 2, 360);

        this.ambientLight = new THREE.HemisphereLight(0xfff2d6, 0x433b73, 1.55);
        this.scene.add(this.ambientLight);

        // Warm Golden Chandelier Key Light casting crisp architectural shadows
        this.sunLight = new THREE.DirectionalLight(0xffe2a8, 2.35);
        this.sunLight.position.set(34, 72, 38);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(2048, 2048);
        this.sunLight.shadow.bias = -0.0005;
        this.sunLight.shadow.camera.near = 10;
        this.sunLight.shadow.camera.far = 230;
        this.sunLight.shadow.camera.left = -130;
        this.sunLight.shadow.camera.right = 130;
        this.sunLight.shadow.camera.top = 98;
        this.sunLight.shadow.camera.bottom = -98;
        this.scene.add(this.sunLight);

        // Cool Hogwarts Moonlight Rim from Northwest
        this.moonLight = new THREE.DirectionalLight(0x7dd3fc, 0.95);
        this.moonLight.position.set(-55, 48, -45);
        this.scene.add(this.moonLight);

        // Player's Personal Lumos Wand Warm Halo (decay=0 for Three.js r187 candela scale!)
        this.playerLight = new THREE.PointLight(0xffcf75, 2.8, 52, 0);
        this.playerLight.position.set(0, 8.5, 0);
        this.scene.add(this.playerLight);

        this.castleGroup = new THREE.Group();
        this.dynamicGroup = new THREE.Group();
        this.scene.add(this.castleGroup);
        this.scene.add(this.dynamicGroup);

        this.buildCastleDiorama();

        if (typeof document !== 'undefined') {
          this.fogCanvas = document.createElement('canvas');
          this.fogCanvas.width = 384;
          this.fogCanvas.height = 216;
          this.fogCtx = this.fogCanvas.getContext('2d');
        }

        this.webglReady = true;
        const parent = canvas3d.parentElement;
        const initW = (parent && parent.clientWidth) || canvas3d.clientWidth || 1280;
        const initH = (parent && parent.clientHeight) || canvas3d.clientHeight || 720;
        this.resize(initW, initH);
        return true;
      } catch (err) {
        console.error('[HogwartsRenderer3D] WebGL init error:', err);
        this.webglReady = false;
        return false;
      }
    }

    resize(w, h) {
      if (!this.webglReady || !this.renderer || !this.camera) return;
      const safeW = Math.max(320, w);
      const safeH = Math.max(240, h);
      this.renderer.setSize(safeW, safeH, false);
      this.camera.aspect = safeW / safeH;
      this.camera.updateProjectionMatrix();
    }

    buildCastleDiorama() {
      const THREE = window.THREE;
      const E = window.HogwartsEngine;
      if (!THREE || !E) return;

      const { colorTex: wallTex, bumpTex: wallBump } = makeStoneWallTextures(THREE);
      const corridorTex = makeFloorTexture(THREE, 'corridor');
      if (corridorTex) corridorTex.repeat.set(16, 11);

      // 1. Textured Corridor Stone Base
      const baseFloor = new THREE.Mesh(
        new THREE.BoxGeometry(E.WORLD_W * S, 1.4, E.WORLD_H * S),
        new THREE.MeshStandardMaterial({
          map: corridorTex,
          roughness: 0.84,
          metalness: 0.06
        })
      );
      baseFloor.position.set(0, -0.72, 0);
      baseFloor.receiveShadow = true;
      this.castleGroup.add(baseFloor);

      // 2. 7 Bespoke Textured Rooms + Key Atmospheric PointLights (GPU-friendly uniform budget)
      const roomLightColors = {
        great_hall: [0xffb74d, 2.35, 72],
        potions: [0x10b981, 2.2, 54],
        greenhouse: [0xa3e635, 1.85, 54]
      };

      for (const rm of E.ROOMS) {
        const fTex = makeFloorTexture(THREE, rm.id);
        if (fTex) fTex.repeat.set(Math.max(2, Math.round((rm.w * S) / 14)), Math.max(2, Math.round((rm.h * S) / 14)));
        const floorMesh = new THREE.Mesh(
          new THREE.BoxGeometry(rm.w * S, 0.24, rm.h * S),
          new THREE.MeshStandardMaterial({
            map: fTex,
            roughness: rm.id === 'hospital' ? 0.35 : 0.72,
            metalness: rm.id === 'hospital' ? 0.15 : 0.05
          })
        );
        const rcx = wxTo3D(rm.x + rm.w * 0.5);
        const rcz = wyTo3D(rm.y + rm.h * 0.5);
        floorMesh.position.set(rcx, 0.03, rcz);
        floorMesh.receiveShadow = true;
        this.castleGroup.add(floorMesh);

        if (roomLightColors[rm.id]) {
          const [lHex, lInt, lDist] = roomLightColors[rm.id];
          const pLight = new THREE.PointLight(lHex, lInt, lDist, 0);
          pLight.position.set(rcx, 9.5, rcz);
          this.castleGroup.add(pLight);
          this.roomLights.push({ light: pLight, baseInt: lInt, phase: rcx * 0.13 });
        }
      }

      // Great Hall Royal Crimson & Gold Carpet Runner
      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(11.5, 0.12, 46),
        new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.82 })
      );
      runner.position.set(wxTo3D(1200), 0.18, wyTo3D(840));
      runner.receiveShadow = true;
      const runnerTrim = new THREE.Mesh(
        new THREE.BoxGeometry(12.4, 0.09, 46.8),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.35 })
      );
      runnerTrim.position.set(wxTo3D(1200), 0.15, wyTo3D(840));
      this.castleGroup.add(runnerTrim, runner);

      // Library Ornate Rug
      const libRug = new THREE.Mesh(
        new THREE.BoxGeometry(28, 0.1, 24),
        new THREE.MeshStandardMaterial({ color: 0x831843, roughness: 0.88 })
      );
      libRug.position.set(wxTo3D(1960), 0.17, wyTo3D(350));
      this.castleGroup.add(libRug);

      // 3. Masonry Cutaway Walls + Chiseled Stone Plinths + Crown Cornices + Gothic Corner Pillars!
      const plinthMat = new THREE.MeshStandardMaterial({ color: 0x3b3454, roughness: 0.8 });
      const corniceMat = new THREE.MeshStandardMaterial({ color: 0x7c729c, roughness: 0.52, metalness: 0.14 });
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x655c85, roughness: 0.62 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c431e, roughness: 0.56 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.72, roughness: 0.25 });

      const pillarSet = new Set();
      const addPillar = (px, pz, height) => {
        const key = `${Math.round(px)}_${Math.round(pz)}`;
        if (pillarSet.has(key)) return;
        pillarSet.add(key);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, height + 0.8, 10), pillarMat);
        col.position.set(px, (height + 0.8) * 0.5, pz);
        col.castShadow = true;
        col.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.5, 0.75, 10), corniceMat);
        cap.position.set(px, height + 0.85, pz);
        this.castleGroup.add(col, cap);
      };

      for (const w of E.WALLS) {
        const h = w.outer ? 8.4 : w.shelf ? 7.2 : 6.6;
        const ww = w.w * S;
        const wd = w.h * S;
        const cx = wxTo3D(w.x + w.w * 0.5);
        const cz = wyTo3D(w.y + w.h * 0.5);

        if (w.shelf) {
          // Detailed 3D Multi-Tier Library Bookcase packed with colorful Spellbooks!
          this.buildBookcase3D(cx, cz, ww, h, wd, woodMat);
          continue;
        }

        let mat;
        if (wallTex) {
          const tClone = wallTex.clone();
          tClone.needsUpdate = true;
          tClone.repeat.set(Math.max(1, Math.round(Math.max(ww, wd) / 9)), 1);
          mat = new THREE.MeshStandardMaterial({
            map: tClone,
            bumpMap: wallBump,
            bumpScale: 0.22,
            roughness: 0.82
          });
        } else {
          mat = pillarMat;
        }

        const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), mat);
        wallMesh.position.set(cx, h * 0.5, cz);
        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;
        this.castleGroup.add(wallMesh);

        // Base plinth & Top chiseled cornice
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.35, 0.75, wd + 0.35), plinthMat);
        plinth.position.set(cx, 0.38, cz);
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.45, 0.52, wd + 0.45), corniceMat);
        cornice.position.set(cx, h + 0.22, cz);
        this.castleGroup.add(plinth, cornice);

        if (!w.outer && !w.pillar) {
          if (ww > wd) {
            addPillar(cx - ww * 0.5, cz, h);
            addPillar(cx + ww * 0.5, cz, h);
          } else {
            addPillar(cx, cz - wd * 0.5, h);
            addPillar(cx, cz + wd * 0.5, h);
          }
        }
      }

      // 4. Mounted Wall Torches in Iron Sconces
      const sconceCoords = [
        [810, 620], [810, 1060], [1590, 620], [1590, 1060],
        [755, 220], [755, 500], [1645, 220], [1645, 500],
        [755, 1180], [755, 1480], [1645, 1180], [1645, 1480]
      ];
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
      const torchFlameMat = new THREE.MeshBasicMaterial({ color: 0xff9f1c });
      for (const [tx, ty] of sconceCoords) {
        const tg = new THREE.Group();
        const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.1, 1.4, 6), ironMat);
        bracket.rotation.z = 0.35;
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 7), torchFlameMat);
        flame.position.set(0.24, 0.85, 0);
        tg.add(bracket, flame);
        tg.position.set(wxTo3D(tx), 4.6, wyTo3D(ty));
        this.castleGroup.add(tg);
        this.torchFlames.push(flame);
      }

      // 5. Colloportus Heavy Iron-Studded Castle Portcullis Doors
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c2814, roughness: 0.65, metalness: 0.2 });
      for (const d of E.DOORS) {
        const dg = new THREE.Group();
        const slab = new THREE.Mesh(new THREE.BoxGeometry(d.w * S, 6.4, d.h * S), doorMat);
        const ironBand = new THREE.Mesh(new THREE.BoxGeometry(d.w * S + 0.2, 0.6, d.h * S + 0.2), ironMat);
        ironBand.position.y = 1.2;
        dg.add(slab, ironBand);
        dg.position.set(wxTo3D(d.x + d.w * 0.5), -4.5, wyTo3D(d.y + d.h * 0.5));
        this.castleGroup.add(dg);
        this.doorMeshes.set(d.id, { mesh: dg, room: d.room });
      }

      // 6. Staircase Deep Chasm + Balustrades + 5-Segment Levitating Rune Bridge
      const pit = E.STATIONS.stairAbyss;
      const pitVoid = new THREE.Mesh(
        new THREE.BoxGeometry(pit.w * S, 0.5, pit.h * S),
        new THREE.MeshBasicMaterial({ color: 0x04030c })
      );
      pitVoid.position.set(wxTo3D(pit.x + pit.w * 0.5), 0.12, wyTo3D(pit.y + pit.h * 0.5));
      this.castleGroup.add(pitVoid);

      // Stone safety parapets on North & South rims of chasm
      for (const py of [pit.y, pit.y + pit.h]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(pit.w * S, 1.6, 0.9), corniceMat);
        rail.position.set(wxTo3D(pit.x + pit.w * 0.5), 0.8, wyTo3D(py));
        this.castleGroup.add(rail);
      }

      const br = E.STATIONS.stairBridge;
      this.bridgeGroup = new THREE.Group();
      const segCount = 5;
      const segW = (br.w * S) / segCount - 0.35;
      const runeBridgeMat = new THREE.MeshStandardMaterial({
        color: 0x4f46e5,
        emissive: 0x4338ca,
        emissiveIntensity: 0.75,
        roughness: 0.3
      });
      for (let i = 0; i < segCount; i++) {
        const sx = wxTo3D(br.x) + (i + 0.5) * ((br.w * S) / segCount);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.55, br.h * S), runeBridgeMat);
        seg.position.set(sx, 0.35, wyTo3D(br.y + br.h * 0.5));
        this.bridgeGroup.add(seg);
      }
      this.castleGroup.add(this.bridgeGroup);

      // 7. Rich Bespoke Setpieces per Hogwarts Room!
      this.buildGreatHallProps(THREE, E, woodMat, goldMat, corniceMat);
      this.buildPotionsProps(THREE, E, woodMat, ironMat);
      this.buildGreenhouseProps(THREE, E, woodMat);
      this.buildLibraryAndHospitalProps(THREE, E, woodMat, goldMat);
      this.buildFilchAndFlooProps(THREE, E, woodMat, goldMat, corniceMat);
    }

    buildBookcase3D(cx, cz, ww, h, wd, woodMat) {
      const THREE = window.THREE;
      const group = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(ww, h, wd), woodMat);
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const bookPalette = [0x991b1b, 0x1e40af, 0x065f46, 0x92400e, 0x6b21a8, 0xb45309];
      for (let tier = 0; tier < 3; tier++) {
        const y = 1.6 + tier * 1.9;
        for (let i = 0; i < 6; i++) {
          const bk = new THREE.Mesh(
            new THREE.BoxGeometry(ww + 0.28, 1.25, (wd * 0.75) / 6),
            new THREE.MeshStandardMaterial({ color: bookPalette[(tier * 5 + i) % bookPalette.length], roughness: 0.6 })
          );
          bk.position.set(0, y, -wd * 0.34 + i * (wd * 0.135));
          group.add(bk);
        }
      }
      group.position.set(cx, 0, cz);
      this.castleGroup.add(group);
    }

    buildGreatHallProps(THREE, E, woodMat, goldMat, stoneMat) {
      // Stepped Dais + Ornate Goblet of Fire
      const gx = wxTo3D(E.STATIONS.goblet.x);
      const gz = wyTo3D(E.STATIONS.goblet.y);
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.9, 0.75, 12), stoneMat);
      dais.position.set(gx, 0.38, gz);
      {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.3, 2.8, 10), stoneMat);
        ped.position.set(gx, 1.9, gz);
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 0.9, 1.6, 12), goldMat);
        cup.position.set(gx, 3.8, gz);
        const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(1.45, 3.3, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        outerFlame.position.set(gx, 5.6, gz);
        const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.2, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        innerFlame.position.set(gx, 5.2, gz);
        this.castleGroup.add(dais, ped, cup, outerFlame, innerFlame);
        this.flooFlames.push(outerFlame);
      }

      // 4 Long Banquet Tables with Benches, Golden Goblets & 4 House Silk Banners!
      const houseHexes = [0xb91c1c, 0x15803d, 0x1d4ed8, 0xca8a04];
      const tableCoords = [
        [985, 700, 0],
        [1415, 700, 1],
        [985, 980, 2],
        [1415, 980, 3]
      ];
      for (const [tx, ty, hIdx] of tableCoords) {
        const cx = wxTo3D(tx);
        const cz = wyTo3D(ty);
        const tbl = new THREE.Mesh(new THREE.BoxGeometry(16.5, 1.35, 3.4), woodMat);
        tbl.position.set(cx, 0.72, cz);
        tbl.castShadow = true;
        tbl.receiveShadow = true;
        this.castleGroup.add(tbl);

        for (const bz of [-2.4, 2.4]) {
          const bench = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.7, 0.95), woodMat);
          bench.position.set(cx, 0.35, cz + bz);
          this.castleGroup.add(bench);
        }

        // Golden goblets & plates along tabletop
        for (let gIdx = -2; gIdx <= 2; gIdx++) {
          const chalice = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.48, 8), goldMat);
          chalice.position.set(cx + gIdx * 3.1, 1.62, cz + (gIdx % 2 === 0 ? 0.65 : -0.65));
          this.castleGroup.add(chalice);
        }

        // House Silk Banner Standard
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.6, 6), goldMat);
        pole.position.set(cx + (hIdx % 2 === 0 ? -9.5 : 9.5), 3.8, cz);
        const silk = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 4.2, 2.2),
          new THREE.MeshStandardMaterial({ color: houseHexes[hIdx], roughness: 0.6 })
        );
        silk.position.set(pole.position.x, 5.1, cz);
        this.castleGroup.add(pole, silk);
      }

      // 24 Floating Enchanted Wax Candles
      const waxMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      for (let i = 0; i < 24; i++) {
        const cg = new THREE.Group();
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.05, 6), waxMat);
        const wick = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), flameMat);
        wick.position.y = 0.68;
        cg.add(stick, wick);
        const cx = 875 + (i % 6) * 130;
        const cy = 590 + Math.floor(i / 6) * 165;
        const baseH = 7.4 + (i % 3) * 0.95;
        cg.position.set(wxTo3D(cx), baseH, wyTo3D(cy));
        this.castleGroup.add(cg);
        this.floatingCandles.push({ group: cg, baseH, phase: i * 0.65 });
      }
    }

    buildPotionsProps(THREE, E, woodMat, ironMat) {
      const caulPos = E.STATIONS.cauldron;
      const cx = wxTo3D(caulPos.x);
      const cz = wyTo3D(caulPos.y);

      // Glowing fire embers pit under cauldron
      const emberRing = new THREE.Mesh(
        new THREE.CylinderGeometry(3.5, 3.9, 0.45, 16),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      emberRing.position.set(cx, 0.24, cz);

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 2.8, 3.3, 18), ironMat);
      pot.position.set(cx, 1.85, cz);
      pot.castShadow = true;

      const rim = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.32, 8, 20), ironMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(cx, 3.45, cz);

      this.cauldronLiquid = new THREE.Mesh(
        new THREE.CylinderGeometry(3.35, 3.35, 0.3, 18),
        new THREE.MeshBasicMaterial({ color: 0x10b981 })
      );
      this.cauldronLiquid.position.set(cx, 3.32, cz);
      this.castleGroup.add(emberRing, pot, rim, this.cauldronLiquid);

      // 14 Rising 3D Potion Bubbles!
      const bubMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7, transparent: true, opacity: 0.8 });
      for (let i = 0; i < 14; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.24 + (i % 3) * 0.1, 8, 8), bubMat);
        const ang = (i / 14) * Math.PI * 2;
        const rad = 0.6 + (i % 4) * 0.62;
        b.position.set(cx + Math.cos(ang) * rad, 3.5 + (i % 5) * 0.6, cz + Math.sin(ang) * rad);
        this.castleGroup.add(b);
        this.cauldronBubbles.push({ mesh: b, baseX: b.position.x, baseZ: b.position.z, offset: i * 0.45 });
      }

      // Apothecary Potion Bottle Rack along North Dungeon Wall
      const rack = new THREE.Mesh(new THREE.BoxGeometry(16, 4.8, 1.8), woodMat);
      rack.position.set(wxTo3D(390), 2.4, wyTo3D(115));
      this.castleGroup.add(rack);
      const vialColors = [0x22c55e, 0xec4899, 0x38bdf8, 0xfacc15, 0xa855f7];
      for (let i = 0; i < 10; i++) {
        const vial = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.42, 0.95, 8),
          new THREE.MeshBasicMaterial({ color: vialColors[i % vialColors.length] })
        );
        vial.position.set(wxTo3D(325 + i * 14), 2.3 + (i % 2) * 1.5, wyTo3D(124));
        this.castleGroup.add(vial);
      }

      // Detailed Ingredient Crates
      for (const c of E.STATIONS.crates) {
        const kx = wxTo3D(c.x);
        const kz = wyTo3D(c.y);
        const crate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.4), woodMat);
        crate.position.set(kx, 1.1, kz);
        crate.castShadow = true;
        this.castleGroup.add(crate);
        for (let g = 0; g < 3; g++) {
          const crystal = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.85),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(c.color) })
          );
          crystal.position.set(kx + (g - 1) * 0.75, 2.75 + (g % 2) * 0.35, kz + (g % 2 ? 0.3 : -0.3));
          this.castleGroup.add(crystal);
        }
      }
    }

    buildGreenhouseProps(THREE, E, woodMat) {
      const mk = E.STATIONS.mandrake;
      const mx = wxTo3D(mk.x);
      const mz = wyTo3D(mk.y);
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 2.3, 2.6, 14),
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 })
      );
      pot.position.set(mx, 1.3, mz);
      pot.castShadow = true;
      this.castleGroup.add(pot);

      this.mandrakeGroup = new THREE.Group();
      this.mandrakeGroup.position.set(mx, 2.7, mz);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, emissive: 0x1a2e05, roughness: 0.5 });
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.2, 6), leafMat);
        const a = (i / 6) * Math.PI * 2;
        leaf.position.set(Math.cos(a) * 0.9, 1.1, Math.sin(a) * 0.9);
        leaf.rotation.z = -Math.cos(a) * 0.42;
        leaf.rotation.x = Math.sin(a) * 0.42;
        this.mandrakeGroup.add(leaf);
      }
      this.castleGroup.add(this.mandrakeGroup);

      // Raised Botanical Tables
      for (const [bx, by] of [[1810, 1180], [2170, 1180]]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(11, 1.4, 3.4), woodMat);
        bench.position.set(wxTo3D(bx), 0.7, wyTo3D(by));
        const greenery = new THREE.Mesh(
          new THREE.BoxGeometry(10.2, 0.8, 2.6),
          new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.8 })
        );
        greenery.position.set(bench.position.x, 1.6, bench.position.z);
        this.castleGroup.add(bench, greenery);
      }
    }

    buildLibraryAndHospitalProps(THREE, E, woodMat, goldMat) {
      // Library Eternal Flame Brazier (`fix_lights`)
      const lx = wxTo3D(E.STATIONS.lightBrazier.x);
      const lz = wyTo3D(E.STATIONS.lightBrazier.y);
      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.2, 2.4, 12), goldMat);
      brazier.position.set(lx, 1.2, lz);
      const fire = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.7, 9), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
      fire.position.set(lx, 3.3, lz);
      this.castleGroup.add(brazier, fire);
      this.flooFlames.push(fire);

      // Library Wall Bookcases along North wall
      this.buildBookcase3D(wxTo3D(1860), wyTo3D(115), 18, 7.0, 2.4, woodMat);
      this.buildBookcase3D(wxTo3D(2140), wyTo3D(115), 18, 7.0, 2.4, woodMat);

      // Hospital Wing White Linen Beds + Grand Crystal Vitals Hourglass
      const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
      const blanketMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.75 });
      for (const bx of [1850, 2020, 2190]) {
        const cx = wxTo3D(bx);
        const cz = wyTo3D(720);
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.2, 6.8), sheetMat);
        mattress.position.set(cx, 0.8, cz);
        mattress.castShadow = true;
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.35, 4.2), blanketMat);
        blanket.position.set(cx, 1.35, cz + 1.1);
        this.castleGroup.add(mattress, blanket);
      }

      // Vitals Crystal Hourglass
      const vx = wxTo3D(E.STATIONS.vitals.x);
      const vz = wyTo3D(E.STATIONS.vitals.y);
      const vBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 0.8, 12), goldMat);
      vBase.position.set(vx, 0.4, vz);
      const vGlass = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.65),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: false })
      );
      vGlass.position.set(vx, 2.6, vz);
      this.castleGroup.add(vBase, vGlass);
    }

    buildFilchAndFlooProps(THREE, E, woodMat, goldMat, stoneMat) {
      // Marauder's Map Desk in Filch's Office
      const mx = wxTo3D(E.STATIONS.marauderMap.x);
      const mz = wyTo3D(E.STATIONS.marauderMap.y);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.6, 3.6), woodMat);
      desk.position.set(mx, 0.8, mz);
      desk.castShadow = true;
      const parchment = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.12, 2.6),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
      );
      parchment.position.set(mx, 1.68, mz);
      this.castleGroup.add(desk, parchment);

      // 4 Floo Network Grand Stone Fireplaces
      const flooMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      for (const fl of E.FLOO_NETWORK) {
        const fx = wxTo3D(fl.x);
        const fz = wyTo3D(fl.y);
        const hearth = new THREE.Mesh(new THREE.BoxGeometry(5.8, 5.2, 4.0), stoneMat);
        hearth.position.set(fx, 2.6, fz);
        hearth.castShadow = true;
        const mantel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.7, 4.6), woodMat);
        mantel.position.set(fx, 5.3, fz);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(1.65, 3.4, 9), flooMat);
        flame.position.set(fx, 2.0, fz);
        this.castleGroup.add(hearth, mantel, flame);
        this.flooFlames.push(flame);
      }

      // Interactive Ground Magic Circles (Double Glowing Rings)
      for (const [st, hex] of [
        [E.STATIONS.marauderMap, 0xfbbf24],
        [E.STATIONS.portraits, 0xf59e0b],
        [E.STATIONS.vitals, 0x38bdf8],
        [E.STATIONS.lightBrazier, 0xf97316],
        [E.STATIONS.ritualSealA, 0xef4444],
        [E.STATIONS.ritualSealB, 0xef4444],
        [E.STATIONS.bridgeAnchorPad, 0x818cf8],
        [E.STATIONS.bridgeRuneSource, 0xa78bfa],
        [E.STATIONS.bridgePedestal, 0xc084fc],
        [E.STATIONS.libraryTask, 0xf472b6],
        [E.STATIONS.candleTask, 0xfacc15],
        [E.STATIONS.remedyTask, 0x2dd4bf]
      ]) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(2.5, 3.25, 28),
          new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(wxTo3D(st.x), 0.21, wyTo3D(st.y));
        this.castleGroup.add(ring);
      }

      // 4 Gilded Corridor Moving Portraits (Eyes ignite bright gold when watched!)
      for (const cam of E.STATIONS.portraitCams) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 0.55), goldMat);
        frame.position.set(wxTo3D(cam.x), 4.8, wyTo3D(cam.y));
        const canvasPlane = new THREE.Mesh(
          new THREE.BoxGeometry(2.5, 3.5, 0.6),
          new THREE.MeshStandardMaterial({ color: 0x1e1b4b })
        );
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshBasicMaterial({ color: 0x475569 }));
        const eyeR = eyeL.clone();
        eyeL.position.set(-0.48, 0.35, 0.36);
        eyeR.position.set(0.48, 0.35, 0.36);
        frame.add(canvasPlane, eyeL, eyeR);
        this.castleGroup.add(frame);
        this.portraitEyeMeshes.push(eyeL, eyeR);
      }
    }

    // ========================================================================
    // ARTICULATED CHIBI HOGWARTS WIZARD 3D RIG
    // ========================================================================
    createWizardMesh(p) {
      const THREE = window.THREE;
      const seed = hashStr(p.name || p.id);
      const group = new THREE.Group();
      const bodyPivot = new THREE.Group();
      group.add(bodyPivot);

      // Grounded Contact Shadow + Self Selection Ring
      const shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(2.1, 20),
        new THREE.MeshBasicMaterial({ color: 0x030208, transparent: true, opacity: 0.55 })
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.08;
      group.add(shadowDisc);

      const selfHalo = new THREE.Mesh(
        new THREE.RingGeometry(2.15, 2.6, 24),
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      selfHalo.rotation.x = -Math.PI / 2;
      selfHalo.position.y = 0.12;
      selfHalo.visible = false;
      group.add(selfHalo);

      // Materials
      const robeMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.robeColor || '#dc2626'),
        roughness: 0.52
      });
      const vestMat = new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.7 });
      const shirtMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      const scarfMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
      const bootMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.65 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c4, roughness: 0.58 });
      const hairMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(HAIR_COLORS[seed % HAIR_COLORS.length]),
        roughness: 0.65
      });
      const hatDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b315e, roughness: 0.5 });
      const goldBuckleMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.75, roughness: 0.25 });

      // 1. Animated Boots & Legs
      const legGeo = new THREE.CapsuleGeometry(0.42, 0.9, 5, 8);
      const bootGeo = new THREE.BoxGeometry(0.88, 0.55, 1.25);

      const legL = new THREE.Group();
      legL.position.set(-0.68, 1.15, 0);
      const shinL = new THREE.Mesh(legGeo, bootMat);
      const shoeL = new THREE.Mesh(bootGeo, bootMat);
      shoeL.position.set(0, -0.62, 0.22);
      legL.add(shinL, shoeL);

      const legR = new THREE.Group();
      legR.position.set(0.68, 1.15, 0);
      const shinR = new THREE.Mesh(legGeo, bootMat);
      const shoeR = new THREE.Mesh(bootGeo, bootMat);
      shoeR.position.set(0, -0.62, 0.22);
      legR.add(shinR, shoeR);
      bodyPivot.add(legL, legR);

      // 2. Layered Open Hogwarts Robe + Inner Vest + White Collar + House Tie
      const robeCone = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 2.05, 3.25, 16), robeMat);
      robeCone.position.y = 2.45;
      robeCone.castShadow = true;
      bodyPivot.add(robeCone);

      const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.85, 0.45), vestMat);
      frontPanel.position.set(0, 2.5, 1.22);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.75, 0.48), shirtMat);
      collar.position.set(0, 3.55, 1.26);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 0.52), scarfMat);
      tie.position.set(0, 2.95, 1.29);
      bodyPivot.add(frontPanel, collar, tie);

      // 3. Hogwarts House Scarf + Fluttering Scarf Tail
      const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.28, 8, 18), scarfMat);
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.y = 3.98;
      const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.65, 0.22), scarfMat);
      scarfTail.position.set(-0.65, 3.15, -1.28);
      scarfTail.rotation.x = 0.28;
      bodyPivot.add(scarfRing, scarfTail);

      // 4. Articulated Left & Right Robe Sleeves + Hands + Wand!
      const sleeveGeo = new THREE.CylinderGeometry(0.36, 0.56, 1.75, 10);
      const handGeo = new THREE.SphereGeometry(0.36, 8, 8);

      const armL = new THREE.Group();
      armL.position.set(-1.42, 3.65, 0);
      const slvL = new THREE.Mesh(sleeveGeo, robeMat);
      slvL.position.y = -0.72;
      slvL.rotation.z = 0.26;
      const handL = new THREE.Mesh(handGeo, skinMat);
      handL.position.set(-0.26, -1.62, 0.12);
      armL.add(slvL, handL);

      const armR = new THREE.Group();
      armR.position.set(1.42, 3.65, 0);
      const slvR = new THREE.Mesh(sleeveGeo, robeMat);
      slvR.position.y = -0.68;
      slvR.rotation.z = -0.26;
      const handR = new THREE.Mesh(handGeo, skinMat);
      handR.position.set(0.26, -1.52, 0.35);

      // Carved Mahogany Wand + Glowing Spell Tip
      const wand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.13, 2.15, 7),
        new THREE.MeshStandardMaterial({ color: 0x6b3410, roughness: 0.5 })
      );
      wand.rotation.x = Math.PI / 2.3;
      wand.position.set(0.32, -1.45, 1.25);

      const wandSpark = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
      );
      wandSpark.position.set(0.32, -1.05, 2.22);
      armR.add(slvR, handR, wand, wandSpark);
      bodyPivot.add(armL, armR);

      // 5. Expressive Chibi Head (Hair Fringe, Glossy Eyes with Catchlights, Blush, Round Glasses!)
      const headGroup = new THREE.Group();
      headGroup.position.y = 5.15;

      const skull = new THREE.Mesh(new THREE.SphereGeometry(1.32, 18, 18), skinMat);
      skull.castShadow = true;
      headGroup.add(skull);

      // Sculpted Hair Cap & Front Fringe
      const hairBack = new THREE.Mesh(
        new THREE.SphereGeometry(1.37, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hairBack.rotation.x = -0.18;
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 0.65), hairMat);
      fringe.position.set(0, 0.58, 1.08);
      headGroup.add(hairBack, fringe);

      // Big Glossy Eyes + White Specular Sparkle Dots
      const eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x13112b });
      const eyeSparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.45 });

      for (const side of [-1, 1]) {
        const iris = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 10), eyeDarkMat);
        iris.scale.set(0.95, 1.2, 0.55);
        iris.position.set(side * 0.46, 0.02, 1.22);

        const glint = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), eyeSparkMat);
        glint.position.set(side * 0.41, 0.12, 1.33);

        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 8), blushMat);
        cheek.scale.set(1.2, 0.65, 0.4);
        cheek.position.set(side * 0.74, -0.22, 1.12);
        headGroup.add(iris, glint, cheek);
      }

      // Iconic Round Gold-Rimmed Wizard Glasses (on Harry or 1/3 of cast)
      if (seed % 3 === 0 || String(p.name || '').toLowerCase().includes('harry')) {
        for (const side of [-1, 1]) {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 6, 16), goldBuckleMat);
          rim.position.set(side * 0.46, 0.04, 1.32);
          headGroup.add(rim);
        }
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.05), goldBuckleMat);
        bridge.position.set(0, 0.05, 1.34);
        headGroup.add(bridge);
      }

      // 6. Crooked Stitched Pointed Wizard Hat + House Band + Gold Buckle!
      const hatGroup = new THREE.Group();
      hatGroup.position.y = 0.92;
      hatGroup.rotation.x = -0.08;

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.18, 18), hatDarkMat);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.44, 0.38, 16), robeMat);
      band.position.y = 0.24;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.44, 0.16), goldBuckleMat);
      buckle.position.set(0, 0.26, 1.42);

      const lowerCone = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.36, 1.65, 14), hatDarkMat);
      lowerCone.position.y = 1.15;
      const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.74, 1.65, 12), hatDarkMat);
      tipCone.position.set(-0.28, 2.55, -0.15);
      tipCone.rotation.z = 0.34;
      tipCone.rotation.x = -0.18;

      hatGroup.add(brim, band, buckle, lowerCone, tipCone);
      headGroup.add(hatGroup);
      bodyPivot.add(headGroup);

      // Carried 3D Potion Ingredient / Glowing Rune Crystal Floating Above Hands
      const carryGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.95),
        new THREE.MeshBasicMaterial({ color: 0x4ade80 })
      );
      carryGem.position.set(0, 3.2, 2.25);
      carryGem.visible = false;
      bodyPivot.add(carryGem);

      // Protego Guardian Shield Sphere
      const protegoSphere = new THREE.Mesh(
        new THREE.SphereGeometry(3.2, 18, 18),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.26, wireframe: true })
      );
      protegoSphere.position.y = 3.5;
      protegoSphere.visible = false;
      group.add(protegoSphere);

      this.dynamicGroup.add(group);

      return {
        group,
        bodyPivot,
        legL,
        legR,
        armL,
        armR,
        scarfTail,
        headGroup,
        robeMat,
        scarfMat,
        skinMat,
        hatDarkMat,
        carryGem,
        protegoSphere,
        selfHalo,
        prevX: p.x || 1200,
        prevY: p.y || 840,
        walkPhase: (seed % 100) * 0.1
      };
    }

    createStatueMesh(b) {
      const THREE = window.THREE;
      const group = new THREE.Group();
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, metalness: 0.08 });

      // Glowing purple petrification rune ring on stone floor
      const rune = new THREE.Mesh(
        new THREE.RingGeometry(1.9, 2.55, 22),
        new THREE.MeshBasicMaterial({ color: 0xc084fc, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      rune.rotation.x = -Math.PI / 2;
      rune.position.y = 0.12;

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.85, 3.3, 12), stoneMat);
      torso.rotation.z = Math.PI / 2.25;
      torso.position.y = 1.15;
      torso.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 12), stoneMat);
      head.position.set(-2.05, 1.35, 0);

      const hat = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.1, 10), stoneMat);
      hat.rotation.z = Math.PI / 1.8;
      hat.position.set(-3.35, 1.65, 0);

      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.65 + i * 0.15),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xc084fc : 0xe879f9 })
        );
        shard.position.set(-0.8 + i * 0.9, 2.1 + (i % 2) * 0.4, (i - 1) * 0.45);
        group.add(shard);
      }

      group.add(rune, torso, head, hat);
      group.position.set(wxTo3D(b.x), 0, wyTo3D(b.y));
      this.dynamicGroup.add(group);
      return group;
    }

    project(wx, wy, heightY, width, height) {
      if (!this.webglReady || !this.camera) {
        const scale = Math.min(width / 1000, height / 640);
        return {
          x: width * 0.5 + (wx - this.camX) * scale,
          y: height * 0.5 + (wy - this.camY) * scale - heightY * 6 * scale,
          visible: true
        };
      }
      const v = new window.THREE.Vector3(wxTo3D(wx), heightY, wyTo3D(wy));
      v.project(this.camera);
      return {
        x: (v.x * 0.5 + 0.5) * width,
        y: (-v.y * 0.5 + 0.5) * height,
        visible: v.z < 1
      };
    }

    render(state, meId, canvas2d, timeSec) {
      const E = window.HogwartsEngine;
      if (!state || !E || !canvas2d) return;

      const ctx = canvas2d.getContext('2d');
      const W = canvas2d.width || 1280;
      const H = canvas2d.height || 720;

      const me = (state.players || []).find(p => p.id === meId) || state.players[0];
      const targetX = me && Number.isFinite(me.x) ? me.x : 1200;
      const targetY = me && Number.isFinite(me.y) ? me.y : 840;
      this.camX += (targetX - this.camX) * 0.16;
      this.camY += (targetY - this.camY) * 0.16;

      if (state.cauldron && state.cauldron.explodeFlash > 50) {
        this.shakeMag = Math.max(this.shakeMag, 0.85);
      }
      this.shakeMag *= 0.88;
      const shakeX = this.shakeMag > 0.02 ? (Math.random() - 0.5) * this.shakeMag : 0;
      const shakeZ = this.shakeMag > 0.02 ? (Math.random() - 0.5) * this.shakeMag : 0;

      if (this.webglReady && this.renderer && this.camera) {
        const cx = wxTo3D(this.camX) + shakeX;
        const cz = wyTo3D(this.camY) + shakeZ;
        // Close Toy-Diorama angle: big expressive characters & rich architectural depth!
        this.camera.position.set(cx, 37.5, cz + 33.5);
        this.camera.lookAt(cx, 2.2, cz - 1.2);
        this.camera.updateMatrixWorld();

        const isDarkness = Boolean(state.sabotage && state.sabotage.active === 'darkness');
        if (this.playerLight) {
          this.playerLight.position.set(cx, 9.5, cz);
          this.playerLight.intensity = isDarkness ? 1.55 : 2.85;
        }
        if (this.ambientLight) {
          this.ambientLight.intensity = isDarkness ? 0.45 : 1.55;
        }
        if (this.sunLight) {
          this.sunLight.intensity = isDarkness ? 0.58 : 2.35;
        }

        // Flicker room lights, candles, torches & bubbling cauldron!
        for (const rl of this.roomLights) {
          rl.light.intensity = (isDarkness ? 0.35 : 1) * rl.baseInt * (0.92 + Math.sin(timeSec * 5.2 + rl.phase) * 0.08);
        }
        for (const c of this.floatingCandles) {
          c.group.position.y = c.baseH + Math.sin(timeSec * 2.1 + c.phase) * 0.42;
        }
        for (let i = 0; i < this.flooFlames.length; i++) {
          this.flooFlames[i].scale.y = 0.86 + Math.sin(timeSec * 9.5 + i) * 0.2;
        }
        for (let i = 0; i < this.torchFlames.length; i++) {
          const s = 0.88 + Math.sin(timeSec * 12 + i * 1.7) * 0.18;
          this.torchFlames[i].scale.set(s, s * 1.12, s);
        }

        const caulToxic = Boolean(state.cauldron && (state.cauldron.unstable || state.cauldron.explodeFlash > 0));
        if (this.cauldronLiquid) {
          this.cauldronLiquid.material.color.setHex(caulToxic ? 0xc026d3 : 0x10b981);
        }
        for (const b of this.cauldronBubbles) {
          const cycle = (timeSec * 1.35 + b.offset) % 1;
          b.mesh.position.y = 3.35 + cycle * 2.8;
          const sc = Math.sin(cycle * Math.PI) * 1.15;
          b.mesh.scale.set(sc, sc, sc);
          b.mesh.material.color.setHex(caulToxic ? 0xe879f9 : 0x6ee7b7);
        }

        if (this.bridgeGroup && state.bridge) {
          this.bridgeGroup.visible = Boolean(state.bridge.extended);
        }
        if (this.mandrakeGroup && state.mandrake) {
          const s = 1 + (state.mandrake.charge || 0) * 0.006;
          this.mandrakeGroup.scale.set(s, s, s);
          this.mandrakeGroup.rotation.y = Math.sin(timeSec * 4) * 0.12;
        }
        for (const eye of this.portraitEyeMeshes) {
          eye.material.color.setHex(state.portraitsActive ? 0xfacc15 : 0x334155);
        }
        for (const [, dEntry] of this.doorMeshes.entries()) {
          const closedSec = (state.closedDoors && state.closedDoors[dEntry.room]) || 0;
          const goalY = closedSec > 0 ? 3.2 : -4.5;
          dEntry.mesh.position.y += (goalY - dEntry.mesh.position.y) * 0.25;
        }

        // Sync & Animate Articulated 3D Chibi Wizards
        const seenIds = new Set();
        for (const p of state.players || []) {
          seenIds.add(p.id);
          let wm = this.wizardMeshes.get(p.id);
          if (!wm) {
            wm = this.createWizardMesh(p);
            this.wizardMeshes.set(p.id, wm);
          }

          const shouldShow = Boolean(p.visible) && Number.isFinite(p.x) && !p.inFloo;
          wm.group.visible = shouldShow;
          if (shouldShow) {
            const dx = p.x - wm.prevX;
            const dy = p.y - wm.prevY;
            const moveDelta = Math.hypot(dx, dy);
            wm.prevX = p.x;
            wm.prevY = p.y;

            const isMoving = moveDelta > 0.35 && p.alive;
            if (isMoving) wm.walkPhase += Math.min(0.45, moveDelta * 0.085);

            const swing = isMoving ? Math.sin(wm.walkPhase) * 0.58 : 0;
            wm.legL.rotation.x = swing;
            wm.legR.rotation.x = -swing;
            wm.armL.rotation.x = p.carrying ? -0.95 : -swing * 0.7;
            wm.armR.rotation.x = swing * 0.55;
            wm.scarfTail.rotation.z = Math.sin(timeSec * 4.5 + wm.walkPhase) * 0.18;

            const bob = !p.alive
              ? 1.65 + Math.sin(timeSec * 3.2 + wm.walkPhase) * 0.42
              : isMoving
                ? Math.abs(Math.sin(wm.walkPhase)) * 0.28
                : Math.sin(timeSec * 2.4 + wm.walkPhase) * 0.06;

            wm.group.position.set(wxTo3D(p.x), 0, wyTo3D(p.y));
            wm.bodyPivot.position.y = bob;
            wm.bodyPivot.rotation.y = -(p.facing || 0) + Math.PI * 0.5;
            wm.bodyPivot.rotation.z = p.stunned ? Math.sin(timeSec * 28) * 0.24 : 0;

            const isGhost = !p.alive;
            const isShadow = p.name === 'Bóng Áo Chùng (?)';
            wm.robeMat.color.set(isGhost ? '#93c5fd' : isShadow ? '#1e1b4b' : p.robeColor || '#dc2626');
            wm.robeMat.transparent = isGhost || Boolean(p.invisible);
            wm.robeMat.opacity = isGhost ? 0.5 : p.invisible ? 0.32 : 1;

            const houseSpec = E.HOUSES[(p.house || 0) % 4];
            wm.scarfMat.color.set(isShadow ? '#475569' : houseSpec.accent);
            wm.selfHalo.visible = Boolean(me && p.id === me.id && p.alive);

            wm.carryGem.visible = Boolean(p.carrying);
            if (p.carrying) {
              const itemColors = { herb: 0x4ade80, scale: 0x38bdf8, star: 0xfacc15, rune: 0xc084fc };
              wm.carryGem.material.color.setHex(itemColors[p.carrying] || 0xfbbf24);
              wm.carryGem.rotation.y = timeSec * 3.0;
            }
            wm.protegoSphere.visible = Boolean(p.protego);
            if (p.protego) wm.protegoSphere.rotation.y = timeSec * 1.5;
          }
        }
        for (const [id, wm] of this.wizardMeshes.entries()) {
          if (!seenIds.has(id)) {
            this.dynamicGroup.remove(wm.group);
            this.wizardMeshes.delete(id);
          }
        }

        // Sync Petrified Statues
        const seenBodies = new Set();
        for (const b of state.bodies || []) {
          seenBodies.add(b.id);
          if (!this.bodyMeshes.has(b.id)) {
            this.bodyMeshes.set(b.id, this.createStatueMesh(b));
          }
        }
        for (const [bId, bm] of this.bodyMeshes.entries()) {
          if (!seenBodies.has(bId)) {
            this.dynamicGroup.remove(bm);
            this.bodyMeshes.delete(bId);
          }
        }

        this.renderer.render(this.scene, this.camera);
      }

      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);

      // 2D Fallback Map if WebGL is unavailable (headless tests)
      if (!this.webglReady) {
        ctx.fillStyle = '#0e0b1d';
        ctx.fillRect(0, 0, W, H);
        for (const rm of E.ROOMS) {
          const tl = this.project(rm.x, rm.y, 0, W, H);
          const br = this.project(rm.x + rm.w, rm.y + rm.h, 0, W, H);
          ctx.fillStyle = rm.theme;
          ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        }
        for (const p of state.players || []) {
          if (!p.visible || !Number.isFinite(p.x)) continue;
          const sp = this.project(p.x, p.y, 2, W, H);
          ctx.fillStyle = p.robeColor || '#ef4444';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ======================================================================
      // SOFT FEATHERED VOLUMETRIC-LOOK FOG-OF-WAR LIGHTMAP
      // Zero harsh 2D polygon teeth — blurred offscreen lightmap veil!
      // ======================================================================
      if (me && me.alive && state.phase === 'roam' && state.status === 'playing' && this.fogCanvas && this.fogCtx) {
        const fw = this.fogCanvas.width;
        const fh = this.fogCanvas.height;
        const fg = this.fogCtx;
        const vr = state.visionRadius || 390;
        const rayCount = 144;
        const pseudoRoom = { closedDoors: state.closedDoors || {} };

        fg.save();
        fg.clearRect(0, 0, fw, fh);
        fg.fillStyle = state.sabotage && state.sabotage.active === 'darkness'
          ? 'rgba(5, 4, 15, 0.88)'
          : 'rgba(10, 8, 26, 0.56)';
        fg.fillRect(0, 0, fw, fh);

        fg.globalCompositeOperation = 'destination-out';
        if ('filter' in fg) fg.filter = 'blur(11px)';

        fg.beginPath();
        for (let i = 0; i <= rayCount; i++) {
          const ang = (i / rayCount) * Math.PI * 2;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          let hitDist = vr;
          const steps = 16;
          for (let s = 1; s <= steps; s++) {
            const d = (s / steps) * vr;
            if (!E.hasLineOfSight(pseudoRoom, me.x, me.y, me.x + cos * d, me.y + sin * d)) {
              let lo = ((s - 1) / steps) * vr;
              let hi = d;
              for (let b = 0; b < 4; b++) {
                const mid = (lo + hi) * 0.5;
                if (E.hasLineOfSight(pseudoRoom, me.x, me.y, me.x + cos * mid, me.y + sin * mid)) lo = mid;
                else hi = mid;
              }
              hitDist = hi;
              break;
            }
          }
          const pt = this.project(me.x + cos * hitDist, me.y + sin * hitDist, 1.5, fw, fh);
          if (i === 0) fg.moveTo(pt.x, pt.y);
          else fg.lineTo(pt.x, pt.y);
        }
        fg.closePath();
        fg.fillStyle = 'rgba(0, 0, 0, 1)';
        fg.fill();
        fg.restore();

        ctx.drawImage(this.fogCanvas, 0, 0, W, H);
      }

      // ======================================================================
      // CRISP ENCHANTED PARCHMENT & GOLD TACTICAL ANNOTATIONS
      // ======================================================================
      ctx.save();
      ctx.textAlign = 'center';

      // Subtle Engraved Room Titles (only when near camera)
      for (const rm of E.ROOMS) {
        const center = this.project(rm.x + rm.w * 0.5, rm.y + 52, 0.4, W, H);
        if (center.x > 40 && center.x < W - 40 && center.y > 30 && center.y < H - 30) {
          ctx.font = '700 13px Georgia, "Palatino Linotype", serif';
          ctx.fillStyle = 'rgba(253, 230, 138, 0.55)';
          ctx.fillText(`✦ ${rm.name.toUpperCase()} ✦`, center.x, center.y);
        }
      }

      // Cauldron & Mandrake Floating Badges
      const caulScreen = this.project(E.STATIONS.cauldron.x, E.STATIONS.cauldron.y, 5.4, W, H);
      if (caulScreen.x > 0 && caulScreen.x < W && caulScreen.y > 0 && caulScreen.y < H) {
        const unstable = state.cauldron && state.cauldron.unstable;
        const cLabel = unstable
          ? '⚠️ VẠC SỦI KHÓI ĐỘC!!'
          : `🧪 Vạc Độc Dược (${(state.cauldron && state.cauldron.count) || 0}/3)`;
        this.drawPillBadge(ctx, caulScreen.x, caulScreen.y, cLabel, unstable ? '#f43f5e' : '#34d399');
      }

      const manScreen = this.project(E.STATIONS.mandrake.x, E.STATIONS.mandrake.y, 5.4, W, H);
      if (manScreen.x > 0 && manScreen.x < W && manScreen.y > 0 && manScreen.y < H) {
        this.drawPillBadge(ctx, manScreen.x, manScreen.y, `🌱 Nhân Sâm ${(state.mandrake && state.mandrake.charge) || 0}%`, '#a3e635');
      }

      // Seer Footprints
      for (const fp of state.footprints || []) {
        const sp = this.project(fp.x, fp.y, 0.35, W, H);
        ctx.fillStyle = fp.color || '#38bdf8';
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Glowing Depulso Spell Bolts with Comet Glow
      for (const b of state.bolts || []) {
        const sp = this.project(b.x, b.y, 3.0, W, H);
        const grad = ctx.createRadialGradient(sp.x, sp.y, 2, sp.x, sp.y, 18);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.4, '#38bdf8');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Magical Shockwave Rings
      for (const ef of state.effects || []) {
        const sp = this.project(ef.x, ef.y, 3.0, W, H);
        if (ef.type === 'cauldron_boom') {
          ctx.strokeStyle = 'rgba(217, 70, 239, 0.88)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(14, (72 - ef.ttl) * 2.8), 0, Math.PI * 2);
          ctx.stroke();
        } else if (ef.type === 'floo_puff') {
          const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 34);
          g.addColorStop(0, 'rgba(52, 211, 153, 0.85)');
          g.addColorStop(1, 'rgba(16, 185, 129, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 34, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Petrified Statues Beacons
      for (const b of state.bodies || []) {
        const sp = this.project(b.x, b.y, 4.6, W, H);
        this.drawPillBadge(ctx, sp.x, sp.y, `🗿 Tượng ${b.victimName} [R Báo Án]`, '#fb7185');
        if (b.escapeCompass) {
          this.drawPillBadge(ctx, sp.x, sp.y - 26, `🔮 ${b.ageSec}s trước · Hung thủ hướng ${b.escapeCompass}`, '#38bdf8');
        }
      }

      // Soul Thief Spectral Compass
      if (state.soulCompass && me) {
        const mePos = this.project(me.x, me.y, 2.5, W, H);
        const cx = mePos.x + Math.cos(state.soulCompass.angle) * 68;
        const cy = mePos.y + Math.sin(state.soulCompass.angle) * 68;
        this.drawPillBadge(ctx, cx, cy, `👻 Linh hồn (${state.soulCompass.compass})`, '#c084fc');
      }

      // Character Nameplates & Parchment Speech Bubbles
      for (const p of state.players || []) {
        if (!p.visible || !Number.isFinite(p.x) || p.inFloo) continue;
        const sp = this.project(p.x, p.y, 9.2, W, H);
        const isDEAlly = p.faction === 'death_eater' && me && me.faction === 'death_eater';
        const label = !p.alive ? `👻 ${p.name}` : p.name;
        this.drawPillBadge(
          ctx,
          sp.x,
          sp.y,
          label,
          isDEAlly ? '#ef4444' : p.robeColor || '#fbbf24',
          isDEAlly ? '#fecaca' : '#f8fafc'
        );

        if (p.emote) {
          ctx.font = '800 12.5px system-ui, -apple-system, sans-serif';
          const ew = Math.max(96, ctx.measureText(p.emote).width + 24);
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(sp.x - ew * 0.5, sp.y - 42, ew, 25, 12);
          else ctx.rect(sp.x - ew * 0.5, sp.y - 42, ew, 25);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1e1b4b';
          ctx.fillText(p.emote, sp.x, sp.y - 25);
        }
      }

      ctx.restore();
    }

    drawPillBadge(ctx, x, y, text, borderHex, textHex = '#fef3c7') {
      ctx.font = '800 12px system-ui, -apple-system, sans-serif';
      const tw = Math.max(64, ctx.measureText(text).width + 22);
      ctx.fillStyle = 'rgba(13, 10, 28, 0.86)';
      ctx.strokeStyle = borderHex || '#fbbf24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - tw * 0.5, y - 12, tw, 23, 11);
      else ctx.rect(x - tw * 0.5, y - 12, tw, 23);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = textHex;
      ctx.fillText(text, x, y + 4);
    }
  }

  window.HogwartsRenderer3D = new HogwartsRenderer3D();
  window.drawWizardPortrait2D = drawWizardPortrait2D;
})();
