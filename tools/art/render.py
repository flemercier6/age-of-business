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

import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import kit  # noqa: E402
from kit import box, group, render, reset, rod, shadow_catcher, ball, lamp  # noqa: E402
import outside  # noqa: E402
import props as P  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
PI = math.pi

ZONES = ('engineering', 'marketing', 'sales', 'hr')
# Amenagements : (resolution, pixels par largeur de case) selon la place qu'ils prennent.
AMENITIES = {k: (640, 640) for k in ('coffee', 'arcade', 'pingPong', 'lounge', 'kitchen', 'phoneBox', 'servers')}
AMENITIES |= {'meetingRoom': (896, 600), 'amphi': (1024, 460)}
PROFILES = ('cofounder', 'stagiaire', 'manager', 'headOf')

# Echelles, en largeurs d'une case du bureau. Les proportions se reglent ICI : une case est un
# vrai espace de travail, le poste (bureau + employe) n'en occupe qu'une partie.
DESK_K = 0.72                         # poste de travail et employe
DECOR_K = 0.55                        # mobilier de decor, accorde a la taille des employes
DESK_AT = (0.0, 0.03)                 # centre visuel du poste dans la case
SEAT_AT = (0.03, 0.215, 0.10)         # siege, dans le repere du poste
PROP_AT = (-0.36, 0.36)               # objet de metier : toujours au fond, quelle que soit l'orientation

# (cote de l'image en px, px par case)
FURNITURE = (512, 640)
CHARACTER = (256, 560)                # rendu a l'echelle 1, reduit de DESK_K a l'affichage

# Quarts de tour : 0 = face au bas-gauche de l'ecran, 1 = bas-droite, 2 = haut-droite,
# 3 = haut-gauche. Le personnage triche un peu vers la camera pour rester expressif.
ROTATIONS = range(4)
CHAIR = {'engineering': 'navy', 'marketing': 'coral', 'sales': 'sales_d', 'hr': 'plum'}
CHAR_YAW = (33, 57, 160, 290)


def read_plans():
    """Decoupage en poles de chaque bureau, lu dans balance.ts (seule source)."""
    with open(os.path.join(ROOT, 'src', 'config', 'balance.ts')) as f:
        found = re.findall(r"(garage|office): \{\s*plan: \[(.*?)\]", f.read())
    return {level: re.findall(r"'([EMSR.]+)'", rows) for level, rows in found}


PLANS = read_plans()
SIZE = {level: (len(plan), len(plan[0])) for level, plan in PLANS.items()}      # (rangees, colonnes)
POLES = {'E': 'engineering', 'M': 'marketing', 'S': 'sales', 'R': 'hr'}

# Cote d'une case, au mobilier constant : au garage on est a l'etroit, les zones serrent
# les postes. Exporte dans le manifeste, le jeu espace les postes en consequence.
CELL = {'garage': .8, 'office': 1.0}

# Largeur de terrain visible autour de chaque piece, en cases
OUTSIDE = {'garage': 6.4, 'office': 10.8}

# Marges de la piece autour de la grille, hauteur des murs (en cases)
BACK, FRONT, WALL_H = 0.66, 0.14, 0.96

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
    with group((0, 0, 0), rot * PI / 2, DECOR_K):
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


def char(profile, job, rot):
    scale = {'headOf': 1.08, 'stagiaire': .86}.get(profile, 1)
    if job == 'neutral':                              # debout, sur le banc
        shadow_catcher()
        with group((0, 0, -P.FLAT * scale), math.radians(CHAR_YAW[rot]), scale):
            P.person(profile, job, seated=False)
        return
    # Assis : seule l'ombre portee sur l'assise compte (la chaise a deja la sienne au sol).
    with on_seat(rot):
        P.cushion_seat('graphite').is_shadow_catcher = True
    with group((0, 0, P.SEAT_TOP - SEAT_AT[2] - P.FLAT * scale), math.radians(CHAR_YAW[rot]), scale):
        P.person(profile, job, seated=True)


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
    (rows, cols), c = SIZE[level], CELL[level]
    return -.5 * c - BACK, (cols - .5) * c + FRONT, -(rows - .5) * c - FRONT, .5 * c + BACK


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


