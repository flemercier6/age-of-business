"""
Genere tous les sprites du plateau dans public/assets + src/render/spriteManifest.ts.

  uv venv --python 3.11 .venv && uv pip install --python .venv/bin/python bpy==4.5.18 pillow numpy
  .venv/bin/python tools/art/render.py            # tout
  .venv/bin/python tools/art/render.py desk room  # seulement ce qui commence par...
  options : --draft (rapide), --out DIR, --manifest (sans rendu)
"""
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import ages  # noqa: E402
import kit  # noqa: E402
from kit import box, group, render, reset, rod, shadow_catcher, ball, lamp  # noqa: E402
import outside  # noqa: E402
import props as P  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
PI = math.pi

ZONES = ('engineering', 'marketing', 'sales', 'hr', 'finance')
# Amenagements : (resolution, pixels par largeur de case) selon la place qu'ils prennent.
AMENITIES = {k: (640, 640) for k in ('coffee', 'arcade', 'phoneBox', 'servers')}
AMENITIES |= {'meetingRoom': (896, 600), 'pingPong': (896, 600 / .9)}
AMENITIES |= {k: (1088, 500 / .9) for k in ('lounge', 'kitchen')}
AMENITIES |= {'amphi': (1216, 520)}
PROFILES = ('cofounder', 'stagiaire', 'manager', 'headOf')

# Echelles, en largeurs de case. Le jeu agrandit ensuite mobilier et employes de ITEM_K, le meme
# facteur dans tous les locaux : c'est LE reglage des proportions avec la case.
ITEM_K = 1.25
DESK_K = 0.72                         # poste de travail et employe
DECOR_K = 0.55                        # amenagements et deco murale, accordes a la taille des employes
CASE = 1 / (DECOR_K * ITEM_K)         # cote d'une case dans le repere des amenagements (props.py)
TIGHT = {k: .9 for k in ('pingPong', 'lounge', 'kitchen')}     # serres pour tenir dans leurs cases
DESK_AT = (0.0, 0.03)                 # centre visuel du poste dans la case
SEAT_AT = (0.03, 0.215, 0.10)         # siege, dans le repere du poste
PROP_AT = (-0.36, 0.36)               # objet de metier : toujours au fond, quelle que soit l'orientation

# (cote de l'image en px, px par case)
FURNITURE = (512, 640)
CHARACTER = (256, 560)                # rendu a l'echelle 1, reduit de DESK_K a l'affichage
GESTURE = (208, 360)                  # un peu plus large que la figurine : les bras depassent

# Quarts de tour : 0 = face au bas-gauche de l'ecran, 1 = bas-droite, 2 = haut-droite,
# 3 = haut-gauche. Le personnage triche un peu vers la camera pour rester expressif.
ROTATIONS = range(4)
CHAIR = {'engineering': 'navy', 'marketing': 'coral', 'sales': 'sales_d', 'hr': 'plum', 'finance': 'cognac'}
CHAR_YAW = (33, 57, 160, 290)


def read_plans():
    """Plans d'etage de chaque batiment, lus dans balance.ts (seule source)."""
    with open(os.path.join(ROOT, 'src', 'config', 'balance.ts')) as f:
        found = re.findall(r"(garage|office): \{\s*plans: \{(.*?)\}", f.read(), re.S)
    return {level: {name: re.findall(r"'(\w+)'", rows) for name, rows in re.findall(r"(\w+): \[(.*?)\]", plans)}
            for level, plans in found}


PLANS = read_plans()
FIRST = {level: next(iter(plans.values())) for level, plans in PLANS.items()}   # tous les etages ont la meme taille
SIZE = {level: (len(plan), len(plan[0])) for level, plan in FIRST.items()}      # (rangees, colonnes)
POLES = {'E': 'engineering', 'M': 'marketing', 'S': 'sales', 'R': 'hr', 'F': 'finance', 'C': 'common'}

# Largeur de terrain visible autour de chaque piece, en cases
OUTSIDE = {'garage': 7.6, 'office': 10.8}

# Marges de la piece autour de la grille, hauteur des murs (en cases)
BACK, FRONT, WALL_H = 0.2, 0.14, 0.96

# D'un plancher au suivant dans l'immeuble (murs et dalle), exporte dans le manifeste
STOREY = 1.11


