# blender -b -P qr_phone.py -- <out.png> <width> <height> <samples>
# A phone showing a made-up code (not scannable: no format/timing data), on a warm terracotta set. No logos, no brand colours.
import bpy, math, sys
from mathutils import Vector
out, W, H, SPP = sys.argv[sys.argv.index('--') + 1:][:4]; W, H, SPP = int(W), int(H), int(SPP)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name, col, rough=.5, metal=0, emit=0, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def srgb(h): # hex -> linear
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]; return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def slab(name, w, h, d, r, bevel, m, loc=(0, 0, 0), seg=10): # rounded rectangle in XZ, thickness along Y
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(d / 2 - bevel, 0); cu.bevel_depth = bevel; cu.bevel_resolution = 6
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1): a = math.radians(a0 + 90 * i / seg); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
    for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
    o = bpy.data.objects.new(name, cu); sc.collection.objects.link(o); o.data.materials.append(m); o.rotation_euler = (math.radians(90), 0, 0); o.location = loc; return o

BODY = mat('body', srgb('2B2A2C'), .28, .9); GLASS = mat('glass', srgb('FFFDF9'), .16, 0, .55, 1); INK = mat('ink', srgb('1F1B1A'), .5)
ACC = mat('accent', srgb('D9582B'), .4, 0, .35); PALE = mat('pale', srgb('EFE7DF'), .5, 0, .25); SET = mat('set', srgb('9C3F1E'), .7)

root = bpy.data.objects.new('phone', None); sc.collection.objects.link(root)
parts = [slab('body', 1.56, 3.2, .17, .25, .045, BODY), slab('screen', 1.44, 3.08, .02, .2, .004, GLASS, (0, -.086, 0))]
F = -.1 # front of the screen
parts.append(slab('island', .34, .085, .012, .042, .003, INK, (0, F, 1.4)))
parts.append(slab('line1', .62, .075, .01, .037, .002, INK, (0, F, 1.08)))
parts.append(slab('line2', .38, .05, .01, .025, .002, PALE, (0, F, .93)))
parts.append(slab('button', 1.06, .25, .014, .125, .004, ACC, (0, F, -1.12)))
# the code: three corner eyes and a scatter of squares, raised a little so that light catches the edges
N, S = 21, 1.1; u = S / N; n = 7; cells = []
for y in range(N):
    for x in range(N):
        n = (n * 73 + 41) % 1009
        if not ((x < 8 and y < 8) or (x > 12 and y < 8) or (x < 8 and y > 12)) and n % 100 < 47: cells.append((x, y, 1, 1))
for ex, ey in ((0, 0), (14, 0), (0, 14)): cells += [(ex, ey, 7, 1), (ex, ey + 6, 7, 1), (ex, ey + 1, 1, 5), (ex + 6, ey + 1, 1, 5), (ex + 2, ey + 2, 3, 3)]
V, FC = [], []
for x, y, w, h in cells:
    x0, x1 = -S / 2 + x * u, -S / 2 + (x + w) * u; z1, z0 = S / 2 - y * u, S / 2 - (y + h) * u; k = len(V)
    V += [(x0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0, 0, z1), (x0, -.014, z0), (x1, -.014, z0), (x1, -.014, z1), (x0, -.014, z1)]
    FC += [(k + 4, k + 5, k + 6, k + 7), (k, k + 1, k + 5, k + 4), (k + 1, k + 2, k + 6, k + 5), (k + 2, k + 3, k + 7, k + 6), (k + 3, k, k + 4, k + 7)]
me = bpy.data.meshes.new('code'); me.from_pydata(V, [], FC); me.update(); q = bpy.data.objects.new('code', me); sc.collection.objects.link(q); me.materials.append(INK); q.location = (0, F + .006, .12); parts.append(q)
for o in parts: o.parent = root
root.rotation_euler = (math.radians(-7), math.radians(7), math.radians(-24)); root.location = (.86, 0, 1.62)

# set: floor sweeping up into the back wall
P = [(-6, 0)] + [(1.6 + 2.2 * math.sin(math.radians(a)), 2.2 - 2.2 * math.cos(math.radians(a))) for a in range(0, 91, 6)] + [(3.8, 9)]
V = [(sx, y, z) for y, z in P for sx in (-14, 14)]; me = bpy.data.meshes.new('set'); me.from_pydata(V, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(P) - 1)]); me.update()
for f in me.polygons: f.use_smooth = True
o = bpy.data.objects.new('set', me); sc.collection.objects.link(o); me.materials.append(SET)
# two coins' worth of plain discs: something was saved
GOLD = mat('gold', srgb('F2B84B'), .3, .85)
for x, y, z, r, rx, rz in ((-.12, -.62, .235, .23, 82, 28), (.3, -1.15, .035, .23, 0, 0), (.42, -1.07, .105, .23, 3, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=.065, vertices=96, location=(x, y, z), rotation=(math.radians(rx), 0, math.radians(rz))); c = bpy.context.object; c.data.materials.append(GOLD)
    b = c.modifiers.new('b', 'BEVEL'); b.width = .014; b.segments = 4; b.limit_method = 'ANGLE'
    for f in c.data.polygons: f.use_smooth = len(f.vertices) == 4

def area(loc, tgt, size, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-4.2, -4.5, 6), (.8, 0, 1.4), 3.2, 520, (1, .93, .85)); area((5.2, -2.4, 3.6), (1, 0, 1.6), 2, 170, (1, .82, .7)); area((2.6, 2.4, 5.6), (1.1, 0, 2), 1.6, 190)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.9, .62, .48, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .28

cam = bpy.data.cameras.new('c'); cam.lens = 45; cam.shift_y = -.105; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -10.4, 2.35); co.rotation_euler = (Vector((0, 0, 1.52)) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try: pr.compute_device_type = t
        except TypeError: continue
        pr.get_devices(); g = [d for d in pr.devices if d.type == t]
        if g:
            for d in pr.devices: d.use = d.type == t
            sc.cycles.device = 'GPU'; print('GPU', t, g[0].name); break
except Exception as e: print('cpu', e)
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = out
bpy.ops.render.render(write_still=True); print('saved', out)