def carpets(level):
    """Un tapis par pole, pose sur le rectangle de ses cases. Image a part, cadree comme
    la piece : son opacite se regle dans le jeu (CARPET_ALPHA, theme.ts)."""
    gap, k = .03, {'garage': .76, 'office': 1.25}[level]     # k = taille des noms
    cell = CELL[level]
    for letter, kind in POLES.items():
        cells = [(r, c) for r, line in enumerate(PLANS[level]) for c, x in enumerate(line) if x == letter]
        if not cells:                                 # pas de RH au garage
            continue
        rows, cols = [r for r, _ in cells], [c for _, c in cells]
        r0, r1, c0, c1 = min(rows), max(rows), min(cols), max(cols)
        assert len(cells) == (r1 - r0 + 1) * (c1 - c0 + 1), f'le pole {kind} doit former un rectangle'
        with group(((c0 + c1) / 2 * cell, -(r0 + r1) / 2 * cell, 0)):
            P.pole_carpet(kind, (c1 - c0 + 1) * cell - 2 * gap, (r1 - r0 + 1) * cell - 2 * gap, k)


def room_garage():
    K = DECOR_K
    x0, x1, y0, y1 = shell('garage', 'concrete', 'bricks', 'olive', 'slab_c', op_l=[(-.44, .34, .38, .78)])
    skirting(x0, x1, y0, y1, 'graphite')

    # --- mur de brique (gauche) : etabli, outils, velo, tableau blanc
    with on_left_wall(x0, -.05, .38):
        window(.78, .4, 3)
    with on_left_wall(x0 + .1, .72, 0, K):
        P.workbench(.98)
    with on_left_wall(x0 + .012, .72, .54, K):
        P.pegboard()
    with on_left_wall(x0 + .08, -.04, 0, K * 1.1):
        P.bike()
    with group((x0 + .13, -.5, 0), .3, K):
        P.carton(.24, .2, .18)
        with group((0, 0, .18), -.35):
            P.carton(.17, .15, .11, 'carton_l')
    with on_left_wall(x0 + .01, -.86, .56):
        P.whiteboard(.6, .34)
    with group((x0 + .12, -1.16, 0), 0, K):
        P.plant(.7, 'coral', 17, 11, .1)

    # --- mur du fond droit : canape de recup, porte de garage, tableau des ventes
    with group((x0 + .12, y1 - .13, 0), 0, K):
        P.floor_lamp()
    with group((x0 + .54, y1 - .15, 0), 0, K):
        P.sofa(1.1, 'mist_d')
        P.cushion('coral', (-.34, .02, .27), .2)
    with group((.31, y1 - .01, 0)):
        P.garage_door(1.02, .8)
    with group((1.07, y1 - .1, 0)):
        P.pole_panel('sales', .48, .5)

    # guirlande d'ampoules
    pts = [(x0 + .08 + i * .4, y1 - .02, .89 - .045 * math.sin(i % 4 / 3 * PI)) for i in range(13)]
    pts = [p for p in pts if p[0] < x1]
    for p, q in zip(pts, pts[1:]):
        rod(p, q, .003, 'black')
    for p in pts:
        ball(.014, (p[0], p[1], p[2] - .018), 'glow:#ffd08a:7')


