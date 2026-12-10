import * as THREE from 'three';
import { COLORS, FONTS } from '../theme.js';
import { random } from './textures.js';
import { createDecorMaterials } from './decorTextures.js';
import { loadKit, instance, mergeByMaterial } from './kenney.js';
import { glowPlane, neonMesh, beamMaterial } from './glow.js';
import { createShopfront, createVendingMachine, createTrash, SHOP_LIGHT, SHOP_KINDS } from './shopfront.js';

// Rue cyberpunk : immeubles Kenney (assombris, fenêtres allumées) alignés le long des trottoirs,
// avec vitrines, enseignes en saillie, bandeaux néon, panneaux publicitaires, lampadaires et câbles.
// Tout est tiré au hasard (graine fixe) puis recyclé : ce qui passe derrière la caméra repart au fond.

const CURB = 4.4; // bord extérieur de la bordure (dessinée par track.js)
const FACADE = 9; // alignement des façades
const SIDEWALK_TOP = 0.18;
const Z_START = 40; // la rue commence derrière la caméra…
const SPAN = 220; // …et s'étend sur 220 m (au-delà, le brouillard cache tout)
const Z_RECYCLE = 14; // un élément entièrement passé derrière ce z repart au fond
const TILE = 20; // longueur d'une dalle de trottoir (SPAN doit être un multiple des périodes)
const LAMP_PERIOD = 11;
const CABLE_PERIOD = 10;

// Immeubles de rue (pack « City Kit Commercial ») et poids de tirage : les plus hauts plus souvent.
const BUILDINGS = {
  'building-a': 1, 'building-b': 1, 'building-c': 0.5, 'building-d': 1, 'building-e': 0.6,
  'building-f': 1.2, 'building-g': 1.2, 'building-h': 1, 'building-i': 1.2, 'building-j': 1,
  'building-k': 1, 'building-l': 1.5, 'building-m': 1.5, 'building-n': 1.2,
  'building-skyscraper-a': 1.2, 'building-skyscraper-b': 1, 'building-skyscraper-c': 1,
  'building-skyscraper-d': 0.8, 'building-skyscraper-e': 1,
};
const SCALE = 9; // 1 unité Kenney = 9 m (un étage ≈ 3,6 m)
const FLOOR = 0.4 * SCALE;
const NEONS = [COLORS.neonPink, COLORS.neonCyan, 0xa78bfa, COLORS.accent];
// Couleur de la lumière de chaque case d'atlas (mêmes cases que decorTextures.js).
const SIGN_LIGHT = [COLORS.neonPink, COLORS.neonCyan, COLORS.accent, 0xa78bfa];
const signLight = (i) => SIGN_LIGHT[i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : (i % 2) + 2];
const VERTICAL_LIGHT = [COLORS.neonCyan, COLORS.neonPink, COLORS.accent, 0xa78bfa];
const PUB_LIGHT = [COLORS.neonCyan, 0x8b5cf6, COLORS.neonPink, COLORS.neonCyan];

/** Panneau plat qui affiche la case `index` d'un atlas (cols × rows), lisible de face (+z). */
export function atlasPlane(cols, rows, index, width, height) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const col = index % cols;
  const row = Math.floor(index / cols);
  const uv = geometry.attributes.uv;
  const inset = 0.01;
  for (let i = 0; i < uv.count; i++) {
    const fu = inset + uv.getX(i) * (1 - 2 * inset);
    const fv = inset + (1 - uv.getY(i)) * (1 - 2 * inset); // textures non retournées (flipY = false)
    uv.setXY(i, (col + fu) / cols, (row + fv) / rows);
  }
  return geometry;
}

/** Boîte dont les UV sont en mètres (pour les matières qui se répètent : dalles…). */
function meterBox(w, h, d) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, x, z);
    else if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, z, y);
    else uv.setXY(i, x, y);
  }
  return geometry;
}

/** Câble qui pend entre deux points (chaînette approchée par une parabole). */
function cable(a, b, sag, radius, material) {
  const points = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    points.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return { mesh: new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 5, false), material), curve };
}

/**
 * Charge les modèles et construit la rue. Le groupe est vide tant que les fichiers chargent.
 * update(distance) fait avancer la rue vers la caméra.
 */
