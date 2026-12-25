"""Emblemes des quatre ages : la meme entreprise, de plus en plus grande, sur son socle."""
import math

from kit import ball, box, cyl, group, mesh, rod

PI = math.pi
LIT, DARK = 'glow:#ffd48a:1.5', 'pane'


def base(c, d):
    cyl(.42, .05, (0, 0, .025), d, bevel=.012, verts=72)
    cyl(.385, .02, (0, 0, .055), c, bevel=.004, verts=72)


def windows(w, d, z0, z1, rows, n, lit=2):
    """Rangees de fenetres sur les deux faces visibles d'un immeuble (avant -Y, droite +X)."""
    h = (z1 - z0) / rows
    for r in range(rows):
        z = z0 + (r + .5) * h
        for i in range(n):
            u = -.5 + (i + .5) / n
            on = (r * 3 + i * 5) % 7 < lit
            box((w / n * .62, .012, h * .58), (u * w, -d / 2 - .001, z), LIT if on else DARK, bevel=.002)
            on = (r * 5 + i * 3 + 2) % 7 < lit
            box((.012, d / n * .62, h * .58), (w / 2 + .001, u * d, z), LIT if on else DARK, bevel=.002)


def tree(x, y, k=1.0):
    rod((x, y, .06), (x, y, .06 + .07 * k), .01, 'wood_d')
    ball(.05 * k, (x, y, .06 + .11 * k), 'foliage')
    ball(.036 * k, (x + .02, y - .015, .06 + .155 * k), 'foliage')


def garage():
    base('concrete', 'graphite')
    w, d, h = .44, .36, .22
    box((w, d, h), (0, .03, .06 + h / 2), 'siding', bevel=.004)
    for s in (-1, 1):                                 # toit a deux pans
        box((.285, d + .07, .022), (s * .118, .03, .06 + h + .068), 'coral', rot=(0, s * .5, 0), bevel=.005)
    mesh([(-w / 2, -d / 2 + .03, .06 + h), (w / 2, -d / 2 + .03, .06 + h), (0, -d / 2 + .03, .06 + h + .12)], [(0, 1, 2)], 'siding')
    box((.3, .012, .16), (0, -d / 2 + .026, .14), 'graphite', bevel=.002)
    box((.28, .014, .055), (0, -d / 2 + .024, .087), LIT, bevel=0)           # la porte s'entrouvre
    for i in range(3):
        box((.28, .016, .028), (0, -d / 2 + .022, .132 + i * .032), 'white', bevel=.003)
    ball(.022, (0, -d / 2 + .02, .06 + h + .045), 'glow:#ffb92e:2.4')
    with group((.27, -.16, .065), .5):
        box((.09, .075, .06), (0, 0, .03), 'carton', bevel=.003)
        box((.06, .05, .045), (.005, 0, .083), 'carton_l', bevel=.003)
    tree(-.29, .1, .9)


def startup():
    base('grass', 'olive_d')
    w, d = .4, .34
    box((w, d, .34), (0, .02, .23), 'bricks', bevel=.004)
    with group((0, .02, 0)):
        windows(w, d, .17, .39, 2, 3, 4)
    box((w + .03, d + .03, .022), (0, .02, .41), 'cream', bevel=.004)
    box((.12, .02, .1), (-.09, -.152, .11), LIT, bevel=.002)
    box((.2, .08, .014), (-.09, -.18, .172), 'coral', rot=(.35, 0, 0), bevel=.003)
    box((.13, .11, .07), (.08, .06, .455), 'mint', bevel=.005)               # l'atelier sur le toit
    rod((-.12, .06, .42), (-.12, .06, .6), .006, 'white')
    mesh([(x, .06 + e, z) for e in (-.004, .004) for x, z in ((-.12, .6), (0, .565), (-.12, .53))],
         [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'orange')
    tree(.28, -.12, .95)
    tree(-.29, -.02, .75)


def scaleup():
    base('grass', 'navy')
    box((.34, .32, .5), (-.02, .04, .31), 'mist', bevel=.006)
    with group((-.02, .04, 0)):
        windows(.34, .32, .1, .54, 5, 3, 4)
    box((.36, .34, .02), (-.02, .04, .57), 'navy', bevel=.004)
    with group((.13, -.12, 0)):                       # l'aile vitree
        box((.24, .2, .24), (0, 0, .18), 'navy', bevel=.005)
        windows(.24, .2, .09, .29, 2, 3, 5)
        box((.25, .21, .012), (0, 0, .306), 'grass', bevel=.002)
    rod((-.1, .1, .58), (-.1, .1, .8), .009, 'yellow')                       # la grue : ca grandit encore
    rod((-.2, .1, .78), (.14, .1, .78), .008, 'yellow')
    rod((.1, .1, .78), (.1, .1, .69), .003, 'black')
    box((.05, .05, .03), (.1, .1, .675), 'coral', bevel=.003)
    box((.035, .035, .035), (-.19, .1, .76), 'graphite', bevel=.003)
    tree(-.28, -.14, .8)


def corpo():
    base('paving', 'gold')
    box((.4, .36, .12), (0, .02, .12), 'navy', bevel=.005)
    with group((0, .02, 0)):
        windows(.4, .36, .08, .175, 1, 4, 6)
    box((.27, .25, .56), (-.03, .05, .46), 'slate', bevel=.006)
    with group((-.03, .05, 0)):
        windows(.27, .25, .2, .73, 7, 3, 4)
    box((.13, .13, .4), (.13, -.07, .38), 'navy', bevel=.005)
    with group((.13, -.07, 0)):
        windows(.13, .13, .2, .57, 5, 2, 4)
    box((.28, .26, .022), (-.03, .05, .75), 'gold', bevel=.004)
    box((.17, .15, .06), (-.03, .05, .79), 'navy', bevel=.005)
    rod((-.03, .05, .82), (-.03, .05, .98), .007, 'steel')
    ball(.015, (-.03, .05, .985), 'glow:#ff5a4a:5')
    for s in (-1, 1):
        tree(-.02 + s * .3, -.13 if s < 0 else -.2, .7)


EMBLEMS = {'garage': garage, 'startup': startup, 'scaleup': scaleup, 'corpo': corpo}
