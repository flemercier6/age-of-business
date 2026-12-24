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
    base = {'engineering': '#1d2433', 'marketing': '#f4efe6', 'sales': '#eef4ee', 'hr': '#f7f0f8'}.get(kind, '#dfe9f7')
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
    elif kind == 'hr':                                # des fiches de candidats
        for i, c in enumerate(('#f0c14b', '#7fb4dd', '#e8805f')):
            v = .29 - i * .29
            bar(.32, v, .14, .2, c)
            bar(-.02, v + .05, .42, .06, '#8a6a96')
            bar(.04, v - .06, .3, .045, '#cdb9d4')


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
    elif kind == 'hr':
        with group((.0, -.015, z), .1):
            laptop(kind, 'white')
        for i, c in enumerate(('plum', 'yellow', 'white', 'mint', 'plum')):      # pile de dossiers
            box((.085, .062, .009), (.2 + .004 * (-1) ** i, -.03, z + .005 + i * .0095), c, rot=(0, 0, .16 * (-1) ** i), bevel=.002)
        with group((.262, .062, z)):                  # bocal de bonbons
            cyl(.022, .034, (0, 0, .017), 'sky_b', bevel=.004)
            for i, c in enumerate(('coral', 'yellow', 'mint', 'pink', 'orange')):
                ball(.0085, (.011 * math.cos(i * 1.3), .011 * math.sin(i * 1.3), .037 + .003 * (i % 2)), c)
        with group((-.17, -.075, z)):
            mug('plum')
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
    elif kind == 'hr':                                # meuble a dossiers, coeur et plante
        box((.17, .13, .25), (0, 0, .125), 'white', bevel=.008)
        for i, c in enumerate(('plum', 'pink', 'plum')):
            z = .05 + i * .075
            box((.145, .006, .062), (0, -.067, z), c, bevel=.003)
            box((.04, .008, .01), (0, -.073, z + .012), 'gold', bevel=.002)
        for i, c in enumerate(('yellow', 'mint', 'coral', 'sky_b')):
            box((.016, .085, .07), (-.062 + i * .021, .01, .285), c, rot=(0, .04 * i, 0), bevel=.002)
        with group((.05, .0, .25), 0, .42):
            plant(.36, 'plum', 12, 77, .07)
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
    'hr': ('#8a2f86', '#f5a3cf'),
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
        if not (job in ('marketing', 'hr') and s == 1):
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

    {'engineering': _dev, 'marketing': _marketer, 'sales': _seller, 'hr': _people}.get(job, lambda: None)()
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


def _people():
    """Badge autour du cou, et bloc-notes a sourire tenu bien en vue."""
    r = drop_radius(.14)
    torus(r + .001, .0062, (0, 0, .14), 'white', rot=(.2, 0, 0))
    y = on_drop(0, .075)[1]
    for s in (-1, 1):                                 # les deux brins du cordon
        x0, y0, _ = on_drop(s * .05, .118)
        rod((x0, y0 - .002, .118), (s * .004 - .012, y - .008, .082), .0055, 'white')
    box((.048, .007, .058), (-.012, y - .012, .055), 'white', rot=(.18, 0, 0), bevel=.004)
    box((.02, .003, .024), (-.022, y - .0165, .06), 'plum', rot=(.18, 0, 0), bevel=.001)
    box((.016, .003, .005), (.001, y - .0165, .066), 'mist_d', rot=(.18, 0, 0), bevel=0)
    box((.016, .003, .005), (.001, y - .0165, .055), 'mist_d', rot=(.18, 0, 0), bevel=0)
    skin = VINYL['hr'][0]
    with group((.136, -.076, .128), .42, 1.1):        # bloc-notes
        t = (-.16, 0, 0)
        box((.094, .009, .122), (0, 0, .03), 'wood_l', rot=t, bevel=.004)
        box((.08, .003, .104), (0, -.0062, .026), 'white', rot=t, bevel=.001)
        box((.038, .012, .014), (0, -.003, .09), 'steel', rot=t, bevel=.003)
        cyl(.022, .003, (0, -.0095, .046), 'yellow', rot=(PI / 2 - .16, 0, 0), bevel=0)
        for s in (-1, 1):
            ball(.0036, (s * .0075, -.0125, .051), 'gloss')
        for i in range(5):
            a = -1 + .5 * i
            ball(.0024, (.0105 * math.sin(a), -.0125, .043 - .0055 * math.cos(a)), 'gloss')
        for i in range(2):
            box((.052 - .014 * i, .002, .006), (-.007 * i, -.0068, .008 - i * .014), 'mist_d', rot=t, bevel=0)
        ball(.028, (-.03, .006, -.03), f'vinyl:{skin}:{skin}', scale=(1, 1, .9))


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
               'sales': ('pole_s', 'SALES'), 'hr': ('pole_r', 'RH')}[kind]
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
    else:                                             # courbe des ventes, et classement
        for i, v in enumerate((.18, .26, .24, .38, .46, .62, .78)):
            box((.045, .003, v * H), (-.4 * w + i * .068, -.0145, .1 + v * H / 2), 'coral' if i == 6 else 'sales', bevel=0)
        for i in range(4 if w > .7 else 0):           # pas la place sur un petit panneau
            ball(.014, at(.14, .3 - i * .2), ('gold', 'steel', 'wood_m', 'mist_d')[i], scale=(1, .3, 1))
            box(((.24 - i * .04) * w, .003, .018), (at(.18, 0)[0] + (.12 - i * .02) * w, -.0145, at(0, .3 - i * .2)[2]),
                'graphite', bevel=0)


