"""Mobilier, personnages et pieces. Origine de chaque objet = son pied au sol."""
import math
import random

from kit import ball, box, cyl, group, lamp, lathe, mesh, rod, smooth, text, tilted, torus

PI = math.pi


# ------------------------------------------------------------------ vegetation
def plant(h=0.5, pot='white', leaves=16, seed=1, pot_r=0.085):
    r = random.Random(seed)
    ph = pot_r * 1.55
    lathe([(0, 0), (pot_r * .72, 0), (pot_r * .78, .01), (pot_r, ph), (pot_r * .9, ph), (pot_r * .86, ph * .85), (0, ph * .85)],
          (0, 0, 0), pot)
    cyl(pot_r * .86, .01, (0, 0, ph * .86), 'soil', bevel=0)
    for k in range(leaves):
        f = k / max(1, leaves - 1)
        a = k * 2.399 + r.uniform(-.25, .25)
        z = ph + (h - ph) * (.25 + .75 * f)
        spread = pot_r * (1.55 - .95 * f) * r.uniform(.8, 1.15)
        tip = (spread * math.cos(a), spread * math.sin(a), z)
        rod((0, 0, ph * .8 + (h - ph) * f * .45), tip, .005, 'leaf_d')
        L = h * r.uniform(.15, .2)
        tilt = -(.25 + .75 * f) * r.uniform(.7, 1.1)
        cx = tip[0] + L * .7 * math.cos(a) * math.cos(tilt)
        cy = tip[1] + L * .7 * math.sin(a) * math.cos(tilt)
        ball(1, (cx, cy, z - math.sin(tilt) * L * .7), 'leaf' if k % 3 else 'foliage',
             scale=(L, L * .56, L * .09), rot=(r.uniform(-.3, .3), tilt, a))


# --------------------------------------------------------------------- bureaux
def screen(kind, w, h, at):
    """Contenu d'ecran, visible quand le poste tourne le dos a la camera. `at(u, v, d)`
    donne le point a u, v (fractions de l'ecran) et d (relief) + la rotation de la dalle."""
    def bar(u, v, bw, bh, color, k=1.5):
        loc, rot = at(u, v, .0012)
        box((bw * w, .001, bh * h), loc, f'glow:{color}:{k}', rot=rot, bevel=0)

    loc, rot = at(0, 0, 0)
    base = {'engineering': '#1d2433', 'marketing': '#f4efe6', 'sales': '#eef4ee'}.get(kind, '#dfe9f7')
    box((w, .0015, h), loc, f'glow:{base}:{.6 if kind == "engineering" else 1}', rot=rot, bevel=0)
    # u est inverse : on regarde la dalle depuis +Y
    if kind == 'engineering':                         # du code
        for i, (x, L, c) in enumerate(((.36, .2, '#ff8f70'), (.26, .36, '#7fd0ff'), (.2, .28, '#b9e58a'),
                                       (.26, .42, '#7fd0ff'), (.34, .24, '#ffd479'), (.36, .16, '#ff8f70'))):
            bar(x - L / 2, .36 - i * .145, L, .07, c)
    elif kind == 'marketing':                         # une creation publicitaire
        bar(.2, .02, .42, .7, '#e8805f')
        bar(-.22, .22, .34, .3, '#f0c14b')
        bar(-.22, -.18, .34, .3, '#7fb4dd')
    elif kind == 'sales':                             # les ventes qui montent
        for i, hh in enumerate((.22, .34, .48, .72)):
            bar(.33 - i * .21, -.38 + hh / 2, .13, hh, '#e8805f' if i == 3 else '#5da56b')


def laptop(kind='', color='steel'):
    box((.17, .115, .008), (0, 0, .004), color, bevel=.003)
    box((.145, .05, .001), (0, -.012, .0085), 'graphite', bevel=0)
    t, cy, cz = .28, -.072, .058                      # inclinaison et centre du capot
    box((.17, .007, .11), (0, cy, cz), color, rot=(t, 0, 0), bevel=.003)
    ball(.011, (0, cy - .0055, cz + .004), 'glow:#ffffff:2.2', scale=(1, .25, 1), rot=(t, 0, 0))

    def at(u, v, d):
        z, y = v * .096, .004 + d
        return (u * .156, cy - z * math.sin(t) + y * math.cos(t), cz + z * math.cos(t) + y * math.sin(t)), (t, 0, 0)
    screen(kind, .156, .096, at)


def monitor(kind='', w=.2, h=.12, lift=.055):
    box((.07, .05, .006), (0, 0, .003), 'graphite', bevel=.002)
    rod((0, 0, 0), (0, .006, lift + .015), .007, 'graphite')
    box((w, .012, h), (0, .008, lift + h / 2), 'graphite', bevel=.004)
    screen(kind, w * .94, h * .9, lambda u, v, d: ((u * w * .94, .0148 + d, lift + h / 2 + v * h * .9), (0, 0, 0)))


def mug(c='coral'):
    lathe([(0, 0), (.015, 0), (.0165, .034), (.0135, .034), (.0125, .008), (0, .008)], (0, 0, 0), c)
    torus(.0095, .003, (.02, 0, .018), c, rot=(PI / 2, 0, 0))


def desk_lamp():
    cyl(.026, .008, (0, 0, .004), 'black')
    rod((0, 0, .005), (-.012, .012, .12), .004, 'black')
    rod((-.012, .012, .12), (.045, -.01, .165), .004, 'black')
    cyl(.034, .034, (.058, -.014, .152), 'black', rot=(0, .35, 0), r2=.014)
    ball(.017, (.054, -.013, .138), 'glow:#ffd9a0:9')
    lamp((.056, -.013, .118), .4, radius=.02)


