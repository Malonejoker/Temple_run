"""
Génère les tronçons de rue du décor (charte « Circuit néon ») et les exporte pour le jeu.

Lancer depuis la racine du projet :
    blender --background --python tools/blender/street_modules.py
    blender --background --python tools/blender/street_modules.py -- --render   (ajoute un rendu d'aperçu)

Sorties :
    public/assets/decor/street.glb       tronçons utilisés par le jeu (Rue_A, Rue_B, Rue_C)
    assets-src/decor/street.blend        fichier Blender, à ouvrir pour regarder ou retoucher
    assets-src/decor/apercu-rue.png      rendu d'aperçu (avec --render)

Repères (Blender, Z vers le haut) : X = côté (droite > 0), Y = vers le fond de la rue, Z = hauteur.
Un tronçon fait 20 m de long (Y de 0 à 20) et contient les deux côtés de la rue, à partir du trottoir.
La chaussée (3 voies) reste dessinée par le jeu : rien ici entre X = -4.4 et X = 4.4.
Dans le jeu (Y vers le haut), Blender +Y devient -Z : le tronçon s'étend de z = 0 à z = -20.
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_GLB = os.path.join(ROOT, "public", "assets", "decor", "street.glb")
OUT_BLEND = os.path.join(ROOT, "assets-src", "decor", "street.blend")
OUT_PNG = os.path.join(ROOT, "assets-src", "decor", "apercu-rue.png")
RENDER = "--render" in sys.argv

LENGTH = 20.0  # longueur d'un tronçon
CURB = 4.4  # bord extérieur de la bordure (dessinée par le jeu)
FACADE = 9.0  # alignement des façades
SIDEWALK_TOP = 0.18
VARIANTS = {"Rue_A": 11, "Rue_B": 23, "Rue_C": 37}


# ---------------------------------------------------------------- matériaux (charte)

def hex_rgb(h):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, 1.0)


MATERIALS = {
    # nom: (couleur, metallic, roughness, émission, force)
    "Trottoir": ("#2b2842", 0.0, 0.62, None, 0),
    "Caniveau": ("#141226", 0.0, 0.3, None, 0),
    "Beton": ("#1c1a33", 0.0, 0.85, None, 0),
    "Brique": ("#2c1628", 0.0, 0.9, None, 0),
    "Bardage": ("#23213d", 0.6, 0.38, None, 0),
    "Corniche": ("#2f2b4d", 0.0, 0.7, None, 0),
    "Cadre": ("#0f0e1f", 0.7, 0.4, None, 0),
    "Vitre": ("#0a0a18", 0.3, 0.06, None, 0),
    "Fenetre_chaude": ("#000000", 0.0, 0.3, "#ffd9a0", 0.5),
    "Fenetre_cyan": ("#000000", 0.0, 0.3, "#22d3ee", 0.5),
    "Fenetre_rose": ("#000000", 0.0, 0.3, "#ff2e97", 0.5),
    "Vitrine": ("#000000", 0.0, 0.2, "#ff9a52", 0.32),
    "Vitrine_froide": ("#000000", 0.0, 0.2, "#7fd8ff", 0.28),
    "Vitrine_rose": ("#000000", 0.0, 0.2, "#ff6fb5", 0.28),
    "Store": ("#3b1e6e", 0.0, 0.75, None, 0),
    "Metal": ("#17162c", 0.8, 0.42, None, 0),
    "Neon_rose": ("#000000", 0.0, 0.3, "#ff2e97", 2.2),
    "Neon_cyan": ("#000000", 0.0, 0.3, "#22d3ee", 2.2),
    "Neon_jaune": ("#000000", 0.0, 0.3, "#fde047", 1.6),
    "Lampe": ("#000000", 0.0, 0.3, "#d9f7ff", 1.8),
    "Panneau_pub": ("#000000", 0.0, 0.3, "#7a2c8f", 0.6),
    "Bouche_incendie": ("#f43f5e", 0.2, 0.5, None, 0),
}
MAT_INDEX = {name: i for i, name in enumerate(MATERIALS)}


def make_materials():
    mats = []
    for name, (base, metal, rough, emit, strength) in MATERIALS.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = hex_rgb(base)
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Roughness"].default_value = rough
        if emit:
            bsdf.inputs["Emission Color"].default_value = hex_rgb(emit)
            bsdf.inputs["Emission Strength"].default_value = strength
        mats.append(m)
    return mats


# ---------------------------------------------------------------- construction (bmesh)

class Builder:
    """Accumule des boîtes dans un seul maillage, chacune avec son matériau."""

    def __init__(self):
        self.bm = bmesh.new()

    def box(self, x0, x1, y0, y1, z0, z1, mat):
        xa, xb = sorted((x0, x1))
        ya, yb = sorted((y0, y1))
        za, zb = sorted((z0, z1))
        self.quad_box(
            [(xa, ya, za), (xb, ya, za), (xb, yb, za), (xa, yb, za),
             (xa, ya, zb), (xb, ya, zb), (xb, yb, zb), (xa, yb, zb)], mat)

    def quad_box(self, p, mat):
        """Boîte à 8 sommets quelconques (permet les pièces inclinées). Ordre : bas 0-3, haut 4-7."""
        v = [self.bm.verts.new(c) for c in p]
        faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        for f in faces:
            face = self.bm.faces.new([v[i] for i in f])
            face.material_index = MAT_INDEX[mat]

    def cylinder(self, x, y, z0, z1, r, mat, segments=12):
        m = Matrix.Translation((x, y, (z0 + z1) / 2))
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=segments, radius1=r, radius2=r,
                                    depth=z1 - z0, matrix=m)
        for f in {f for v in res["verts"] for f in v.link_faces}:
            f.material_index = MAT_INDEX[mat]

    def to_object(self, name, mats):
        mesh = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for m in mats:
            mesh.materials.append(m)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


# ---------------------------------------------------------------- éléments de rue

def sidewalk(b, s):
    """Trottoir d'un côté (s = +1 à droite, -1 à gauche), avec caniveau et joints."""
    b.box(s * CURB, s * (FACADE + 0.3), 0, LENGTH, -0.05, SIDEWALK_TOP, "Trottoir")
    for y in [i * 2.5 for i in range(1, 8)]:  # joints des dalles
        b.box(s * CURB, s * FACADE, y - 0.02, y + 0.02, SIDEWALK_TOP, SIDEWALK_TOP + 0.004, "Caniveau")


