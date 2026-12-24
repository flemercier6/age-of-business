"""
Les alentours, dessines sous la piece : un pavillon de banlieue pour le garage, un
carrefour de centre-ville pour le bureau.

La piece est posee PAR-DESSUS cette image : ce qui se trouve devant elle (cote -Y ou +X)
doit rester bas ou assez loin (distance > 1,7 x hauteur), sinon la piece le couperait.
"""
import math
import random

import props as P
from kit import ball, box, cyl, group, mesh, rod

PI = math.pi
G = -.15                                              # niveau du sol, au pied du socle


def on_ground(x, y, rz=0.0, k=1.0):
    return group((x, y, G), rz, k)


def hidden_room(x0, x1, y0, y1, h):
    """La piece, invisible : seule son ombre tombe sur le terrain."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for size, loc in (((x1 - x0, y1 - y0, .15), (cx, cy, G / 2)), ((.12, y1 - y0, h), (x0 - .06, cy, h / 2)),
                      ((x1 - x0, .12, h), (cx, y1 + .06, h / 2))):
        box(size, loc, 'white', bevel=0).visible_camera = False


def slab(x0, x1, y0, y1, m, up=.006, bevel=0.0):
    """Surface plane au sol, relevee de `up` : deux surfaces au meme niveau se noircissent."""
    box((x1 - x0, y1 - y0, .04 + up), ((x0 + x1) / 2, (y0 + y1) / 2, G - .02 + up / 2), m, bevel=bevel)


def tiles(x0, x1, y0, y1, step, m='paving', up=.02):
    """Trottoir a joints : une surface claire et des lignes creuses."""
    slab(x0, x1, y0, y1, m, up)
    z = G + up + .0005
    for i in range(1, round((x1 - x0) / step)):
        box((.008, y1 - y0, .001), (x0 + i * step, (y0 + y1) / 2, z), 'joint', bevel=0)
    for i in range(1, round((y1 - y0) / step)):
        box((x1 - x0, .008, .001), ((x0 + x1) / 2, y0 + i * step, z), 'joint', bevel=0)


# ------------------------------------------------------------------- vegetation
def tree(h=1.1, seed=1, leaf='foliage'):
    r = random.Random(seed)
    rod((0, 0, 0), (.015, .01, h * .6), h * .035, 'wood_d')
    ball(h * .27, (0, 0, h * .72), leaf, scale=(1, 1, .92))
    for i in range(6):
        a = i * PI / 3 + r.uniform(-.3, .3)
        q = h * r.uniform(.15, .21)
        ball(q, (math.cos(a) * h * .19, math.sin(a) * h * .19, h * r.uniform(.56, .84)), leaf if i % 3 else 'leaf_d')


def pine(h=1.2):
    rod((0, 0, 0), (0, 0, h * .25), h * .035, 'wood_d')
    for i in range(4):
        cyl(h * (.23 - i * .047), h * .3, (0, 0, h * (.3 + i * .19)), 'leaf_d', r2=h * .02, bevel=0, verts=24)


def bush(r=.14, seed=1, flowers=None):
    q = random.Random(seed)
    for i in range(4):
        a = i * PI / 2 + q.uniform(-.4, .4)
        ball(r * q.uniform(.6, .85), (math.cos(a) * r * .5, math.sin(a) * r * .5, r * .5), 'foliage' if i % 2 else 'leaf')
    for i in range(7 if flowers else 0):
        a, b = q.uniform(0, 2 * PI), q.uniform(.5, 1.1)
        ball(r * .13, (math.cos(a) * r * .95 * math.cos(b), math.sin(a) * r * .95 * math.cos(b), r * (.55 + .7 * math.sin(b))), flowers)


# ------------------------------------------------------------------- rue
def car(c='coral', kind='car'):
    """Voiture tournee vers +X, 1,05 de long."""
    van = kind == 'van'
    for x in (-.32, .32):
        for y in (-.2, .2):
            cyl(.09, .06, (x, y, .09), 'black', rot=(PI / 2, 0, 0), bevel=.012)
            cyl(.045, .064, (x, y, .09), 'steel', rot=(PI / 2, 0, 0), bevel=.004)
    box((1.05, .44, .16), (0, 0, .17), c, bevel=.05)
    if van:
        box((.92, .42, .3), (-.06, 0, .36), c, bevel=.05)
        box((.2, .36, .15), (.33, 0, .4), 'frame', bevel=.03)
        box((.3, .43, .13), (.2, 0, .41), 'frame', bevel=.02)
    else:
        box((.6, .4, .17), (-.05, 0, .315), 'frame', bevel=.055)
        box((.44, .36, .04), (-.06, 0, .395), c, bevel=.018)
    for y in (-.14, .14):
        box((.02, .08, .045), (.52, y, .19), 'glow:#ffe9b8:3', bevel=.006)
        box((.02, .08, .04), (-.52, y, .2), 'glow:#e2483a:1.6', bevel=.006)
    box((.02, .3, .03), (.525, 0, .12), 'graphite', bevel=.004)


def street_lamp(h=.95, arm=.2):
    cyl(.03, .05, (0, 0, .025), 'black')
    rod((0, 0, 0), (0, 0, h), .012, 'black')
    rod((0, 0, h), (arm, 0, h + .03), .009, 'black')
    box((.12, .05, .02), (arm, 0, h + .02), 'black', bevel=.006)
    box((.1, .036, .006), (arm, 0, h + .008), 'glow:#ffdf9e:6', bevel=0)


def crosswalk(n, w, L):
    """Passage pieton le long de X, bandes paralleles a Y."""
    for i in range(n):
        box((w * .5, L, .002), ((i - (n - 1) / 2) * w, 0, .002), 'white', bevel=0)


def dashes(x0, x1, step=.5):
    """Marquage central le long de X."""
    n = int((x1 - x0) / step)
    for i in range(n):
        box((step * .5, .028, .002), (x0 + (i + .5) * step, 0, .002), 'white', bevel=0)


# ------------------------------------------------------------------- banlieue
def gable_roof(w, d, h, over, m, row, wall):
    """Toit a deux pans, faitage le long de X."""
    a = w / 2 + over
    t = .05
    slope = math.atan2(h, d / 2)
    L = math.hypot(h, d / 2) + over
    for s in (-1, 1):
        cy, cz = s * (d / 2 + over * math.cos(slope)) / 2, h / 2 - over * math.sin(slope) / 2 + t / 2
        box((2 * a, L, t), (0, cy, cz), m, rot=(-s * slope, 0, 0), bevel=.01)
        for i in range(1, 7):                         # rangs de tuiles
            f = i / 7
            y, z = s * f * (d / 2 + over * math.cos(slope)), h - f * (h + over * math.sin(slope)) + t + .004
            box((2 * a, .012, .008), (0, y, z), row, rot=(-s * slope, 0, 0), bevel=0)
    mesh([(w / 2, -d / 2, 0), (w / 2, d / 2, 0), (w / 2, 0, h), (-w / 2, -d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, 0, h)],
         [(0, 1, 2), (3, 5, 4)], wall)


def lit_window(w, h, light='#ffd38a', k=1.3):
    """Fenetre eclairee, face -Y, centree en bas."""
    box((w, .014, h), (0, 0, h / 2), f'glow:{light}:{k}', bevel=0)
    for z in (0, h):
        box((w + .05, .04, .03), (0, -.008, z), 'white', bevel=.004)
    for x in (-w / 2, 0, w / 2):
        box((.022, .034, h), (x, -.008, h / 2), 'white', bevel=.003)


def house(wall='siding', roof='coral', row='coral_d'):
    """Pavillon de 3 x 2,1, porte face -Y."""
    w, d, h = 3.0, 2.1, 1.05
    box((w, d, h), (0, 0, h / 2), wall, bevel=.006)
    for i in range(1, 11):                            # bardage
        box((w + .004, .004, .005), (0, -d / 2 - .001, i * h / 11), 'joint', bevel=0)
    box((w + .06, d + .06, .1), (0, 0, .05), 'slab_c', bevel=.01)
    with group((0, 0, h)):
        gable_roof(w, d, .78, .16, roof, row, wall)
    box((.26, .26, .6), (-.7, .3, h + .62), 'bricks', bevel=.006)
    box((.31, .31, .05), (-.7, .3, h + .93), 'cream', bevel=.006)
    y = -d / 2
    for x in (-1.0, 1.0):
        with group((x, y - .008, .4)):
            lit_window(.52, .38)
        box((.6, .1, .08), (x, y - .06, .33), 'wood_m', bevel=.01)                 # jardiniere
        for i in range(6):
            ball(.036, (x - .25 + i * .1, y - .07, .39), ('pink', 'yellow', 'red')[i % 3])
    box((.36, .02, .66), (0, y - .008, .38), 'navy', bevel=.004)                   # porte et perron
    box((.42, .014, .72), (0, y - .003, .4), 'white', bevel=.003)
    box((.2, .008, .16), (0, y - .021, .56), 'glow:#ffd38a:1.3', bevel=0)
    ball(.016, (.13, y - .03, .37), 'gold')
    box((.62, .3, .06), (0, y - .15, .03), 'concrete', bevel=.01)
    box((.8, .42, .035), (0, y - .2, .86), roof, bevel=.008)
    for x in (-.35, .35):
        rod((x, y - .37, 0), (x, y - .37, .85), .018, 'white')


def picket_fence(L, gap=None):
    """Cloture blanche le long de X, centree. `gap` : (debut, fin) d'une ouverture."""
    n = round(L / .115)
    for i in range(n + 1):
        x = -L / 2 + i * L / n
        if gap and gap[0] < x < gap[1]:
            continue
        box((.055, .016, .27), (x, 0, .145), 'white', bevel=.006)
    for a, b in ([(-L / 2, L / 2)] if not gap else [(-L / 2, gap[0]), (gap[1], L / 2)]):
        for z in (.09, .2):
            box((b - a, .014, .028), ((a + b) / 2, .014, z), 'white', bevel=.003)


