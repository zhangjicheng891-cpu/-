# 深蓝漂流

第一人称海底探索生存网页游戏。在沉睡的陨坑海域中采集、扫描、制造，修复救援信标。

## 运行

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

海底氛围、地形与大部分生物仍为程序化生成。英雄道具与部分生物使用 `public/models/*.glb`，加载失败时自动回退到程序化网格。

重新生成 Blender 英雄模型：

```bash
python3 scripts/blender/textures_pbr.py
blender --background --python scripts/blender/build_assets.py
```

把自制或从 Fab / Sketchfab / UE5 导出的同名 `.glb` 放进 `public/models/` 即可替换对应英雄资产。详见 `public/models/README.md`。

Android / iOS / Windows / macOS 打包、GitHub Actions 下载与签名说明见 [`PACKAGING.md`](PACKAGING.md)。
