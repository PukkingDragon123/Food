"""The chef's hat, sewn the way a real one is: a round of cotton gathered into a pleated band, dropped by gravity and leaning to one side (Blender's cloth). About its own foot, y is up, z looks forward."""
import bpy, numpy as np, math, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from sew import mesh, tube, join, shade, smooth, thin
R, H = .222, .150                                                            # the band
T = 2 * math.pi
def bandr(th, y, K=34):
    """How far out the band is: knife pleats, pressed flat where the two hems are stitched."""
    j = th * K / T; k = np.floor(j); u = j - k; u = np.clip(u + .05 * np.sin(k * 7.3) * u * (1 - u) * 4, 0, 1); s = np.where(u < .86, u / .86, (1 - u) / .14); mid = np.clip(np.minimum(y - .016, H - .016 - y) / .012, 0, 1); mid = mid * mid * (3 - 2 * mid)
    hem = .0040 * (1 - mid) + .0016 * np.sin(th * 5 + 1) * np.sin(y * 20); return R + .010 * np.clip(y / H, 0, 1) + (.0085 + .0012 * np.sin(k * 3.1)) * s * mid + hem
def band():
    N, M = 34 * 14, 26; th = np.arange(N + 1) * T / N; y = np.concatenate([[.0], np.linspace(.002, H - .002, M - 2), [H]]); A, Y = np.meshgrid(th, y, indexing='ij'); r = bandr(A % T, Y); r[-1] = r[0]; r[:, 0] -= .003; r[:, -1] -= .003; out = np.stack([np.sin(A) * r, Y, np.cos(A) * r], -1); ri = np.full_like(r, R - .006); inn = np.stack([np.sin(A) * ri, Y, np.cos(A) * ri], -1)
    V = np.concatenate([out, inn[:, ::-1]], 1); uv = np.concatenate([np.stack([A * R, Y], -1), np.stack([A * R, Y[:, ::-1]], -1)], 1); m = 2 * M; f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(N) for j in range(m - 1)]; f += [(i * m + m - 1, (i + 1) * m + m - 1, (i + 1) * m, i * m) for i in range(N)]
    return mesh('toque_band', V.reshape(-1, 3), f, uv.reshape(-1, 2) / .30)
def threads():
    """The stitches of both hems, and the little sun embroidered in front."""
    P = []; n = 76
    for y in (.0095, H - .0095):
        for i in range(n): a = np.linspace(i + .14, i + .80, 5) * T / n; r = bandr(a, np.full(5, y)) + .0009 + .0016 * np.sin(np.linspace(0, math.pi, 5)); P.append(tube(np.stack([np.sin(a) * r, np.full(5, y), np.cos(a) * r], 1), .00135, 4))
    hem = mesh('toque_thread', *join(P)); Q = []
    for k in range(11):
        an = k * T / 11 + .12; L = .034 + .006 * math.sin(k * 2.3); c, s = math.cos(an), math.sin(an)
        for j in range(15):                                                   # satin stitch: short threads across each ray
            t = j / 14; d = .009 + (L - .009) * t; w = .0052 * (1 - .55 * t) * (.75 + .25 * math.sin(j * 9.1)); u = np.linspace(-1, 1, 5); X = c * d - s * w * u; Y = .075 + s * d + c * w * u; a = X / R; r = bandr(np.full(5, .0), np.full(5, .075)) + .0105 + .0024 * (1 - u ** 2); Q.append(tube(np.stack([np.sin(a) * r, Y, np.cos(a) * r], 1), .00165, 5))
    return hem, mesh('toque_mark', *join(Q))
