"""포탑형 레이더 히어로 장면: 바다 위 함정 갑판에 놓인 레이더 (Blender 5.x, Cycles).

python3 hero_scene.py OUT.png WIDTH HEIGHT SAMPLES [CAM_PRESET]
"""
import bpy, bmesh, math, sys
from mathutils import Vector

out, W, H, SAMPLES = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
PRESET = sys.argv[5] if len(sys.argv) > 5 else "wide"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def mat(name, rgb, rough=0.5, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    return m


PAINT = mat("NavyGrey", (0.30, 0.33, 0.36), 0.42, 0.15, 0.2)
PAINT_LIGHT = mat("RadarGrey", (0.55, 0.58, 0.60), 0.38, 0.1, 0.3)
PAINT_DARK = mat("DarkGrey", (0.13, 0.15, 0.17), 0.5, 0.2)
DECK = mat("Deck", (0.09, 0.10, 0.11), 0.85, 0.0)
HULL_LOW = mat("HullRed", (0.20, 0.035, 0.03), 0.5)
GLASS = mat("Glass", (0.01, 0.015, 0.02), 0.05, 0.6)
TILE = mat("Tiles", (0.32, 0.35, 0.38), 0.3, 0.4)
LENS = mat("Lens", (0.0, 0.0, 0.0), 0.05, 0.8)
LAMP = bpy.data.materials.new("Lamp"); LAMP.use_nodes = True
e = LAMP.node_tree.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (1.0, 0.25, 0.4, 1); e.inputs[1].default_value = 8
LAMP.node_tree.links.new(e.outputs[0], LAMP.node_tree.nodes["Material Output"].inputs[0])


def box(name, c, s, m, bevel=0.0, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = s
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        md = o.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = 3
    o.data.materials.append(m)
    if parent:
        o.parent = parent
    return o


def cyl(name, c, r, h, m, rot=(0, 0, 0), parent=None, verts=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=c, rotation=rot)
    o = bpy.context.object; o.name = name; o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    if parent:
        o.parent = parent
    return o


# ── 선체: 뱃머리가 뾰족한 갑판 윤곽을 아래로 뽑아낸다 ───────────────
DECK_Z, KEEL_Z = 2.0, -2.2
outline = [(-16, -4.2), (5, -4.2), (11, -3.0), (17, 0.0), (11, 3.0), (5, 4.2), (-16, 4.2)]
bm = bmesh.new()
top = [bm.verts.new((x, y, DECK_Z)) for x, y in outline]
bot = [bm.verts.new((x * 0.97 + 0.5, y * 0.72, KEEL_Z)) for x, y in outline]
bm.faces.new(top); bm.faces.new(list(reversed(bot)))
n = len(outline)
for i in range(n):
    j = (i + 1) % n
    bm.faces.new((top[i], bot[i], bot[j], top[j]))
me = bpy.data.meshes.new("Hull"); bm.to_mesh(me); bm.free()
hull = bpy.data.objects.new("Hull", me); col.objects.link(hull)
me.materials.append(PAINT); me.materials.append(DECK); me.materials.append(HULL_LOW)
for p in me.polygons:
    if p.normal.z > 0.9:
        p.material_index = 1
hull.modifiers.new("b", "BEVEL").width = 0.05
# 흘수선 아래 붉은 선저 도료
box("Boot", (0.5, 0, -0.9), (33, 6.2, 2.6), HULL_LOW)

# ── 갑판실과 레이더 받침 구조 ──────────────────────────────────────
box("Deckhouse", (-5.5, 0, DECK_Z + 1.3), (7.0, 5.6, 2.6), PAINT, bevel=0.08)
for k in range(5):  # 갑판실 정면 창
    box(f"Win{k}", (-1.99, -1.9 + k * 0.95, DECK_Z + 2.0), (0.04, 0.75, 0.7), GLASS)
box("Door", (-5.0, 2.81, DECK_Z + 1.0), (0.9, 0.04, 1.9), PAINT_DARK)
ROOF = DECK_Z + 3.8
# 레이더 탑: 갑판실 지붕 위 원통형 기단과 작업대 난간
cyl("Tower", (-6.2, 0, DECK_Z + 3.2), 0.75, 1.2, PAINT)
cyl("TowerCap", (-6.2, 0, DECK_Z + 3.83), 1.25, 0.06, PAINT_DARK)

# 함포 받침과 포탑(앞갑판) - 단순 형태
cyl("GunBase", (8.5, 0, DECK_Z + 0.35), 1.1, 0.7, PAINT)
box("GunHouse", (8.6, 0, DECK_Z + 1.1), (2.2, 1.8, 0.9), PAINT, bevel=0.25)
cyl("Barrel", (10.6, 0, DECK_Z + 1.15), 0.08, 2.6, PAINT, rot=(0, math.pi / 2 - 0.08, 0), verts=16)

# 난간
post_m = PAINT_LIGHT
for x in [i * 1.5 - 15.5 for i in range(14)]:
    for y in (-4.05, 4.05):
        cyl("Post", (x, y, DECK_Z + 0.5), 0.025, 1.0, post_m, verts=8)
for y in (-4.05, 4.05):
    for zz in (0.55, 1.0):
        cyl("Rail", (-6.0, y, DECK_Z + zz), 0.022, 19.5, post_m, rot=(0, math.pi / 2, 0), verts=8)

# ── 레이더 (도면 치수, 100단위 = 1 m) ──────────────────────────────
U = 0.01
RX, RY = -6.2, 0.0
turret_root = bpy.data.objects.new("RadarRoot", None); col.objects.link(turret_root)
turret_root.location = (RX, RY, ROOF + 0.03)


def rb(name, x, y, z, w, d, h, m, bevel=0.0, parent=None):
    c = ((x + w / 2 - 85) * U, (y + d / 2 - 60) * U, (z + h / 2) * U)
    o = box(name, c, (w * U, d * U, h * U), m, bevel)
    o.parent = parent or turret_root
    return o


rb("Pedestal", 0, 0, 0, 170, 120, 16, PAINT_LIGHT, 0.015)
for k in range(12):
    rb(f"Vent{k}", 92 + k * 5, 119.5, 4, 1.4, 1, 8, PAINT_DARK)
turret = bpy.data.objects.new("Turret", None); col.objects.link(turret); turret.parent = turret_root
turret.location = (0, 0, 16 * U)
ring = cyl("Ring", (0, 0, 4 * U), 44 * U, 8 * U, PAINT_DARK, parent=turret)
house = rb("Housing", 42, 26, 8, 86, 68, 34, PAINT_LIGHT, 0.03, turret)
rb("Hatch", 52, 93.6, 14, 24, 1, 22, PAINT_LIGHT, 0.004, turret)
lamp = rb("Status", 56, 94.0, 29, 4, 0.8, 4, LAMP, 0, turret)
for k in range(6):
    rb(f"Louver{k}", 86, 93.6, 30 - k * 3.2, 30, 1, 1.0, PAINT_DARK, 0, turret)
rb("Mast", 74, 44, 42, 22, 20, 8, PAINT_DARK, 0, turret)
pivot = bpy.data.objects.new("Pivot", None); col.objects.link(pivot); pivot.parent = turret
pivot.location = (0, (72 - 60) * U, 48 * U)
pivot.rotation_euler = (math.radians(20), 0, 0)
A_W, A_H, A_T = 110, 76, 7
panel = box("Panel", (0, -A_T / 2 * U, A_H / 2 * U), (A_W * U, A_T * U, A_H * U), PAINT_LIGHT, 0.008, parent=pivot)
cw, ch = (A_W - 14) / 10, (A_H - 14) / 6
for r in range(6):
    for c in range(10):
        box("Tile", ((-A_W / 2 + 7 + cw * (c + 0.5)) * U, 0.4 * U, (7 + ch * (r + 0.5)) * U),
            ((cw - 2.4) * U, 0.8 * U, (ch - 2.4) * U), TILE, parent=pivot)
eo = rb("EO", 108, 76, 42, 16, 14, 11, PAINT_LIGHT, 0.006, turret)
cyl("Lens", ((114 - 85) * U, (90.5 - 60) * U, 47.5 * U), 3.5 * U, 1.2 * U, LENS, rot=(math.pi / 2, 0, 0), parent=turret, verts=24)
# 받침 기단


# ── 카메라 ─────────────────────────────────────────────────────────
radar_pt = Vector((RX, RY, ROOF + 1.2))
if PRESET == "wide":
    cam_pos = radar_pt + Vector((4.0, -3.6, -0.25))
    v = (radar_pt - cam_pos); v.z = 0; v.normalize(); right = Vector((v.y, -v.x, 0))
    aim = radar_pt - right * 1.5 + Vector((0, 0, -0.5))   # 레이더를 화면 오른쪽으로
    lens = 34
else:  # tall (휴대폰)
    cam_pos = radar_pt + Vector((4.8, -4.3, 0.1))
    aim = radar_pt + Vector((0, 0, 0.55))         # 레이더를 화면 아래쪽으로
    lens = 36
bpy.ops.object.camera_add(location=cam_pos)
cam = bpy.context.object
cam.rotation_euler = (aim - cam_pos).to_track_quat("-Z", "Y").to_euler()
cam.data.lens = lens
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = (radar_pt - cam_pos).length
cam.data.dof.aperture_fstop = 5.6
scene.camera = cam

# 안테나가 카메라 쪽을 비스듬히 보도록 포탑 회전
d = (cam_pos - radar_pt); d.z = 0; d.normalize()
face = math.atan2(-d.x, d.y)
turret.rotation_euler = (0, 0, face + math.radians(28))

# ── 바다 ───────────────────────────────────────────────────────────
bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0))
ocean = bpy.context.object; ocean.name = "Ocean"
om = ocean.modifiers.new("Ocean", "OCEAN")
om.geometry_mode = "GENERATE"
om.spatial_size = 60; om.resolution = 16; om.repeat_x = 5; om.repeat_y = 5
om.wave_scale = 0.9; om.choppiness = 0.9; om.wind_velocity = 14; om.wave_alignment = 0.35
om.wave_direction = 0.6; om.random_seed = 7; om.time = 3.0
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get(); ev = ocean.evaluated_get(dg)
xs = [ (ev.matrix_world @ v.co).x for v in ev.data.vertices ]; ys = [ (ev.matrix_world @ v.co).y for v in ev.data.vertices ]
ocean.location = (-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, 0)
print("ocean span", min(xs), max(xs), len(xs))
WATER = bpy.data.materials.new("Water"); WATER.use_nodes = True
nt = WATER.node_tree; b = nt.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.004, 0.018, 0.03, 1)
b.inputs["Roughness"].default_value = 0.035
b.inputs["IOR"].default_value = 1.333
b.inputs["Coat Weight"].default_value = 0.0
# 잔물결 범프
tc = nt.nodes.new("ShaderNodeTexCoord"); nz = nt.nodes.new("ShaderNodeTexNoise")
nz.inputs["Scale"].default_value = 3.0; nz.inputs["Detail"].default_value = 6
bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.22
nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
nt.links.new(nz.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
ocean.data.materials.append(WATER)
bpy.ops.object.shade_smooth()
# 수평선까지 이어지는 먼 바다
bpy.ops.mesh.primitive_plane_add(size=20000, location=(0, 0, -0.15))
far = bpy.context.object; far.name = "FarSea"; far.data.materials.append(WATER)

# ── 하늘과 해 ───────────────────────────────────────────────────────
world = bpy.data.worlds.new("Sky"); scene.world = world; world.use_nodes = True
sky = world.node_tree.nodes.new("ShaderNodeTexSky")
sky.sky_type = "MULTIPLE_SCATTERING"
sun_el = math.radians(4.5)
view = (aim - cam_pos); view.z = 0; view.normalize()
view_az = math.atan2(view.y, view.x)
sun_az = view_az + math.radians(70)          # 화면 왼쪽 뒤에서 역광
sky.sun_elevation = sun_el
sky.sun_rotation = (math.pi / 2 - sun_az) % (2 * math.pi)
sky.air_density = 1.0; sky.aerosol_density = 2.2; sky.ozone_density = 1.0
sky.sun_intensity = 1.0
bg = world.node_tree.nodes["Background"]
bg.inputs["Strength"].default_value = 0.12
world.node_tree.links.new(sky.outputs["Color"], bg.inputs["Color"])

# ── 렌더 설정 ──────────────────────────────────────────────────────
scene.render.engine = "CYCLES"
cy = scene.cycles
cy.device = "CPU"; cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03
cy.use_denoising = True; cy.max_bounces = 6; cy.glossy_bounces = 3; cy.diffuse_bounces = 2
cy.transmission_bounces = 2; cy.caustics_reflective = False; cy.caustics_refractive = False
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass
scene.view_settings.exposure = 0.0
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = out
print("sun_rotation", math.degrees(sky.sun_rotation), "view_az", math.degrees(view_az))
import os
if os.environ.get("EXPORT_GLB"):
    # 웹용: 바다·카메라·조명을 빼고 함정과 레이더만 glTF로 내보낸다
    turret.rotation_euler = (0, 0, 0)
    for o in list(bpy.data.objects):
        if o.name in ("Ocean", "FarSea") or o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.export_scene.gltf(filepath=os.environ["EXPORT_GLB"], export_format="GLB", export_apply=True,
                              export_yup=True, export_cameras=False, export_lights=False)
else:
    bpy.ops.render.render(write_still=True)