# ---------------------------------------------------------------- sprites case
def workstation(rot=0):
    shadow_catcher()
    return group((*DESK_AT, 0), rot * PI / 2, DESK_K)


def prop(kind):
    with workstation():
        with group((*PROP_AT, 0)):
            P.corner_prop(kind)


def desk(kind, rot):
    with workstation(rot):
        with group((.03, -.1, 0)):
            P.desk(kind)


def amenity(kind, rot):
    shadow_catcher()
    with group((0, 0, 0), rot * PI / 2, DECOR_K * TIGHT.get(kind, 1)):
        P.amenity(kind, -1 if rot == 0 else 1)


def build():
    with workstation():
        P.construction()


def on_seat(rot):
    """Repere du siege, pied de la chaise au sol. La chaise pivote avec la figurine."""
    return group((0, 0, -SEAT_AT[2]), math.radians(CHAR_YAW[rot]))


def chair(kind, rot):
    """Chaise vide. De dos, le dossier est un sprite a part (`back`) : la figurine se
    glisse entre l'assise et lui."""
    shadow_catcher(-SEAT_AT[2])
    with on_seat(rot):
        P.chair_seat(CHAIR[kind])
        if rot < 2:
            P.chair_back(CHAIR[kind])


def back(kind, rot):
    with on_seat(rot):
        P.chair_back(CHAIR[kind])


SCALE = {'headOf': 1.08, 'stagiaire': .86}


def char(profile, job, rot):
    scale = SCALE.get(profile, 1)
    if job == 'neutral':                              # debout, sur le banc
        shadow_catcher()
        with group((0, 0, -P.FLAT * scale), math.radians(CHAR_YAW[rot]), scale):
            P.person(profile, job, seated=False)
        return
    # Assis : seule l'ombre portee sur l'assise compte (la chaise a deja la sienne au sol).
    with on_seat(rot):
        P.cushion_seat('graphite').is_shadow_catcher = True
    with seated(rot, scale):
        P.person(profile, job, seated=True)


# Les gestes. Le jeu les anime en choisissant l'etape a chaque image : le poignet monte de
# l'etape 0 a la derniere, l'helice fait un demi-tour, le visage cligne (0) ou parle (1).
POSES, SPINS = 6, 6
KEYBOARD = {'engineering': .06, 'marketing': .03, 'hr': .03, 'sales': .01, 'finance': .04}          # abscisse, repere du poste
FACES = ('manager', 'headOf', 'stagiaire')            # le cofondateur a la tete du manager


def seated(rot, scale):
    """Repere de la figurine assise."""
    return group((0, 0, P.SEAT_TOP - SEAT_AT[2] - P.FLAT * scale), math.radians(CHAR_YAW[rot]), scale)


def turned(p, a):
    x, y, z = p
    return x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z


def holdout(build):
    """Objets invisibles et sans ombre, mais qui cachent ce qui passe derriere eux."""
    before = set(bpy.data.objects)
    build()
    for o in set(bpy.data.objects) - before:
        o.is_holdout, o.visible_shadow, o.visible_diffuse, o.visible_glossy = True, False, False, False


def arm(side, job, rot, pose):
    """Un bras (`l` ou `r`), dessine par-dessus le bureau, qui le cache la ou il passe derriere."""
    s, k, yaw = (1 if side == 'r' else -1), pose / (POSES - 1), math.radians(CHAR_YAW[rot])
    base = P.SEAT_TOP - SEAT_AT[2] - P.FLAT
    own = lambda x, y, z: (*turned((x, y, 0), yaw)[:2], base + z)         # du corps vers la scene
    desk_at = lambda x, y, z: (*turned((x - SEAT_AT[0], y - SEAT_AT[1], 0), rot * PI / 2)[:2], z - SEAT_AT[2])
    with group((0, 0, 0), rot * PI / 2), group((.03 - SEAT_AT[0], -.1 - SEAT_AT[1], -SEAT_AT[2])):
        holdout(lambda: P.desk(job))
        box((.62, .27, .001), (0, 0, .219), 'white', bevel=0).is_shadow_catcher = True
    shoulder, out = own(s * .092, -.035, .128), turned((s * .03, 0, -.02), yaw)
    if side == 'l' or job == 'engineering':           # il tape au clavier
        hand = desk_at(KEYBOARD[job] + s * .046, -.082 + .012 * k, .215 + .03 + .05 * k)
    elif job == 'sales':                              # il parle avec les mains
        hand = own(.15 + .035 * k, -.12 - .01 * k, .12 + .13 * k)
    elif job == 'marketing':                          # il harangue au megaphone
        at = own(.15, -.075, .165 + .05 * k)
        with group((0, 0, 0), yaw):
            P.megaphone((.15, -.075, base + .165 + .05 * k), .5 * k)
        hand = (*turned((.143, -.069, 0), yaw)[:2], at[2] - .04)
    elif job == 'finance':                            # il fait sauter une piece
        hand = own(.15, -.09, .115 + .035 * k)
        P.coin((hand[0], hand[1], hand[2] + .05 + .115 * k), .35 + 1.5 * PI * k)
    else:                                             # il consulte ses notes
        with group((0, 0, 0), yaw):
            P.notepad((.15, -.085, base + .125 + .045 * k))
        hand = own(.122, -.09, .095 + .045 * k)
    P.arm(job, shoulder, hand, out)