def desk_frame(top='white', w=.62, d=.27, h=.215):
    box((w, d, .018), (0, 0, h - .009), top, bevel=.006)
    for sx in (-1, 1):
        box((.018, d * .9, h - .018), (sx * (w / 2 - .02), 0, (h - .018) / 2), top, bevel=.004)
    box((w - .05, .012, h * .55), (0, -d / 2 + .03, h * .62), top, bevel=.003)


SEAT_TOP = .168                                       # hauteur de l'assise


def chair_seat(c):
    for k in range(5):
        a = k * 2 * PI / 5
        rod((0, 0, .03), (.092 * math.cos(a), .092 * math.sin(a), .014), .007, 'black')
        ball(.011, (.092 * math.cos(a), .092 * math.sin(a), .011), 'black')
    rod((0, 0, .02), (0, 0, SEAT_TOP - .03), .011, 'steel')
    cushion_seat(c)


def cushion_seat(c):
    return box((.225, .215, .036), (0, .005, SEAT_TOP - .018), c, bevel=.016)


def chair_back(c):
    rod((0, .1, SEAT_TOP - .02), (0, .134, SEAT_TOP + .05), .012, 'black')
    box((.2, .028, .17), (0, .138, SEAT_TOP + .115), c, rot=(-.12, 0, 0), bevel=.013)


def desk(kind):
    """Plateau + objets de metier. Le plan de travail est a z = 0.215."""
    desk_frame()
    z = .215
    with group((-.268, .098, z), -PI / 2, .9):         # au coin, pour ne jamais cacher un visage
        desk_lamp()
    if kind == 'engineering':
        with group((.03, -.015, z), .12):
            laptop(kind, 'graphite')
        with group((.215, -.04, z), .3):
            monitor(kind, .15, .1, .024)
        with group((-.14, -.07, z)):
            mug('eng')
        with group((-.21, -.075, z), .6):             # le canard du debugging
            ball(.017, (0, 0, .014), 'yellow', scale=(1.2, .95, .8))
            ball(.0115, (.009, 0, .034), 'yellow')
            ball(.005, (.0215, 0, .033), 'orange', scale=(1.2, 1, .5))
    elif kind == 'marketing':
        with group((.0, -.015, z), .1):
            laptop(kind, 'white')
        with group((.195, -.03, z + .036), .55):     # megaphone
            cyl(.012, .075, (0, 0, 0), 'white', rot=(0, PI / 2, 0), r2=.034)
            cyl(.034, .008, (.04, 0, 0), 'coral', rot=(0, PI / 2, 0))
            cyl(.0135, .022, (-.045, 0, 0), 'coral', rot=(0, PI / 2, 0))
            box((.012, .012, .035), (-.012, 0, -.02), 'coral', bevel=.003)
        for i, c in enumerate(('coral', 'yellow', 'mint', 'sky_b')):
            box((.036, .036, .002), (-.175 + i * .021, -.085 + i * .008, z + .002 + i * .001), c, rot=(0, 0, .3 * i), bevel=0)
    else:
        with group((-.02, -.015, z), .1):
            laptop(kind, 'steel')
        with group((.17, -.02, z), -.2):              # telephone fixe
            box((.07, .075, .02), (0, 0, .012), 'charcoal', rot=(.12, 0, 0), bevel=.006)
            box((.02, .085, .016), (-.026, 0, .032), 'charcoal', rot=(.12, 0, 0), bevel=.007)
            box((.03, .02, .002), (.014, .018, .026), 'glow:#9fe8b0:1.4', rot=(.12, 0, 0), bevel=0)
        with group((.262, .06, z)):                   # trophee
            cyl(.019, .012, (0, 0, .006), 'wood_d')
            rod((0, 0, .01), (0, 0, .035), .004, 'gold')
            lathe([(0, .03), (.009, .034), (.019, .055), (.021, .072), (.017, .072), (.013, .05), (0, .042)], (0, 0, 0), 'gold')
        with group((-.17, -.075, z)):
            mug('sales')


def corner_prop(kind):
    """Objet emblematique au coin arriere gauche de la case (volontairement bas)."""
    if kind == 'engineering':                         # baie serveur
        box((.15, .15, .36), (0, 0, .18), 'graphite', bevel=.008)
        for i in range(6):
            z = .06 + i * .05
            box((.125, .006, .036), (0, -.076, z), 'black', bevel=.002)
            for j in range(3):
                c = ('#7fd0ff', '#8dffb0', '#7fd0ff')[(i + j) % 3]
                ball(.0048, (-.045 + j * .017, -.081, z), f'glow:{c}:5')
            box((.045, .003, .008), (.03, -.08, z), 'steel', bevel=0)
    elif kind == 'marketing':                         # moodboard sur chevalet
        rod((-.075, -.035, 0), (-.02, .01, .38), .006, 'wood_l')
        rod((.075, -.035, 0), (.02, .01, .38), .006, 'wood_l')
        rod((0, .075, 0), (0, .01, .36), .006, 'wood_l')
        box((.2, .012, .22), (0, -.02, .235), 'linen', rot=(-.1, 0, 0), bevel=.003)
        cols = ('coral', 'yellow', 'sky_b', 'pink', 'mint', 'orange')
        for i in range(4):
            for j in range(4):
                if (i * 3 + j) % 7 == 5:
                    continue
                z = .165 + j * .047
                box((.036, .003, .036), (-.068 + i * .045, -.0345 + (z - .235) * .1, z), cols[(i * 2 + j * 3) % 6],
                    rot=(-.1, 0, 0), bevel=0)
    else:                                             # paperboard avec courbe des ventes
        rod((-.07, -.03, 0), (-.05, .0, .37), .006, 'graphite')
        rod((.07, -.03, 0), (.05, .0, .37), .006, 'graphite')
        rod((0, .08, 0), (0, .01, .36), .006, 'graphite')
        box((.19, .012, .23), (0, -.02, .245), 'white', rot=(-.1, 0, 0), bevel=.003)
        for i, h in enumerate((.035, .06, .085, .13)):
            box((.026, .003, h), (-.06 + i * .04, -.0385 + (.15 + h / 2 - .245) * .1, .155 + h / 2),
                'sales' if i < 3 else 'coral', rot=(-.1, 0, 0), bevel=0)