def street_lamp(b, s, y):
    x = s * 5.0
    b.box(x - 0.09, x + 0.09, y - 0.09, y + 0.09, SIDEWALK_TOP, 5.2, "Metal")
    b.box(x - 0.18, x + 0.18, y - 0.18, y + 0.18, SIDEWALK_TOP, SIDEWALK_TOP + 0.5, "Metal")
    b.box(x, x - s * 1.4, y - 0.05, y + 0.05, 5.1, 5.2, "Metal")
    b.box(x - s * 0.9, x - s * 1.6, y - 0.14, y + 0.14, 5.0, 5.1, "Lampe")


def bench(b, s, y):
    x = s * 7.9
    for dy in (-0.8, 0.8):
        b.box(x - 0.25, x + 0.25, y + dy - 0.05, y + dy + 0.05, SIDEWALK_TOP, 0.62, "Metal")
    b.box(x - 0.25, x + 0.25, y - 1.0, y + 1.0, 0.55, 0.62, "Metal")
    b.box(x + s * 0.2, x + s * 0.28, y - 1.0, y + 1.0, 0.62, 1.05, "Metal")


def trash_bin(b, s, y):
    b.cylinder(s * 5.6, y, SIDEWALK_TOP, 1.0, 0.28, "Metal")
    b.cylinder(s * 5.6, y, 0.84, 0.87, 0.285, "Neon_cyan")
    b.cylinder(s * 5.6, y, 1.0, 1.06, 0.31, "Metal")


def hydrant(b, s, y):
    b.cylinder(s * 4.85, y, SIDEWALK_TOP, 0.75, 0.14, "Bouche_incendie")
    b.cylinder(s * 4.85, y, 0.75, 0.85, 0.09, "Bouche_incendie")


def bollards(b, s, y0, y1):
    y = y0
    while y < y1:
        b.cylinder(s * 4.65, y, SIDEWALK_TOP, 0.95, 0.07, "Metal")
        b.cylinder(s * 4.65, y, 0.8, 0.86, 0.075, "Neon_rose")
        y += 1.6


