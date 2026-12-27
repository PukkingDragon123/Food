"""The light of the flat by day and by evening, for flat.py (which paints it into the room) and places.py (which photographs the rooms)."""
import bpy, math, os; from mathutils import Vector; from kit import light, lin, hexof, tube, ball
LAMPS = [(-1.95, -.60, 1.72), (1.80, -.45, 1.74)]
# five swags of little bulbs along the back wall, over the beam
SWAGS = [(-3.25 + i * 1.30, -3.25 + (i + 1) * 1.30) for i in range(5)]; WALL, HIGH, DIP, EACH = 1.13, 2.40, .17, 6
def swag(a, b, u): return (a + (b - a) * u, WALL, HIGH - DIP * 4 * u * (1 - u))
BULBS = [swag(a, b, (i + .5) / EACH) for a, b in SWAGS for i in range(EACH)]
def fairy(wire, glow):
    out = [tube([swag(a, b, i / 16) for a, b in SWAGS for i in range(16)] + [swag(*SWAGS[-1], 1)], .0045, wire)]
    for x, y, z in BULBS: out += [ball(x, y, z - .035, .021, glow, (1, 1, 1.35)), ball(x, y, z - .006, .012, wire)]
    return out
def mats_(rx):
    for m in bpy.data.materials:
        if m.name.startswith(rx) and m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED': yield n
def glow(n, e, c=None):
    for p in mats_(n):
        p.inputs['Emission Strength'].default_value = e
        if c: p.inputs['Emission Color'].default_value = (*lin(c), 1)
def lights(S, night, screen=(-2.083, -.66, .922)):
    [bpy.data.objects.remove(o) for o in list(S.objects) if o.type == 'LIGHT']; b = S.world.node_tree.nodes['Background']
    if night:
        b.inputs[0].default_value = (.10, .16, .42, 1); b.inputs[1].default_value = .20; glow('WINDOW', .10); glow('LANTERN', 6, 'ffb765'); glow('FAIRY', 26, 'ffb45e')
        for p in LAMPS: l = light('POINT', p, (0, 0, 0), 58, c=(1, .60, .28)); l.data.shadow_soft_size = .14
        for x, y, z in BULBS: l = light('POINT', (x, y - .03, z - .05), (0, 0, 0), .62, c=(1, .58, .24)); l.data.shadow_soft_size = .02
        m = light('SUN', (5.4, -1.9, 3.1), (0, .2, 0), 2.6, c=(.42, .60, 1)); m.data.angle = .012                 # the moon, through the garden door
        light('AREA', (0, -5.2, 3.0), (0, .4, .8), 26, 3.6, (.72, .70, 1)); light('AREA', (3.36, -.3, 1.2), (0, -.3, .4), 30, 1.6, (.36, .54, 1))
        x, y, z = screen; light('AREA', (x, y - .06, z), (x, y - 1.4, z - .25), 5.5, .30, (.50, .66, 1))                 # what the computer throws on the desk
        l = light('POINT', (-2.40, -.52, 1.10), (0, 0, 0), 4.2, c=(1, .62, .30)); l.data.shadow_soft_size = .03; l = light('AREA', (-1.0, .92, 1.52), (-1.0, 1.05, .8), 5, .40, (1, .74, .46))
        l = light('POINT', (3.02, -.10, .10), (0, 0, 0), 5, c=(1, .55, .22)); l.data.shadow_soft_size = .05
    else:
        b.inputs[0].default_value = (.80, .89, 1, 1); b.inputs[1].default_value = .55; glow('WINDOW', 3.0); glow('LANTERN', .5, 'ffbf78'); glow('FAIRY', .9, 'ffd9a0'); l = light('SUN', (5.2, -4.0, 4.4), (0, 0, 0), 4.4, c=(1, .85, .64)); l.data.angle = .02; light('AREA', (0, -5.4, 4.2), (0, .8, .8), 150, 4, (1, .95, .88)); light('AREA', (3.36, -.3, 1.2), (0, -.3, .4), 60, 2.0, (1, .94, .82))