# ----------------------------------------------------------------- personnages
# Figurines : une goutte aux gros yeux. Le METIER donne la couleur et la tenue,
# le NIVEAU donne l'objet pose au bout de la goutte.
VINYL = {                                             # bas -> haut de la goutte
    'neutral': ('#b9a7d6', '#f4eefa'),
    'engineering': ('#1f52b0', '#5fbdf2'),
    'marketing': ('#e0452f', '#ffab4a'),
    'sales': ('#1c7a48', '#9add72'),
}
DROP_R, DROP_C = .122, .125                           # rayon et hauteur du ventre
DROP_TOP = .385
FLAT = .018                                           # hauteur du meplat sous la goutte
EYES_Z = .205


def drop_radius(z):
    """Rayon de la goutte a la hauteur z : une sphere qui s'effile en pointe."""
    if z <= DROP_C:
        return math.sqrt(max(0, DROP_R ** 2 - (z - DROP_C) ** 2))
    t = (z - DROP_C) / (DROP_TOP - DROP_C)
    return DROP_R * (1 - t * t) ** 1.25 * (1 - .1 * t) + .012 * t * (1 - t ** 6)


def on_drop(x, z, out=0.0):
    """Point de la face avant (-Y) de la goutte, a l'abscisse x et la hauteur z."""
    return x, -math.sqrt(max(0, drop_radius(z) ** 2 - x * x)) - out, z


def headband(z, h, r, m):
    """Arceau qui epouse l'arriere de la goutte, d'une oreille a l'autre."""
    pts = []
    for i in range(25):
        a = PI * i / 24
        q = z + h * math.sin(a)
        R = drop_radius(q) + r * .6
        x = drop_radius(z) * math.cos(a)
        x = max(-R, min(R, x))
        pts.append((x, max(.018, math.sqrt(R * R - x * x)), q))
    for p, q in zip(pts, pts[1:]):
        rod(p, q, r, m)
        ball(r, q, m)


def person(profile, job, seated):
    """Figurine originale, base a z = 0. Regarde vers -Y (rotation par l'appelant)."""
    lo, hi = VINYL[job]
    skin = f'vinyl:{lo}:{hi}'
    n = 44
    z0 = DROP_C - DROP_R
    # Base aplatie : la figurine repose vraiment sur l'assise, elle ne roule pas.
    prof = [(0, FLAT)] + [(drop_radius(z0 + (DROP_TOP - z0) * (.5 - .5 * math.cos(PI * i / n))),
             z0 + (DROP_TOP - z0) * (.5 - .5 * math.cos(PI * i / n))) for i in range(n + 1)]
    top = CAP_Z + .03 if profile == 'stagiaire' else 1    # la pointe disparait sous la casquette
    prof = prof[:1] + [(r, z) for r, z in prof[1:] if FLAT <= z <= top]
    lathe(prof, (0, 0, 0), skin)
    for s in (-1, 1):                                 # pieds, mains
        if seated:                                    # jambes qui pendent devant l'assise
            rod((s * .052, -.07, .045), (s * .056, -.142, .03), .021, f'vinyl:{lo}:{lo}')
            ball(.03, (s * .056, -.15, .022), f'vinyl:{lo}:{lo}', scale=(.95, .85, 1.15))
        else:
            ball(.031, (s * .05, -.052, .03), f'vinyl:{lo}:{lo}', scale=(1, 1.3, .7))
        if not (job == 'marketing' and s == 1):
            ball(.028, (s * .116, -.058, .108), f'vinyl:{lo}:{lo}', scale=(.85, 1.15, 1))

    # Visage : de gros yeux brillants, des joues, un petit sourire
    ez = EYES_Z
    for s in (-1, 1):
        x, y, _ = on_drop(s * .044, ez)
        ball(.029, (x, y + .004, ez), 'gloss', scale=(.9, .55, 1.16), rot=(-.18, 0, s * .32))
        ball(.0092, (x + .008, y - .0145, ez + .0145), 'glow:#ffffff:2.2')
        ball(.005, (x - .009, y - .0125, ez - .013), 'glow:#ffffff:1.4')
        cx, cy, _ = on_drop(s * .077, ez - .04)
        ball(.016, (cx, cy + .003, ez - .04), 'blush', scale=(1, .3, .62), rot=(0, 0, s * .7))
    pts = []
    for i in range(9):
        a = -1.15 + 2.3 * i / 8
        z = ez - .036 - .0085 * math.cos(a)
        x, y, _ = on_drop(.0145 * math.sin(a), z)
        pts.append((x, y - .0008, z))
    for p, q in zip(pts, pts[1:]):
        rod(p, q, .003, 'mouth')

    {'engineering': _dev, 'marketing': _marketer, 'sales': _seller}.get(job, lambda: None)()
    {'cofounder': _bulb, 'stagiaire': _cap, 'manager': _pennant, 'headOf': _crown}[profile]()


