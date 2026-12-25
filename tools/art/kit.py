"""
Boite a outils de rendu (Blender / Cycles) pour les sprites du plateau.

Repere monde : 1 unite = 1 case. X = axe COL (bas-droite de l'ecran),
-Y = axe ROW (bas-gauche), Z = hauteur. La camera est orthographique, inclinee
a 30 degres : une case se projette en losange 2:1, comme IsoProjection.ts.
"""
import math
import os
import random

import bpy
import bmesh  # fourni par bpy : toujours apres lui
from mathutils import Euler, Vector

COS30 = math.cos(math.radians(30))
SQRT2 = math.sqrt(2)

_mats = {}


# ---------------------------------------------------------------- scene / rendu
def reset(samples=64):
    """Vide la scene et repose camera + eclairage (identiques pour tout)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 6
    s.render.film_transparent = True
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.45

    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (1.0, 0.93, 0.86, 1)
    bg.inputs[1].default_value = 0.7

    # Soleil doux venant de la gauche de l'ecran : les ombres filent a droite,
    # sans jamais recouvrir le personnage assis derriere son bureau.
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 2.3
    sun.angle = math.radians(20)
    sun.color = (1.0, 0.9, 0.76)
    o = bpy.data.objects.new('sun', sun)
    o.rotation_euler = Vector((0.30, 0.22, -1.0)).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(o)


def anchor(res, tile_px, target):
    """Position en px du centre de la case (0,0) au sol, pour un cadrage donne."""
    ppu = tile_px / SQRT2
    x, y, z = target
    return (res / 2 - (x + y) / SQRT2 * ppu,
            res / 2 + (z * COS30 + (y - x) / SQRT2 * 0.5) * ppu)


def render(path, res, tile_px, target):
    """Rend la scene dans un carre de `res` px ; `tile_px` = largeur d'une case."""
    s = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = res / (tile_px / SQRT2)
    cam.clip_end = 200
    o = bpy.data.objects.new('cam', cam)
    o.location = Vector(target) + Vector((1, -1, SQRT2 * math.tan(math.radians(30)))) * 30
    o.rotation_euler = Euler((math.radians(60), 0, math.radians(45)))
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x = s.render.resolution_y = res
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def shadow_catcher(z=0.0):
    p = box((8, 8, 0.002), (0, 0, z - 0.001), 'white', bevel=0)
    p.is_shadow_catcher = True
    return p


# ------------------------------------------------------------------- matieres
def hexc(h):
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)


PALETTE = {
    'white': ('#f3ece0', 0.55), 'cream': ('#e9dcc6', 0.75), 'linen': ('#e2d3bb', 0.95),
    'black': ('#23211f', 0.45), 'graphite': ('#3b3a3c', 0.5), 'steel': ('#9b9a97', 0.35),
    'coral': ('#d9775c', 0.8), 'coral_d': ('#b9593f', 0.8), 'wood_l': ('#c79c6b', 0.5),
    'wood_m': ('#9a6b42', 0.55), 'wood_d': ('#5d3d27', 0.55), 'leaf': ('#4f7d45', 0.5),
    'leaf_d': ('#3a6338', 0.5), 'soil': ('#3a2a20', 1.0), 'olive': ('#8e8d77', 0.9),
    'olive_d': ('#6a6a58', 0.9), 'eng': ('#53709b', 1.0),
    'marketing': ('#c29a52', 1.0),
    'sales': ('#5f9468', 1.0), 'sales_d': ('#3f7049', 1.0), 'carton': ('#bb8f5e', 0.9),
    'carton_l': ('#d3ab7b', 0.9), 'tape': ('#e6d5b0', 0.5), 'red': ('#c5453b', 0.5),
    'orange': ('#e07f35', 0.6), 'yellow': ('#efbe3d', 0.5), 'gold': ('#d9a936', 0.3),
    'blue': ('#4a7fc4', 0.6), 'navy': ('#2f4468', 0.7), 'purple': ('#9a79d6', 0.75),
    'mist_d': ('#7e8aa3', 0.75),
    'charcoal': ('#35343c', 0.7), 'pink': ('#e79aa6', 0.7), 'mint': ('#9cc8a8', 0.7),
    'sky_b': ('#86a9cf', 0.7), 'gloss': ('#0d0b0b', 0.05), 'blush': ('#f08a86', 0.7),
    'mouth': ('#4a2a2a', 0.5), 'frame': ('#2a2523', 0.3),
    'cap_r': ('#d23a30', 0.75), 'cap_y': ('#f2b90f', 0.75), 'cap_b': ('#27409c', 0.75),   # casquette
    'cap_g': ('#2b9468', 0.75), 'cap_h': ('#2f86ea', 0.25),
    'rug': ('#e6ddcf', 1.0), 'rug_d': ('#cfc2ae', 1.0),
    'pole_e_d': ('#2d3446', 1.0), 'pole_m_d': ('#5c3a37', 1.0), 'pole_s_d': ('#2f4236', 1.0), 'pole_r_d': ('#463354', 1.0), 'pole_c_d': ('#5d5447', 1.0), 'pole_f_d': ('#574718', 1.0),
    'cognac': ('#8c4a28', 0.6), 'plum': ('#7d4a86', 0.8), 'plum_d': ('#5c3366', 0.8),
    'siding': ('#e4dac6', 0.8), 'slate': ('#6d7789', 0.8), 'pane': ('#3b4a60', 0.25), 'mist': ('#aab5c4', 0.9), 'joint': ('#8b857b', 1.0),
    'door': ('#d9d2c4', 0.6), 'slab': ('#4a3324', 0.8), 'slab_c': ('#6f6a63', 0.9),
}