def garden_table():
    P.round_table(.24, .26, 'white')
    for i in range(3):
        a = i * 2.1 + .4
        with group((math.sin(a) * .36, -math.cos(a) * .36, 0), a + PI):
            P.simple_chair('mint')
    rod((0, 0, .2), (0, 0, .82), .012, 'wood_l')
    cyl(.46, .16, (0, 0, .8), 'coral', r2=.02, bevel=0, verts=10)


def veg_patch():
    box((.95, .62, .09), (0, 0, .045), 'wood_m', bevel=.01)
    box((.87, .54, .1), (0, 0, .048), 'soil', bevel=.006)
    for j in range(3):
        for i in range(6):
            c = ('leaf', 'foliage', 'leaf_d')[j]
            ball(.05, (-.35 + i * .14, -.17 + j * .17, .12), c, scale=(1, 1, .8))
            if j == 1:
                ball(.02, (-.35 + i * .14 + .02, -.05, .15), 'red')


def doghouse():
    box((.34, .38, .26), (0, 0, .13), 'wood_l', bevel=.008)
    box((.15, .01, .18), (0, -.192, .1), 'black', bevel=.0)
    for s in (-1, 1):
        box((.27, .46, .025), (s * .1, 0, .33), 'red', rot=(0, s * .68, 0), bevel=.006)
    cyl(.07, .035, (.28, -.2, .018), 'sky_b', r2=.055)


