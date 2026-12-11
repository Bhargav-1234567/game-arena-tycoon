"""Build the playable avatar using the uploaded T-pose and the existing male rig.

Usage: python scripts/build_playable_avatar.py path/to/Untitled.glb
"""
import copy
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'public/assets/models/characters'
FORMATS = {5123: 'H', 5125: 'I', 5126: 'f'}
COMPONENTS = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + size]), bytearray(data[28 + size:])


def read_accessor(doc, data, index):
    access = doc['accessors'][index]
    view = doc['bufferViews'][access['bufferView']]
    fmt = struct.Struct('<' + FORMATS[access['componentType']] * COMPONENTS[access['type']])
    start = view.get('byteOffset', 0) + access.get('byteOffset', 0)
    stride = view.get('byteStride', fmt.size)
    return [fmt.unpack_from(data, start + i * stride) for i in range(access['count'])]


def smooth(value, low, high):
    t = max(0, min(1, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def fit_vertex(vertex):
    x, y, z = vertex
    side = math.copysign(1, x)
    arm = smooth(abs(x), .22, .39) * smooth(y, .32, .45)
    reach = abs(x) - .245
    standing = (x * .77, (y + .9020378) * .958, (z + .039) * .88)
    # Rotate the sculpted cross section around a continuous shoulder-to-wrist
    # centerline. Preserve its natural taper through the elbow and fingers.
    shoulder_to_elbow = smooth(abs(x), .245, .56)
    elbow_to_wrist = smooth(abs(x), .56, .81)
    arm_center_x = .169 + .074 * shoulder_to_elbow + .017 * elbow_to_wrist
    arm_center_z = -.004 + .022 * shoulder_to_elbow + .020 * elbow_to_wrist
    palm = smooth(abs(x), .76, .84)
    biceps = .16 * smooth(abs(x), .32, .43) * (1 - smooth(abs(x), .48, .58))
    dropped = (side * (arm_center_x + (y - .512) * (.91 + .08 * palm + biceps)),
               1.369 - reach * .87 + (y - .512) * .11,
               arm_center_z + (z + .073) * (.86 - .06 * palm + biceps))
    return tuple(a + (b - a) * arm for a, b in zip(standing, dropped))


def weights(vertex):
    x, y, _ = vertex
    side = 'L' if x < 0 else 'R'
    arm = smooth(abs(x), .23, .39) * smooth(y, .34, .46)
    if y < -.07:
        shin = smooth(-y, .36, .50)
        foot = smooth(-y, .76, .86)
        return [(f'Thigh.{side}', 1 - shin), (f'Shin.{side}', shin - foot), (f'Foot.{side}', foot)]
    spine = smooth(y, -.07, .25)
    chest = smooth(y, .25, .49)
    neck = smooth(y, .55, .65)
    head = smooth(y, .65, .71)
    chain = [('Hips', 1 - spine), ('Spine', spine - chest), ('Chest', chest - neck),
             ('Neck', neck - head), ('Head', head)]
    if arm:
        chain = [(name, weight * (1 - arm)) for name, weight in chain]
        reach = abs(x)
        forearm = smooth(reach, .51, .61)
        hand = smooth(reach, .77, .85)
        chain.extend([(f'UpperArm.{side}', arm * (1 - forearm)),
                      (f'Forearm.{side}', arm * (forearm - hand)), (f'Hand.{side}', arm * hand)])
    return chain


def surface(x, y, z):
    if y > .782 - .041 * (1 - smooth(z, -.10, .039)):
        return 'Hair'
    if y > .615 or (abs(x) > .39 and y > .34):
        return 'Skin'
    if y > .008:
        return 'Cotton'
    return 'Shoe' if y < -.81 else 'Denim'


def build(source):
    doc, binary = read_glb(MODELS / 'original/customer_aarav_game.glb')
    source_doc, source_binary = read_glb(source)
    primitive = source_doc['meshes'][0]['primitives'][0]
    vertices = read_accessor(source_doc, source_binary, primitive['attributes']['POSITION'])
    indices = [i for (i,) in read_accessor(source_doc, source_binary, primitive['indices'])]
    joints = {doc['nodes'][node]['name']: index for index, node in enumerate(doc['skins'][0]['joints'])}

    def append_accessor(rows, component, kind, target):
        binary.extend(b'\0' * (-len(binary) % 4))
        start = len(binary)
        fmt = struct.Struct('<' + FORMATS[component] * COMPONENTS[kind])
        for row in rows:
            binary.extend(fmt.pack(*row))
        view = len(doc['bufferViews'])
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': start, 'byteLength': len(binary) - start, 'target': target})
        accessor = {'bufferView': view, 'componentType': component, 'count': len(rows), 'type': kind}
        if kind == 'VEC3':
            axes = list(zip(*rows))
            accessor.update(min=list(map(min, axes)), max=list(map(max, axes)))
        doc['accessors'].append(accessor)
        return len(doc['accessors']) - 1

    root = doc['nodes'][0]
    extras = root['extras']['customHuman']
    extras['id'] = 'playable_custom'
    extras['appearanceOptions'].update(hair=['side_part', 'crop', 'quiff'], top=['tshirt', 'raglan'],
                                       bottoms=['jeans', 'joggers'], shoes=['sneakers'])
    extras['appearanceOptions'].update(headwear=['none', 'headphones'], neckwear=['none'])
    extras['defaultAppearance'].update(hair='side_part', top='tshirt')
    doc['scenes'][0]['extras'] = copy.deepcopy(root['extras'])
    root['name'] = 'playable_custom'
    root['children'] = [index for index in root['children'] if index != 1 and
                        doc['nodes'][index].get('extras', {}).get('customAppearance', {}).get('slot')
                        not in {'top', 'bottoms', 'shoes', 'hair', 'neckwear'} and
                        doc['nodes'][index]['name'] not in {'headwear_beanie', 'headwear_baseball_cap'}]

    faces = {name: [] for name in ('Skin', 'Cotton', 'Denim', 'Shoe', 'Hair')}
    for i in range(0, len(indices), 3):
        triangle = indices[i:i + 3]
        centroid = tuple(sum(vertices[index][axis] for index in triangle) / 3 for axis in range(3))
        faces[surface(*centroid)].append(triangle)

    fitted = [fit_vertex(v) for v in vertices]
    normals = [[0., 0., 0.] for _ in vertices]
    for a, b, c in zip(indices[::3], indices[1::3], indices[2::3]):
        u = [fitted[b][i] - fitted[a][i] for i in range(3)]
        v = [fitted[c][i] - fitted[a][i] for i in range(3)]
        cross = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
        for idx in (a, b, c):
            for i in range(3):
                normals[idx][i] += cross[i]
    normals = [tuple(n / (math.hypot(*normal) or 1) for n in normal) for normal in normals]

    def make_part(name, surfaces, option=None, rise=0):
        parts = []
        colors = {'Skin': [.56, .33, .21, 1], 'Hair': [.05, .028, .018, 1],
                  'Cotton': [.09, .26, .34, 1], 'Denim': [.08, .11, .17, 1], 'Shoe': [.07, .08, .09, 1]}
        for material in surfaces:
            triangles = faces[material]
            used = list(dict.fromkeys(index for face in triangles for index in face))
            remap = {index: i for i, index in enumerate(used)}
            points, joint_values, weight_values = [], [], []
            for i in used:
                x, y, z = fitted[i]
                # Preserve the scalp boundary while varying the crown silhouette.
                sx, sy, _ = vertices[i]
                if option == ('top', 'raglan'):
                    fullness = smooth(sy, .035, .14) * (1 - smooth(sy, .31, .46)) * (1 - smooth(abs(sx), .20, .38))
                    x, z = x * (1 + .12 * fullness), z * (1 + .18 * fullness)
                if option == ('bottoms', 'joggers'):
                    taper = smooth(-sy, .32, .59) * (1 - smooth(-sy, .70, .80))
                    axis = math.copysign(.116, x)
                    x, z = x + (axis - x) * .14 * taper, z * (1 - .18 * taper)
                points.append((x, y + rise * smooth(sy, .827, .907), z))
                selected = sorted(weights(vertices[i]), key=lambda pair: pair[1], reverse=True)[:4]
                selected += [('Hips', 0)] * (4 - len(selected))
                total = sum(w for _, w in selected)
                joint_values.append(tuple(joints[j] for j, _ in selected))
                weight_values.append(tuple(w / total for _, w in selected))
            material_index = len(doc['materials'])
            doc['materials'].append({'name': material, 'pbrMetallicRoughness': {
                'baseColorFactor': colors[material], 'metallicFactor': 0, 'roughnessFactor': .78}})
            parts.append({'attributes': {
                'POSITION': append_accessor(points, 5126, 'VEC3', 34962),
                'NORMAL': append_accessor([normals[i] for i in used], 5126, 'VEC3', 34962),
                'JOINTS_0': append_accessor(joint_values, 5123, 'VEC4', 34962),
                'WEIGHTS_0': append_accessor(weight_values, 5126, 'VEC4', 34962)},
                'indices': append_accessor([(remap[i],) for face in triangles for i in face], 5123, 'SCALAR', 34963),
                'material': material_index})
        node = {'name': name, 'skin': 0, 'mesh': len(doc['meshes'])}
        if option:
            slot, choice = option
            node['extras'] = {'customAppearance': {'slot': slot, 'option': choice}}
        doc['meshes'].append({'name': name, 'primitives': parts})
        root['children'].append(len(doc['nodes']))
        doc['nodes'].append(node)

    make_part('playable_body', ['Skin'])
    for option in ['tshirt', 'raglan']:
        make_part('playable_top_' + option, ['Cotton'], ('top', option))
    for option in ['jeans', 'joggers']:
        make_part('playable_bottoms_' + option, ['Denim'], ('bottoms', option))
    make_part('playable_shoes', ['Shoe'], ('shoes', 'sneakers'))
    for option, rise in [('side_part', .017), ('crop', 0), ('quiff', .037)]:
        make_part('playable_hair_' + option, ['Hair'], ('hair', option), rise)

    # Refit the headset to the uploaded model's wider crown.
    headset = next(doc['nodes'][i] for i in root['children']
                   if doc['nodes'][i]['name'] == 'headwear_headphones')
    for primitive in doc['meshes'][headset['mesh']]['primitives']:
        attributes = primitive['attributes']
        source_positions = read_accessor(doc, binary, attributes['POSITION'])
        points = [(x * 1.15, y + .075 * smooth(y, 1.61, 1.75), z - .014)
                  for x, y, z in source_positions]
        attributes['POSITION'] = append_accessor(points, 5126, 'VEC3', 34962)

    # Place small faceted features over the sculpted face. Sample its depth at
    # each outline point so the details follow the curvature from above.
    face_vertices = [v for v in vertices if .67 < v[1] < .79 and v[2] > .035]
    face_parts = []
    for name, color, shapes in [
        ('EyeWhite', [.86, .79, .69, 1], [(.049, .739, .018, .008, .003)]),
        ('Iris', [.072, .042, .023, 1], [(.047, .740, .007, .007, .005)]),
        ('Pupil', [.016, .011, .009, 1], [(.047, .740, .0035, .005, .007)]),
        ('Catchlight', [.95, .93, .86, 1], [(.045, .7427, .0018, .0018, .008)]),
        ('Hair', [.05, .028, .018, 1], [(.049, .757, .022, .0045, .004)]),
    ]:
        points, faces = [], []
        for side in [-1, 1]:
            for center_x, center_y, rx, ry, lift in shapes:
                start = len(points)
                for i in range(9):
                    angle = (i - 1) * math.tau / 8
                    dx = 0 if i == 0 else math.cos(angle) * rx
                    dy = 0 if i == 0 else math.sin(angle) * ry
                    if name == 'Hair':
                        dy -= dx * .22
                    x, y = side * (center_x + dx), center_y + dy
                    nearest = sorted(face_vertices,
                                     key=lambda v: (v[0] - x)**2 + (v[1] - y)**2)[:12]
                    depth = max(v[2] for v in nearest)
                    points.append(fit_vertex((x, y, depth + lift)))
                for i in range(8):
                    a, b = start + 1 + i, start + 1 + (i + 1) % 8
                    faces.extend([(start,), (a,), (b,)] if side > 0 else [(start,), (b,), (a,)])
        material_index = len(doc['materials'])
        doc['materials'].append({'name': name, 'pbrMetallicRoughness': {
            'baseColorFactor': color, 'metallicFactor': 0, 'roughnessFactor': .82}})
        face_parts.append({'attributes': {
            'POSITION': append_accessor(points, 5126, 'VEC3', 34962),
            'NORMAL': append_accessor([(0, 0, 1)] * len(points), 5126, 'VEC3', 34962),
            'JOINTS_0': append_accessor([(joints['Head'], 0, 0, 0)] * len(points), 5123, 'VEC4', 34962),
            'WEIGHTS_0': append_accessor([(1, 0, 0, 0)] * len(points), 5126, 'VEC4', 34962)},
            'indices': append_accessor(faces, 5123, 'SCALAR', 34963), 'material': material_index})
    doc['meshes'].append({'name': 'playable_face_details', 'primitives': face_parts})
    root['children'].append(len(doc['nodes']))
    doc['nodes'].append({'name': 'playable_face_details', 'mesh': len(doc['meshes']) - 1, 'skin': 0})

    doc['buffers'][0]['byteLength'] = len(binary)
    payload = json.dumps(doc, separators=(',', ':')).encode()
    payload += b' ' * (-len(payload) % 4)
    output = struct.pack('<4sII', b'glTF', 2, 28 + len(payload) + len(binary))
    output += struct.pack('<I4s', len(payload), b'JSON') + payload
    output += struct.pack('<I4s', len(binary), b'BIN\0') + binary
    (MODELS / 'playable-custom.glb').write_bytes(output)


if __name__ == '__main__':
    build(Path(sys.argv[1]))