def mat(name):
    """Matiere de la palette ; `nom@.5` = la meme a 50 % d'opacite."""
    if name in _mats:
        return _mats[name]
    full = name
    name, _, alpha = name.partition('@')
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    if name.startswith('glow:'):                      # glow:#hex:force
        _, col, k = name.split(':')
        b.inputs['Base Color'].default_value = hexc(col)
        b.inputs['Emission Color'].default_value = hexc(col)
        b.inputs['Emission Strength'].default_value = float(k)
    elif name.startswith('vinyl:'):                   # vinyl:#bas:#haut, plastique degrade
        _, lo, hi = name.split(':')
        nt, tc = _nodes(m)
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.22
        ramp.color_ramp.elements[0].color = hexc(lo)
        ramp.color_ramp.elements[1].position = 0.92
        ramp.color_ramp.elements[1].color = hexc(hi)
        nt.links.new(tc.outputs['Generated'], sep.inputs[0])
        nt.links.new(sep.outputs['Z'], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.38
        b.inputs['Coat Weight'].default_value = 0.35
        b.inputs['Coat Roughness'].default_value = 0.15
    elif name == 'glass':
        b.inputs['Base Color'].default_value = (0.80, 0.88, 0.86, 1)
        b.inputs['Roughness'].default_value = 0.08
        b.inputs['Alpha'].default_value = 0.16
    elif name in TEXTURED:
        TEXTURED[name](m, b)
    else:
        col, rough = PALETTE[name]
        b.inputs['Base Color'].default_value = hexc(col)
        b.inputs['Roughness'].default_value = rough
        if name in ('steel', 'gold'):
            b.inputs['Metallic'].default_value = 0.75
    if alpha:
        b.inputs['Alpha'].default_value = float(alpha)
    _mats[full] = m
    return m


def _nodes(m):
    nt = m.node_tree
    tc = nt.nodes.new('ShaderNodeTexCoord')
    return nt, tc


def _planks(col_a, col_b, joint):
    def f(m, b):
        nt, tc = _nodes(m)
        brick = nt.nodes.new('ShaderNodeTexBrick')
        brick.offset = 0.37
        brick.offset_frequency = 2
        i = brick.inputs
        i['Color1'].default_value = hexc(col_a)
        i['Color2'].default_value = hexc(col_b)
        i['Mortar'].default_value = hexc(joint)
        i['Scale'].default_value = 1
        i['Mortar Size'].default_value = 0.0035
        i['Mortar Smooth'].default_value = 0.3
        i['Bias'].default_value = -0.1
        i['Brick Width'].default_value = 1.15
        i['Row Height'].default_value = 0.125
        nt.links.new(tc.outputs['Object'], i['Vector'])
        mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (2.2, 38, 1)
        nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 1.6
        n.inputs['Detail'].default_value = 5
        nt.links.new(mp.outputs[0], n.inputs['Vector'])
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.3
        ramp.color_ramp.elements[0].color = (0.72, 0.72, 0.72, 1)
        ramp.color_ramp.elements[1].position = 0.72
        ramp.color_ramp.elements[1].color = (1.12, 1.12, 1.12, 1)
        nt.links.new(n.outputs[0], ramp.inputs[0])
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        nt.links.new(brick.outputs[0], mix.inputs[6])
        nt.links.new(ramp.outputs[0], mix.inputs[7])
        nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.42
    return f


def _noise_two(col_a, col_b, scale, rough, detail=6):
    def f(m, b):
        nt, tc = _nodes(m)
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
        r = nt.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].position = 0.35
        r.color_ramp.elements[0].color = hexc(col_a)
        r.color_ramp.elements[1].position = 0.68
        r.color_ramp.elements[1].color = hexc(col_b)
        nt.links.new(n.outputs[0], r.inputs[0])
        nt.links.new(r.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
    return f


def _bricks(m, b):
    nt, tc = _nodes(m)
    # Mur gauche (plan YZ) : on lit la brique dans le repere (y, z).
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    nt.links.new(sep.outputs['Y'], comb.inputs[0])
    nt.links.new(sep.outputs['Z'], comb.inputs[1])
    brick = nt.nodes.new('ShaderNodeTexBrick')
    i = brick.inputs
    i['Color1'].default_value = hexc('#a85f45')
    i['Color2'].default_value = hexc('#8a4a36')
    i['Mortar'].default_value = hexc('#b9a48f')
    i['Scale'].default_value = 1
    i['Mortar Size'].default_value = 0.007
    i['Brick Width'].default_value = 0.23
    i['Row Height'].default_value = 0.08
    nt.links.new(comb.outputs[0], i['Vector'])
    nt.links.new(brick.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.95


TEXTURED = {
    'parquet': _planks('#7d5639', '#64432d', '#38261b'),
    'oak': _planks('#a4815c', '#8e6c4a', '#56402c'),
    'bricks': _bricks,
    'concrete': _noise_two('#8f8a82', '#aaa59b', 1.6, 0.75),
    'pole_e': _noise_two('#454f68', '#525d78', 55, 1.0),           # tapis des poles, tons sourds
    'pole_m': _noise_two('#875a56', '#966763', 55, 1.0),
    'pole_s': _noise_two('#4a6252', '#57705e', 55, 1.0),
    'pole_c': _noise_two('#8d8272', '#9d9282', 55, 1.0),           # l'espace commun, neutre
    'pole_r': _noise_two('#6d5580', '#7b628f', 55, 1.0),
    'pole_f': _noise_two('#8c7330', '#9c823c', 55, 1.0),
    'foliage': _noise_two('#3a6338', '#5f9150', 9, 0.5),
    'grass': _noise_two('#5c7a45', '#72925a', 5, 1.0),             # alentours
    'asphalt': _noise_two('#3e3d43', '#4a494f', 40, 0.95),
    'paving': _noise_two('#a39c90', '#b3aca0', 6, 0.9),
    'paving_d': _noise_two('#7f7a72', '#8d887f', 4, 0.95),
}


# ----------------------------------------------------------------- primitives
def _finish(o, m, bevel=0.0, smooth=False, segs=3):
    if m:
        o.data.materials.clear()
        o.data.materials.append(mat(m))
    if bevel > 0:
        md = o.modifiers.new('b', 'BEVEL')
        md.width = bevel
        md.segments = segs
        md.limit_method = 'ANGLE'
    if smooth or bevel > 0:
        for p in o.data.polygons:
            p.use_smooth = True
        if not smooth:
            md = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
            md.keep_sharp = False
    return o


def _solid(make, loc, rot, size=(1, 1, 1)):
    """Objet cree sans `bpy.ops`, qui recalcule toute la scene a chaque appel : avec les
    milliers de pieces des alentours, le temps de creation deviendrait quadratique."""
    bm = bmesh.new()
    make(bm)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    me = bpy.data.meshes.new('solid')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('solid', me)
    o.location, o.rotation_euler = loc, rot
    bpy.context.scene.collection.objects.link(o)
    return o


def box(size, loc, m, rot=(0, 0, 0), bevel=0.008):
    o = _solid(lambda bm: bmesh.ops.create_cube(bm, size=1), loc, rot, size)
    return _finish(o, m, min(bevel, min(size) * 0.45))


def cyl(r, h, loc, m, rot=(0, 0, 0), bevel=0.004, r2=None, verts=40):
    o = _solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, depth=h,
                                                radius2=r if r2 is None else r2), loc, rot)
    return _finish(o, m, bevel)