def window(b, s, y, z, w, h, mat):
    """Fenêtre sur une façade tournée vers la rue : cadre + vitre légèrement en avant, appui dessous."""
    x = s * FACADE
    b.box(x, x - s * 0.08, y - w / 2 - 0.1, y + w / 2 + 0.1, z - h / 2 - 0.1, z + h / 2 + 0.1, "Cadre")
    b.box(x - s * 0.08, x - s * 0.1, y - w / 2, y + w / 2, z - h / 2, z + h / 2, mat)
    b.box(x, x - s * 0.22, y - w / 2 - 0.15, y + w / 2 + 0.15, z - h / 2 - 0.22, z - h / 2 - 0.1, "Corniche")


def fire_escape(b, s, y0, y1, floors):
    """Escalier de secours métallique : paliers, garde-corps et volées inclinées."""
    x0 = s * FACADE
    x1 = s * (FACADE - 1.1)
    for i, z in enumerate(floors):
        b.box(x0, x1, y0, y1, z - 0.05, z, "Metal")  # palier
        b.box(x1, x1 + s * 0.04, y0, y1, z, z + 1.0, "Metal")  # garde-corps
        b.box(x1, x0, y0, y0 + 0.04, z, z + 1.0, "Metal")
        b.box(x1, x0, y1 - 0.04, y1, z, z + 1.0, "Metal")
        if i + 1 < len(floors):  # volée vers le palier du dessus
            zt = floors[i + 1]
            ya, yb = (y0 + 0.2, y1 - 0.4) if i % 2 == 0 else (y1 - 0.4, y0 + 0.2)
            xa, xb = s * (FACADE - 0.15), s * (FACADE - 0.75)
            b.quad_box([(xa, ya, z), (xb, ya, z), (xb, ya, z + 0.06), (xa, ya, z + 0.06),
                        (xa, yb, zt), (xb, yb, zt), (xb, yb, zt + 0.06), (xa, yb, zt + 0.06)], "Metal")