def rocket():
    """La mascotte du siege : une fusee sur son pas de tir."""
    cyl(.2, .05, (0, 0, .025), 'graphite', bevel=.01)
    cyl(.15, .03, (0, 0, .062), 'steel', bevel=.006)
    lathe([(0, .15), (.075, .15), (.115, .27), (.125, .42), (.11, .56), (.075, .68), (.03, .76), (0, .78)], (0, 0, 0), 'white')
    lathe([(.0765, .677), (.03, .762), (0, .784)], (0, 0, .002), 'coral')
    for i in range(3):
        a = i * 2 * math.pi / 3 - .6
        with group((math.cos(a) * .11, math.sin(a) * .11, 0), a):
            box((.1, .022, .17), (.035, 0, .2), 'coral', rot=(0, .3, 0), bevel=.008)
    ball(.036, (.082, -.082, .5), 'sky_b', scale=(1, 1, 1))
    torus(.037, .009, (.083, -.083, .5), 'navy', rot=(math.pi / 2, 0, math.pi / 4))
    cyl(.05, .06, (0, 0, .125), 'graphite', r2=.06)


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


def phone_booth(side=-1, open_door=False):
    """Cabine face -Y. `side` : cote plein (l'autre est vitre)."""
    box((.4, .4, .02), (0, 0, .01), 'black', bevel=.004)
    box((.4, .4, .03), (0, 0, .9), 'white', bevel=.012)
    box((.4, .02, .88), (0, .19, .45), 'olive_d', bevel=.004)
    box((.02, .4, .88), (side * .19, 0, .45), 'olive_d', bevel=.004)
    for x, y in ((-.19, -.19), (.19, -.19), (-side * .19, .19)):
        box((.02, .02, .88), (x, y, .45), 'black', bevel=.002)
    panes = [((.36, .006, .86), (0, -.19, .45)), ((.006, .36, .86), (-side * .19, 0, .45))]
    for a in panes[1 if open_door else 0:]:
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


# ---------------------------------------------------------- amenagements
def stool(c='wood_l', h=.2):
    cyl(.075, .025, (0, 0, h), c, bevel=.006)
    for a in range(3):
        x, y = math.cos(a * 2.1 + .5), math.sin(a * 2.1 + .5)
        rod((x * .04, y * .04, h), (x * .07, y * .07, 0), .008, 'black')


def arcade_cabinet(c, glow):
    """Borne d'arcade, face -Y."""
    for s in (-1, 1):
        box((.018, .3, .66), (s * .145, .03, .33), c, bevel=.006)
    box((.28, .26, .34), (0, .05, .17), 'charcoal', bevel=.004)
    box((.28, .1, .3), (0, .13, .5), 'charcoal', bevel=.004)
    box((.25, .012, .19), (0, .065, .455), f'glow:{glow}:1.6', rot=(-.25, 0, 0), bevel=0)
    box((.28, .17, .02), (0, -.07, .345), c, rot=(.16, 0, 0), bevel=.004)
    rod((-.07, -.09, .35), (-.07, -.095, .41), .006, 'steel')
    ball(.017, (-.07, -.095, .415), 'red')
    for i, k in enumerate(('yellow', 'red', 'mint')):
        cyl(.014, .014, (.015 + i * .042, -.085 + (i % 2) * .02, .358), k, bevel=0)
    box((.28, .14, .075), (0, .06, .635), 'glow:#ffd479:1.5', bevel=.006)
    box((.05, .006, .06), (0, -.082, .16), 'steel', bevel=0)


