# CC0 素材致谢（《深蓝漂流》v8 · 澜城考古）

本文件记录仍在使用的 **CC0-1.0 / Public Domain** 模型与贴图，以及本版本新增的项目内程序化资产。未从互联网另行下载未核验模型。许可证统一为 [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)。Poly Haven 贴图同时适用 [Poly Haven license](https://polyhaven.com/license)。

## 仍在使用的 CC0 环境与氛围生物

| 资产 | 来源 | 许可 | 用途 |
| --- | --- | --- | --- |
| `giant-manta-ray.glb` | [Innerscene](https://www.innerscene.com/tools/library/3d-parts) | CC0-1.0 | 城中远景蝠鲼，仅作氛围 |
| `barramundi-fish.glb` | [Khronos / Microsoft](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/BarramundiFish) | CC0-1.0 | 鱼群氛围 |
| `goldfish-set-three-fish.glb` | Innerscene | CC0-1.0 | 鱼群氛围 |
| `koi-set-three-fish.glb` | Innerscene | CC0-1.0 | 鱼群氛围 |
| `coral-brain-round.glb` | [Grab3D](https://grab3d.com/models/nature/coral-brain-round/) | CC0-1.0 | 附着在城墙上的脑珊瑚 |
| `coral-branch.glb` | [Grab3D](https://grab3d.com/models/nature/coral-branch/) | CC0-1.0 | 建筑表面鹿角珊瑚 |
| `coral-fan-purple.glb` | [Grab3D](https://grab3d.com/models/nature/coral-fan-purple/) | CC0-1.0 | 建筑表面海扇 |
| `coral-reef-cluster-light.glb` | [Grab3D](https://grab3d.com/models/nature/coral-reef-cluster/) | CC0-1.0 | 街巷礁丛 |
| `kelp-forest-cluster-light.glb` | [Grab3D](https://grab3d.com/models/nature/kelp-forest-cluster/) | CC0-1.0 | 墙根海藻 |
| `kelp-strand-tall.glb` | [Grab3D](https://grab3d.com/models/nature/kelp-strand-tall/) | CC0-1.0 | 高株海藻 |
| `seaweed.glb` | [Grab3D](https://grab3d.com/models/nature/seaweed/) | CC0-1.0 | 建筑表面海藻 |

Innerscene 模型版权声明（原文）：*Authored by Innerscene Corp (innerscene.com). Public domain: dedicated under CC0 1.0 Universal.*

仓库中仍保留部分旧版 CC0 掠食者与沉船文件，但 v8 运行时不再装载，以免回到深海迷航式的追逐节奏。

## Poly Haven 1K PBR 贴图

| 目录 | Poly Haven ID | 来源 | 许可 | 用途 |
| --- | --- | --- | --- | --- |
| `seabed_sand/` | [`coast_sand_01`](https://polyhaven.com/a/coast_sand_01) | Poly Haven | CC0-1.0 | 城址海床沙 |
| `basalt_rock/` | [`dark_rock_02`](https://polyhaven.com/a/dark_rock_02) | Poly Haven | CC0-1.0 | 陡坡岩石 |
| `lifepod_deck_plate/` | [`metal_plate_02`](https://polyhaven.com/a/metal_plate_02) | Poly Haven | CC0-1.0 | 保留备用金属板，运行时不再作为救生舱地板 |

## 本版本程序化资产（项目原创，非第三方下载）

由 `scripts/blender/build_city.py` 在 Blender 无头模式生成，PBR 由 `scripts/blender/city_pbr.py` 用 NumPy + Pillow 烘焙：风化石、铜绿青铜、朽漆木、残破琉璃瓦、灯笼纸、玉、青瓷。

`public/models/city/`：

- `hall_xieshan.glb`、`hall_wudian.glb`、`paifang.glb`、`city_wall.glb`、`stone_bridge.glb`
- `pagoda.glb`、`bell_tower.glb`、`palace_gate.glb`、`stone_lion.glb`、`stele.glb`
- `bronze_bell.glb`、`ding.glb`、`lantern.glb`、`diving_bell.glb`、`research_junk.glb`
- `bagua_ring.glb`、`bronze_mirror.glb`、`celadon_vase.glb`、`jade_bi.glb`
- `fragment_ding.glb`、`fragment_vase.glb`、`fragment_bi.glb`
- `restoration_table.glb`、`museum_shelf.glb`、`brush_tool.glb`、`compass_tool.glb`、`rubbing_kit.glb`、`roof_tile.glb`

旧版救生舱、扫描枪、制造台等英雄模型不再进入运行时装载清单。