def puff(frames=44, draft=False, lean=(2.2, -.8), press=(9., 5.), bend=1.1):
    N, M, F = (220, 60, .66) if draft else (330, 92, .66); K = 31; rng = np.random.default_rng(4); th = np.arange(N) * T / N; rho = np.linspace(F, .012, M)
    # the outline it starts from: out and up over the band, then over the top
    q = np.linspace(0, 1, 400); an = -1.05 + (math.pi / 2 + 1.05) * q; pr = R + .010 + (np.cos(an) - math.cos(-1.05)) * .200; pr = np.where(an > 0, (R + .010 + (1 - math.cos(-1.05)) * .200) * np.cos(an) ** .62, pr); py = H - .006 + (np.sin(an) - math.sin(-1.05)) * .205; ds = np.concatenate([[0], np.cumsum(np.hypot(np.diff(pr), np.diff(py)))]); ds *= (F - .012) / ds[-1]; s = F - rho; r = np.interp(s, ds, pr); y = np.interp(s, ds, py)
    e = np.clip(rho / np.maximum(r, 1e-3), 1, 3.2); amp = r / K * np.sqrt(2 * (e * e - 1)) * .80; ph = th * K + 1.5 * np.sin(th * 3 + 1) + 1.1 * np.sin(th * 5 + 2.2) + .5 * np.sin(th * 11 + .4)
    A, _ = np.meshgrid(th, rho, indexing='ij'); rr = r[None] + amp[None] * np.sin(ph[:, None] + .5 * np.sin(s * 9)[None]); rr[:, 0] = R + .004 + .010 * np.sin(ph); yy = y[None] + (.004 * np.sin(ph * .5) + .022 * np.sin(th * 2 + .6))[:, None] * np.clip(s / .2, 0, 1)[None]; go = np.stack([np.sin(A) * rr, yy + 0 * rr, np.cos(A) * rr], -1).reshape(-1, 3); flat = np.stack([np.sin(A) * rho[None], 0 * A, np.cos(A) * rho[None]], -1).reshape(-1, 3)
    f = [(i * M + j, ((i + 1) % N) * M + j, ((i + 1) % N) * M + j + 1, i * M + j + 1) for i in range(N) for j in range(M - 1)] + [tuple(i * M + M - 1 for i in range(N))]; o = mesh('puff', flat, f, np.stack([flat[:, 0], flat[:, 2]], 1) / .30)
    o.shape_key_add(name='flat'); g = o.shape_key_add(name='go'); g.data.foreach_set('co', go.astype(np.float32).ravel()); g.value = 1.; vg = o.vertex_groups.new(name='pin'); vg.add([i * M for i in range(N)], 1., 'REPLACE'); vg.add([i * M + 1 for i in range(N)], .6, 'REPLACE')
    c = o.modifiers.new('c', 'CLOTH'); S = c.settings; S.quality = 5; S.mass = .22; S.tension_stiffness = S.compression_stiffness = 26; S.shear_stiffness = 12; S.bending_stiffness = bend; S.tension_damping = S.compression_damping = 8; S.bending_damping = 1.2; S.air_damping = 2.4; S.vertex_group_mass = 'pin'; S.pin_stiffness = 3; S.rest_shape_key = o.data.shape_keys.key_blocks['flat']; S.use_pressure = True
    k = c.collision_settings; k.collision_quality = 2; k.distance_min = .004; k.use_self_collision = True; k.self_distance_min = .0035; k.self_friction = 6
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=R - .012, depth=H, location=(0, H / 2 - .004, 0), rotation=(math.pi / 2, 0, 0)); b = bpy.context.object; b.modifiers.new('x', 'COLLISION'); b.collision.thickness_outer = .004
    sc = bpy.context.scene; sc.gravity = (0, -4, 0); sc.frame_start, sc.frame_end = 1, frames; c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    for fr, a in ((1, 0), (8, 0), (24, 1)):                                   # keys, because changing a setting by hand starts the cloth over
        sc.gravity = (lean[0] * a, -4 - 3 * a, lean[1] * a); sc.keyframe_insert('gravity', frame=fr); S.uniform_pressure_force = press[0] + (press[1] - press[0]) * a; o.keyframe_insert('modifiers["c"].settings.uniform_pressure_force', frame=fr)
    for fr in range(1, frames + 1): sc.frame_set(fr)
    d = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.zeros(len(d.vertices) * 3, np.float32); d.vertices.foreach_get('co', v); v = v.reshape(-1, 3).copy(); bpy.data.objects.remove(b, do_unlink=True); bpy.data.objects.remove(o, do_unlink=True); print('puff', v.min(0), v.max(0)); return mesh('toque_puff', v, f, np.stack([flat[:, 0], flat[:, 2]], 1) / .30)
def build(draft=False, tris=17000):
    b = thin(band(), 7600); p = thin(smooth(puff(draft=True, press=(60., 34.), bend=4.5), 2), tris); h, m = threads(); shade([p, b], rays=48 if draft else 80)
    for o in (h, m): at = o.data.attributes.new('_AO', 'FLOAT', 'POINT'); at.data.foreach_set('value', np.ones(len(o.data.vertices), np.float32))
    return [b, p, h, m]
if __name__ == '__main__':
    import kit; bpy.ops.wm.read_factory_settings(use_empty=True); obs = build('--draft' in sys.argv)
    r = bpy.data.objects.new('r', None); bpy.context.collection.objects.link(r)
    for o in obs: o.parent = r
    r.rotation_euler = (math.pi / 2, 0, 0); r.location = (0, 0, 0)
    kit.scene(700, 620, 20, False, power=.45, threads=2); kit.light('AREA', (-1.7, -1.0, 1.5), (0, 0, .2), 40, .8, (1, .93, .84)); kit.camera((0, -2.1, .52), (0, 0, .22), 85); w = kit.mat('white', .95, coat=0); red = kit.mat('clay', .95, coat=0)
    for o in obs: o.data.materials.append(red if 'mark' in o.name else w)
    for i, a in enumerate((0, 1.9)): r.rotation_euler = (math.pi / 2, 0, a); kit.shot(f'{sys.argv[-1]}_{i}.png')