def face(profile, job, rot, frame):
    scale = SCALE.get(profile, 1)
    with seated(rot, scale):
        holdout(lambda: P.person(profile, job, seated=True, eyes=False))
    with seated(rot, scale):
        P.open_mouth() if frame else P.closed_eyes(profile, job)


def spin(rot, frame):
    with seated(rot, SCALE['stagiaire']):
        P.propeller(.2 + frame / SPINS * PI)


def seat(rot):
    """Position a l'ecran du siege, en largeurs de case depuis le centre de la case."""
    a = rot * PI / 2
    x = (SEAT_AT[0] * math.cos(a) - SEAT_AT[1] * math.sin(a)) * DESK_K + DESK_AT[0]
    y = (SEAT_AT[0] * math.sin(a) + SEAT_AT[1] * math.cos(a)) * DESK_K + DESK_AT[1]
    return (x + y) / 2, -(SEAT_AT[2] * DESK_K * kit.COS30 / kit.SQRT2 + (y - x) / 4)


# --------------------------------------------------------------------- pieces
def wall_x(x0, x1, y, m, openings=()):
    """Mur du fond droit (le long de X). openings = [(a, b, z0, z1)] en absolu."""
    t = .12
    yy = y + t / 2
    cur = x0
    for a, b, z0, z1 in sorted(openings):
        box((a - cur, t, WALL_H), ((a + cur) / 2, yy, WALL_H / 2), m, bevel=0)
        if z0 > 0:
            box((b - a, t, z0), ((a + b) / 2, yy, z0 / 2), m, bevel=0)
        box((b - a, t, WALL_H - z1), ((a + b) / 2, yy, (WALL_H + z1) / 2), m, bevel=0)
        cur = b
    box((x1 - cur, t, WALL_H), ((x1 + cur) / 2, yy, WALL_H / 2), m, bevel=0)
    box((x1 - x0 + t, t + .012, .018), ((x0 + x1) / 2 - t / 2, yy, WALL_H + .009), 'cream', bevel=.003)


def wall_y(y0, y1, x, m, openings=()):
    """Mur du fond gauche (le long de Y)."""
    t = .12
    xx = x - t / 2
    cur = y0
    for a, b, z0, z1 in sorted(openings):
        box((t, a - cur, WALL_H), (xx, (a + cur) / 2, WALL_H / 2), m, bevel=0)
        if z0 > 0:
            box((t, b - a, z0), (xx, (a + b) / 2, z0 / 2), m, bevel=0)
        box((t, b - a, WALL_H - z1), (xx, (a + b) / 2, (WALL_H + z1) / 2), m, bevel=0)
        cur = b
    box((t, y1 - cur, WALL_H), (xx, (y1 + cur) / 2, WALL_H / 2), m, bevel=0)
    box((t + .012, y1 - y0, .018), (xx, (y0 + y1) / 2, WALL_H + .009), 'cream', bevel=.003)