def mailbox():
    box((.03, .03, .3), (0, 0, .15), 'wood_m', bevel=.003)
    box((.1, .19, .11), (0, 0, .34), 'blue', bevel=.03)
    box((.008, .02, .07), (.056, .04, .4), 'red', bevel=0)


def trash_bin(c):
    box((.16, .17, .28), (0, 0, .16), c, bevel=.018)
    box((.18, .2, .03), (0, 0, .31), c, bevel=.012)


def suburb(x0, x1, y0, y1, h):
    hidden_room(x0, x1, y0, y1, h)
    e = 2.75                                          # limite du jardin
    slab(-14, 14, -14, 14, 'grass', 0)
    # rues : derriere (le long de X) et a droite (le long de Y)
    for along_x in (True, False):
        with group((0, 0, 0), 0 if along_x else -PI / 2):
            slab(-14, 14, 3.35, 3.7, 'paving', .02)
            slab(-14, 14, 3.7, 5.3, 'asphalt')
            slab(-14, 14, 5.3, 5.65, 'paving', .02)
            with group((0, 4.5, G + .007)):
                dashes(-9, 9, .6)
    slab(.16, 1.52, y1 + .1, 3.7, 'concrete', .012, .004)                          # allee du garage
    with on_ground(.84, 2.72, PI / 2):
        car('sky_b')
    with on_ground(-2.0, 4.12):
        car('yellow')
    with on_ground(4.1, -.95, -PI / 2):
        car('coral', 'van')
    with on_ground(-2.78, .05):
        house()
    for i in range(6):                                # pas japonais jusqu'a la rue
        with on_ground(-2.78 + i * .02, -1.42 - i * .3, i * .4):
            cyl(.12, .03, (0, 0, .008), 'concrete', bevel=.006, verts=7)
    with group((0, -e, G)):
        with group((-1.6, 0, 0)):
            picket_fence(2 * e + 3.2, (-1.42, -.9))
    with group((e, 0, G), PI / 2):
        picket_fence(2 * e)
    with on_ground(1.62, e, 0):
        picket_fence(1.1)
    with on_ground(2.25, 1.45, .2):
        tree(.8, 3)
    with on_ground(-2.7, 7.0):                        # voisins, de l'autre cote de la rue
        house('cream', 'slate', 'navy')
    with on_ground(1.6, 7.1):
        house('mint', 'wood_m', 'wood_d')
    for x, y, t, s in ((-4.7, -1.9, 1.3, 5), (-1.2, 2.4, 1.2, 7), (-4.6, 2.2, 1.5, 9), (3.7, 6.3, 1.4, 4), (-.6, 6.4, 1.2, 6), (6.2, -5.4, 1.3, 15), (1.6, -4.2, 1.1, 16), (-1.6, -4.4, 1.3, 17), (-.2, -5.3, 1.0, 18),
                       (6.3, 1.4, 1.3, 8), (-5.0, 6.2, 1.5, 2), (6.4, -2.9, 1.1, 12)):
        with on_ground(x, y, s):
            tree(t, s, 'foliage' if s % 2 else 'leaf')
    for x, y, t in ((-2.9, 2.0, 1.5), (-5.3, .4, 1.6), (6.2, -.7, 1.2)):
        with on_ground(x, y):
            pine(t)
    for i, (x, y) in enumerate(((-1.35, -1.25), (-2.2, -1.2), (-3.3, -1.2), (-4.1, -1.2), (2.5, 2.3), (2.5, -.1), (2.5, -2.45), (-.4, -2.45), (.75, -2.5))):
        with on_ground(x, y):
            bush(.15, i, ('pink', 'yellow', 'white', 'coral')[i % 4])
    with on_ground(-1.65, -2.05, .3):                 # a gauche de la piece : le parasol est haut
        garden_table()
    with on_ground(1.6, -2.15, 0):
        veg_patch()
    with on_ground(2.1, -.75, -PI / 2 - .5):
        doghouse()
    with on_ground(-3.35, -3.0):
        mailbox()
    for i, c in enumerate(('sales_d', 'eng')):
        with on_ground(1.2 + i * .22, 3.05):
            trash_bin(c)
    for x, y, a in ((-1.0, 3.5, PI / 2), (3.5, 1.6, 0), (3.5, -3.0, 0)):
        with on_ground(x, y, a):
            street_lamp(1.0)