def ball(r, loc, m, scale=(1, 1, 1), rot=(0, 0, 0)):
    o = _solid(lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=r), loc, rot)
    o.scale = scale
    return _finish(o, m, smooth=True)


def torus(r, thick, loc, m, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, location=loc, rotation=rot,
                                     major_segments=48, minor_segments=14)
    o = bpy.context.object
    o.scale = scale
    return _finish(o, m, smooth=True)


def rod(a, b, r, m):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = cyl(r, d.length, (a + b) / 2, m, bevel=0, verts=16)
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return _finish(o, m, smooth=True)


def tube(pts, r, m):
    """Tuyau lisse aux bouts ronds, le long d'une courbe."""
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = '3D', r, 6
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1)
    sp.use_smooth = True
    o = bpy.data.objects.new('tube', cu)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat(m))
    for q in (pts[0], pts[-1]):
        ball(r, q, m)
    return o


def lathe(profile, loc, m, steps=48):
    """Solide de revolution a partir d'un profil [(rayon, z), ...]."""
    verts, faces = [], []
    n = len(profile)
    for s in range(steps):
        a = 2 * math.pi * s / steps
        for r, z in profile:
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for s in range(steps):
        t = (s + 1) % steps
        for i in range(n - 1):
            faces.append((s * n + i, t * n + i, t * n + i + 1, s * n + i + 1))
    o = mesh(verts, faces, m)
    o.location = loc
    return _finish(o, None, smooth=True)