def _dev():
    """Casque audio et lunettes rondes."""
    z = .205
    headband(z, .1, .0105, 'graphite')
    for s in (-1, 1):
        cyl(.043, .032, (s * .113, .018, z - .004), 'graphite', rot=(0, PI / 2, 0), bevel=.01)
        cyl(.03, .012, (s * .132, .018, z - .004), 'orange', rot=(0, PI / 2, 0), bevel=.005)
        x, y, _ = on_drop(s * .044, EYES_Z, .016)
        torus(.0365, .0052, (x, y, EYES_Z), 'frame', rot=(PI / 2 - .18, 0, s * .32))
    y = on_drop(0, EYES_Z, .02)[1]
    rod((-.012, y, EYES_Z + .006), (.012, y, EYES_Z + .006), .0045, 'frame')


def _marketer():
    """Megaphone leve et grosse echarpe."""
    r = drop_radius(.13)
    for z, k, t in ((.122, 1.0, .1), (.142, .97, -.08)):
        torus(r * k, .0165, (0, 0, z), 'navy', rot=(t, .04, 0))
    box((.042, .016, .085), (-.05, -.126, .085), 'navy', rot=(-.1, .14, -.35), bevel=.007)
    with group((.128, -.062, .178), 1.15):            # pointe vers le cote : silhouette lisible
        d = (PI / 2 - .32, 0, 0)
        cyl(.02, .05, (0, .012, -.004), 'graphite', rot=d, bevel=.004)
        cyl(.062, .092, (0, -.054, .018), 'yellow', rot=d, r2=.021, bevel=.003)
        torus(.061, .0085, (0, -.098, .0325), 'white', rot=d)
        cyl(.056, .004, (0, -.1, .033), 'coral_d', rot=d, bevel=0)
        rod((0, .012, -.012), (0, .02, -.055), .009, 'graphite')
        ball(.029, (0, .016, -.04), f'vinyl:{VINYL["marketing"][0]}:{VINYL["marketing"][0]}')


def _seller():
    """Col blanc, cravate et micro-casque."""
    r = drop_radius(.13) - .004
    torus(r, .0115, (0, 0, .13), 'white', scale=(1, 1, 1.25))
    for s in (-1, 1):
        box((.056, .011, .034), (s * .033, -r - .007, .12), 'white', rot=(.1, s * .5, s * .26), bevel=.004)
    y = -r - .014
    ball(.0175, (0, y, .118), 'red', scale=(1, .7, .9))
    ball(.036, (0, y + .003, .07), 'red', scale=(.66, .3, 1.3), rot=(.12, 0, 0))
    z = .21
    headband(z, .1, .007, 'white')
    cyl(.031, .022, (-.112, .018, z - .006), 'white', rot=(0, PI / 2, 0), bevel=.008)
    cyl(.031, .022, (.112, .018, z - .006), 'white', rot=(0, PI / 2, 0), bevel=.008)
    rod((-.122, .004, z - .014), (-.092, -.096, .15), .005, 'graphite')
    ball(.0125, (-.086, -.102, .149), 'graphite')


CAP_Z = .262                                          # bas de la casquette, au ras des yeux


def _cap():
    """Stagiaire : casquette multicolore a helice."""
    R, H, up = .101, .108, .16                        # rayon, hauteur, inclinaison vers l'arriere
    with tilted((0, 0, CAP_Z), -up):
        # Calotte : six panneaux de tissu, la couture centrale face au visage
        for k, c in enumerate(('cap_r', 'cap_b', 'cap_y', 'cap_r', 'cap_b', 'cap_y')):
            n, m = 8, 10
            verts, faces = [], []
            for i in range(m + 1):
                t = PI / 2 * i / m
                for q in range(n + 1):
                    a = -PI / 2 + (k + q / n) * PI / 3
                    r = R * math.cos(t) ** .8
                    verts.append((r * math.cos(a), r * math.sin(a), H * math.sin(t)))
            for i in range(m):
                for q in range(n):
                    v = i * (n + 1) + q
                    faces.append((v, v + 1, v + n + 2, v + n + 1))
            smooth(mesh(verts, faces, c))
            a = -PI / 2 + k * PI / 3                  # couture
            pts = [(R * 1.004 * math.cos(PI / 2 * i / m) ** .8 * math.cos(a),
                    R * 1.004 * math.cos(PI / 2 * i / m) ** .8 * math.sin(a), H * math.sin(PI / 2 * i / m)) for i in range(m + 1)]
            for p, q in zip(pts, pts[1:]):
                rod(p, q, .0012, 'cap_b')
        # Visiere courte et relevee : la camera plonge, elle ne doit pas cacher les yeux
        verts, faces, n = [], [], 20
        for z in (.004, -.004):
            for i in range(n + 1):
                a = -PI / 2 + (i / n - .5) * 2.5
                out = R + .06 * math.cos((i / n - .5) * PI) ** .55
                verts += [(.96 * R * math.cos(a), .96 * R * math.sin(a), z),
                          (out * math.cos(a), out * math.sin(a), z - .006)]
        k = 2 * (n + 1)
        for i in range(n):
            v = 2 * i
            faces += [(v, v + 1, v + 3, v + 2), (k + v, k + v + 2, k + v + 3, k + v + 1),
                      (v + 1, k + v + 1, k + v + 3, v + 3)]
        mesh(verts, faces, 'cap_g')
        # Perles et helice a deux pales
        for i, c in enumerate(('orange', 'cap_y', 'cap_r')):
            ball(.0105, (0, 0, H + .004 + i * .0135), c, scale=(1, 1, .75))
        with group((0, 0, H + .046), .2):
            ball(.0095, (0, 0, 0), 'cap_b')
            for s in (-1, 1):
                ball(1, (s * .062, 0, 0), 'cap_h', scale=(.06, .023, .0035), rot=(s * .2, 0, 0))