# ------------------------------------------------------------------- centre-ville
def building(w, d, h, m, seed=1, trim='cream', roof='flat', shop=None):
    """Immeuble pose sur l'origine. Fenetres sur les faces -Y et +X, celles que voit la camera."""
    r = random.Random(seed)
    box((w, d, h), (0, 0, h / 2), m, bevel=.008)
    box((w + .06, d + .06, .06), (0, 0, h), trim, bevel=.008)
    floor_h, base = .34, .42 if shop else .12
    floors = int((h - base - .06) / floor_h)
    for face in (0, 1):                               # 0 : -Y, 1 : +X
        L, off = (w, d / 2) if face == 0 else (d, w / 2)
        n = max(2, int(L / .3))
        with group((0, 0, 0), 0 if face == 0 else PI / 2):
            for f in range(floors):
                z = base + f * floor_h
                box((L, .012, .016), (0, -off - .003, z - .035), trim, bevel=0)
                for i in range(n):
                    x = (i - (n - 1) / 2) * L / n
                    lit = r.random() < .42
                    c = f'glow:{r.choice(("#ffd38a", "#ffe2b0", "#ffc774"))}:1.1' if lit else 'pane'
                    box((L / n * .52, .012, .2), (x, -off - .004, z + .12), c, bevel=0)
                    box((L / n * .6, .024, .014), (x, -off - .01, z + .012), trim, bevel=0)
            if shop:
                box((L * .9, .014, .24), (0, -off - .004, .16), 'glow:#ffdca0:1', bevel=0)
                for i in range(4):
                    box((.018, .024, .26), ((i - 1.5) * L * .3, -off - .008, .16), 'black', bevel=0)
                m_ = 8
                for i in range(m_):                   # store raye
                    box((L * .94 / m_, .17, .02), ((i - (m_ - 1) / 2) * L * .94 / m_, -off - .08, .33), shop if i % 2 else 'white',
                        rot=(.45, 0, 0), bevel=0)
    if roof == 'garden':
        box((w * .8, d * .8, .03), (0, 0, h + .035), 'grass', bevel=.004)
        for i in range(4):
            with group((r.uniform(-.3, .3) * w, r.uniform(-.3, .3) * d, h + .03)):
                bush(.13, seed + i)
    elif roof == 'tank':
        for x in (-.1, .1):
            for y in (-.1, .1):
                rod((x, y + .1, h), (x, y + .1, h + .2), .012, 'black')
        cyl(.17, .26, (0, .1, h + .32), 'wood_m')
        cyl(.19, .1, (0, .1, h + .5), 'wood_d', r2=.01, bevel=0)
    else:
        for i in range(3):
            box((.18, .16, .1), ((i - 1) * .3 * w * .8, r.uniform(-.2, .2) * d, h + .08), 'steel', bevel=.008)