def window(w, h, bars=2):
    """Fenetre dans le plan XZ (face -Y), centree en bas a l'origine."""
    box((w, .01, h), (0, .05, h / 2), 'glow:#5f86bd:.75', bevel=0)
    box((w, .008, h * .45), (0, .044, h * .225), 'glow:#8fb0d6:.8', bevel=0)
    for z in (0, h):
        box((w + .03, .06, .024), (0, .02, z), 'black', bevel=.003)
    for i in range(bars + 1):
        box((.022, .05, h), (-w / 2 + w * i / bars, .02, h / 2), 'black', bevel=.003)
    box((w, .03, .014), (0, .025, h * .62), 'black', bevel=.002)
    box((w + .08, .09, .022), (0, -.03, -.022), 'white', bevel=.005)


class on_left_wall:
    """Repere XZ/-Y plaque sur le mur gauche (face +X)."""

    def __init__(self, x, y, z=0.0, scale=1.0):
        self.g = group((x, y, z), PI / 2, scale)

    def __enter__(self):
        return self.g.__enter__()

    def __exit__(self, *a):
        return self.g.__exit__(*a)


def extent(level):
    """Sol de la piece (x0, x1, y0, y1), la case (0, 0) etant centree sur l'origine."""
    rows, cols = SIZE[level]
    return -.5 - BACK, cols - .5 + FRONT, .5 - rows - FRONT, .5 + BACK


def shell(level, floor, wall_l, wall_r, side, op_l=(), op_r=()):
    x0, x1, y0, y1 = extent(level)
    fx, fy = (x0 + x1) / 2, (y0 + y1) / 2
    box((x1 - x0, y1 - y0, .02), (fx, fy, -.01), floor, bevel=0)
    box((x1 - x0 + .0, y1 - y0 + .0, .13), (fx, fy, -.086), side, bevel=.004)
    wall_y(y0, y1, x0, wall_l, op_l)
    wall_x(x0, x1, y1, wall_r, op_r)
    return x0, x1, y0, y1


def skirting(x0, x1, y0, y1, m='white'):
    box((x1 - x0, .016, .06), ((x0 + x1) / 2, y1 - .008, .03), m, bevel=.003)
    box((.016, y1 - y0, .06), (x0 + .008, (y0 + y1) / 2, .03), m, bevel=.003)


def carpets(level, plan):
    """Un tapis par pole et un pour l'espace commun, bord a bord, sur le rectangle de ses cases. Image a part,
    cadree comme la piece : son opacite se regle dans le jeu (CARPET_ALPHA, theme.ts)."""
    k = {'garage': .95, 'office': 1.25}[level]        # taille des noms
    for letter, kind in POLES.items():
        cells = [(r, c) for r, line in enumerate(plan) for c, x in enumerate(line) if x == letter]
        if not cells:                                 # ni RH ni espace commun au garage
            continue
        rows, cols = [r for r, _ in cells], [c for _, c in cells]
        r0, r1, c0, c1 = min(rows), max(rows), min(cols), max(cols)
        assert len(cells) == (r1 - r0 + 1) * (c1 - c0 + 1), f'le pole {kind} doit former un rectangle'
        with group(((c0 + c1) / 2, -(r0 + r1) / 2, 0)):
            P.pole_carpet(kind, c1 - c0 + 1, r1 - r0 + 1, k)


# Le batiment, et rien d'autre : murs, fenetres, porte et decoration murale. Tout ce qui se pose
# au sol prend des cases dans le jeu, donc c'est le joueur qui l'installe.
def room_garage():
    K = DECOR_K
    x0, x1, y0, y1 = shell('garage', 'concrete', 'bricks', 'olive', 'slab_c', op_l=[(-.44, .48, .36, .8)])
    skirting(x0, x1, y0, y1, 'graphite')
    with on_left_wall(x0, .02, .36):
        window(.92, .44, 3)
    with on_left_wall(x0 + .012, -.98, .56, K * 1.25):
        P.pegboard()
    with group((-.26, y1 - .01, .57)):
        P.whiteboard(.54, .36)
    with group((.84, y1 - .01, 0)):                   # l'entree : la porte du garage
        P.garage_door(1.26, .82)

    # guirlande d'ampoules
    pts = [(x0 + .08 + i * .37, y1 - .02, .89 - .045 * math.sin(i % 4 / 3 * PI)) for i in range(13)]
    pts = [p for p in pts if p[0] < x1]
    for p, q in zip(pts, pts[1:]):
        rod(p, q, .003, 'black')
    for p in pts:
        ball(.014, (p[0], p[1], p[2] - .018), 'glow:#ffd08a:7')


