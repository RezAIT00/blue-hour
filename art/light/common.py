"""What the bake scripts share: the card, the light, the shining things. For Blender's own Python."""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sky  # noqa: E402

NITS = 1e-1  # Cycles counts in 10 cd/m2, so that nothing is very small or very large


def kelvin(T):
    """As src/materials/clear.ts: a glowing body, linear sRGB at luminance 1."""
    u = (0.860117757 + 1.54118254e-4 * T + 1.28641212e-7 * T * T) / (1 + 8.42420235e-4 * T + 7.08145163e-7 * T * T)
    v = (0.317398726 + 4.22806245e-5 * T + 4.20481691e-8 * T * T) / (1 - 2.89741816e-5 * T + 1.61456053e-7 * T * T)
    d = 2 * u - 8 * v + 4
    x, y = 3 * u / d, 2 * v / d
    X, Z = x / y, (1 - x - y) / y
    c = np.maximum(0, [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z])
    return c / (c @ [0.2126, 0.7152, 0.0722])


def painted(hexa):
    """The colour of a neon tube given like a paint, linear sRGB at luminance 1."""
    c = np.array([hexa >> s & 255 for s in (16, 8, 0)]) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return c / (c @ [0.2126, 0.7152, 0.0722])


def card():
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    c = s.cycles
    c.device = 'GPU'
    c.use_adaptive_sampling = False
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 6, 5, 3, 6, 8
    c.sample_clamp_indirect = 60
    c.caustics_reflective = c.caustics_refractive = False
    c.use_light_tree = True
    s.view_settings.view_transform = 'Raw' if 'Raw' in [i.identifier for i in s.view_settings.bl_rna.properties['view_transform'].enum_items] else s.view_settings.view_transform
    return s


class Light:
    """The two layers: `sky` alone or `lamps` alone, or both for a look."""

    def __init__(self):
        s = bpy.context.scene
        w = s.world = bpy.data.worlds.new('sky')
        w.use_nodes = True
        nodes, links = w.node_tree.nodes, w.node_tree.links
        nodes.clear()
        out, back, env = nodes.new('ShaderNodeOutputWorld'), nodes.new('ShaderNodeBackground'), nodes.new('ShaderNodeTexEnvironment')
        im = bpy.data.images.new('sky', 1024, 512, float_buffer=True, is_data=True)
        px = np.ones((512, 1024, 4), np.float32)
        px[..., :3] = sky.radiance(sky.directions(1024, 512)) * 1e4 * NITS
        im.pixels.foreach_set(px.ravel())
        im.pack()
        env.image = im
        links.new(env.outputs[0], back.inputs[0])
        links.new(back.outputs[0], out.inputs[0])
        self.back, self.lamps = back, []
        done = {}
        for o in list(s.objects):
            if o.type != 'MESH' or 'nits' not in o:
                continue
            key = (float(o['nits']), float(o.get('kelvin', 2900)), int(o.get('color', 0)))
            if key not in done:
                m = done[key] = bpy.data.materials.new(f'light {key}')
                m.use_nodes = True
                n = m.node_tree.nodes
                n.clear()
                e, mo = n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial')
                e.inputs[0].default_value = (*(painted(key[2]) if key[2] else kelvin(key[1])), 1)
                m.node_tree.links.new(e.outputs[0], mo.inputs[0])
                self.lamps.append((e, key[0] * NITS))
            for slot in o.material_slots:
                slot.material = done[key]
        w.cycles.sampling_method = 'MANUAL'
        w.cycles.sample_map_resolution = 512

    def set(self, layer):
        self.back.inputs[1].default_value = 0 if layer == 'lamps' else 1
        for e, nits in self.lamps:
            e.inputs[1].default_value = 0 if layer == 'sky' else nits


def repeat(times=2):
    """A stretch that repeats is its own neighbour."""
    s = bpy.context.scene
    long = s.get('long')
    if not long:
        return
    for o in [o for o in s.objects if o.type == 'MESH' and not o.hide_render]:
        for k in range(-times, times + 1):
            if k:
                c = o.copy()
                c.location.y += k * long
                for key in ('atlas', 'atlasSize'):
                    if key in c:
                        del c[key]
                s.collection.objects.link(c)


def arguments():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return {a[i][2:]: a[i + 1] for i in range(0, len(a) - 1, 2) if a[i].startswith('--')}