def _pennant():
    """Manager : le fanion du guide."""
    t = DROP_TOP
    rod((0, .004, t - .03), (0, .004, t + .088), .0052, 'white')
    ball(.0085, (0, .004, t + .09), 'gold')
    e, z = .004, t + .078
    v = [(0, 0, z), (.088, 0, z - .026), (0, 0, z - .052)]
    mesh([(x, y + d, h) for d in (-e, e) for x, y, h in v],
         [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], 'orange')


def _crown():
    """Head of : une couronne enfilee sur la pointe."""
    z = .328
    r = drop_radius(z) + .012
    cyl(r + .004, .022, (0, 0, z), 'gold', bevel=.004)
    for i in range(6):
        a = 2 * PI * i / 6 - PI / 2
        x, y = r * math.cos(a), r * math.sin(a)
        cyl(.0165, .042, (x, y, z + .03), 'gold', r2=.002, bevel=0)
        ball(.0078, (x, y, z + .055), 'red' if i % 2 == 0 else 'white')


def _bulb():
    """Cofondateur : une idee allumee."""
    t = DROP_TOP
    cyl(.0165, .024, (0, 0, t + .004), 'steel', bevel=.003)
    ball(.035, (0, 0, t + .046), 'glow:#ffb92e:1.25')
    cyl(.0165, .02, (0, 0, t + .019), 'glow:#ffb92e:1.1', r2=.026, bevel=0)


# ------------------------------------------------------------- mobilier piece
def sofa(L=1.0, c='linen'):
    box((L, .36, .1), (0, 0, .1), c, bevel=.03)
    n = max(2, round(L / .42))
    w = (L - .16) / n
    for i in range(n):
        x = -L / 2 + .08 + w * (i + .5)
        box((w - .008, .29, .07), (x, -.03, .175), c, bevel=.028)
        box((w - .008, .09, .19), (x, .12, .265), c, rot=(-.14, 0, 0), bevel=.035)
    box((L, .08, .27), (0, .165, .2), c, bevel=.03)
    for s in (-1, 1):
        box((.09, .36, .2), (s * (L / 2 - .035), 0, .16), c, bevel=.035)
        for d in (-1, 1):
            cyl(.012, .05, (s * (L / 2 - .06), d * .14, .025), 'wood_d', bevel=0)


def cushion(c, loc, rz=0.0):
    box((.15, .055, .15), loc, c, rot=(-.3, .1, rz), bevel=.026)


def armchair(c='coral'):
    box((.32, .3, .1), (0, 0, .11), c, bevel=.035)
    box((.22, .22, .06), (0, -.03, .18), c, bevel=.026)
    box((.32, .08, .27), (0, .13, .22), c, rot=(-.12, 0, 0), bevel=.035)
    for s in (-1, 1):
        box((.065, .29, .17), (s * .14, 0, .17), c, bevel=.03)
        for d in (-1, 1):
            cyl(.01, .06, (s * .12, d * .11, .03), 'wood_d', bevel=0)


def round_table(r=.19, h=.15, c='wood_l'):
    cyl(r, .022, (0, 0, h), c, bevel=.008)
    cyl(r * .45, h - .01, (0, 0, h / 2), c, r2=r * .3)


def rug(w, d, c='rug', border='rug_d'):
    box((w, d, .008), (0, 0, .004), border, bevel=.003)
    box((w - .07, d - .07, .008), (0, 0, .0065), c, bevel=.003)


def pole_carpet(kind, w, d, k=1.0):
    """Tapis d'un pole, centre a l'origine, avec son nom sur le bord avant (`k` = taille du nom)."""
    m, name = {'engineering': ('pole_e', 'ENGINEERING'), 'marketing': ('pole_m', 'MARKETING'),
               'sales': ('pole_s', 'SALES')}[kind]
    band = .17 * k
    sheet = lambda y0, y1, c: mesh([(-w / 2, y0, .004), (w / 2, y0, .004), (w / 2, y1, .004), (-w / 2, y1, .004)],
                                   [(0, 1, 2, 3)], c)
    # Une seule epaisseur et des opacites relatives : le nom reste plus net que le tapis.
    sheet(-d / 2 + band, d / 2, m + '@.65')
    sheet(-d / 2, -d / 2 + band, m + '_d@.85')
    y = -d / 2 + band / 2
    cyl(.03 * k, .002, (-w / 2 + .11 * k, y, .006), 'linen', bevel=0)
    text(name, .088 * k, (-w / 2 + .19 * k, y - .044 * k, .007), 'linen')