def meeting_room(side):
    """Salle vitree de 2,7 x 1,34, sur deux cases. `side` : pignon plein, au fond."""
    w, d, h = 2.7, 1.34, .8
    box((w, d, .02), (0, 0, .01), 'rug_d', bevel=.004)
    box((w, .05, h), (0, d / 2 - .025, h / 2), 'cream', bevel=.006)
    box((.05, d, h), (side * (w / 2 - .025), 0, h / 2), 'navy', bevel=.006)
    glass_panel((-w / 2 + .02, -d / 2 + .02), (w / 2 - .02, -d / 2 + .02), h, 4)
    glass_panel((-side * (w / 2 - .02), -d / 2 + .02), (-side * (w / 2 - .02), d / 2 - .05), h, 2)
    with group((0, -.02, .02), 0, 1.22):
        meeting_table()
    with group((0, d / 2 - .06, 0)):                  # ecran de presentation
        box((.86, .03, .46), (0, 0, .53), 'black', bevel=.008)
        box((.8, .006, .4), (0, -.018, .53), 'glow:#dfe8f5:.7', bevel=0)
        for i, v in enumerate((.09, .15, .13, .22, .28)):
            box((.06, .004, v), (-.28 + i * .1, -.023, .37 + v / 2), 'coral' if i == 4 else 'eng', bevel=0)
        for i in range(3):
            box((.14, .004, .022), (.28, -.023, .64 - i * .07), 'graphite', bevel=0)
    with group((side * (w / 2 - .22), -.38, .02)):
        plant(.5, 'white', 14, 35, .08)
    with group((-side * (w / 2 - .32), d / 2 - .06, .34)):
        box((.36, .02, .3), (0, 0, .15), 'white', bevel=.004)
        for i, c in enumerate(('yellow', 'pink', 'mint', 'sky_b')):
            box((.07, .004, .07), (-.09 + (i % 2) * .16, -.013, .21 - (i // 2) * .12), c, bevel=0)


def cinema_seat(c):
    """Fauteuil de salle de projection, tourne vers +Y."""
    box((.27, .25, .07), (0, .02, .13), c, bevel=.022)
    box((.27, .07, .29), (0, -.11, .25), c, rot=(.12, 0, 0), bevel=.028)
    box((.24, .22, .1), (0, .01, .05), 'black', bevel=.006)
    for s in (-1, 1):
        box((.035, .24, .15), (s * .15, .01, .15), 'graphite', bevel=.01)


def amphi(side):
    """Amphi de 3,3 x 3,3, sur quatre cases : ecran, scene et gradins. `side` : mur lateral."""
    w, h, e = 3.3, 1.2, 1.65
    box((w, w, .02), (0, 0, .01), 'charcoal', bevel=.004)
    box((w, .06, h), (0, e - .03, h / 2), 'navy', bevel=.006)
    box((.06, w, h), (side * (e - .03), 0, h / 2), 'navy', bevel=.006)
    for i in range(7):                                # panneaux acoustiques
        box((.02, .3, .74), (side * (e - .07), -1.32 + i * .42, .62), 'wood_m' if i % 2 else 'wood_l', bevel=.006)
    box((2.36, .03, .92), (0, e - .08, .68), 'black', bevel=.01)                   # ecran
    box((2.26, .006, .82), (0, e - .098, .68), 'glow:#e9eef7:.9', bevel=0)
    for i, v in enumerate((.12, .2, .17, .3, .38, .5)):
        box((.11, .004, v), (-.92 + i * .17, e - .103, .36 + v / 2), 'coral' if i == 5 else 'eng', bevel=0)
    box((.74, .004, .07), (.62, e - .103, .92), 'navy', bevel=0)
    for i in range(3):
        box(((.7, .6, .66)[i], .004, .035), ((.6, .55, .58)[i], e - .103, .76 - i * .1), 'graphite', bevel=0)
    box((3.0, .74, .1), (-side * .03, 1.17, .07), 'wood_l', bevel=.012)                    # scene
    box((3.0, .012, .02), (-side * .03, .795, .1), 'glow:#ffd08a:2.5', bevel=0)
    with group((-side * 1.12, 1.12, .12)):            # pupitre et micro
        box((.24, .17, .34), (0, 0, .17), 'wood_d', bevel=.01)
        box((.28, .21, .02), (0, 0, .35), 'wood_m', rot=(.25, 0, 0), bevel=.005)
        rod((.05, -.02, .36), (.05, .05, .5), .007, 'black')
        ball(.02, (.05, .055, .505), 'graphite')
    for row in range(4):                              # gradins, plus hauts vers le fond de la salle
        y, z = .42 - row * .53, .02 + row * .1
        if row:
            box((w - .08, 1.65 + y + .25, .1), (0, (y + .25 - 1.65) / 2, z - .05), 'rug_d' if row % 2 else 'cream', bevel=.006)
        for i in range(6):
            with group((-1.16 + i * .37 + (.47 if i > 2 else 0), y, z)):
                cinema_seat('red' if (i + row) % 5 else 'coral')
        box((.3, .02, .012), (0, y + .25, z + .008), 'glow:#ffd08a:2', bevel=0)     # allee eclairee
    for x in (-.8, 0, .8):                            # projecteurs au-dessus de l'ecran
        cyl(.04, .09, (x, e - .16, h - .02), 'black', rot=(.7, 0, 0))


def server_rack(seed, h=.86):
    """Baie de serveurs, face -Y, voyants allumes."""
    r = random.Random(seed)
    box((.32, .34, h), (0, 0, h / 2), 'graphite', bevel=.01)
    box((.28, .01, h - .08), (0, -.168, h / 2), 'black', bevel=0)
    n = int((h - .1) / .07)
    for i in range(n):
        z = .08 + i * .07
        box((.26, .012, .052), (0, -.174, z), 'charcoal' if r.random() < .8 else 'steel', bevel=.003)
        for j in range(5):
            if r.random() < .75:
                c = r.choice(('#7fd0ff', '#7fd0ff', '#8dffb0', '#ffc56e'))
                ball(.0085, (-.105 + j * .026, -.182, z), f'glow:{c}:5')
        box((.07, .004, .012), (.075, -.182, z), 'steel', bevel=0)


def servers():
    """Salle des machines : trois baies, climatiseur et poste de controle, sur plancher technique."""
    n, t = 6, 1.26 / 6
    for i in range(n):
        for j in range(n):
            box((t - .008, t - .008, .02), ((i - 2.5) * t, (j - 2.5) * t, .01), 'steel' if (i + j) % 2 else 'mist_d', bevel=.002)
    for i, x in enumerate((-.42, -.06, .3)):
        with group((x, .36, .02)):
            server_rack(50 + i)
    for x in (-.24, .12):                             # chemins de cables au sol
        rod((x, .16, .026), (x, -.1, .026), .01, 'eng')
        rod((x, -.1, .026), (.3, -.24, .026), .01, 'eng')
    with group((.36, -.36, .02)):                     # console sur roulettes
        box((.36, .24, .02), (0, 0, .24), 'white', bevel=.006)
        for s in (-1, 1):
            box((.02, .2, .23), (s * .15, 0, .12), 'black', bevel=.003)
        with group((0, .02, .25)):
            laptop('eng')
    with group((-.4, -.34, .02)):                     # climatiseur
        box((.28, .24, .34), (0, 0, .17), 'white', bevel=.02)
        cyl(.085, .012, (0, -.122, .2), 'graphite', rot=(PI / 2, 0, 0))
        for a in range(4):
            box((.14, .006, .014), (0, -.13, .2), 'steel', rot=(0, a * PI / 4, 0), bevel=0)
        box((.05, .004, .012), (.08, -.122, .06), 'glow:#8dffb0:4', bevel=0)


def amenity(kind, side=-1):
    """Amenagement complet, centre sur ses cases, face -Y. Tient dans un carre de 1,3 par case.
    `side` : le cote X qui se trouve au fond de l'image, ou placer les parois pleines."""
    if kind == 'phoneBox':
        rug(1.24, .8, 'mist_d', 'charcoal')
        for x in (-.34, .2):
            with group((x, .12, 0), 0, 1.08):
                phone_booth(side, open_door=True)
                box((.05, .02, .09), (.08, .17, .5), 'coral', bevel=.006)          # telephone
        with group((.52, -.2, 0)):
            plant(.36, 'coral', 12, 36, .07)
        with group((-.1, -.32, 0)):
            stool('yellow', .15)
    elif kind == 'meetingRoom':
        meeting_room(side)
    elif kind == 'servers':
        servers()
    elif kind == 'amphi':
        amphi(side)
    elif kind == 'coffee':
        with group((0, .3, 0)):
            coffee_bar(1.08)
        for i, c in enumerate(('coral', 'yellow', 'sky_b')):
            with group((-.34 + i * .34, -.02, 0)):
                stool(c)
        with group((-.12, -.42, 0)):
            round_table(.17, .24)
            with group((.03, .03, .25)):
                mug('coral')
        with group((.54, -.1, 0)):
            plant(.32, 'white', 13, 31, .07)
    elif kind == 'arcade':
        rug(1.16, .96, 'navy', 'purple')
        for x, c, g, a in ((-.34, 'coral', '#6fd3ff', .12), (.06, 'yellow', '#ff8fb8', 0), (.44, 'mint', '#a5ff9a', -.12)):
            with group((x, .26, 0), a):
                arcade_cabinet(c, g)
        with group((-.3, -.18, 0)):
            stool('coral', .16)
        with group((.4, -.2, 0)):
            stool('mint', .16)
    elif kind == 'pingPong':
        with group((0, .06, 0)):
            ping_pong()
        with group((-.52, .5, 0)):
            plant(.42, 'coral', 14, 32, .08)
        with group((.3, -.46, 0)):
            stool('orange', .15)
    elif kind == 'lounge':
        rug(1.3, 1.24)
        with group((-.06, .4, 0)):
            sofa(1.04, 'mist_d')
            cushion('coral', (-.3, .02, .27), .2)
            cushion('yellow', (.3, .02, .27), -.2)
        with group((.4, -.2, 0), -PI / 2 + .2):
            armchair('coral')
        with group((-.12, -.12, .008)):
            round_table(.2, .14)
            with group((.05, .04, .152)):
                mug('white')
        with group((.56, .5, 0)):
            floor_lamp()
        with group((-.54, -.5, 0)):
            plant(.24, 'white', 11, 33, .055)
    else:
        kitchen()


def kitchen():
    """Cuisine : frigo, plan de travail avec evier et plaques, table pour deux."""
    n, t = 6, 1.26 / 6                                # carrelage en damier
    for i in range(n):
        for j in range(n):
            box((t - .006, t - .006, .006), ((i - 2.5) * t, (j - 2.5) * t, .003),
                'white' if (i + j) % 2 else 'mint', bevel=0)
    y = .44
    with group((-.47, y, 0)):                         # frigo
        box((.29, .29, .74), (0, 0, .37), 'coral', bevel=.03)
        box((.292, .004, .008), (0, -.145, .47), 'coral_d', bevel=0)
        for z in (.4, .55):
            box((.014, .02, .1), (.1, -.155, z), 'steel', bevel=.004)
    w = .88
    box((w, .27, .29), (.14, y, .145), 'white', bevel=.006)
    box((w + .02, .3, .024), (.14, y - .005, .302), 'wood_l', bevel=.006)
    for i in range(4):
        x = .14 - w / 2 + w * (i + .5) / 4
        box((w / 4 - .016, .008, .23), (x, y - .137, .16), 'mint', bevel=.004)
        box((.06, .012, .01), (x, y - .146, .24), 'gold', bevel=0)
    box((.2, .16, .006), (-.12, y - .01, .316), 'steel', bevel=.002)        # evier
    box((.15, .11, .004), (-.12, y - .015, .32), 'graphite', bevel=0)
    rod((-.12, y + .09, .31), (-.12, y + .09, .4), .008, 'steel')
    rod((-.12, y + .09, .4), (-.12, y + .02, .4), .008, 'steel')
    box((.24, .2, .006), (.38, y - .005, .317), 'black', bevel=.002)        # plaques
    for dx in (-.055, .055):
        cyl(.04, .003, (.38 + dx, y - .01, .322), 'graphite', bevel=0)
    cyl(.05, .06, (.325, y - .01, .352), 'red', bevel=.006)
    cyl(.052, .008, (.325, y - .01, .386), 'steel', bevel=.002)
    with group((.12, y + .04, .314)):
        plant(.18, 'yellow', 9, 34, .035)
    with group((.06, -.22, 0)):                       # table et tabourets
        round_table(.23, .24, 'white')
        ball(.075, (0, .02, .262), 'wood_m', scale=(1, 1, .5))
        for dx, dy, c in ((-.03, .02, 'red'), (.03, .03, 'orange'), (0, -.01, 'mint')):
            ball(.028, (dx, dy, .295), c)
    for x, z, c in ((-.3, -.3, 'coral'), (.42, -.16, 'yellow'), (.1, -.54, 'sky_b')):
        with group((x, z, 0)):
            stool(c, .17)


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