def room_office():
    K = DECOR_K
    lw, rw = (-1.05, -2.3, -3.5), (1.7, 2.85, 4.0)    # centres des fenetres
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

    # --- angle du fond : salle de reunion vitree
    gx, gy = .08, y1 - .63
    with group((x0 + .56, y1 - .31, 0), 0, K * 1.08):
        P.meeting_table()
    P.glass_panel((x0, gy), (gx - .36, gy), .66, 3)
    P.glass_panel((gx, gy), (gx, y1), .66, 2)
    with group((x0 + .6, y1 - .01, .62), 0, K):
        P.picture(.62, .38, 1)
    lamp((x0 + .65, y1 - .3, .7), 1.0, radius=.1)

    # --- mur droit : cafe, bibliotheque, salons, cabine
    with group((.5, y1 - .09, 0), 0, K):
        P.coffee_bar(1.16)
    with group((.5, y1 - .01, .6), 0, K):
        P.picture(.42, .42, 2)
    with group((.98, y1 - .12, 0), 0, K):
        P.plant(.86, 'white', 20, 2, .11)
    with group((1.5, y1 - .085, 0), 0, K):
        P.bookshelf(1.2, .52, 3)
    with group((1.98, y1 - .12, 0), 0, K):
        P.plant(.7, 'white', 17, 9, .095)
    with group((2.62, y1 - .28, 0)):
        P.rug(.98, .5)
    with group((2.62, y1 - .15, 0), 0, K):
        P.sofa(1.4, 'coral')
        P.cushion('cream', (.46, .02, .27), -.2)
        P.cushion('yellow', (-.46, .02, .27), .2)
    with group((2.62, y1 - .4, .008), 0, K):
        P.round_table(.18, .14)
        with group((-.04, .02, .152)):
            P.mug('yellow')
    with group((3.16, y1 - .13, 0), 0, K):
        P.floor_lamp()
    with group((3.74, y1 - .3, 0)):
        P.pole_panel('sales', .98, .46)
    with group((4.2, y1 - .12, 0), 0, K):
        P.plant(.74, 'coral', 17, 8, .1)
    with group((4.46, y1 - .13, 0), 0, K):
        P.phone_booth()

    # --- mur gauche : cabines, grand salon, bibliotheques, ping-pong
    for y in (.36, .1):
        with on_left_wall(x0 + .13, y, 0, K):
            P.phone_booth()
    with on_left_wall(x0 + .12, -.24, 0, K):
        P.plant(.9, 'white', 20, 4, .11)
    with group((x0 + .33, -1.06, 0)):
        P.rug(.58, 1.26)
    with on_left_wall(x0 + .15, -1.0, 0, K):
        P.sofa(1.76, 'linen')
        P.cushion('coral', (-.62, .0, .27), .15)
        P.cushion('sales', (.62, .0, .27), -.2)
    with group((x0 + .42, -.96, .008), 0, K):
        P.round_table(.21, .14)
        with group((.05, .04, .152)):
            P.mug('white')
    with group((x0 + .4, -1.5, .008), PI - .3, K):
        P.armchair('coral')
    with on_left_wall(x0 + .12, -1.8, 0, K):
        P.plant(.74, 'white', 18, 6, .1)
    with on_left_wall(x0 + .085, -2.32, 0, K):
        P.bookshelf(1.3, .52, 8)
    with on_left_wall(x0 + .01, -2.9, .58, K):
        P.picture(.4, .5, 0)
    with on_left_wall(x0 + .33, -3.36, 0, K):
        P.ping_pong()
    with on_left_wall(x0 + .12, -3.9, 0, K):
        P.plant(.8, 'coral', 18, 5, .1)
    with on_left_wall(x0 + .01, -4.28, .56):
        P.whiteboard(.52, .32)
    with on_left_wall(x0 + .12, -4.5, 0, K):
        P.plant(.6, 'white', 15, 12, .09)


    # --- allees : le mur de travail de chaque pole, et des plantes entre les ilots
    with group((.42, -2.42, 0)):
        P.pole_panel('engineering', 1.3)
    with group((-.38, -2.4, 0), 0, K):
        P.plant(.62, 'white', 16, 21, .095)
    with group((3.42, -2.42, 0)):
        P.pole_panel('marketing', 1.3)
    with group((4.24, -2.4, 0), 0, K):
        P.plant(.62, 'white', 16, 22, .095)
    with group((2.62, -2.36, 0), 0, K * 1.15):
        P.corner_prop('marketing')
    with group((1.98, -2.3, 0), 0, K):
        P.plant(.66, 'coral', 17, 23, .1)
    with group((2.0, -4.02, 0), 0, K):
        P.plant(.6, 'white', 15, 24, .095)


