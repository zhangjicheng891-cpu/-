"""Shared helpers for headless Blender hero-asset builds."""

from __future__ import annotations

import math
import os
from typing import Iterable, Sequence

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "models")


def ensure_out_dir() -> str:
    os.makedirs(OUT_DIR, exist_ok=True)
    return OUT_DIR


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8


def _principled(mat: bpy.types.Material) -> bpy.types.Node:
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        out = nodes.get("Material Output") or nodes.new("ShaderNodeOutputMaterial")
        mat.node_tree.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return bsdf


def make_material(
    name: str,
    color: Sequence[float],
    *,
    metallic: float = 0.0,
    roughness: float = 0.45,
    emission: Sequence[float] | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
    transmission: float = 0.0,
    ior: float = 1.45,
    coat: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    bsdf = _principled(mat)
    bsdf.inputs["Base Color"].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["IOR"].default_value = ior
    bsdf.inputs["Alpha"].default_value = alpha
    bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 0.999 or transmission > 0.01:
        mat.blend_method = "BLEND"
        mat.shadow_method = "HASHED"
        mat.use_backface_culling = False
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
    else:
        mat.blend_method = "OPAQUE"
        mat.use_backface_culling = True
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "DITHERED"
        bsdf.inputs["Alpha"].default_value = 1.0
    return mat


def _load_image(path: str, non_color: bool) -> bpy.types.Image:
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_pbr_material(
    name: str,
    maps: dict[str, str],
    *,
    metallic: float = 0.5,
    roughness: float = 0.45,
    emission_strength: float = 0.0,
    tint: Sequence[float] = (1.0, 1.0, 1.0),
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = 1.0

    def tex_node(path: str, non_color: bool, loc: tuple[float, float]) -> bpy.types.Node:
        node = nodes.new("ShaderNodeTexImage")
        node.image = _load_image(path, non_color)
        node.location = loc
        return node

    if maps.get("albedo"):
        albedo = tex_node(maps["albedo"], False, (-720, 280))
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = (tint[0], tint[1], tint[2], 1.0)
        links.new(albedo.outputs["Color"], mix.inputs["A"])
        links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (tint[0], tint[1], tint[2], 1.0)

    if maps.get("roughness"):
        rough = tex_node(maps["roughness"], True, (-720, 40))
        links.new(rough.outputs["Color"], bsdf.inputs["Roughness"])
    if maps.get("metallic"):
        metal = tex_node(maps["metallic"], True, (-720, -160))
        links.new(metal.outputs["Color"], bsdf.inputs["Metallic"])
    if maps.get("normal"):
        ntex = tex_node(maps["normal"], True, (-720, -380))
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.location = (-420, -380)
        nmap.inputs["Strength"].default_value = 1.15
        links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    emit_path = maps.get("emissive")
    emit_useful = bool(emit_path) and emission_strength > 0.0 and os.path.getsize(emit_path) > 2500
    if emit_useful:
        emit = tex_node(emit_path, False, (-720, 520))
        links.new(emit.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    mat.blend_method = "OPAQUE"
    mat.use_backface_culling = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    return mat


def assign_material(obj: bpy.types.Object, mat: bpy.types.Material) -> None:
    if obj.data is None:
        return
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def link(obj: bpy.types.Object) -> bpy.types.Object:
    col = bpy.context.scene.collection
    if obj.name not in col.objects:
        col.objects.link(obj)
    return obj


def new_mesh_object(name: str, mesh: bpy.types.Mesh) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, mesh)
    return link(obj)


def set_active(obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_transforms(obj: bpy.types.Object) -> None:
    set_active(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def shade_smooth(obj: bpy.types.Object, angle_deg: float = 40.0) -> None:
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    for poly in mesh.polygons:
        poly.use_smooth = True
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    try:
        set_active(obj)
        bpy.ops.object.shade_smooth()
    except Exception:
        pass


def add_bevel(obj: bpy.types.Object, width: float = 0.012, segments: int = 3, angle: float = 30.0) -> None:
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle)
    mod.harden_normals = False


def add_subsurf(obj: bpy.types.Object, levels: int = 2) -> None:
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    mod.subdivision_type = "CATMULL_CLARK"


def add_displace(obj: bpy.types.Object, strength: float, size: float = 0.45, name: str = "Displace") -> None:
    tex = bpy.data.textures.new(name + "Tex", "CLOUDS")
    tex.noise_scale = size
    tex.noise_depth = 2
    mod = obj.modifiers.new(name, "DISPLACE")
    mod.texture = tex
    mod.strength = strength
    mod.mid_level = 0.5


def apply_modifiers(obj: bpy.types.Object) -> None:
    set_active(obj)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass


def uv_unwrap(obj: bpy.types.Object) -> None:
    if obj.type != "MESH":
        return
    set_active(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    try:
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.018)
    except Exception:
        bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")


def paint_vertex_colors(obj: bpy.types.Object, color_fn) -> None:
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    attr = mesh.color_attributes.get("Col")
    if attr is None:
        attr = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    for i, vert in enumerate(mesh.vertices):
        c = color_fn(vert.co, vert.normal)
        attr.data[i].color = (c[0], c[1], c[2], 1.0)


def cube(name: str, size: Sequence[float], loc: Sequence[float] = (0, 0, 0), rot: Sequence[float] = (0, 0, 0)) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    apply_transforms(obj)
    return obj


def cylinder(
    name: str,
    radius: float,
    depth: float,
    loc: Sequence[float] = (0, 0, 0),
    rot: Sequence[float] = (0, 0, 0),
    verts: int = 24,
    radius2: float | None = None,
) -> bpy.types.Object:
    if radius2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(
            vertices=verts, radius1=radius, radius2=radius2, depth=depth, location=loc, rotation=rot
        )
    obj = bpy.context.active_object
    obj.name = name
    return obj


def uv_sphere(
    name: str,
    radius: float,
    loc: Sequence[float] = (0, 0, 0),
    segments: int = 24,
    rings: int = 16,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    return obj


def torus(
    name: str,
    major: float,
    minor: float,
    loc: Sequence[float] = (0, 0, 0),
    rot: Sequence[float] = (0, 0, 0),
    major_seg: int = 28,
    minor_seg: int = 12,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    return obj


def cone(
    name: str,
    radius: float,
    depth: float,
    loc: Sequence[float] = (0, 0, 0),
    rot: Sequence[float] = (0, 0, 0),
    verts: int = 16,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=radius, radius2=0.0, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return obj


def empty(name: str, loc: Sequence[float] = (0, 0, 0)) -> bpy.types.Object:
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    return link(obj)


def parent(child: bpy.types.Object, parent_obj: bpy.types.Object) -> None:
    child.parent = parent_obj
    child.matrix_parent_inverse = parent_obj.matrix_world.inverted()


def join_objects(name: str, objects: Iterable[bpy.types.Object]) -> bpy.types.Object:
    objs = [o for o in objects if o and o.type == "MESH"]
    if not objs:
        raise RuntimeError(f"nothing to join for {name}")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    return joined


def curve_tube(
    name: str,
    points: Sequence[Sequence[float]],
    radius: float,
    *,
    resolution: int = 8,
    bevel_res: int = 3,
    taper: Sequence[float] | None = None,
) -> bpy.types.Object:
    curve = bpy.data.curves.new(name + "Curve", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = resolution
    curve.bevel_depth = radius
    curve.bevel_resolution = bevel_res
    curve.fill_mode = "FULL"
    spline = curve.splines.new("BEZIER")
    spline.bezier_points.add(len(points) - 1)
    for i, p in enumerate(points):
        bp = spline.bezier_points[i]
        bp.co = Vector(p)
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
        if taper is not None:
            bp.radius = taper[min(i, len(taper) - 1)]
        else:
            t = i / max(1, len(points) - 1)
            bp.radius = 1.0 - t * 0.82
    obj = bpy.data.objects.new(name, curve)
    link(obj)
    set_active(obj)
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.active_object
    mesh_obj.name = name
    return mesh_obj


def deform_mesh(obj: bpy.types.Object, fn) -> None:
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    for v in bm.verts:
        fn(v)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def recalc_normals(obj: bpy.types.Object) -> None:
    if obj.type != "MESH" or obj.data is None:
        return
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def triangulate(obj: bpy.types.Object) -> None:
    if obj.type != "MESH" or obj.data is None:
        return
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def finish_object(obj: bpy.types.Object, mat: bpy.types.Material | None = None, unwrap: bool = True) -> bpy.types.Object:
    apply_modifiers(obj)
    recalc_normals(obj)
    if mat is not None:
        assign_material(obj, mat)
    shade_smooth(obj)
    if unwrap:
        uv_unwrap(obj)
    triangulate(obj)
    recalc_normals(obj)
    return obj


def triangle_count() -> int:
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or obj.data is None:
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        total += len(mesh.loop_triangles)
    return total


def export_glb(filename: str) -> str:
    ensure_out_dir()
    path = os.path.join(OUT_DIR, filename)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_jpeg_quality=86,
        export_colors=True,
        export_yup=True,
        export_cameras=False,
        export_extras=True,
        use_selection=False,
        use_visible=True,
        export_draco_mesh_compression_enable=False,
    )
    return path


def look_at(obj: bpy.types.Object, target: Sequence[float]) -> None:
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def rot_x(deg: float) -> tuple[float, float, float]:
    return (math.radians(deg), 0.0, 0.0)


def rot_y(deg: float) -> tuple[float, float, float]:
    return (0.0, math.radians(deg), 0.0)


def rot_z(deg: float) -> tuple[float, float, float]:
    return (0.0, 0.0, math.radians(deg))