def pole_panel(kind, w=1.4, h=.4):
    """Grand panneau sur pied derriere un pole (plan XZ, face -Y) : son mur de travail."""
    r = random.Random(5)
    for s in (-1, 1):
        box((.03, .12, .014), (s * (w / 2 - .06), 0, .007), 'wood_m', bevel=.003)
        box((.022, .022, h), (s * (w / 2 - .06), .012, h / 2), 'wood_m', bevel=.003)
    H = h - .07
    at = lambda u, v: (u * w, -.0135, .07 + H / 2 + v * H)
    box((w, .022, H), (0, 0, .07 + H / 2), 'wood_l', bevel=.005)
    face = {'engineering': 'charcoal', 'marketing': 'linen', 'sales': 'white'}[kind]
    box((w - .04, .004, H - .04), (0, -.0115, .07 + H / 2), face, bevel=0)
    if kind == 'engineering':                         # tableau des taches, trois colonnes
        for c in range(3):
            x = -.32 + c * .32
            box((.24 * w, .003, .012), at(x, .36), 'glow:%s:1' % ('#ffd479', '#7fd0ff', '#8dffb0')[c], bevel=0)
            for i in range((4, 3, 4)[c]):
                L = r.uniform(.6, 1)
                box((.24 * w, .003, .045), at(x, .19 - i * .185), 'mist_d', bevel=.001)
                box((.17 * w * L, .003, .009), (at(x, 0)[0] - .02, -.0155, at(0, .19 - i * .185)[2]), 'white', bevel=0)
    elif kind == 'marketing':                         # mur d'inspirations
        cols = ('coral', 'yellow', 'sky_b', 'pink', 'mint', 'orange', 'purple', 'cream')
        n = int((w - .1) / .075)
        for i in range(n):
            for j in range(4):
                if r.random() < .1:
                    continue
                box((.054, .003, .052), at((i - (n - 1) / 2) * .075 / w, .33 - j * .22), r.choice(cols),
                    rot=(0, r.uniform(-.05, .05), 0), bevel=0)
    else:                                             # courbe des ventes et classement
        for i, v in enumerate((.18, .26, .24, .38, .46, .62, .78)):
            box((.045, .003, v * H), (-.4 * w + i * .068, -.0145, .1 + v * H / 2), 'coral' if i == 6 else 'sales', bevel=0)
        for i in range(4):
            ball(.014, at(.14, .3 - i * .2), ('gold', 'steel', 'wood_m', 'mist_d')[i], scale=(1, .3, 1))
            box(((.24 - i * .04) * w, .003, .018), (at(.18, 0)[0] + (.12 - i * .02) * w, -.0145, at(0, .3 - i * .2)[2]),
                'graphite', bevel=0)


def floor_lamp():
    cyl(.07, .014, (0, 0, .007), 'black')
    rod((0, 0, .01), (0, 0, .66), .008, 'black')
    cyl(.1, .13, (0, 0, .7), 'glow:#ffdfae:2.4', r2=.07)
    lamp((0, 0, .56), 1.1, radius=.09)


def picture(w, h, art=0):
    """Accroche au mur du fond (plan XZ, face -Y)."""
    box((w, .018, h), (0, 0, 0), 'black', bevel=.004)
    box((w * .86, .004, h * .86), (0, -.0095, 0), 'white', bevel=0)
    a = (('coral', 'yellow'), ('sky_b', 'navy'), ('mint', 'coral'), ('orange', 'purple'))[art % 4]
    cyl(min(w, h) * .2, .003, (-w * .08, -.012, h * .08), a[0], rot=(PI / 2, 0, 0), bevel=0)
    box((w * .5, .003, h * .16), (w * .06, -.0125, -h * .2), a[1], bevel=0)


def bookshelf(w=.62, h=.82, seed=3):
    r = random.Random(seed)
    d = .16
    for s in (-1, 1):
        box((.02, d, h), (s * (w / 2 - .01), 0, h / 2), 'wood_l', bevel=.003)
    box((w, .01, h), (0, d / 2 - .005, h / 2), 'wood_m', bevel=0)
    n = 4
    for i in range(n + 1):
        box((w, d, .018), (0, 0, .02 + i * (h - .04) / n), 'wood_l', bevel=.003)
    cols = ('coral', 'navy', 'cream', 'olive', 'yellow', 'mist_d', 'white', 'sales', 'coral_d')
    for i in range(n):
        z0 = .03 + i * (h - .04) / n
        x = -w / 2 + .035
        while x < w / 2 - .05:
            if r.random() < .16:
                x += r.uniform(.05, .12)
                continue
            t = r.uniform(.016, .03)
            hh = r.uniform(.1, .148)
            box((t, .1, hh), (x + t / 2, -.01, z0 + hh / 2), r.choice(cols), bevel=.002)
            x += t + .002


def meeting_table():
    box((.95, .42, .026), (0, 0, .245), 'wood_l', bevel=.01)
    for s in (-1, 1):
        box((.05, .3, .235), (s * .33, 0, .118), 'wood_m', bevel=.006)
    for i in range(3):
        with group((-.3 + i * .3, .3, 0)):
            simple_chair('white')
        with group((-.3 + i * .3, -.3, 0), PI):
            simple_chair('white')
    with group((.1, .02, .258), .5):
        laptop('sales')
    with group((-.2, -.06, .258)):
        mug('coral')


def simple_chair(c):
    for a in (-1, 1):
        for b in (-1, 1):
            rod((a * .055, b * .055, .13), (a * .068, b * .068, 0), .006, 'wood_d')
    box((.14, .14, .022), (0, 0, .14), c, bevel=.01)
    box((.14, .02, .13), (0, .066, .22), c, rot=(-.12, 0, 0), bevel=.009)


