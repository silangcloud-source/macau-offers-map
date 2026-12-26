# blender -b --factory-startup -P welcome.py -- <out.png> <width> <height> <samples>
# The picture on the first screen: what a trip out needs. A phone with a made-up code, a drink, a shopping bag, a map pin, coins. No logos.
import bpy, math, sys
from mathutils import Vector
out, W, H, SPP = sys.argv[sys.argv.index('--') + 1:][:4]; W, H, SPP = int(W), int(H), int(SPP)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def srgb(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]; return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def mat(name, col, rough=.5, metal=0, emit=0, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; col = srgb(col)
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def link(o): sc.collection.objects.link(o); return o
def rrect(w, h, r, seg=10):
    P = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        P += [(cx + r * math.cos(math.radians(a0 + 90 * i / seg)), cy + r * math.sin(math.radians(a0 + 90 * i / seg))) for i in range(seg + 1)]
    return P
def slab(name, w, h, d, r, bevel, m, loc=(0, 0, 0)):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(d / 2 - bevel, 0); cu.bevel_depth = bevel; cu.bevel_resolution = 6
    P = rrect(w, h, r); sp = cu.splines.new('POLY'); sp.points.add(len(P) - 1); sp.use_cyclic_u = True
    for p, (x, y) in zip(sp.points, P): p.co = (x, y, 0, 1)
    o = link(bpy.data.objects.new(name, cu)); cu.materials.append(m); o.rotation_euler = (math.radians(90), 0, 0); o.location = loc; return o
def lathe(name, prof, m, loc=(0, 0, 0), n=96): # (radius, height) pairs turned around Z
    V, F = [], []
    for r, z in prof: V += [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    for k in range(len(prof) - 1): F += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.update()
    for f in me.polygons: f.use_smooth = True
    o = link(bpy.data.objects.new(name, me)); me.materials.append(m); o.location = loc; return o
def tube(name, P, r, m, parent=None):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(P) - 1)
    for p, c in zip(sp.points, P): p.co = (*c, 1)
    o = link(bpy.data.objects.new(name, cu)); cu.materials.append(m); o.parent = parent; return o
def group(name, parts, loc, rot):
    e = link(bpy.data.objects.new(name, None))
    for o in parts: o.parent = e
    e.location = loc; e.rotation_euler = tuple(math.radians(a) for a in rot); return e

CREAM, TERRA, DEEP = mat('set', 'F3E8DC', .8), mat('terra', 'CF5A30', .48), mat('deep', 'A63F1C', .5)
BODY, GLASS, INK = mat('body', '2B2A2C', .28, .9), mat('glass', 'FFFDF9', .16, 0, .35, 1), mat('ink', '1F1B1A', .5)
GOLD, WHITE, TEA = mat('gold', 'F2B84B', .3, .85), mat('white', 'FFFFFF', .42), mat('tea', 'D9A066', .35)

# phone
P = [slab('body', 1.56, 3.2, .17, .25, .045, BODY), slab('screen', 1.44, 3.08, .02, .2, .004, GLASS, (0, -.086, 0))]; F0 = -.1
P += [slab('island', .34, .085, .012, .042, .003, INK, (0, F0, 1.4)), slab('line', .62, .075, .01, .037, .002, INK, (0, F0, 1.06)), slab('btn', 1.06, .25, .014, .125, .004, TERRA, (0, F0, -1.12))]
N, S = 21, 1.1; u = S / N; n = 7; cells = []
for y in range(N):
    for x in range(N):
        n = (n * 73 + 41) % 1009
        if not ((x < 8 and y < 8) or (x > 12 and y < 8) or (x < 8 and y > 12)) and n % 100 < 47: cells.append((x, y, 1, 1))
for ex, ey in ((0, 0), (14, 0), (0, 14)): cells += [(ex, ey, 7, 1), (ex, ey + 6, 7, 1), (ex, ey + 1, 1, 5), (ex + 6, ey + 1, 1, 5), (ex + 2, ey + 2, 3, 3)]
V, FC = [], []
for x, y, w, h in cells:
    x0, x1, z1, z0, k = -S / 2 + x * u, -S / 2 + (x + w) * u, S / 2 - y * u, S / 2 - (y + h) * u, len(V)
    V += [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1), (x0, -.014, z0), (x1, -.014, z0), (x1, -.014, z1), (x0, -.014, z1)]
    FC += [(k + 4, k + 5, k + 6, k + 7), (k, k + 1, k + 5, k + 4), (k + 1, k + 2, k + 6, k + 5), (k + 2, k + 3, k + 7, k + 6), (k + 3, k, k + 4, k + 7)]
me = bpy.data.meshes.new('code'); me.from_pydata(V, [], FC); me.update(); q = link(bpy.data.objects.new('code', me)); me.materials.append(INK); q.location = (0, F0 + .006, .1); P.append(q)
group('phone', P, (.12, .1, 1.62), (-7, 5, -14))