def hall(level):
    """La porte donne sur l'espace commun : son milieu, le long du mur gauche."""
    rows = [r for r, line in enumerate(FIRST[level]) if line[0] == 'C']
    return -sum(rows) / len(rows)


def room_office():
    """Le premier : porte vitree sur la rue, fenetres a croisillons."""
    door = hall('office')
    lw, rw = (.02, -1.14, -5.02), (.12, 2.2, 4.0)     # centres des fenetres
    x0, x1, y0, y1 = shell('office', 'parquet', 'olive', 'olive', 'slab',
                           op_l=[(c - .46, c + .46, .36, .8) for c in lw],
                           op_r=[(c - .46, c + .46, .36, .8) for c in rw])
    skirting(x0, x1, y0, y1, 'olive_d')
    for c in lw:
        with on_left_wall(x0, c, .36):
            window(.92, .44, 3)
    for c in rw:
        with group((c, y1, .36)):
            window(.92, .44, 3)

    with on_left_wall(x0 + .02, door, 0):
        P.front_door()
    with on_left_wall(x0 + .02, door, .87):
        P.exit_sign()
    for dy in (-.66, .66):
        with on_left_wall(x0, door + dy, .56):
            P.sconce()
    with on_left_wall(x0 + .012, -3.92, .58):
        P.pole_panel('engineering', .92, .38)
    with group((1.16, y1 - .012, .58)):
        P.pole_panel('sales', .86, .4)
    for i, (x, z, w, h) in enumerate(((2.92, .6, .22, .3), (3.2, .68, .2, .16), (3.2, .5, .2, .16))):
        with group((x, y1 - .01, z)):
            P.picture(w, h, i)


# Etages de l'immeuble au-dessus du premier : sol, murs, plinthe
UPPER = {'loft': ('oak', 'linen', 'navy'), 'studio': ('parquet', 'mist', 'cream')}


def room_upper(theme):
    """Un etage plus haut : memes murs, mais on arrive par l'ascenseur, entre de grandes baies vitrees."""
    floor, wall, plinth = UPPER[theme]
    loft, lift = theme == 'loft', hall('office')
    lw, rw = (.12, -.98, -3.96, -5.06), (-.12, .98, 3.0, 4.08)                        # centres des baies
    x0, x1, y0, y1 = shell('office', floor, wall, wall, 'slab',
                           op_l=[(c - .47, c + .47, .13, .84) for c in lw],
                           op_r=[(c - .47, c + .47, .13, .84) for c in rw])
    skirting(x0, x1, y0, y1, plinth)
    for c in lw:
        with on_left_wall(x0, c, .13):
            window(.94, .71, 3)
    for c in rw:
        with group((c, y1, .13)):
            window(.94, .71, 3)

    with on_left_wall(x0 + .02, lift, 0):
        P.elevator()
    with on_left_wall(x0 + .01, lift + .74, .6):
        P.clock()
    with on_left_wall(x0 + .01, lift - .72, .56):
        P.picture(.26, .34, 3 if loft else 1)
    with group((1.99, y1 - .015, .56)):
        if loft:
            P.neon('GO !', '#ff8fb8', .17)
        else:
            P.green_wall(.8, .5)


# --------------------------------------------------------------------- pilote
def room_frame(level, width):
    """Cadre la piece dans une texture carree et renvoie (tile_px, cible)."""
    x0, x1, y0, y1 = extent(level)
    x0, y1 = x0 - .13, y1 + .13                       # epaisseur des murs
    u = (x1 - x0 + y1 - y0) / kit.SQRT2
    tile_px = kit.SQRT2 * width / (u * 1.015)
    # milieu horizontal, et milieu vertical entre haut des murs et bas du socle
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    top = (y1 - x0) / kit.SQRT2 * .5 + (WALL_H + .02) * kit.COS30
    bot = (y0 - x1) / kit.SQRT2 * .5 - .16 * kit.COS30
    mid = (top + bot) / 2 - (cy - cx) / kit.SQRT2 * .5
    return tile_px, (cx, cy, mid / kit.COS30)