def mesh(verts, faces, m):
    """Objet libre a partir de sommets et de faces."""
    me = bpy.data.meshes.new('mesh')
    me.from_pydata(verts, [], faces)
    o = bpy.data.objects.new('mesh', me)
    bpy.context.scene.collection.objects.link(o)
    return _finish(o, m)


def text(s, h, loc, m, rz=0.0):
    """Texte pose a plat au sol, cale a gauche ; `h` = hauteur des capitales."""
    path = os.path.join(bpy.utils.system_resource('DATAFILES'), 'fonts', 'Inter.woff2')
    cu = bpy.data.curves.new('text', 'FONT')
    cu.font = bpy.data.fonts.load(path, check_existing=True)
    cu.body, cu.size, cu.align_y = s, h / .73, 'BOTTOM_BASELINE'
    cu.offset, cu.space_character = h * .02, 1.14
    o = bpy.data.objects.new('text', cu)
    o.location, o.rotation_euler = loc, (0, 0, rz)
    bpy.context.scene.collection.objects.link(o)
    cu.materials.append(mat(m))
    return o


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def lamp(loc, energy, color=(1, 0.72, 0.42), radius=0.05):
    li = bpy.data.lights.new('p', 'POINT')
    li.energy, li.color, li.shadow_soft_size = energy, color, radius
    o = bpy.data.objects.new('p', li)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    return o


class group:
    """with group((x,y,z), rz): ... deplace tout ce qui est cree dedans."""

    def __init__(self, loc=(0, 0, 0), rz=0.0, scale=1.0):
        self.loc, self.rz, self.scale = Vector(loc), rz, scale

    def __enter__(self):
        self.before = set(bpy.context.scene.collection.all_objects)
        return self

    def __exit__(self, *_):
        new = [o for o in bpy.context.scene.collection.all_objects if o not in self.before and o.parent is None]
        e = bpy.data.objects.new('grp', None)
        bpy.context.scene.collection.objects.link(e)
        for o in new:
            o.parent = e
        e.location = self.loc
        e.rotation_euler = (0, 0, self.rz)
        e.scale = (self.scale,) * 3
        self.empty = e


class tilted(group):
    """Comme group, mais penche d'avant en arriere (rotation autour de X)."""

    def __exit__(self, *_):
        super().__exit__()
        self.empty.rotation_euler = (self.rz, 0, 0)


rng = random.Random(7)