def building(b, rng, s, y0, y1, height, alley_before):
    w = y1 - y0
    depth = rng.uniform(10, 16)
    style = rng.choice(["Beton", "Brique", "Bardage", "Beton"])
    xf, xb = s * FACADE, s * (FACADE + depth)
    ground = 4.6
    floor_h = 3.3

    # Volume principal, éventuellement avec un retrait en hauteur.
    setback_at = height * rng.uniform(0.55, 0.75) if height > 30 else None
    top_main = setback_at or height
    b.box(xf, xb, y0, y1, 0, top_main, style)
    if setback_at:
        b.box(xf + s * 2.5, xb, y0 + 0.8, y1 - 0.8, setback_at, height, style)
        b.box(xf, xf + s * 2.5, y0, y1, setback_at, setback_at + 1.0, "Corniche")  # garde-corps terrasse

    # Rez-de-chaussée : vitrine, store et enseigne.
    b.box(xf, xf - s * 0.12, y0, y1, ground - 0.35, ground, "Corniche")
    if rng.random() < 0.8:
        # Vitrine : lumière d'intérieur colorée, découpée en carreaux par des montants.
        shop = rng.choices(["Vitrine", "Vitrine_froide", "Vitrine_rose"], [5, 2, 2])[0]
        ya, yb = y0 + 0.6, y1 - 0.6
        b.box(xf - s * 0.02, xf - s * 0.04, ya, yb, 0.42, 3.3, shop)
        b.box(xf, xf - s * 0.12, ya - 0.1, yb + 0.1, 0.3, 0.42, "Cadre")  # soubassement
        b.box(xf, xf - s * 0.1, ya, yb, 2.55, 2.68, "Cadre")  # imposte
        b.box(xf, xf - s * 0.1, ya - 0.1, yb + 0.1, 3.3, 3.42, "Cadre")
        panes = max(2, int((yb - ya) / 1.5))
        for k in range(panes + 1):
            ym = ya + (yb - ya) * k / panes
            b.box(xf, xf - s * 0.1, ym - 0.05, ym + 0.05, 0.42, 3.3, "Cadre")
        if rng.random() < 0.5:  # porte vitrée plus sombre
            yd = ya + (yb - ya) * (rng.randrange(panes) + 0.5) / panes
            b.box(xf - s * 0.04, xf - s * 0.06, yd - 0.5, yd + 0.5, 0.42, 2.55, "Vitre")
        if rng.random() < 0.6:
            b.quad_box([(xf, y0 + 0.4, 3.45), (xf - s * 1.5, y0 + 0.4, 3.15), (xf - s * 1.5, y0 + 0.4, 3.3), (xf, y0 + 0.4, 3.6),
                        (xf, y1 - 0.4, 3.45), (xf - s * 1.5, y1 - 0.4, 3.15), (xf - s * 1.5, y1 - 0.4, 3.3), (xf, y1 - 0.4, 3.6)],
                       "Store")
        sign_w = min(w - 1.5, rng.uniform(2.5, 5))
        yc = (y0 + y1) / 2
        neon = rng.choice(["Neon_rose", "Neon_cyan", "Neon_jaune"])
        b.box(xf, xf - s * 0.15, yc - sign_w / 2, yc + sign_w / 2, 3.75, 4.2, "Cadre")
        b.box(xf - s * 0.15, xf - s * 0.2, yc - sign_w / 2 + 0.1, yc + sign_w / 2 - 0.1, 3.85, 4.1, neon)
    else:
        b.box(xf - s * 0.02, xf - s * 0.08, y0 + 0.5, y1 - 0.5, 0.2, 3.4, "Metal")  # rideau métallique

    # Étages : fenêtres en grille, bandeaux tous les 3 étages.
    win_w = rng.choice([1.1, 1.3, 1.6])
    pitch = win_w + rng.uniform(0.8, 1.3)
    n = max(1, int((w - 1.0) // pitch))
    first = (y0 + y1) / 2 - (n - 1) * pitch / 2
    floors = []
    z = ground + floor_h / 2
    lit_ratio = rng.uniform(0.18, 0.4)
    while z + floor_h / 2 < top_main - 0.6:
        floors.append(z)
        for i in range(n):
            r = rng.random()
            if r < lit_ratio:
                mat = rng.choices(["Fenetre_chaude", "Fenetre_cyan", "Fenetre_rose"], [6, 2, 2])[0]
            else:
                mat = "Vitre"
            window(b, s, first + i * pitch, z, win_w, 1.8, mat)
            if rng.random() < 0.07:  # climatiseur sous la fenêtre
                yc = first + i * pitch
                b.box(xf, xf - s * 0.55, yc - 0.4, yc + 0.4, z - 1.55, z - 1.05, "Metal")
        if len(floors) % 3 == 0:
            b.box(xf, xf - s * 0.1, y0, y1, z + floor_h / 2 - 0.2, z + floor_h / 2, "Corniche")
        z += floor_h

    # Corniche et acrotère.
    top = height
    b.box(xf - s * 0.3, xb, y0, y1, top_main - 0.5, top_main, "Corniche")
    b.box(xf + s * 2.5 if setback_at else xf, xb, y0, y1, top, top + 0.8, "Corniche")

    # Escalier de secours sur les immeubles en brique.
    if style == "Brique" and w >= 7 and floors:
        ya = y0 + 0.8
        fire_escape(b, s, ya, ya + 3.2, [f - floor_h / 2 + 0.05 for f in floors])

    # Enseigne verticale (« drapeau ») perpendiculaire à la façade.
    if rng.random() < 0.45 and top_main > 12:
        yc = rng.uniform(y0 + 1, y1 - 1)
        zb = rng.uniform(6, min(10, top_main - 6))
        hgt = rng.uniform(4, min(9, top_main - zb - 1))
        neon = rng.choice(["Neon_rose", "Neon_cyan"])
        b.box(xf, xf - s * 1.3, yc - 0.12, yc + 0.12, zb, zb + hgt, "Cadre")
        b.box(xf - s * 0.1, xf - s * 1.2, yc - 0.15, yc + 0.15, zb + 0.15, zb + hgt - 0.15, neon)
        for zz in (zb + 0.5, zb + hgt - 0.5):  # pattes de fixation
            b.box(xf, xf - s * 0.2, yc - 0.05, yc + 0.05, zz - 0.05, zz + 0.05, "Metal")

    # Toit : château d'eau, climatisation, panneau publicitaire.
    rx = xf + s * (depth * 0.6)
    if rng.random() < 0.5:
        b.cylinder(rx, (y0 + y1) / 2, top + 0.8, top + 3.8, 1.3, "Metal", 16)
    else:
        b.box(rx - 1.2, rx + 1.2, y0 + 1.5, y0 + 3.5, top, top + 1.4, "Metal")
    if height < 28 and rng.random() < 0.5:
        yc = (y0 + y1) / 2
        bx = xf + s * 1.5
        for dy in (-2.2, 2.2):
            b.box(bx - 0.08, bx + 0.08, yc + dy - 0.08, yc + dy + 0.08, top, top + 3.0, "Metal")
        b.box(bx - 0.1, bx + 0.1, yc - 3.2, yc + 3.2, top + 2.6, top + 6.0, "Cadre")
        b.box(bx - s * 0.12, bx - s * 0.14, yc - 3.0, yc + 3.0, top + 2.8, top + 5.8, "Panneau_pub")

    # Mur aveugle côté ruelle.
    if alley_before:
        b.box(xf, xb, y0, y0 + 0.05, 0, min(top_main, 8), "Corniche")


def street_module(name, seed, mats):
    rng = random.Random(seed)
    b = Builder()
    for s in (-1, 1):
        sidewalk(b, s)
        # Découpage des 20 m en immeubles (parfois une ruelle de 2 m).
        pattern = rng.choice([[20], [8, 12], [12, 8], [6, 7, 7], [10, 10], [7, 2, 11], [9, 11]])
        y = 0.0
        alley = False
        for w in pattern:
            if w == 2:  # ruelle
                b.box(s * FACADE, s * (FACADE + 14), y, y + 2, -0.05, 0.02, "Caniveau")
                alley = True
            else:
                height = 12 + rng.random() * rng.random() * 50
                building(b, rng, s, y + 0.05, y + w - 0.05, height, alley)
                alley = False
            y += w
        street_lamp(b, s, 2.0)
        street_lamp(b, s, 12.0)
        if rng.random() < 0.6:
            bench(b, s, rng.choice([6.5, 16.5]))
        if rng.random() < 0.7:
            trash_bin(b, s, rng.choice([4.5, 9.0, 14.5]))
        if rng.random() < 0.4:
            hydrant(b, s, rng.choice([7.5, 17.5]))
        if rng.random() < 0.3:
            bollards(b, s, 14.0, 19.5)
    return b.to_object(name, mats)


# ---------------------------------------------------------------- scène, export, aperçu

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = make_materials()
    modules = []
    for i, (name, seed) in enumerate(VARIANTS.items()):
        obj = street_module(name, seed, mats)
        modules.append(obj)

    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)

    # Export : chaque tronçon à l'origine (le jeu les place lui-même).
    for o in bpy.data.objects:
        o.select_set(o in modules)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", use_selection=True, export_apply=True)

    # Pour l'aperçu et le fichier .blend : tronçons à la suite + chaussée + caméra du jeu.
    for i, o in enumerate(modules):
        o.location.y = i * LENGTH
    scene = bpy.context.scene
    road_mat = bpy.data.materials.new("Chaussee_apercu")
    road_mat.use_nodes = True
    bsdf = road_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgb("#141233")
    bsdf.inputs["Roughness"].default_value = 0.25
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, LENGTH * 1.5, 0))
    road = bpy.context.active_object
    road.name = "Chaussee (apercu, non exportee)"
    road.scale = (CURB * 2, LENGTH * 3, 1)
    road.data.materials.append(road_mat)

    world = bpy.data.worlds.new("Nuit")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = hex_rgb("#3b1e6e")
    bg.inputs["Strength"].default_value = 0.35
    scene.world = world

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens_unit = "FOV"
    cam_data.angle = math.radians(70)
    cam = bpy.data.objects.new("Camera du jeu", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (0, -7.5, 4.2)
    direction = Vector((0, 13.5, -3.0))
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    moon = bpy.data.lights.new("Lune", "SUN")
    moon.energy = 0.6
    moon.color = (0.74, 0.82, 1.0)
    moon_obj = bpy.data.objects.new("Lune", moon)
    moon_obj.rotation_euler = (math.radians(50), math.radians(20), math.radians(30))
    scene.collection.objects.link(moon_obj)

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    if RENDER:
        engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
        scene.render.engine = next((e for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT") if e in engines), "CYCLES")
        if scene.render.engine == "CYCLES":
            scene.cycles.samples = 32
        scene.render.resolution_x = 1280
        scene.render.resolution_y = 720
        scene.render.filepath = OUT_PNG
        scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
        bpy.ops.render.render(write_still=True)

    stats = []
    for o in modules:
        stats.append(f"{o.name}: {len(o.data.polygons)} faces")
    print("TRONCONS", " | ".join(stats), "| moteur:", scene.render.engine)


main()