def assets():
    for k in ZONES:
        yield f'prop_{k}', (lambda k=k: prop(k)), 'furniture'
        for r in ROTATIONS:
            yield f'desk_{k}_{r}', (lambda k=k, r=r: desk(k, r)), 'furniture'
            yield f'chair_{k}_{r}', (lambda k=k, r=r: chair(k, r)), 'chair'
            if r >= 2:
                yield f'back_{k}_{r}', (lambda k=k, r=r: back(k, r)), 'chair'
    for k in AMENITIES:                               # deux orientations, face a la camera
        for r in (0, 1):
            yield f'amenity_{k}_{r}', (lambda k=k, r=r: amenity(k, r)), k
    for k, emblem in ages.EMBLEMS.items():            # pour les menus : hors du plateau, donc du manifeste
        yield f'age_{k}', emblem, 'emblem'
    yield 'build', build, 'furniture'
    for p in PROFILES:
        yield f'char_{p}_neutral_0', (lambda p=p: char(p, 'neutral', 0)), 'char'   # sur le banc
        for k in ZONES:
            for r in ROTATIONS:
                yield f'char_{p}_{k}_{r}', (lambda p=p, k=k, r=r: char(p, k, r)), 'char'
    for r in ROTATIONS:
        for k in ZONES:
            for s in 'lr':
                yield f'arm_{s}_{k}_{r}', (lambda f, s=s, k=k, r=r: arm(s, k, r, f)), 'gesture'
            for p in FACES if r < 2 else ():          # de dos, on ne voit pas le visage
                yield f'face_{p}_{k}_{r}', (lambda f, p=p, k=k, r=r: face(p, k, r, f)), 'gesture'
        yield f'spin_{r}', (lambda f, r=r: spin(r, f)), 'gesture'
    yield 'room_garage', room_garage, ('garage',)
    yield 'room_office', room_office, ('office',)
    for theme in UPPER:
        yield f'room_{theme}', (lambda t=theme: room_upper(t)), ('office',)
    yield 'outside_garage', (lambda: outside.suburb(*extent('garage'), WALL_H)), ('garage', OUTSIDE['garage'])
    yield 'outside_office', (lambda: outside.downtown(*extent('office'), WALL_H)), ('office', OUTSIDE['office'])
    for name, ground in (('storey_ground', True), ('storey', False)):
        yield name, (lambda g=ground: outside.storey(*extent('office'), STOREY, g)), ('office', 7.6)
    for level, plans in PLANS.items():
        for name, plan in plans.items():
            yield f'carpet_{name}', (lambda level=level, plan=plan: carpets(level, plan)), (level,)


def framing(kind, draft):
    if kind == 'furniture':
        return (*FURNITURE, (.06, .1, .12))
    if kind == 'emblem':
        return 320, 375, (0, 0, .44)
    if kind in AMENITIES:
        return (*AMENITIES[kind], (0, 0, {'amphi': .24, 'lounge': .18, 'kitchen': .18, 'pingPong': .117}.get(kind, .13)))
    if kind == 'char':
        return (*CHARACTER, (.05, .05, .215))
    if kind == 'gesture':
        return (*GESTURE, (.05, .05, .215))
    if kind == 'chair':
        return (*CHARACTER, (.05, .05, .04))
    res = 1024 if draft else 2048
    level, *width = kind
    tile_px, target = room_frame(level, res)
    return res, res / width[0] if width else tile_px, target            # alentours : meme centre, plus large


def fade_out(im):
    """Fond les bords de l'image dans le noir du jeu : le decor s'arrete sans coupure."""
    n = im.width
    u = (np.arange(n) + .5) / n * 2 - 1
    d = (u[None, :] ** 4 + u[:, None] ** 4) ** .25
    t = np.clip((1 - d) / .2, 0, 1)
    im.putalpha(Image.fromarray((255 * t * t * (3 - 2 * t)).astype('uint8')))


def export(png, webp, fade=False):
    """PNG -> WebP, en effacant le voile d'alpha quasi nul du capteur d'ombres."""
    with Image.open(png) as im:
        im = im.convert('RGBA')
        im.putalpha(im.getchannel('A').point([max(0, round((a - 9) * 255 / 246)) for a in range(256)]))
        if fade:
            fade_out(im)
        im.save(webp, quality=80 if fade else 88, method=6, alpha_quality=95)
    os.remove(png)