# Etages de l'immeuble au-dessus du premier : sol, murs, plinthe
UPPER = {'loft': ('oak', 'linen', 'navy'), 'studio': ('parquet', 'mist', 'cream')}


def room_upper(theme):
    """Un etage plus haut : memes poles, mais de grandes baies vitrees et un autre decor."""
    floor, wall, plinth = UPPER[theme]
    loft, K = theme == 'loft', DECOR_K
    lw, rw = [.5 - 1.1 * i for i in range(5)], [-.5 + 1.1 * i for i in range(5)]      # centres des baies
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

    def right(x, d, z=0.0, k=K):
        return group((x, y1 - d, z), 0, k)

    def left(y, d, z=0.0, k=K):
        return on_left_wall(x0 + d, y, z, k)

    def lounge(at, c1, c2):
        """Salon : deux canapes, un tapis, une table basse."""
        with group((at, y1 - .3, 0)):
            P.rug(1.4, .5)
        for dx, c in ((-.36, c1), (.36, c2)):
            with right(at + dx, .16):
                P.sofa(1.15, c)
                P.cushion('cream', (.34 if dx > 0 else -.34, .02, .27), -.2)
        with right(at, .43, .008):
            P.round_table(.2, .14)
            with group((.05, .02, .152)):
                P.mug('yellow')

    # --- l'angle du fond
    with group((x0 + .4, y1 - .4, 0)):
        P.rug(.7, .7)
        if loft:
            P.rocket()
        else:
            with group((-.16, .1, 0), 0, K):
                P.arcade_cabinet('coral', '#ffd38a')
            with group((.06, .1, 0), 0, K):
                P.arcade_cabinet('navy', '#8fd0ff')

    # --- mur droit
    pots = ('white', 'coral') if loft else ('coral', 'white')
    with right(.42 if loft else .2, .09):
        P.coffee_bar(1.3)
    lounge(2.0 if loft else 2.9, *(('navy', 'coral') if loft else ('linen', 'sales')))
    with right(3.05 if loft else 1.35, .085):
        P.bookshelf(1.0, .4, 13 if loft else 21)
    with group((3.78, y1 - .3, 0)):
        P.pole_panel('sales', .92, .4)
    for i, x in enumerate((-.12, .96, 3.42, 4.4) if loft else (.82, 1.86, 4.4)):
        with right(x, .12):
            P.plant((.86, .8, .74)[i % 3], pots[i % 2], 18, 30 + i + 7 * loft, .1)

    # --- mur gauche
    with group((x0 + .33, -.62, 0)):
        P.rug(.58, 1.2)
    with left(-.62, .15):
        P.sofa(1.7, 'coral' if loft else 'navy')
        P.cushion('cream', (-.6, .0, .27), .15)
        P.cushion('yellow', (.6, .0, .27), -.2)
    with group((x0 + .44, -.6, .008), 0, K):
        P.round_table(.2, .14)
    with left(-1.86, .085):
        P.bookshelf(1.2, .4, 15 if loft else 23)
    if loft:
        with left(-2.94, .33):
            P.ping_pong()
        with left(-4.14, .085):
            P.bookshelf(1.0, .4, 16)
    else:
        for y in (-2.62, -2.9):
            with left(y, .13):
                P.phone_booth()
        with left(-3.72, .16):
            P.sofa(1.3, 'coral')
            P.cushion('cream', (.36, .02, .27), -.2)
    for i, y in enumerate((.16, -1.36, -2.34, -3.54, -4.5) if loft else (.16, -1.36, -2.34, -3.22, -4.46)):
        with left(y, .12):
            P.plant((.84, .76, .8)[i % 3], pots[(i + 1) % 2], 18, 50 + i + 9 * loft, .1)

    # --- allees : le mur de travail de chaque pole, et des plantes entre les ilots
    with group((.42, -2.42, 0)):
        P.pole_panel('engineering', 1.3)
    with group((3.42, -2.42, 0)):
        P.pole_panel('marketing', 1.3)
    for i, (x, y) in enumerate(((-.38, -2.4), (1.98, -2.3), (4.24, -2.4), (2.0, -3.4), (2.0, -4.3))):
        with group((x, y, 0), 0, K):
            P.plant(.6, pots[i % 2], 16, 70 + i + 11 * loft, .095)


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
    yield 'build', build, 'furniture'
    for p in PROFILES:
        yield f'char_{p}_neutral_0', (lambda p=p: char(p, 'neutral', 0)), 'char'   # sur le banc
        for k in ZONES:
            for r in ROTATIONS:
                yield f'char_{p}_{k}_{r}', (lambda p=p, k=k, r=r: char(p, k, r)), 'char'
    yield 'room_garage', room_garage, ('garage',)
    yield 'room_office', room_office, ('office',)
    for theme in UPPER:
        yield f'room_{theme}', (lambda t=theme: room_upper(t)), ('office',)
    yield 'outside_garage', (lambda: outside.suburb(*extent('garage'), WALL_H)), ('garage', OUTSIDE['garage'])
    yield 'outside_office', (lambda: outside.downtown(*extent('office'), WALL_H)), ('office', OUTSIDE['office'])
    for name, ground in (('storey_ground', True), ('storey', False)):
        yield name, (lambda g=ground: outside.storey(*extent('office'), STOREY, g)), ('office', 7.6)
    for level in PLANS:
        yield f'carpet_{level}', (lambda level=level: carpets(level)), (level,)