export function createStreet() {
  const group = new THREE.Group();
  group.name = 'Rue cyberpunk';
  const movers = []; // { object, length, span } : objets qui défilent et se recyclent
  const rand = random(7);

  const ready = Promise.all([
    loadKit('city-kit-commercial', Object.keys(BUILDINGS), { default: { glass: 'detailed', wall: 0.3, lit: 0.5 } }),
    loadKit('city-kit-roads', ['light-curved'], {
      default: { glass: 'none', wall: 0.45 },
    }),
    loadKit('modular-buildings', ['detail-ac-b'], { default: { glass: 'none', wall: 0.5 } }),
    // Les enseignes et les publicités sont écrites avec les polices de la charte.
    document.fonts.load(`800 40px ${FONTS.body}`),
    document.fonts.load(`700 40px ${FONTS.title}`),
  ]).then(([buildings, roads, details]) => {
    const mats = createDecorMaterials();
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0b18, roughness: 0.6, metalness: 0.5 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x07060d, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.3, metalness: 0.9 });
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const randomColor = () => NEONS[Math.floor(rand() * NEONS.length)];
    const beam = beamMaterial(0xffd9a8, 0.16);
    const plane = (w, h) => new THREE.PlaneGeometry(w, h);

    const add = (object, length, span = SPAN) => {
      group.add(object);
      const entry = { object, length, span };
      movers.push(entry);
      return entry;
    };

    // ---------------------------------------------------------------- trottoirs
    const sidewalkWidth = FACADE + 0.6 - CURB;
    for (const side of [-1, 1]) {
      for (let z = Z_START; z > Z_START - SPAN; z -= TILE) {
        const slab = new THREE.Mesh(meterBox(sidewalkWidth, SIDEWALK_TOP + 0.05, TILE), mats.Trottoir);
        slab.position.set(side * (CURB + sidewalkWidth / 2), SIDEWALK_TOP / 2 - 0.025, -TILE / 2);
        slab.receiveShadow = true;
        const holder = new THREE.Group();
        holder.position.z = z;
        holder.add(slab);
        add(holder, TILE);
      }
    }

    // ---------------------------------------------------------------- immeubles et façades
    const names = Object.keys(BUILDINGS);
    const total = names.reduce((s, n) => s + BUILDINGS[n], 0);
    const drawBuilding = () => {
      let r = rand() * total;
      for (const n of names) if ((r -= BUILDINGS[n]) <= 0) return n;
      return names[0];
    };

    for (const side of [-1, 1]) {
      const row = [];
      let z = Z_START;
      let previous = '';
      while (z > Z_START - SPAN) {
        let name = drawBuilding();
        if (name === previous) name = drawBuilding();
        previous = name;
        const model = buildings[name];
        const s = SCALE * (0.92 + rand() * 0.16);
        const sy = s * (1 + rand() * 0.25);
        const { min, max } = model.box;
        const length = (max.x - min.x) * s;
        const height = max.y * sy;
        const front = side * (FACADE + rand() * 0.4); // x de la façade (léger retrait au hasard)
        const out = -side; // vers la rue

        const lot = new THREE.Group();
        lot.position.z = z;
        const mesh = instance(model);
        mesh.scale.set(s, sy, s);
        // Façade (+z du modèle) tournée vers la rue ; le lot occupe z ∈ [-length, 0].
        if (side < 0) {
          mesh.rotation.y = Math.PI / 2;
          mesh.position.set(front - max.z * s, 0, min.x * s);
        } else {
          mesh.rotation.y = -Math.PI / 2;
          mesh.position.set(front + max.z * s, 0, -max.x * s);
        }
        mesh.receiveShadow = true;
        lot.add(mesh);

        // Pose un objet contre la façade : u le long de la rue (0 = début du lot), y la hauteur,
        // offset la distance au mur. La face +z de l'objet regarde la rue.
        const onFacade = (object, u, y, offset) => {
          object.position.set(front + out * offset, y, -u);
          object.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
          lot.add(object);
          return object;
        };

        // Rez-de-chaussée : devanture en relief (vitrine avec intérieur, ou rideau baissé) et enseigne.
        const shopWidth = Math.min(length * 0.75, 8.5);
        const shopU = length / 2 + (rand() - 0.5) * (length - shopWidth) * 0.6;
        const shop = Math.floor(rand() * SHOP_KINDS);
        const open = rand() < 0.78;
        const word = Math.floor(rand() * 16);
        onFacade(createShopfront(shopWidth, shop, word, { open, dark, signs: { material: mats.Enseignes, color: signLight(word), metal } }), shopU, SIDEWALK_TOP, 0.02);
        if (open) {
          // La vitrine éclaire le trottoir devant elle.
          const pool = glowPlane(4.5, shopWidth * 1.3, SHOP_LIGHT[shop], 0.32);
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(front + out * 2.4, SIDEWALK_TOP + 0.015, -shopU);
          lot.add(pool);
        }

        // Enseignes verticales en saillie (lues en arrivant : face tournée vers +z).
        const verticals = height > 30 ? 2 : height > 14 ? 1 : 0;
        for (let k = 0; k < verticals; k++) {
          if (rand() < 0.25) continue;
          const h = 5 + rand() * 4;
          const w = (h / 8) * 1.1;
          const y = 4.6 + h / 2 + rand() * Math.max(0, height * 0.6 - h - 4);
          const u = 0.8 + rand() * (length - 1.6);
          const kind = Math.floor(rand() * 4);
          const sign = new THREE.Mesh(atlasPlane(4, 1, kind, w, h), mats.Enseignes_V);
          // Halo sur le mur derrière l'enseigne, et une vraie lumière possible.
          onFacade(glowPlane(3.2, h * 1.3, VERTICAL_LIGHT[kind], 0.38), u, y, 0.03);
          sign.position.set(front + out * 1.0, y, -u + 0.06);
          const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.1), dark);
          back.position.set(front + out * 1.0, y, -u);
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), dark);
          arm.position.set(front + out * 0.5, y + h / 2 - 0.3, -u);
          lot.add(sign, back, arm);
        }

        // Bandeau néon à la hauteur d'un étage, ou néon vertical à l'angle de la façade.
        const trim = rand();
        if (trim < 0.45) {
          const floors = Math.max(2, Math.floor(height / (FLOOR * (sy / s))));
          const y = (1 + Math.floor(rand() * (floors - 1))) * FLOOR * (sy / s);
          const c = Math.floor(rand() * NEONS.length);
          onFacade(neonMesh(box(length * 0.98, 0.07, 0.07), NEONS[c], 1.6), length / 2, y, 0.06);
          onFacade(glowPlane(length * 1.1, 2.2, NEONS[c], 0.22), length / 2, y, 0.02);
        } else if (trim < 0.75) {
          const edge = rand() < 0.5 ? 0.1 : length - 0.1;
          const c = Math.floor(rand() * NEONS.length);
          onFacade(neonMesh(box(0.07, height - 4, 0.07), NEONS[c], 1.6), edge, 3.5 + (height - 4) / 2, 0.06);
          onFacade(glowPlane(2.4, height - 2, NEONS[c], 0.22), edge, 3.5 + (height - 4) / 2, 0.02);
        }

        // Grands panneaux publicitaires sur les façades hautes.
        if (height > 24 && rand() < 0.6) {
          const w = Math.min(length * 0.8, 9);
          const y = height * (0.45 + rand() * 0.25);
          const pub = Math.floor(rand() * 4);
          onFacade(new THREE.Mesh(atlasPlane(2, 2, pub, w, w / 2), mats.Pubs), length / 2, y, 0.25);
          onFacade(glowPlane(w * 1.6, w, PUB_LIGHT[pub], 0.3), length / 2, y, 0.03);
          onFacade(new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, w / 2 + 0.3, 0.15), dark), length / 2, y, 0.12);
        }

        // Climatiseurs accrochés aux étages (fusionnés avec le reste du lot).
        const ac = details['detail-ac-b'];
        const units = Math.floor(rand() * 5);
        for (let k = 0; k < units; k++) {
          const unit = new THREE.Mesh(ac.parts[0].geometry, ac.material);
          unit.scale.setScalar(3.2);
          const floor = 1 + Math.floor(rand() * Math.max(1, height / FLOOR - 2));
          onFacade(unit, 0.6 + rand() * (length - 1.2), floor * FLOOR * (sy / s) + 0.5, 0.15);
        }

        // Objets du trottoir, contre le mur (loin des voies).
        // Dans la place libre à côté de la devanture : distributeur de boissons ou poubelle et sacs.
        const freeBefore = shopU - shopWidth / 2;
        const freeAfter = length - (shopU + shopWidth / 2);
        const room = Math.max(freeBefore, freeAfter);
        if (room > 2.4 && rand() < 0.6) {
          const u = freeBefore > freeAfter ? freeBefore / 2 : length - freeAfter / 2;
          const prop = rand() < 0.5 ? createVendingMachine(dark) : createTrash(rand);
          onFacade(prop, u, SIDEWALK_TOP, 0.05);
        }

        const gap = rand() < 0.15 ? 1.5 + rand() * 2 : rand() * 0.4;
        row.push(add(mergeByMaterial(lot), length + gap));
        z -= length + gap;
      }
      // Longueur exacte de la rangée : un lot recyclé repart pile derrière le dernier.
      for (const entry of row) entry.span = Z_START - z;
    }

    // ---------------------------------------------------------------- lampadaires
    for (const side of [-1, 1]) {
      for (let z = Z_START - (side > 0 ? LAMP_PERIOD / 2 : 0); z > Z_START - SPAN; z -= LAMP_PERIOD) {
        const holder = new THREE.Group();
        holder.position.z = z;
        // Mât fin (échelle réduite en largeur), bras d'environ 1,3 m au-dessus de la chaussée.
        const model = roads['light-curved'];
        const lamp = instance(model);
        lamp.scale.set(3.5, 8, 6.5);
        lamp.position.set(side * (CURB + 0.6), SIDEWALK_TOP, 0);
        lamp.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2; // le bras au-dessus de la rue
        const bulb = neonMesh(box(0.6, 0.06, 0.22), 0xffe2b8, 2.6);
        bulb.position.set(side * (CURB + 0.6 + model.box.min.z * 6.5 + 0.2), SIDEWALK_TOP + model.box.max.y * 8 - 0.12, 0);
        // Faisceau visible dans l'air humide et tache de lumière au sol.
        const bulbY = bulb.position.y;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, bulbY - 0.1, 20, 1, true), beam);
        cone.position.set(bulb.position.x, (bulbY - 0.1) / 2, 0);
        const spot = glowPlane(4.5, 4.5, 0xffd9a8, 0.25);
        spot.rotation.x = -Math.PI / 2;
        spot.position.set(bulb.position.x, 0.02, 0);
        holder.add(lamp, bulb, cone, spot);
        add(mergeByMaterial(holder), 1);
      }
    }

    // ---------------------------------------------------------------- câbles au-dessus de la rue
    for (let z = Z_START; z > Z_START - SPAN; z -= CABLE_PERIOD) {
      const holder = new THREE.Group();
      holder.position.z = z;
      const count = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < count; k++) {
        const y1 = 8 + rand() * 9;
        const y2 = y1 + (rand() - 0.5) * 3;
        const dz = (rand() - 0.5) * 6;
        const { mesh, curve } = cable(new THREE.Vector3(-FACADE, y1, 0), new THREE.Vector3(FACADE, y2, dz), 0.8 + rand() * 1.5, 0.035, cableMat);
        holder.add(mesh);
        // Une guirlande d'ampoules sur certains câbles.
        if (rand() < 0.3) {
          const color = randomColor();
          for (let i = 1; i < 14; i++) {
            const bulb = neonMesh(new THREE.SphereGeometry(0.07, 6, 4), color, 2.2);
            bulb.position.copy(curve.getPoint(i / 14));
            bulb.position.y -= 0.12;
            holder.add(bulb);
          }
        }
      }
      add(mergeByMaterial(holder), CABLE_PERIOD);
    }
  });

  function update(distance) {
    for (const m of movers) {
      m.object.position.z += distance;
      if (m.object.position.z - m.length > Z_RECYCLE) m.object.position.z -= m.span;
    }
  }

  return { group, update, ready };
}