def room_bounds():
    for name in PLANS:
        x0, x1, y0, y1 = extent(name)
        back, fc, fr = y1 + .13, x1, -y0
        up = kit.COS30 / kit.SQRT2
        yield (f'  {name}: {{ left: {-(back + fr) / 2:.4f}, right: {(fc + back) / 2:.4f}, '
               f'top: {-back / 2 - (WALL_H + .02) * up:.4f}, bottom: {(fc + fr) / 4 + .16 * up:.4f} }},')


def write_manifest():
    lines = []
    for name, _, kind in sorted(assets(), key=lambda a: a[0]):
        if kind == 'emblem':
            continue
        res, tpx, target = framing(kind, False)
        ax, ay = kit.anchor(res, tpx, target)
        # Rapporte a la largeur d'une case : independant de la resolution.
        size = res / tpx * (DESK_K if kind in ('char', 'chair', 'gesture') else 1)
        lines.append(f'  {name}: {{ ax: {ax / res:.5f}, ay: {ay / res:.5f}, size: {size:.5f} }},')
    seats = '\n'.join(f'  {{ dx: {dx:.4f}, dy: {dy:.4f} }},' for dx, dy in map(seat, ROTATIONS))
    with open(os.path.join(ROOT, 'src', 'render', 'spriteManifest.ts'), 'w') as f:
        f.write('// GENERE par tools/art/render.py - ne pas editer a la main.\n'
                '// ax/ay : position du centre de la case dans le sprite (0..1).\n'
                '// size  : cote du sprite, en largeurs de case (voir ITEM_K pour ce qui se pose dessus).\n'
                'export const SPRITES = {\n' + '\n'.join(lines) + '\n} as const;\n\n'
                'export type SpriteKey = keyof typeof SPRITES;\n\n'
                '// Etapes des sprites animes, cote a cote dans leur image.\n'
                f'export const STEPS = {{ arm: {POSES}, face: 2, spin: {SPINS} }} as const;\nexport const STEP_PX = {GESTURE[0]};\n\n'
                '// Siege d\'un poste par rapport au centre de la case, en largeurs de case,\n'
                '// pour chacune des quatre orientations.\n'
                f'export const SEATS = [\n{seats}\n] as const;\n\n'
                f'// Taille du mobilier et des employes par rapport a leur case, dans tous les locaux.\nexport const ITEM_K = {ITEM_K};\n\n'
                f'export const STOREY = {STOREY * kit.COS30 / kit.SQRT2:.4f}; // hauteur d\'un etage a l\'ecran, en largeurs de case\n\n'
                '// Emprise de chaque piece (murs compris) autour du centre de la case (0,0),\n'
                '// en largeurs de case : sert a la cadrer a l\'ecran.\n'
                'export const ROOM_BOUNDS = {\n' + '\n'.join(room_bounds()) + '\n} as const;\n')


def steps(name):
    """Nombre d'etapes d'un sprite anime."""
    return {'arm': POSES, 'face': 2, 'spin': SPINS}[name.split('_')[0]]


def sheet(fn, n, path, frame):
    """Rend `n` etapes et les range cote a cote dans une seule image."""
    res = frame[0]
    im = Image.new('RGBA', (res * n, res))
    for i in range(n):
        reset(32)
        fn(i)
        render(path, *frame)
        with Image.open(path) as one:
            im.paste(one.convert('RGBA'), (i * res, 0))
    im.save(path)


def main():
    args = sys.argv[1:]
    draft = '--draft' in args
    out = os.path.join(ROOT, 'public', 'assets')
    if '--out' in args:
        i = args.index('--out')
        out = args[i + 1]
        del args[i:i + 2]
    only = tuple(a for a in args if not a.startswith('--'))
    os.makedirs(out, exist_ok=True)
    write_manifest()
    if '--manifest' in args:
        return
    for name, fn, kind in assets():
        if only and not name.startswith(only):
            continue
        png = os.path.join(out, name + '.png')
        if kind == 'gesture':
            sheet(fn, steps(name), png, framing(kind, draft))
        else:
            reset(16 if draft else 48 if isinstance(kind, tuple) else 32)
            fn()
            render(png, *framing(kind, draft))
        export(png, os.path.join(out, name + '.webp'), fade=name.startswith('outside'))
        print('>>', name, flush=True)


if __name__ == '__main__':
    main()