def framing(kind, draft):
    if kind == 'furniture':
        return (*FURNITURE, (.06, .1, .12))
    if kind in AMENITIES:
        return (*AMENITIES[kind], (0, 0, .13 if kind != 'amphi' else .3))
    if kind == 'char':
        return (*CHARACTER, (.05, .05, .215))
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
        res, tpx, target = framing(kind, False)
        ax, ay = kit.anchor(res, tpx, target)
        # Rapporte a la largeur d'une case : independant de la resolution.
        size = res / tpx * (DESK_K if kind in ('char', 'chair') else 1)
        lines.append(f'  {name}: {{ ax: {ax / res:.5f}, ay: {ay / res:.5f}, size: {size:.5f} }},')
    seats = '\n'.join(f'  {{ dx: {dx:.4f}, dy: {dy:.4f} }},' for dx, dy in map(seat, ROTATIONS))
    with open(os.path.join(ROOT, 'src', 'render', 'spriteManifest.ts'), 'w') as f:
        f.write('// GENERE par tools/art/render.py - ne pas editer a la main.\n'
                '// ax/ay : position du centre de la case dans le sprite (0..1).\n'
                '// size  : cote du sprite, en largeurs de case.\n'
                'export const SPRITES = {\n' + '\n'.join(lines) + '\n} as const;\n\n'
                'export type SpriteKey = keyof typeof SPRITES;\n\n'
                '// Siege d\'un poste par rapport au centre de la case, en largeurs de case,\n'
                '// pour chacune des quatre orientations.\n'
                f'export const SEATS = [\n{seats}\n] as const;\n\n'
                '// Cote d\'une case dans chaque bureau ; 1 = l\'unite de toutes les tailles ci-dessus.\n'
                f'export const STOREY = {STOREY * kit.COS30 / kit.SQRT2:.4f}; // hauteur d\'un etage a l\'ecran, en largeurs de case\n\n'
                'export const CELL = { ' + ', '.join(f'{k}: {v}' for k, v in CELL.items()) + ' } as const;\n\n'
                '// Emprise de chaque piece (murs compris) autour du centre de la case (0,0),\n'
                '// en largeurs de case : sert a la cadrer a l\'ecran.\n'
                'export const ROOM_BOUNDS = {\n' + '\n'.join(room_bounds()) + '\n} as const;\n')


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
        reset(16 if draft else 48 if isinstance(kind, tuple) else 32)
        fn()
        png = os.path.join(out, name + '.png')
        render(png, *framing(kind, draft))
        export(png, os.path.join(out, name + '.webp'), fade=name.startswith('outside'))
        print('>>', name, flush=True)


main()