def glass_panel(p, q, h=.9, bars=3):
    """Cloison vitree a montants noirs entre deux points (x, y)."""
    (x0, y0), (x1, y1) = p, q
    L = math.hypot(x1 - x0, y1 - y0)
    rz = math.atan2(y1 - y0, x1 - x0)
    with group((x0, y0, 0), rz):
        g = box((L, .008, h), (L / 2, 0, h / 2), 'glass', bevel=0)
        g.visible_shadow = False
        for i in range(bars + 1):
            box((.016, .022, h), (L * i / bars, 0, h / 2), 'black', bevel=.002)
        for z in (.01, h * .62, h):
            box((L + .016, .022, .016), (L / 2, 0, z), 'black', bevel=.002)


def phone_booth():
    box((.4, .4, .02), (0, 0, .01), 'black', bevel=.004)
    box((.4, .4, .03), (0, 0, .9), 'white', bevel=.012)
    box((.4, .02, .88), (0, .19, .45), 'olive_d', bevel=.004)
    box((.02, .4, .88), (-.19, 0, .45), 'olive_d', bevel=.004)
    for x, y in ((-.19, -.19), (.19, -.19), (.19, .19)):
        box((.02, .02, .88), (x, y, .45), 'black', bevel=.002)
    for a in (((.36, .006, .86), (0, -.19, .45)), ((.006, .36, .86), (.19, 0, .45))):
        g = box(a[0], a[1], 'glass', bevel=0)
        g.visible_shadow = False
    box((.32, .13, .02), (0, .12, .3), 'wood_l', bevel=.004)
    cyl(.06, .02, (0, -.02, .2), 'coral')
    rod((0, -.02, 0), (0, -.02, .2), .01, 'black')
    ball(.03, (0, .02, .85), 'glow:#ffe2b8:5')


def coffee_bar(w=1.0):
    box((w, .24, .3), (0, 0, .15), 'olive_d', bevel=.006)
    box((w + .03, .27, .022), (0, 0, .31), 'white', bevel=.006)
    for i in range(3):
        box((w / 3 - .02, .006, .24), (-w / 3 + i * w / 3, -.121, .15), 'olive', bevel=.004)
        ball(.008, (-w / 3 + i * w / 3 + .08, -.13, .22), 'gold')
    with group((-w * .28, .01, .321)):                # machine a cafe
        box((.17, .14, .15), (0, 0, .085), 'coral', bevel=.014)
        box((.12, .05, .06), (0, -.055, .06), 'black', bevel=.004)
        box((.17, .15, .012), (0, 0, .006), 'steel', bevel=.004)
        cyl(.04, .05, (.03, .01, .185), 'steel', bevel=.004)
    for i in range(3):
        with group((-.02 + i * .05, -.03, .321)):
            mug(('white', 'yellow', 'sky_b')[i])
    with group((w * .34, .02, .321)):
        plant(.24, 'coral', 11, 5, .04)


def whiteboard(w=.7, h=.36):
    """Accroche au mur (plan XZ, face -Y), centre a l'origine."""
    box((w, .014, h), (0, 0, 0), 'steel', bevel=.003)
    box((w - .024, .004, h - .024), (0, -.0075, 0), 'white', bevel=0)
    pts = [(-.4, -.24), (-.22, -.12), (-.06, -.16), (.1, .06), (.22, .3)]      # la courbe qui monte
    for (a, b), (c, d) in zip(pts, pts[1:]):
        rod((a * w, -.0105, b * h), (c * w, -.0105, d * h), .0045, 'coral')
    for i, (x, z) in enumerate(((-.36, .24), (-.24, .26), (-.12, .22), (.33, -.14), (.33, -.32), (.22, -.24))):
        box((.045, .003, .045), (x * w, -.0105, z * h), ('yellow', 'sky_b', 'mint', 'pink', 'yellow', 'orange')[i], bevel=0)


def ping_pong():
    box((1.1, .62, .022), (0, 0, .29), 'sales_d', bevel=.004)
    box((1.1, .012, .002), (0, 0, .302), 'white', bevel=0)
    for s in (-1, 1):
        box((1.1, .01, .002), (0, s * .3, .302), 'white', bevel=0)
        box((.01, .62, .002), (s * .54, 0, .302), 'white', bevel=0)
        for d in (-1, 1):
            rod((s * .42, d * .24, 0), (s * .42, d * .24, .28), .012, 'graphite')
    box((.006, .68, .055), (0, 0, .33), 'white', bevel=0)
    for x, y, a, c in ((-.34, -.12, .5, 'red'), (.36, .1, 2.6, 'navy')):
        with group((x, y, .306), a):
            cyl(.045, .008, (0, 0, 0), c)
            box((.06, .018, .01), (.065, 0, 0), 'wood_l', bevel=.003)
    ball(.011, (.12, -.16, .313), 'orange')


# ------------------------------------------------------------------- garage
def carton(w=.18, d=.15, h=.13, c='carton'):
    box((w, d, h), (0, 0, h / 2), c, bevel=.003)
    box((w * 1.003, .025, h * 1.003), (0, 0, h / 2), 'tape', bevel=0)