# a drink to go
cup = [lathe('cup', [(0, 0), (.36, 0), (.38, .02), (.5, 1.12), (.5, 1.14)], WHITE), lathe('sleeve', [(.425, .32), (.44, .33), (.492, .8), (.478, .81)], TERRA), lathe('lid', [(.5, 1.12), (.54, 1.13), (.54, 1.19), (.5, 1.22), (.46, 1.3), (.44, 1.32), (0, 1.32)], DEEP)]
cup.append(tube('straw', [(.1, 0, 1.2), (.2, 0, 1.95)], .045, GOLD))
group('cup', cup, (-1.75, -.35, 0), (0, 0, 18))

# a shopping bag: tapered box, folded side, two rope handles
def bag():
    w, d, h = 1.25, .55, 1.45; V = [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, -d / 2, h), (w / 2, -d / 2, h), (w / 2 - .05, 0, h), (w / 2, d / 2, h), (-w / 2, d / 2, h), (-w / 2 + .05, 0, h), (w / 2, 0, 0), (-w / 2, 0, 0)]
    me = bpy.data.meshes.new('bag'); me.from_pydata(V, [], [(0, 1, 5, 4), (1, 10, 6, 5), (10, 2, 7, 6), (2, 3, 8, 7), (3, 11, 9, 8), (11, 0, 4, 9), (0, 11, 10, 1), (11, 3, 2, 10)]); me.update()
    o = link(bpy.data.objects.new('bag', me)); me.materials.append(TERRA); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .03; b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 3; b.limit_method = 'ANGLE'
    L = [o]
    for y in (-d / 2 - .01, d / 2): L.append(tube('rope', [(.27 * math.cos(math.radians(a)), y, h - .1 + .46 * math.sin(math.radians(a))) for a in range(0, 181, 9)], .026, WHITE))
    return L
group('bag', bag(), (1.95, -.05, 0), (0, 0, -20))

# a map pin floating over the bag, its hole filled with white
a = math.asin(.42 / 1.02); R = .42
prof = [(0, 0)] + [(R * math.cos(t), 1.02 + R * math.sin(t)) for t in [(-a) + (math.pi / 2 + a) * i / 26 for i in range(27)]]
pin = [lathe('pin', [(max(r, 0), z) for r, z in prof], DEEP), slab('dot', .36, .36, .1, .179, .02, WHITE, (0, -.4, 1.02))]
group('pin', pin, (-.98, .75, 1.78), (4, -6, 0))

for x, y, z, rx, rz in ((-.86, -1.0, .035, 0, 0), (-.8, -.96, .105, 2, 40), (-.88, -1.02, .175, -2, 10), (1.02, -1.02, .235, 82, 24)):
    bpy.ops.mesh.primitive_cylinder_add(radius=.23, depth=.065, vertices=96, location=(x, y, z), rotation=(math.radians(rx), 0, math.radians(rz))); c = bpy.context.object; c.data.materials.append(GOLD)
    b = c.modifiers.new('b', 'BEVEL'); b.width = .014; b.segments = 4; b.limit_method = 'ANGLE'
    for f in c.data.polygons: f.use_smooth = len(f.vertices) == 4

Q = [(-7, 0)] + [(2.2 + 2.6 * math.sin(math.radians(t)), 2.6 - 2.6 * math.cos(math.radians(t))) for t in range(0, 91, 5)] + [(4.8, 11)]
V = [(sx, y, z) for y, z in Q for sx in (-16, 16)]; me = bpy.data.meshes.new('set'); me.from_pydata(V, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(Q) - 1)]); me.update()
for f in me.polygons: f.use_smooth = True
link(bpy.data.objects.new('set', me)); me.materials.append(CREAM)

def area(loc, tgt, size, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = col; o = link(bpy.data.objects.new('a', l)); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-4.6, -4.8, 6.6), (0, 0, 1), 3.4, 620, (1, .96, .9)); area((5.4, -3, 4), (0, 0, 1.4), 3, 170, (1, .9, .82)); area((0, 3.4, 7), (0, 1, 1), 4, 260, (1, .97, .93))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .89, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
cam = bpy.data.cameras.new('c'); cam.lens = 58; co = link(bpy.data.objects.new('c', cam)); co.location = (0, -11, 2.7); co.rotation_euler = (Vector((0, 0, 1.55)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True
pr = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try: pr.compute_device_type = t
    except TypeError: continue
    pr.get_devices(); g = [d for d in pr.devices if d.type == t]
    if g:
        for d in pr.devices: d.use = d.type == t
        sc.cycles.device = 'GPU'; break
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .55
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = out
bpy.ops.render.render(write_still=True); print('saved', out)
