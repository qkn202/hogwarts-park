'use strict';

// ============================================================================
// SOCKBOUND PASTEL 3D RENDERER — Three.js Orthographic Monument Valley World
// + Authentic 3D Sculpted Harry Potter House-Elves (Dobby, Winky, Kreacher, Hokey...)
// ============================================================================

(function () {
  const INK_HEX = 0x2b283a;
  const INK_CSS = '#2b283a';

  const STAGE_THEMES = {
    peach: { bg: '#fff9f2', top: '#fff5f7', main: '#ffb3c6', accent: '#ffd166', monument: '#e9d5ff' },
    mint: { bg: '#f3fcf8', top: '#ecfdf5', main: '#6ee7b7', accent: '#ffd166', monument: '#bae6fd' },
    lavender: { bg: '#f8f6ff', top: '#f3e8ff', main: '#c4b5fd', accent: '#ff9ebb', monument: '#fde68a' },
    honey: { bg: '#fffdf2', top: '#fef9c3', main: '#fde047', accent: '#ff7b9c', monument: '#c4b5fd' },
    sky: { bg: '#f2faff', top: '#e0f2fe', main: '#7dd3fc', accent: '#ffd166', monument: '#fbcfe8' },
    coral: { bg: '#fff5f6', top: '#ffe4e6', main: '#ff8fa3', accent: '#5cd6b3', monument: '#fde68a' },
    periwinkle: { bg: '#f4f7ff', top: '#e0e7ff', main: '#93c5fd', accent: '#ffd166', monument: '#fbcfe8' },
    sunlit: { bg: '#fffcf0', top: '#fef3c7', main: '#fcd34d', accent: '#6ee7b7', monument: '#ddd6fe' },
    twilight: { bg: '#252242', top: '#4c467a', main: '#6d65a3', accent: '#fde047', monument: '#393463' },
    royal_pastel: { bg: '#fff8f6', top: '#fef3c7', main: '#fda4af', accent: '#6ee7b7', monument: '#c4b5fd' }
  };

  const BLOCK_COLORS = {
    peach: 0xffb3c6,
    mint: 0x6ee7b7,
    lavender: 0xc4b5fd,
    honey: 0xfde047,
    sky: 0x7dd3fc,
    coral: 0xff7b9c
  };

  function getCastSpec(elfModel, idx) {
    const cast = (window.PicoEngine && window.PicoEngine.CAST) || [];
    return cast.find(c => c.id === elfModel) || cast[idx % Math.max(1, cast.length)] || {
      id: 'dobby',
      name: 'Dobby',
      skin: '#f2c6a0',
      innerEar: '#f4978e',
      eyeColor: '#16a34a',
      tunicColor: '#efe5d5',
      trimColor: '#ff7b9c',
      earStyle: 'bat',
      noseStyle: 'pointed',
      prop: 'sock',
      sockColor: '#ffd166'
    };
  }

  function makeLabelCanvas(text, subText, bgColor, textColor = INK_CSS, width = 192, height = 96) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d');
    if (!g) return c;
    g.fillStyle = bgColor;
    g.strokeStyle = INK_CSS;
    g.lineWidth = 6;
    g.beginPath();
    if (g.roundRect) g.roundRect(6, 6, width - 12, height - 12, 18);
    else g.rect(6, 6, width - 12, height - 12);
    g.fill();
    g.stroke();

    g.fillStyle = textColor;
    g.textAlign = 'center';
    g.font = '800 38px system-ui, -apple-system, sans-serif';
    g.fillText(text, width * 0.5, subText ? 48 : 60);
    if (subText) {
      g.font = '700 20px system-ui, -apple-system, sans-serif';
      g.fillText(subText, width * 0.5, 76);
    }
    return c;
  }

  function makeTagCanvas(label, accentHex) {
    const c = document.createElement('canvas');
    c.width = 220;
    c.height = 56;
    const g = c.getContext('2d');
    if (!g) return c;
    g.fillStyle = 'rgba(255,251,244,0.94)';
    g.strokeStyle = INK_CSS;
    g.lineWidth = 4;
    g.beginPath();
    if (g.roundRect) g.roundRect(6, 6, 208, 42, 20);
    else g.rect(6, 6, 208, 42);
    g.fill();
    g.stroke();

    g.fillStyle = accentHex || '#ff7b9c';
    g.beginPath();
    g.arc(28, 27, 9, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = INK_CSS;
    g.font = '800 22px system-ui, -apple-system, sans-serif';
    g.textAlign = 'left';
    g.fillText(label.slice(0, 14), 45, 35);
    return c;
  }

  class PicoRenderer3D {
    constructor() {
      this.webglReady = false;
      this.initAttempted = false;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.inkLineMat = null;
      this.staticGroup = null;
      this.dynamicGroup = null;
      this.bgGroup = null;
      this.builtKey = '';

      this.blockMeshes = new Map();
      this.bridgeMeshes = new Map();
      this.buttonMeshes = new Map();
      this.seesawMeshes = new Map();
      this.liftMeshes = new Map();
      this.toggleMeshes = new Map();
      this.elfRigs = new Map();

      this.sockMesh = null;
      this.doorGroup = null;
      this.orbMesh = null;
      this.goalRingMesh = null;
      this.lanternGroup = null;
      this.lanternLight = null;
      this.jumpRopeBar = null;
      this.laserLine = null;
      this.mirrorMesh = null;
      this.tetherLine = null;

      this.camX = 520;
      this.camY = 155;
      this.camZoom = 1.0;
      this.viewW = 1200;
      this.viewH = 660;
    }

    tryInitThree(canvas3d) {
      const THREE = window.THREE;
      if (!THREE || !canvas3d || this.webglReady) return this.webglReady;
      if (this.initAttempted) return false;
      this.initAttempted = true;

      try {
        const renderer = new THREE.WebGLRenderer({
          canvas: canvas3d,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance'
        });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color('#fff9f2');

        const camera = new THREE.OrthographicCamera(-600, 600, 330, -330, 10, 2200);

        // Monument Valley Pastel 3-Tone Directional Lighting
        const hemi = new THREE.HemisphereLight(0xfffdf7, 0xd8c8ff, 1.35);
        scene.add(hemi);

        const sun = new THREE.DirectionalLight(0xfff5e4, 1.15);
        sun.position.set(-220, 460, 360);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.camera.near = 50;
        sun.shadow.camera.far = 1400;
        sun.shadow.camera.left = -750;
        sun.shadow.camera.right = 750;
        sun.shadow.camera.top = 500;
        sun.shadow.camera.bottom = -300;
        scene.add(sun);

        const fill = new THREE.DirectionalLight(0xfbcfe8, 0.38);
        fill.position.set(340, -120, 220);
        scene.add(fill);

        this.inkLineMat = new THREE.LineBasicMaterial({ color: INK_HEX });
        this.bgGroup = new THREE.Group();
        this.staticGroup = new THREE.Group();
        this.dynamicGroup = new THREE.Group();
        scene.add(this.bgGroup);
        scene.add(this.staticGroup);
        scene.add(this.dynamicGroup);

        this.renderer = renderer;
        this.scene = scene;
        this.camera = camera;
        this.hemiLight = hemi;
        this.webglReady = true;
        this.resize(canvas3d.clientWidth || 1200, canvas3d.clientHeight || 660, window.devicePixelRatio || 1);
        return true;
      } catch (_err) {
        this.webglReady = false;
        return false;
      }
    }

    resize(w, h, dpr = 1) {
      this.viewW = Math.max(320, w);
      this.viewH = Math.max(220, h);
      if (!this.webglReady) return;
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.setSize(this.viewW, this.viewH, false);
    }

    makeOutlinedBox(w, h, d, colorHex, castShadow = true) {
      const THREE = window.THREE;
      const group = new THREE.Group();
      const geo = new THREE.BoxGeometry(w, h, d);
      const mat = new THREE.MeshLambertMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      group.add(mesh);

      const edges = new THREE.EdgesGeometry(geo);
      const lines = new THREE.LineSegments(edges, this.inkLineMat);
      group.add(lines);
      group.userData.mesh = mesh;
      group.userData.mat = mat;
      return group;
    }

    // Build an authentic 3D Harry Potter House-Elf rig!
    createHouseElfRig3D(player, idx) {
      const THREE = window.THREE;
      const spec = getCastSpec(player.elfModel, idx);
      const houses = (window.PicoEngine && window.PicoEngine.HOUSES) || [];
      const house = houses[(player.house || 0) % Math.max(1, houses.length)] || { color: '#ff7b9c' };

      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const skinMat = new THREE.MeshLambertMaterial({ color: spec.skin });
      const innerEarMat = new THREE.MeshLambertMaterial({ color: spec.innerEar });
      const tunicMat = new THREE.MeshLambertMaterial({ color: spec.tunicColor });
      const houseMat = new THREE.MeshLambertMaterial({ color: house.color });
      const sockMat = new THREE.MeshLambertMaterial({ color: spec.sockColor || '#ffd166' });
      const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
      const irisMat = new THREE.MeshBasicMaterial({ color: spec.eyeColor });

      // 1. Nimble House-Elf Legs & Feet (Dobby wears 1 mismatched Freedom Sock on left foot!)
      const legGeo = new THREE.CapsuleGeometry(2.3, 5.5, 6, 10);
      const legL = new THREE.Mesh(legGeo, spec.prop === 'sock' ? sockMat : skinMat);
      legL.position.set(-4.8, 5.2, 0);
      legL.castShadow = true;
      bodyPivot.add(legL);

      const footGeo = new THREE.BoxGeometry(5.5, 3.2, 8.2);
      const footL = new THREE.Mesh(footGeo, spec.prop === 'sock' ? sockMat : skinMat);
      footL.position.set(0, -3.2, 1.8);
      legL.add(footL);

      const legR = new THREE.Mesh(legGeo, skinMat);
      legR.position.set(4.8, 5.2, 0);
      legR.castShadow = true;
      bodyPivot.add(legR);

      const footR = new THREE.Mesh(footGeo, skinMat);
      footR.position.set(0, -3.2, 1.8);
      legR.add(footR);

      // 2. Knotted Pillowcase / Tea-Towel Tunic
      const tunicGeo = new THREE.CylinderGeometry(7.2, 10.2, 15.5, 14);
      const tunic = new THREE.Mesh(tunicGeo, tunicMat);
      tunic.position.set(0, 15.5, 0);
      tunic.castShadow = true;
      tunic.receiveShadow = true;
      bodyPivot.add(tunic);

      const tunicEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(7.3, 10.3, 15.6, 8)), this.inkLineMat);
      tunicEdges.position.copy(tunic.position);
      bodyPivot.add(tunicEdges);

      // Hogwarts House Scarf Collar
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(6.8, 1.55, 8, 18), houseMat);
      scarf.rotation.x = Math.PI * 0.5;
      scarf.position.set(0, 22.5, 0);
      bodyPivot.add(scarf);

      // Character-specific Harry Potter props on torso
      if (spec.prop === 'sock') {
        // Dobby's pillowcase shoulder knot!
        const knot = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 10), tunicMat);
        knot.position.set(-6.5, 22.8, 2);
        bodyPivot.add(knot);
      } else if (spec.prop === 'locket') {
        // Kreacher's Golden Slytherin Locket!
        const locket = new THREE.Mesh(
          new THREE.CylinderGeometry(3.2, 3.2, 1.4, 14),
          new THREE.MeshLambertMaterial({ color: 0xfbbf24 })
        );
        locket.rotation.x = Math.PI * 0.5;
        locket.position.set(0, 16.5, 9.2);
        bodyPivot.add(locket);
      } else if (spec.prop === 'glasses') {
        // Hokey's white kitchen apron!
        const apron = new THREE.Mesh(new THREE.BoxGeometry(11, 10, 1.5), whiteMat);
        apron.position.set(0, 14.5, 8.8);
        bodyPivot.add(apron);
      }

      // 3. Thin Articulated House-Elf Arms
      const armGeo = new THREE.CapsuleGeometry(1.9, 8.0, 6, 8);
      const armL = new THREE.Mesh(armGeo, skinMat);
      armL.position.set(-9.5, 17.5, 0);
      bodyPivot.add(armL);

      const armR = new THREE.Mesh(armGeo, skinMat);
      armR.position.set(9.5, 17.5, 0);
      bodyPivot.add(armR);

      // 4. Sculpted House-Elf Head + Tennis-Ball Eyes + Pointed/Bulbous Snout + Long Bat Ears!
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 30.5, 0);
      bodyPivot.add(headGroup);

      const cranium = new THREE.Mesh(new THREE.SphereGeometry(9.6, 18, 14), skinMat);
      cranium.scale.set(1.08, 0.92, 0.94);
      cranium.castShadow = true;
      headGroup.add(cranium);

      // Enormous Tennis-Ball Eyes
      [-4.1, 4.1].forEach(ex => {
        const eyeball = new THREE.Mesh(new THREE.SphereGeometry(3.35, 14, 12), whiteMat);
        eyeball.position.set(ex, 0.6, 7.6);
        headGroup.add(eyeball);

        const iris = new THREE.Mesh(new THREE.CircleGeometry(2.15, 14), irisMat);
        iris.position.set(ex, 0.6, 10.95);
        headGroup.add(iris);

        const pupil = new THREE.Mesh(new THREE.CircleGeometry(1.1, 12), pupilMat);
        pupil.position.set(ex, 0.6, 11.02);
        headGroup.add(pupil);

        const glint = new THREE.Mesh(new THREE.CircleGeometry(0.65, 8), whiteMat);
        glint.position.set(ex - 0.8, 1.5, 11.08);
        headGroup.add(glint);
      });

      // Iconic House-Elf Snout / Nose
      if (spec.noseStyle === 'bulbous') {
        const snout = new THREE.Mesh(new THREE.SphereGeometry(3.1, 12, 10), innerEarMat);
        snout.scale.set(1.1, 0.85, 1.35);
        snout.position.set(0, -1.8, 10.2);
        headGroup.add(snout);

        // Kreacher's bushy white eyebrows
        [-4.2, 4.2].forEach(bx => {
          const brow = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.6, 2.0), whiteMat);
          brow.position.set(bx, 4.3, 9.2);
          brow.rotation.z = bx < 0 ? -0.18 : 0.18;
          headGroup.add(brow);
        });
      } else {
        const noseLen = spec.noseStyle === 'petite' ? 5.8 : 7.8;
        const nose = new THREE.Mesh(new THREE.ConeGeometry(2.1, noseLen, 10), innerEarMat);
        nose.rotation.x = Math.PI * 0.56;
        nose.position.set(0, -1.8, 10.6);
        headGroup.add(nose);
      }

      // Hokey's Round Golden Spectacles + Chef Toque!
      if (spec.prop === 'glasses') {
        const rimMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
        [-4.1, 4.1].forEach(gx => {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.42, 8, 18), rimMat);
          rim.position.set(gx, 0.6, 10.6);
          headGroup.add(rim);
        });
        const toque = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 4.4, 5.5, 12), whiteMat);
        toque.position.set(0, 10.2, 0);
        headGroup.add(toque);
      } else if (spec.prop === 'bow') {
        // Winky's Sky-Blue Ribbon Bow!
        const bowMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
        [-3.6, 3.6].forEach(bx => {
          const wing = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.4, 8), bowMat);
          wing.rotation.z = bx < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          wing.position.set(bx, 9.5, 1.5);
          headGroup.add(wing);
        });
      } else if (spec.prop === 'sprout') {
        // Pokey's Herbology Mandrake Leaf!
        const leafMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 5, 6), leafMat);
        stem.position.set(0, 10.5, 0);
        headGroup.add(stem);
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(2.8, 8, 8), leafMat);
        leaf.scale.set(1.6, 0.5, 0.9);
        leaf.position.set(2.2, 12.8, 0);
        headGroup.add(leaf);
      }

      // Long Bat-Like Articulated House-Elf Ears!
      const earPivots = [];
      [-1, 1].forEach(side => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 9.2, 0.8, 0);

        const earCone = new THREE.Mesh(new THREE.ConeGeometry(3.6, 15.5, 10), skinMat);
        earCone.scale.set(1, 1, 0.38);
        earCone.rotation.z = -side * (spec.earStyle === 'droop' ? 1.88 : 1.35);
        earCone.position.set(side * 6.8, spec.earStyle === 'droop' ? -2.2 : 1.2, 0);
        pivot.add(earCone);

        const inner = new THREE.Mesh(new THREE.ConeGeometry(2.1, 10.5, 8), innerEarMat);
        inner.scale.set(1, 1, 0.25);
        inner.rotation.copy(earCone.rotation);
        inner.position.set(side * 6.2, earCone.position.y, 0.9);
        pivot.add(inner);

        // Kreacher's iconic white ear-hair tufts!
        if (spec.earStyle === 'tuft') {
          const tuft = new THREE.Mesh(new THREE.SphereGeometry(2.8, 8, 8), whiteMat);
          tuft.scale.set(1.4, 0.8, 0.8);
          tuft.position.set(side * 3.8, -1.2, 1.2);
          pivot.add(tuft);
        }

        headGroup.add(pivot);
        earPivots.push({ pivot, side, baseDroop: spec.earStyle === 'droop' ? -0.25 : 0.1 });
      });

      // 5. Floating Nameplate Sprite (P1 · Dobby)
      const tagPrefix = player.isBot ? 'AI' : `P${idx + 1}`;
      const tagTex = new THREE.CanvasTexture(makeTagCanvas(`${tagPrefix}·${spec.name}`, house.color));
      tagTex.colorSpace = THREE.SRGBColorSpace;
      const tagMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false });
      const tagSprite = new THREE.Sprite(tagMat);
      tagSprite.scale.set(58, 15, 1);
      tagSprite.position.set(0, 52, 8);
      root.add(tagSprite);

      root.userData = {
        specId: spec.id,
        house: player.house,
        bodyPivot,
        headGroup,
        legL,
        legR,
        armL,
        armR,
        earPivots,
        tagSprite,
        calloutText: ''
      };
      return root;
    }

    rebuildStaticStage(state) {
      const THREE = window.THREE;
      while (this.staticGroup.children.length) {
        this.staticGroup.remove(this.staticGroup.children[0]);
      }
      while (this.bgGroup.children.length) {
        this.bgGroup.remove(this.bgGroup.children[0]);
      }
      while (this.dynamicGroup.children.length) {
        this.dynamicGroup.remove(this.dynamicGroup.children[0]);
      }

      this.blockMeshes.clear();
      this.bridgeMeshes.clear();
      this.buttonMeshes.clear();
      this.seesawMeshes.clear();
      this.liftMeshes.clear();
      this.toggleMeshes.clear();
      this.elfRigs.clear();
      this.sockMesh = null;
      this.doorGroup = null;
      this.orbMesh = null;
      this.lanternGroup = null;
      this.jumpRopeBar = null;
      this.laserLine = null;
      this.mirrorMesh = null;
      this.tetherLine = null;

      const lv = (window.PicoEngine && window.PicoEngine.levels[state.level]) || { palette: 'peach', width: 1120 };
      const theme = STAGE_THEMES[lv.palette] || STAGE_THEMES.peach;
      this.scene.background = new THREE.Color(theme.bg);

      // Distant Monument Valley Architectural Spires & Sun Disc
      const sunDisc = new THREE.Mesh(
        new THREE.CircleGeometry(72, 32),
        new THREE.MeshBasicMaterial({ color: theme.accent })
      );
      sunDisc.position.set(lv.width * 0.72, 310, -190);
      this.bgGroup.add(sunDisc);

      for (let i = 0; i < 6; i++) {
        const towerH = 190 + (i % 3) * 65;
        const bx = 110 + i * 205;
        const spire = this.makeOutlinedBox(52, towerH, 42, theme.monument, false);
        spire.position.set(bx, towerH * 0.5 - 30, -145 - (i % 2) * 30);
        this.bgGroup.add(spire);

        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(34, 48, 4),
          new THREE.MeshLambertMaterial({ color: theme.top })
        );
        roof.rotation.y = Math.PI * 0.25;
        roof.position.set(bx, towerH - 6, spire.position.z);
        this.bgGroup.add(roof);
      }

      // Static & Ghost Platforms
      this.platformMap = new Map();
      for (const pl of state.platforms || []) {
        const col = BLOCK_COLORS[pl.color] || theme.main;
        const box = this.makeOutlinedBox(pl.w, pl.h, pl.decoOnly ? 38 : 64, col, true);
        box.position.set(pl.x + pl.w * 0.5, pl.y + pl.h * 0.5, pl.decoOnly ? -18 : 0);
        if (pl.ghost) {
          box.userData.mat.transparent = true;
          box.userData.mat.opacity = 0.14;
        }
        this.staticGroup.add(box);
        this.platformMap.set(pl.id, box);
      }

      // Exit Door (Hogwarts Pastel Wardrobe Portal)
      if (state.door) {
        const dg = new THREE.Group();
        const frame = this.makeOutlinedBox(state.door.w + 14, state.door.h + 12, 26, 0xb8a9ff, true);
        frame.position.set(0, (state.door.h + 12) * 0.5, -14);
        dg.add(frame);

        const innerPortal = new THREE.Mesh(
          new THREE.BoxGeometry(state.door.w - 6, state.door.h - 4, 8),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        innerPortal.position.set(0, (state.door.h - 4) * 0.5, -6);
        dg.add(innerPortal);

        const badgeCanvas = makeLabelCanvas('0 / 2', 'EXIT', '#fffbf4');
        const badgeTex = new THREE.CanvasTexture(badgeCanvas);
        badgeTex.colorSpace = THREE.SRGBColorSpace;
        const badgeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex, transparent: true }));
        badgeSprite.scale.set(58, 30, 1);
        badgeSprite.position.set(0, state.door.h + 30, 8);
        dg.add(badgeSprite);

        dg.position.set(state.door.x + state.door.w * 0.5, state.door.y, 0);
        dg.userData = { badgeSprite, lastLabel: '' };
        this.dynamicGroup.add(dg);
        this.doorGroup = dg;
      }

      // Golden Freedom Sock Objective!
      const sockGroup = new THREE.Group();
      const sockMat = new THREE.MeshLambertMaterial({ color: 0xffd166 });
      const legPart = this.makeOutlinedBox(14, 22, 10, 0xffd166, true);
      legPart.position.set(0, 6, 0);
      sockGroup.add(legPart);
      const toePart = this.makeOutlinedBox(20, 10, 10, 0xffd166, true);
      toePart.position.set(4, -5, 0);
      sockGroup.add(toePart);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.5, 4, 10.5), new THREE.MeshBasicMaterial({ color: 0xff7b9c }));
      stripe.position.set(0, 12, 0);
      sockGroup.add(stripe);
      this.dynamicGroup.add(sockGroup);
      this.sockMesh = sockGroup;
    }

    render(state, nowSec = 0) {
      if (!state) return;
      const canvas3d = document.getElementById('game-3d');
      if (!this.tryInitThree(canvas3d)) {
        this.renderFallback2D(state, nowSec);
        return;
      }
      if (canvas3d.hidden) canvas3d.hidden = false;

      const THREE = window.THREE;
      const sig = `${state.level}:${(state.platforms || []).length}:${(state.players || []).length}`;
      if (this.builtKey !== sig) {
        this.builtKey = sig;
        this.rebuildStaticStage(state);
      }

      // Update Ghost & Crumbling Platforms
      for (const pl of state.platforms || []) {
        const mesh = this.platformMap.get(pl.id);
        if (!mesh) continue;
        mesh.visible = !pl.collapsed;
        if (pl.ghost) {
          mesh.userData.mat.opacity = pl.revealed ? 0.96 : 0.14;
        }
        if (pl.crumbleRatio > 0) {
          mesh.position.x = pl.x + pl.w * 0.5 + Math.sin(nowSec * 45) * pl.crumbleRatio * 3;
        }
      }

      // 1. Heavy Numbered Push Blocks [N]
      for (const blk of state.blocks || []) {
        let entry = this.blockMeshes.get(blk.id);
        if (!entry) {
          const box = this.makeOutlinedBox(blk.w, blk.h, 64, 0xfde047, true);
          const facePlane = new THREE.Mesh(
            new THREE.PlaneGeometry(blk.w * 0.84, blk.h * 0.72),
            new THREE.MeshBasicMaterial({ transparent: true })
          );
          facePlane.position.set(0, 0, 32.6);
          box.add(facePlane);
          this.dynamicGroup.add(box);
          entry = { box, facePlane, labelKey: '' };
          this.blockMeshes.set(blk.id, entry);
        }
        const ready = blk.pushers >= blk.req || blk.bridged;
        const keyStr = `${blk.pushers}/${blk.req}:${ready}`;
        if (entry.labelKey !== keyStr) {
          entry.labelKey = keyStr;
          const tex = new THREE.CanvasTexture(
            makeLabelCanvas(
              `${blk.pushers} / ${blk.req}`,
              blk.bridged ? 'CẦU ĐÁ' : ready ? 'ĐẨY MƯỢT!' : 'HỢP LỰC!',
              ready ? '#d1fae5' : '#fffbf4',
              ready ? '#065f46' : INK_CSS
            )
          );
          tex.colorSpace = THREE.SRGBColorSpace;
          if (entry.facePlane.material.map) entry.facePlane.material.map.dispose();
          entry.facePlane.material.map = tex;
          entry.facePlane.material.needsUpdate = true;
          entry.box.userData.mat.color.setHex(ready ? 0x6ee7b7 : 0xfde047);
        }
        const strainJitter = (!ready && blk.pushers > 0) ? Math.sin(nowSec * 50) * 1.8 : 0;
        entry.box.position.set(blk.x + blk.w * 0.5 + strainJitter, blk.y + blk.h * 0.5, 0);
      }

      // 2. Buttons & Sliding Bridges
      for (const btn of state.buttons || []) {
        let bm = this.buttonMeshes.get(btn.id);
        if (!bm) {
          bm = this.makeOutlinedBox(btn.w, 10, 38, BLOCK_COLORS[btn.color] || 0xff7b9c, false);
          this.dynamicGroup.add(bm);
          this.buttonMeshes.set(btn.id, bm);
        }
        bm.position.set(btn.x + btn.w * 0.5, btn.y + (btn.pressed ? 2 : 5), 0);
        bm.userData.mat.color.setHex(btn.pressed ? 0x5cd6b3 : 0xff7b9c);
      }

      for (const br of state.bridges || []) {
        let brm = this.bridgeMeshes.get(br.id);
        if (!brm) {
          brm = this.makeOutlinedBox(br.w, br.h, 54, BLOCK_COLORS[br.color] || 0xfde047, true);
          this.dynamicGroup.add(brm);
          this.bridgeMeshes.set(br.id, brm);
        }
        brm.visible = br.progress > 0.04;
        const curW = Math.max(0.05, br.progress);
        brm.scale.set(curW, 1, 1);
        brm.position.set(br.x + (br.w * curW) * 0.5, br.y + br.h * 0.5, 0);
      }

      // 3. Rotational Torque Seesaws
      for (const see of state.seesaws || []) {
        let sm = this.seesawMeshes.get(see.id);
        if (!sm) {
          sm = this.makeOutlinedBox(see.length, see.thickness, 58, BLOCK_COLORS[see.color] || 0x6ee7b7, true);
          this.dynamicGroup.add(sm);
          this.seesawMeshes.set(see.id, sm);
        }
        sm.position.set(see.x, see.y, 0);
        sm.rotation.z = see.angle;
      }

      // 4. Weight-Limit Lifts
      for (const lf of state.lifts || []) {
        let entry = this.liftMeshes.get(lf.id);
        if (!entry) {
          const box = this.makeOutlinedBox(lf.w, lf.h, 58, 0xfde047, true);
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
          sp.scale.set(68, 32, 1);
          sp.position.set(0, 28, 12);
          box.add(sp);
          this.dynamicGroup.add(box);
          entry = { box, sp, key: '' };
          this.liftMeshes.set(lf.id, entry);
        }
        const k = `${lf.passengers}/${lf.maxLoad}:${lf.overloaded}`;
        if (entry.key !== k) {
          entry.key = k;
          const tex = new THREE.CanvasTexture(
            makeLabelCanvas(
              `${lf.passengers} / ${lf.maxLoad}`,
              lf.overloaded ? 'QUÁ TẢI!' : 'TẢI TỐI ĐA',
              lf.overloaded ? '#ffe4e6' : '#fffbf4',
              lf.overloaded ? '#be123c' : INK_CSS
            )
          );
          tex.colorSpace = THREE.SRGBColorSpace;
          if (entry.sp.material.map) entry.sp.material.map.dispose();
          entry.sp.material.map = tex;
          entry.sp.material.needsUpdate = true;
        }
        entry.box.position.set(lf.x + lf.w * 0.5, lf.y + lf.h * 0.5, 0);
      }

      // 5. Sync-Jump Toggle Platforms
      for (const tg of state.togglePlatforms || []) {
        let tm = this.toggleMeshes.get(tg.id);
        if (!tm) {
          tm = this.makeOutlinedBox(tg.w, tg.h, 56, BLOCK_COLORS[tg.color] || 0xff7b9c, true);
          tm.userData.mat.transparent = true;
          this.dynamicGroup.add(tm);
          this.toggleMeshes.set(tg.id, tm);
        }
        const active = tg.parity === state.toggleParity;
        tm.userData.mat.opacity = active ? 1.0 : 0.18;
        tm.position.set(tg.x + tg.w * 0.5, tg.y + tg.h * 0.5, 0);
      }

      // 6. Crystal Volley Orb + Goal Basin
      if (state.orb) {
        if (!this.orbMesh) {
          this.orbMesh = new THREE.Mesh(
            new THREE.SphereGeometry(state.orb.r, 24, 20),
            new THREE.MeshLambertMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.25 })
          );
          this.orbMesh.castShadow = true;
          this.dynamicGroup.add(this.orbMesh);

          this.goalRingMesh = new THREE.Mesh(
            new THREE.TorusGeometry(26, 4, 12, 28),
            new THREE.MeshLambertMaterial({ color: 0xffd166 })
          );
          this.dynamicGroup.add(this.goalRingMesh);
        }
        this.orbMesh.visible = !state.orb.delivered;
        this.orbMesh.position.set(state.orb.x, state.orb.y, 4);
        this.goalRingMesh.position.set(state.orb.goalX, state.orb.goalY, 0);
        this.goalRingMesh.rotation.y = nowSec * 1.8;
      }

      // 7. Laser Optics & Mirror Shield
      if (state.laser) {
        if (!this.mirrorMesh) {
          this.mirrorMesh = this.makeOutlinedBox(30, 8, 28, 0xe0f2fe, false);
          this.mirrorMesh.rotation.z = Math.PI * 0.22;
          this.dynamicGroup.add(this.mirrorMesh);

          const receptor = this.makeOutlinedBox(26, 26, 26, 0xff7b9c, false);
          receptor.rotation.z = Math.PI * 0.25;
          receptor.position.set(state.laser.targetX, state.laser.targetY, 0);
          this.dynamicGroup.add(receptor);
        }
        this.mirrorMesh.position.set(state.laser.mirrorX, state.laser.mirrorY, 6);

        if (this.laserLine) this.dynamicGroup.remove(this.laserLine);
        const pts = [];
        for (const seg of state.laser.segments || []) {
          pts.push(new THREE.Vector3(seg[0], seg[1], 10), new THREE.Vector3(seg[2], seg[3], 10));
        }
        if (pts.length >= 2) {
          const lGeo = new THREE.BufferGeometry().setFromPoints(pts);
          this.laserLine = new THREE.LineSegments(
            lGeo,
            new THREE.LineBasicMaterial({ color: 0xfacc15, linewidth: 3 })
          );
          this.dynamicGroup.add(this.laserLine);
        }
      }

      // 8. Lumos Lantern
      if (state.lantern) {
        if (!this.lanternGroup) {
          this.lanternGroup = new THREE.Group();
          const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(9, 14, 12),
            new THREE.MeshBasicMaterial({ color: 0xfef08a })
          );
          this.lanternGroup.add(bulb);
          const aura = new THREE.PointLight(0xfde047, 2.2, state.lantern.radius * 1.5);
          this.lanternGroup.add(aura);
          this.dynamicGroup.add(this.lanternGroup);
        }
        this.lanternGroup.position.set(state.lantern.x, state.lantern.y, 14);
      }

      // 9. Clockwork Jump-Rope Bar
      if (state.jumpRope) {
        if (!this.jumpRopeBar) {
          this.jumpRopeBar = this.makeOutlinedBox(12, 18, 68, 0xff7b9c, true);
          this.dynamicGroup.add(this.jumpRopeBar);
        }
        this.jumpRopeBar.visible = !(state.key && state.key.spawned);
        this.jumpRopeBar.position.set(state.jumpRope.x, state.jumpRope.y, 8);
      }

      // 10. Golden Freedom Sock & Co-op Exit Door
      if (this.sockMesh && state.key) {
        this.sockMesh.visible = Boolean(state.key.spawned && !state.key.taken);
        this.sockMesh.position.set(state.key.x, state.key.y + Math.sin(nowSec * 3.8) * 6, 6);
        this.sockMesh.rotation.y = nowSec * 1.6;
      }

      if (this.doorGroup && state.door) {
        const entered = (state.door.enteredIds || []).length;
        const total = (state.players || []).length;
        const doorLabel = `${entered} / ${total}`;
        if (this.doorGroup.userData.lastLabel !== `${doorLabel}:${state.key?.taken}`) {
          this.doorGroup.userData.lastLabel = `${doorLabel}:${state.key?.taken}`;
          const tex = new THREE.CanvasTexture(
            makeLabelCanvas(
              doorLabel,
              state.key?.taken ? 'MỞ CỬA!' : 'CẦN VỚ 🧦',
              state.key?.taken ? '#d1fae5' : '#fffbf4',
              state.key?.taken ? '#065f46' : INK_CSS
            )
          );
          tex.colorSpace = THREE.SRGBColorSpace;
          const sp = this.doorGroup.userData.badgeSprite;
          if (sp.material.map) sp.material.map.dispose();
          sp.material.map = tex;
          sp.material.needsUpdate = true;
        }
      }

      // 11. Authentic 3D Harry Potter House-Elves!
      const players = state.players || [];
      const activePositions = [];
      players.forEach((p, idx) => {
        let rig = this.elfRigs.get(p.id);
        const desiredSpec = getCastSpec(p.elfModel, idx).id;
        if (!rig || rig.userData.specId !== desiredSpec || rig.userData.house !== p.house) {
          if (rig) this.dynamicGroup.remove(rig);
          rig = this.createHouseElfRig3D(p, idx);
          this.dynamicGroup.add(rig);
          this.elfRigs.set(p.id, rig);
        }

        rig.visible = !p.inDoor && !(p.dead > 0 && Math.floor(nowSec * 16) % 2 === 0);
        if (!p.inDoor) activePositions.push(p);

        const zLane = (idx % 3 - 1) * 3.5;
        rig.position.set(p.x, p.y, zLane);

        const u = rig.userData;
        // Smooth turn toward facing direction (slight 3/4 front-turn so giant eyes & ears always read clearly!)
        const targetYaw = (p.facing || 1) >= 0 ? 0.42 : -0.42;
        u.bodyPivot.rotation.y += (targetYaw - u.bodyPivot.rotation.y) * 0.24;

        // Squash & stretch when jumping / landing
        const speedX = Math.abs(p.vx || 0);
        const airStretch = p.onGround ? 0 : Math.max(-0.14, Math.min(0.18, (p.vy || 0) * 0.018));
        u.bodyPivot.scale.set(1 - airStretch * 0.5, 1 + airStretch, 1 - airStretch * 0.5);

        // Nimble House-Elf walk cycle & pushing arms
        const walkPhase = speedX > 0.2 && p.onGround ? Math.sin(nowSec * 16 + idx * 1.3) : 0;
        u.legL.rotation.x = walkPhase * 0.65;
        u.legR.rotation.x = -walkPhase * 0.65;

        if (p.pushing) {
          u.armL.rotation.x = -1.25;
          u.armR.rotation.x = -1.25;
          u.bodyPivot.rotation.z = -(p.facing || 1) * 0.14;
        } else {
          u.armL.rotation.x = -walkPhase * 0.55;
          u.armR.rotation.x = walkPhase * 0.55;
          u.bodyPivot.rotation.z = 0;
        }

        // Expressive flapping bat/droop House-Elf ears!
        const earFlap = p.onGround
          ? Math.sin(nowSec * 9 + idx) * 0.08
          : Math.max(-0.35, Math.min(0.35, -(p.vy || 0) * 0.04));
        for (const ep of u.earPivots) {
          ep.pivot.rotation.z = ep.side * (ep.baseDroop + earFlap);
        }
      });

      // Elastic Tether Rope Line between House-Elves
      if (this.tetherLine) {
        this.dynamicGroup.remove(this.tetherLine);
        this.tetherLine = null;
      }
      if (state.tethered && activePositions.length >= 2) {
        const ropePts = activePositions.map(p => new THREE.Vector3(p.x, p.y + 18, 12));
        const rGeo = new THREE.BufferGeometry().setFromPoints(ropePts);
        this.tetherLine = new THREE.Line(
          rGeo,
          new THREE.LineBasicMaterial({ color: 0xfbbf24 })
        );
        this.dynamicGroup.add(this.tetherLine);
      }

      // 12. Dynamic Squad Framing Orthographic Camera (Monument Valley 3D Oblique Angle!)
      const lv = (window.PicoEngine && window.PicoEngine.levels[state.level]) || { width: 1120 };
      let minX = 99999;
      let maxX = -99999;
      let maxY = 180;
      const focusPoints = activePositions.length ? activePositions : [{ x: 320, y: 100 }];
      for (const fp of focusPoints) {
        if (fp.x < minX) minX = fp.x;
        if (fp.x > maxX) maxX = fp.x;
        if (fp.y > maxY) maxY = fp.y;
      }
      if (state.key && state.key.spawned && !state.key.taken) {
        maxY = Math.max(maxY, state.key.y + 20);
      }

      const targetX = Math.max(360, Math.min(lv.width - 360, (minX + maxX) * 0.5 + 40));
      const targetY = Math.max(135, Math.min(240, maxY * 0.52 + 45));
      const spanX = Math.max(520, (maxX - minX) + 380);
      const desiredZoom = Math.max(0.76, Math.min(1.16, this.viewW / spanX));

      this.camX += (targetX - this.camX) * 0.10;
      this.camY += (targetY - this.camY) * 0.10;
      this.camZoom += (desiredZoom - this.camZoom) * 0.08;

      const aspect = this.viewW / Math.max(1, this.viewH);
      const halfH = 265 / this.camZoom;
      const halfW = halfH * aspect;
      this.camera.left = -halfW;
      this.camera.right = halfW;
      this.camera.top = halfH;
      this.camera.bottom = -halfH;
      // Monument Valley Architectural Oblique-Orthographic Camera Offset!
      this.camera.position.set(this.camX + 86, this.camY + 96, 520);
      this.camera.lookAt(this.camX, this.camY, 0);
      this.camera.updateProjectionMatrix();

      this.renderer.render(this.scene, this.camera);
    }

    // Crisp 2D Pastel Portrait for Lobby / Wardrobe Preview Canvas + Headless Fallback
    drawAvatarPortrait(canvas2d, opts = {}) {
      if (!canvas2d) return;
      const ctx = canvas2d.getContext('2d');
      if (!ctx) return;
      const w = canvas2d.width || 150;
      const h = canvas2d.height || 150;
      const spec = getCastSpec(opts.elfModel, opts.house || 0);
      const houses = (window.PicoEngine && window.PicoEngine.HOUSES) || [];
      const house = houses[(opts.house || 0) % Math.max(1, houses.length)] || { color: '#ff7b9c' };
      const t = performance.now() * 0.001;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fff9f2';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK_CSS;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.save();
      ctx.translate(w * 0.5, h * 0.80);
      ctx.scale(1.85, 1.85);

      // Feet (Dobby wears 1 golden sock!)
      ctx.strokeStyle = INK_CSS;
      ctx.lineWidth = 1.8;
      ctx.fillStyle = spec.prop === 'sock' ? (spec.sockColor || '#ffd166') : spec.skin;
      ctx.beginPath();
      ctx.roundRect(-8, -7, 6.5, 7, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = spec.skin;
      ctx.beginPath();
      ctx.roundRect(1.5, -7, 6.5, 7, 3);
      ctx.fill();
      ctx.stroke();

      // Pillowcase / Tea-Towel Tunic
      ctx.fillStyle = spec.tunicColor;
      ctx.beginPath();
      ctx.moveTo(-10, -22);
      ctx.lineTo(10, -22);
      ctx.lineTo(12, -6);
      ctx.lineTo(-12, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // House Scarf
      ctx.fillStyle = house.color;
      ctx.beginPath();
      ctx.roundRect(-9.5, -23, 19, 4.5, 2.2);
      ctx.fill();
      ctx.stroke();

      if (spec.prop === 'locket') {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, -13, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Long Bat / Droop House-Elf Ears
      const flap = Math.sin(t * 3.5) * 0.08;
      const droop = spec.earStyle === 'droop' ? 0.38 : -0.10;
      [-1, 1].forEach(side => {
        ctx.save();
        ctx.translate(side * 11, -30);
        ctx.rotate(side * (droop + flap));
        ctx.fillStyle = spec.skin;
        ctx.beginPath();
        ctx.moveTo(0, -3.5);
        ctx.quadraticCurveTo(side * 10, -7, side * 17, -1);
        ctx.quadraticCurveTo(side * 10, 5.5, 0, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = spec.innerEar;
        ctx.beginPath();
        ctx.ellipse(side * 8, 0, 4.8, 1.7, 0, 0, Math.PI * 2);
        ctx.fill();

        if (spec.earStyle === 'tuft') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(side * 4.5, 2, 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      });

      // Head
      ctx.fillStyle = spec.skin;
      ctx.beginPath();
      ctx.roundRect(-12, -40, 24, 19, 9);
      ctx.fill();
      ctx.stroke();

      // Big Tennis-Ball Eyes
      [-4.8, 4.8].forEach(ex => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, -31, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = spec.eyeColor;
        ctx.beginPath();
        ctx.arc(ex + 0.5, -31, 2.7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + 0.7, -31, 1.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 0.6, -32.4, 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      if (spec.prop === 'glasses') {
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-4.8, -31, 5.0, 0, Math.PI * 2);
        ctx.arc(4.8, -31, 5.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = INK_CSS;
      }

      // House-Elf Nose
      ctx.fillStyle = spec.innerEar;
      ctx.beginPath();
      if (spec.noseStyle === 'bulbous') {
        ctx.ellipse(0, -26.8, 3.8, 2.8, 0, 0, Math.PI * 2);
      } else {
        ctx.moveTo(-2, -28);
        ctx.lineTo(5.5, -26);
        ctx.lineTo(-2, -24.5);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      if (spec.prop === 'bow') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -41);
        ctx.lineTo(-7, -45);
        ctx.lineTo(-7, -37);
        ctx.closePath();
        ctx.moveTo(0, -41);
        ctx.lineTo(7, -45);
        ctx.lineTo(7, -37);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    renderFallback2D(state) {
      const c2d = document.getElementById('game');
      if (!c2d) return;
      const ctx = c2d.getContext('2d');
      if (!ctx) return;
      const w = c2d.width || 1200;
      const h = c2d.height || 660;
      ctx.fillStyle = '#fff9f2';
      ctx.fillRect(0, 0, w, h);
      for (const pl of state.platforms || []) {
        if (pl.collapsed) continue;
        ctx.fillStyle = '#ffb3c6';
        ctx.fillRect(pl.x, h - (pl.y + pl.h), pl.w, pl.h);
      }
      for (const p of state.players || []) {
        if (p.inDoor) continue;
        ctx.fillStyle = '#f2c6a0';
        ctx.fillRect(p.x - 15, h - (p.y + 38), 30, 38);
      }
    }
  }

  window.PicoRenderer3D = new PicoRenderer3D();
})();