def steel_shelf(w=.8, h=.85):
    d = .22
    for a in (-1, 1):
        for b in (-1, 1):
            box((.02, .02, h), (a * w / 2, b * d / 2, h / 2), 'graphite', bevel=.002)
    for i in range(4):
        box((w + .02, d + .02, .014), (0, 0, .05 + i * .25), 'steel', bevel=.002)
    r = random.Random(4)
    for i in range(3):
        x = -w / 2 + .1
        while x < w / 2 - .06:
            ww = r.uniform(.12, .19)
            if r.random() < .85:
                with group((x + ww / 2 - .06, 0, .058 + i * .25), r.uniform(-.1, .1)):
                    carton(ww, .15, r.uniform(.08, .16), r.choice(('carton', 'carton_l', 'carton', 'navy')))
            x += ww + .02


def workbench(w=.95):
    box((w, .28, .035), (0, 0, .28), 'wood_l', bevel=.006)
    for a in (-1, 1):
        for b in (-1, 1):
            box((.035, .035, .265), (a * (w / 2 - .04), b * .11, .132), 'wood_m', bevel=.003)
    box((w - .08, .22, .02), (0, 0, .09), 'wood_m', bevel=.003)
    with group((.24, 0, .1), .2):
        carton(.2, .16, .12)
    box((.2, .1, .07), (-.25, .02, .335), 'red', bevel=.01)      # caisse a outils
    rod((-.32, .02, .385), (-.18, .02, .385), .007, 'black')
    with group((.05, .03, .298), .1):                            # vieux PC
        box((.17, .13, .15), (0, 0, .085), 'cream', bevel=.014)
        box((.125, .004, .095), (0, -.066, .095), 'glow:#7dffb0:1.1', bevel=0)
    with group((.33, -.02, .298)):
        mug('yellow')


def pegboard():
    box((.85, .015, .36), (0, 0, 0), 'wood_m', bevel=.003)
    for i, (x, c) in enumerate(((-.32, 'red'), (-.2, 'steel'), (-.08, 'yellow'), (.06, 'steel'), (.2, 'blue'), (.32, 'steel'))):
        L = (.16, .2, .14, .22, .16, .19)[i]
        rod((x, -.016, .1), (x, -.016, .1 - L), .007, 'steel' if c != 'steel' else 'wood_l')
        box((.045 if i % 2 else .02, .016, .035), (x, -.018, .1), c, bevel=.004)


def bike():
    for x in (-.19, .19):
        torus(.125, .009, (x, 0, .134), 'black', rot=(PI / 2, 0, 0))
        torus(.112, .004, (x, 0, .134), 'steel', rot=(PI / 2, 0, 0))
        for k in range(6):
            a = k * PI / 6
            rod((x - .11 * math.cos(a), 0, .134 - .11 * math.sin(a)), (x + .11 * math.cos(a), 0, .134 + .11 * math.sin(a)), .0012, 'steel')
    for a, b in (((-.19, .134), (-.02, .13)), ((-.02, .13), (-.075, .3)), ((-.19, .134), (-.068, .275)),
                 ((-.068, .275), (.135, .285)), ((-.02, .13), (.142, .262)), ((.19, .134), (.13, .32))):
        rod((a[0], 0, a[1]), (b[0], 0, b[1]), .009, 'coral')
    rod((.13, -.055, .335), (.13, .055, .335), .007, 'black')
    box((.085, .035, .016), (-.082, 0, .312), 'black', bevel=.007)


def garage_door(w=1.7, h=.95):
    box((w + .08, .03, h + .05), (0, .012, (h + .05) / 2), 'graphite', bevel=.004)
    n = 5
    for i in range(n):
        hh = h / n
        box((w, .03, hh - .012), (0, -.008, hh * (i + .5)), 'door', bevel=.007)
        if i == 3:
            for k in range(4):
                box((w / 4 - .1, .006, hh - .07), (-w / 2 + w / 8 + k * w / 4, -.024, hh * (i + .5)), 'glow:#a9c6e6:.9', bevel=.002)
    box((.14, .02, .02), (0, -.032, .1), 'black', bevel=.004)


def construction():
    """Chantier d'un departement : cartons, echelle, cones, bureau en kit."""
    with group((-.24, .2, 0), .25):
        carton(.24, .2, .17)
        with group((.01, .0, .17), .35):
            carton(.18, .15, .11, 'carton_l')
    with group((-.29, -.1, 0), -.3):
        carton(.16, .14, .11, 'carton_l')
    # bureau en kit : plateau pose sur treteaux
    with group((.12, -.06, 0), .12):
        for x in (-.14, .14):
            for s in (-1, 1):
                rod((x, s * .08, 0), (x, s * .015, .16), .008, 'wood_l')
            box((.02, .15, .02), (x, 0, .165), 'wood_l', bevel=.003)
        box((.42, .2, .018), (0, 0, .185), 'white', bevel=.004)
        box((.12, .035, .03), (-.05, .02, .209), 'orange', bevel=.009)
        rod((.04, .02, .206), (.13, -.03, .206), .007, 'steel')
    # escabeau
    with group((.26, .25, 0), -.5):
        for s in (-1, 1):
            rod((s * .07, -.07, 0), (s * .05, 0, .36), .008, 'yellow')
            rod((s * .07, .09, 0), (s * .05, 0, .36), .008, 'yellow')
        for i in range(4):
            box((.125 - i * .008, .035, .01), (0, -.056 + i * .016, .075 + i * .082), 'steel', bevel=.002)
    for x, y in ((-.05, -.33), (.35, -.3)):
        with group((x, y, 0)):
            box((.09, .09, .01), (0, 0, .005), 'orange', bevel=.004)
            cyl(.034, .11, (0, 0, .062), 'orange', r2=.008)
            cyl(.0265, .022, (0, 0, .066), 'white', r2=.0215, bevel=0)