def bike_rack():
    for i in range(3):
        with group((i * .2, 0, 0), .06 * i, .62):
            P.bike()


def planter(L=.7):
    box((L, .2, .11), (0, 0, .055), 'cream', bevel=.012)
    for i in range(int(L / .1)):
        ball(.062, (-L / 2 + .07 + i * .1, 0, .13), 'foliage' if i % 2 else 'leaf', scale=(1, 1, .75))


def bench():
    box((.5, .12, .02), (0, 0, .1), 'wood_l', bevel=.004)
    box((.5, .015, .09), (0, .06, .17), 'wood_l', rot=(-.2, 0, 0), bevel=.004)
    for s in (-1, 1):
        box((.02, .12, .1), (s * .2, 0, .05), 'black', bevel=.002)


def downtown(x0, x1, y0, y1, h):
    hidden_room(x0, x1, y0, y1, h)
    slab(-16, 18, -18, 16, 'paving_d', 0)
    near, road, far = .85, 1.75, .7                   # trottoir, chaussee, trottoir d'en face
    tiles(x0 - 1.4, x1 + near, y0 - near, y1 + 1.4, .42)
    a, b = y0 - near - road, x1 + near + road         # bords exterieurs des chaussees
    slab(-16, 18, a, a + road, 'asphalt', .006)
    slab(b - road, b, -18, 16, 'asphalt', .007)
    for u0, u1 in ((-16, b - road), (b, 18)):
        slab(u0, u1, a - far, a, 'paving', .02)
        with group(((u0 + u1) / 2, a + road / 2, G + .008)):
            dashes(-(u1 - u0) / 2, (u1 - u0) / 2 - .7, .6)
    for v0, v1 in ((a + road, 16), (-18, a - far)):
        slab(b, b + far, v0, v1, 'paving', .02)
        with group((b - road / 2, (v0 + v1) / 2, G + .008), PI / 2):
            dashes(-(v1 - v0) / 2 + .7, (v1 - v0) / 2, .6)
    with group((b - road - .3, a + road / 2, G + .008), PI / 2):                    # passages pietons
        crosswalk(8, .2, .42)
    with group((b - road / 2, a + road + .3, G + .008)):
        crosswalk(8, .2, .42)

    # --- ilots d'en face, de l'autre cote des rues : squares et arbres, rien de haut
    for u0, u1, v0, v1 in ((-16, b - road - .5, -18, a - far - .12), (b + far + .12, 18, a + road + .5, 16), (b + far + .12, 18, -18, a - far - .12)):
        slab(u0, u1, v0, v1, 'grass', .03)
    for i, (x, y) in enumerate(((-2.4, -1.5), (-.7, -2.3), (1.0, -1.4), (2.7, -2.5), (.4, -3.6), (3.4, -4.2), (-1.6, -3.4))):
        with on_ground(x, a - far + y, i):
            tree((1.1, .9, 1.25)[i % 3], 60 + i, 'foliage' if i % 2 else 'leaf')
    for i, (x, y) in enumerate(((1.4, -3.3), (2.3, -2.2), (1.2, -1.0), (2.5, .8), (3.5, -3.0), (1.4, 2.6), (3.6, -1.2))):
        with on_ground(b + far + x, y, i):
            tree((.95, 1.2, 1.05)[i % 3], 80 + i, 'leaf' if i % 2 else 'foliage')
    for i, (x, y) in enumerate(((1.0, -1.0), (2.2, -1.9), (.9, -2.6))):
        with on_ground(b + far + x, a - far + y, i):
            tree(1.1, 90 + i)

    # --- rue du bas-gauche (le long de X), puis du bas-droite (le long de Y)
    for x, c, k, lane in ((-1.35, 'yellow', 'car', 0), (1.15, 'white', 'van', 1), (3.0, 'coral', 'car', 0)):
        with on_ground(x, a + (.45 if lane else road - .45), PI if lane else 0):
            car(c, k)
    for y, c, k, lane in ((-2.5, 'sky_b', 'car', 1), (-.1, 'yellow', 'car', 0), (1.9, 'mint', 'van', 1)):
        with on_ground(b - (.45 if lane else road - .45), y, PI / 2 if lane else -PI / 2):
            car(c, k)
    for x in (-1.9, .3, 2.5):                         # mobilier bas sur le trottoir de l'immeuble
        with on_ground(x, y0 - .52):
            planter(.8)
    with on_ground(1.4, y0 - .5, PI):
        bench()
    with on_ground(-.95, y0 - .5):
        bike_rack()
    for y in (-3.4, -1.0, 1.0):
        with on_ground(x1 + .52, y, PI / 2):
            planter(.8)
    with on_ground(x1 + .5, -2.2, PI / 2):
        bench()
    with on_ground(x1 + .5, -.1, PI / 2):
        bench()
    for i, x in enumerate((-2.6, -.9, .9, 2.7, 4.3)):    # trottoirs d'en face : arbres et lampadaires
        with on_ground(x, a - .36, i):
            tree(1.0, 20 + i, 'foliage' if i % 2 else 'leaf')
        with on_ground(x + .85, a - .14, PI / 2):
            street_lamp(.95)
    for i, y in enumerate((-4.2, -2.4, -.6, 1.2, 3.0)):
        with on_ground(b + .36, y, i):
            tree(1.0, 30 + i, 'leaf' if i % 2 else 'foliage')
        with on_ground(b + .14, y + .85, PI):
            street_lamp(.95)

    # --- derriere les murs : le quartier, plus bas dans l'angle pour laisser voir le ciel
    q = x0 - 1.75
    for y, w, hh, m, roof, trim, shop, s in ((-6.0, 1.5, 1.6, 'bricks', 'flat', 'cream', 'coral', 1), (-4.35, 1.6, 2.5, 'siding', 'tank', 'white', None, 2),
                                             (-2.7, 1.5, 1.9, 'slate', 'garden', 'cream', 'navy', 3), (-1.05, 1.6, 2.2, 'bricks', 'flat', 'cream', None, 4),
                                             (.6, 1.5, 1.45, 'olive', 'garden', 'cream', None, 5)):
        with on_ground(q - .8, y):
            building(1.6, w, hh, m, s, trim, roof, shop)
    q = y1 + 1.75
    for x, w, hh, m, roof, trim, shop, s in ((-.6, 1.5, 1.35, 'slate', 'garden', 'cream', None, 6), (1.05, 1.6, 2.0, 'siding', 'flat', 'white', None, 7),
                                             (2.7, 1.5, 1.7, 'bricks', 'tank', 'cream', 'sales', 8), (4.35, 1.6, 2.4, 'slate', 'flat', 'cream', None, 9)):
        with on_ground(x, q + .8):
            building(w, 1.6, hh, m, s, trim, roof, shop)
    # le square au fond de l'angle, puis un second rang d'immeubles
    slab(x0 - 5.2, x0 - 1.7, y1 + 1.7, y1 + 5.2, 'grass', .03)
    for i, (x, y, t) in enumerate(((-2.0, 2.0, 1.3), (-1.95, 3.1, 1.1), (-3.1, 1.95, 1.1), (-3.0, 3.2, 1.35), (-2.1, 4.5, 1.2), (-4.5, 2.1, 1.2), (-4.2, 4.3, 1.4))):
        with on_ground(x0 + x, y1 + y, i):
            tree(t, 41 + i, 'leaf' if i % 2 else 'foliage')
    for i, (x, y, w, d, hh, m, roof) in enumerate((
            (-6.6, 1.4, 1.7, 1.7, 2.2, 'bricks', 'flat'), (-6.5, 3.5, 1.7, 1.7, 1.7, 'siding', 'garden'), (-6.4, 5.6, 1.7, 1.7, 2.4, 'slate', 'tank'),
            (-4.3, 6.6, 1.7, 1.7, 1.8, 'olive', 'flat'), (-2.2, 6.6, 1.7, 1.7, 2.3, 'bricks', 'garden'), (-.1, 6.6, 1.7, 1.7, 1.7, 'siding', 'flat'),
            (2.0, 6.0, 1.7, 1.7, 2.5, 'slate', 'garden'), (4.1, 6.0, 1.7, 1.7, 1.9, 'siding', 'tank'),
            (-6.2, -.8, 1.7, 1.7, 2.6, 'slate', 'flat'), (-6.2, -2.9, 1.7, 1.7, 2.1, 'olive', 'garden'))):
        with on_ground(x0 + x, y1 + y):
            building(w, d, hh, m, 100 + i, 'cream', roof)
    for x in (-.2, 1.9, 4.0):                         # arbres au pied des immeubles
        with on_ground(x, y1 + 1.35, x):
            tree(1.05, int(50 + x * 10), 'leaf')
    for y in (-4.4, -1.8, .3):
        with on_ground(x0 - 1.35, y, y):
            tree(1.05, int(70 + y * 10), 'foliage')



