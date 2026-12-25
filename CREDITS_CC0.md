# CC0 素材致谢（《深蓝漂流》v7）

本文件记录 Phase 4 集成的 **CC0-1.0 / Public Domain** 高精度模型与 Poly Haven PBR 贴图。来源、许可证与原始三角面/字节数按接入时核验的交付清单记录；优化后三角面与字节数已对照仓库内实际文件复核。未从互联网另行下载未核验模型。

许可证统一为 [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)。Poly Haven 贴图同时适用 [Poly Haven license](https://polyhaven.com/license)。

优化流程：`@gltf-transform/cli` weld → flatten → join → simplify → resize → JPEG。本次交付的 CC0 `.glb` 与保留的 v5 `public/models/*.glb` 均为未压缩 glTF binary，文件内不含 Meshopt / Draco 扩展。程序核验 30 个 GLB 均未使用 `KHR_draco_mesh_compression` 后，已移除 `public/draco/` 解码器与加载器中的 `DRACOLoader` 路径。

前向轴在接入前用轴向预览核对：头朝向已旋转到 Three.js `lookAt` 的 **-Z**，模型保持 **+Y** 向上。

## 英雄生物 / 鱼类

| 资产 | 来源 | 许可 | 原始 tris / 大小 | 优化后 tris / 大小 | 原生前向 | 动画 |
| --- | --- | --- | --- | --- | --- | --- |
| `plesiosaur-light.glb` | [Grab3D](https://grab3d.com/models/creatures/plesiosaur/) | CC0-1.0 | 82,477 / 2.29 MB | 19,793 / 808,260 B | +Z（原生仰颈，运行时俯仰至水平游姿） | 脊柱/颈/尾/鳍正弦游动 + 深海青绿染色 + 生物荧光 |
| `great-white-shark.glb` | [Innerscene](https://www.innerscene.com/tools/library/3d-parts) | CC0-1.0 | 65,688 / 3.52 MB | 18,610 / 959,824 B | +X | 尾部正弦摆动 |
| `giant-manta-ray.glb` | Innerscene | CC0-1.0 | 62,572 / 3.46 MB | 18,770 / 935,680 B | +X | 翼尖正弦拍动；保留 `KHR_materials_specular` + `KHR_materials_ior` |
| `humpback-whale.glb` | Innerscene | CC0-1.0 | 62,952 / 4.77 MB | 19,400 / 1,118,132 B | +X（眼位在 +X，游戏内头朝 −Z） | 尾部起伏 |
| `orca-light.glb` | [Grab3D](https://grab3d.com/models/animals/orca/) | CC0-1.0 | 33,962 / 1.01 MB | 15,281 / 585,884 B | +Z | 尾部正弦摆动 |
| `common-octopus.glb` | Innerscene | CC0-1.0 | 74,320 / 5.82 MB | 17,218 / 1,121,144 B | +Z | 外套膜轻脉冲 |
| `barramundi-fish.glb` | [Khronos / Microsoft](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/BarramundiFish) | CC0-1.0 | 3,864 / 1.37 MB | 3,284 / 238,272 B | +Z | 尾鳍正弦摆动 |
| `goldfish-set-three-fish.glb` | Innerscene | CC0-1.0 | 43,188 / 1.27 MB | 5,425 / 212,064 B | −X | 保留三鱼编队 + 尾摆；跳过会误删贴图的 prune |
| `koi-set-three-fish.glb` | Innerscene | CC0-1.0 | 43,908 / 1.35 MB | 5,460 / 236,292 B | −X | 保留三鱼编队 + 尾摆；跳过会误删贴图的 prune |

Innerscene 模型版权声明（原文）：*Authored by Innerscene Corp (innerscene.com). Public domain: dedicated under CC0 1.0 Universal.*

## 环境模型

| 资产 | 来源 | 许可 | 原始 tris / 大小 | 优化后 tris / 大小 | 用途 |
| --- | --- | --- | --- | --- | --- |
| `coral-brain-round.glb` | [Grab3D](https://grab3d.com/models/nature/coral-brain-round/) | CC0-1.0 | 16,372 / 1.20 MB | 8,368 / 461,304 B | 浅滩脑珊瑚 |
| `coral-branch.glb` | [Grab3D](https://grab3d.com/models/nature/coral-branch/) | CC0-1.0 | 10,800 / 0.73 MB | 5,400 / 253,600 B | 鹿角珊瑚 |
| `coral-fan-purple.glb` | [Grab3D](https://grab3d.com/models/nature/coral-fan-purple/) | CC0-1.0 | 16,800 / 1.11 MB | 7,428 / 384,756 B | 紫色海扇 |
| `coral-reef-cluster-light.glb` | [Grab3D](https://grab3d.com/models/nature/coral-reef-cluster/) | CC0-1.0 | 15,989 / 0.88 MB | 9,429 / 535,560 B | 混合礁丛 |
| `kelp-forest-cluster-light.glb` | [Grab3D](https://grab3d.com/models/nature/kelp-forest-cluster/) | CC0-1.0 | 12,146 / 0.70 MB | 6,327 / 390,640 B | 海藻丛，基部锚定摇摆 |
| `kelp-strand-tall.glb` | [Grab3D](https://grab3d.com/models/nature/kelp-strand-tall/) | CC0-1.0 | 10,192 / 0.83 MB | 5,604 / 308,780 B | 高株海藻 |
| `seaweed.glb` | [Grab3D](https://grab3d.com/models/nature/seaweed/) | CC0-1.0 | 13,792 / 0.98 MB | 6,206 / 311,332 B | 海藻叶丛 |
| `sea-rock-arch-light.glb` | [Grab3D](https://grab3d.com/models/nature/sea-rock-arch/) | CC0-1.0 | 16,641 / 0.88 MB | 9,953 / 682,000 B | 沉入海床的岩拱地标 |
| `underwater-rock-pillar-light.glb` | [Grab3D](https://grab3d.com/models/nature/underwater-rock-pillar/) | CC0-1.0 | 15,264 / 0.89 MB | 9,299 / 699,684 B | 替换悬浮灰柱，深埋海床 |
| `shipwreck-light.glb` | [Grab3D](https://grab3d.com/models/props/shipwreck/) | CC0-1.0 | 12,122 / 0.81 MB | 6,061 / 628,336 B | 沉船地标 |
| `sunken-ship-bow-light.glb` | [Grab3D](https://grab3d.com/models/props/sunken-ship-bow/) | CC0-1.0 | 16,802 / 0.93 MB | 7,320 / 632,400 B | 船艏残骸地标 |

环境模型均 **+Y** 向上，底座落在 `y = 0`，运行时按 `terrainHeight` 下沉约 4–28% 高度，避免悬浮。

## Poly Haven 1K PBR 贴图

| 目录 | Poly Haven ID | 来源 | 许可 | 原始大小 | 优化后大小 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `seabed_sand/` | [`coast_sand_01`](https://polyhaven.com/a/coast_sand_01) | Poly Haven | CC0-1.0 | 3.15 MB | 1,053,446 B | 海床沙：albedo / normal / roughness / ARM，双尺度抗 tiling + 平滑域扭曲焦散 |
| `basalt_rock/` | [`dark_rock_02`](https://polyhaven.com/a/dark_rock_02) | Poly Haven | CC0-1.0 | 2.79 MB | 869,245 B | 陡坡三平面玄武岩 |
| `lifepod_deck_plate/` | [`metal_plate_02`](https://polyhaven.com/a/metal_plate_02) | Poly Haven | CC0-1.0 | 2.80 MB | 889,037 B | 救生舱地板金属板 |

压缩：albedo / roughness / ARM 为 JPEG q85；normal 为高质量 JPEG。

## 继续保留的 v5 Blender 英雄资产

以下仍为项目内 Blender 程序化英雄资产，不属于本次 CC0 下载包：

- `lifepod_hull.glb`、`scanner_tool.glb`、`thermal_vent.glb`
- `fabricator.glb`、`console.glb`、`storage_locker.glb`、`lifepod_interior_props.glb`
- `jellyfish.glb`、`stalker.glb`、`wreckage_pod.glb`

v5 串珠胶囊 `leviathan.glb` 已由 CC0 `plesiosaur-light.glb` 替换，不再随包发布。

## 体积汇总（优化后）

- `public/models/cc0/`：11,503,944 bytes（10.97 MiB）
- 保留的 v5 `public/models/*.glb`：6,004,128 bytes（5.73 MiB）
- `public/textures/cc0/`：2,811,728 bytes（2.68 MiB）
- 模型 + 贴图合计：20,319,800 bytes（19.38 MiB；目标 12–22 MB，上限 30 MB）
- 生产构建 `dist/`：21,207,987 bytes（约 20.23 MiB），已去掉 `draco/` 解码器与打包进 JS 的 decoder 副本。Phase 4 的 `dist/` 为 23,233,625 bytes。