# ------------------------------------------------------------------- notre immeuble
def storey(x0, x1, y0, y1, h, ground, seed=1):
    """Un etage vu du dehors, juste sous la piece : les deux faces que voit la camera."""
    r = random.Random(seed)
    top, w, d = G - .002, x1 - x0 + .12, y1 - y0 + .12
    cx, cy = (x0 - .12 + x1) / 2, (y0 + y1 + .12) / 2
    box((w, d, h), (cx, cy, top - h / 2), 'cream' if ground else 'bricks', bevel=0)
    box((w + .1, d + .1, .07), (cx, cy, top - .035), 'cream', bevel=.008)          # bandeau
    if ground:
        box((w + .05, d + .05, .1), (cx, cy, top - h + .05), 'graphite', bevel=.006)
    bays = 5
    for face in (0, 1):                               # 0 : -Y, 1 : +X
        L = w if face == 0 else d
        at = (cx, y0, top - h) if face == 0 else (x1, cy, top - h)
        with group(at, 0 if face == 0 else PI / 2):
            for i in range(bays + 1):                 # piliers
                x = (i / bays - .5) * (L - .16)
                box((.16, .05, h - .06), (x, -.02, (h - .06) / 2), 'cream' if ground else 'bricks', bevel=.006)
            for i in range(bays):
                x, bw = ((i + .5) / bays - .5) * (L - .16), (L - .16) / bays - .2
                door = ground and i == 2
                z0, z1 = (.02 if door else .12, .86) if ground else (.2, .9)
                lit = ground or r.random() < .75
                light = r.choice(('#ffd38a', '#ffe2b0', '#ffc774'))
                box((bw, .02, z1 - z0), (x, -.002, (z0 + z1) / 2), f'glow:{light}:1.05' if lit else 'pane', bevel=0)
                if lit and not door:                  # silhouettes : bureaux, plantes, lampes
                    for k in range(3):
                        u = x + (k - 1) * bw * .3
                        q = r.uniform(.1, .26)
                        box((bw * r.uniform(.12, .24), .006, q), (u, -.016, z0 + q / 2), 'wood_m' if k % 2 else 'leaf_d', bevel=0)
                for z in (z0, z1):
                    box((bw + .05, .05, .028), (x, -.03, z), 'black', bevel=.003)
                for k in range(3):
                    box((.022, .04, z1 - z0), (x + (k / 2 - .5) * bw, -.028, (z0 + z1) / 2), 'black', bevel=.002)
                box((bw, .035, .016), (x, -.026, z0 + (z1 - z0) * .7), 'black', bevel=.002)
                if door:                              # auvent au-dessus de l'entree
                    box((bw + .3, .34, .04), (x, -.17, .92), 'coral', bevel=.008)
                    box((bw + .1, .26, .03), (x, -.13, .015), 'graphite', bevel=.004)
                elif not ground:
                    box((bw + .1, .09, .03), (x, -.04, z0 - .03), 'cream', bevel=.004)
                    if i % 2 == 0:                    # jardinieres
                        box((bw * .8, .1, .07), (x, -.06, z0 + .02), 'wood_d', bevel=.006)
                        for k in range(5):
                            ball(.05, (x + (k - 2) * bw * .17, -.07, z0 + .08), 'leaf' if k % 2 else 'foliage')
