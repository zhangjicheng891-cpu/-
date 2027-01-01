# 深蓝漂流

第一人称东方沉城考古游戏。从家书出发，潜入传说中的水下古城「澜城」，刷开淤泥、收取拓片、解开机关，并修复出水文物。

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

城门、市坊、宫殿、钟楼与地宫的建筑由 Blender 程序化生成。鱼类、珊瑚与海藻仍使用已核验的 CC0 模型。

重新生成城建模型：

```bash
python3 scripts/blender/city_pbr.py
blender --background --python scripts/blender/build_city.py
```

Android / iOS / Windows / macOS 打包说明见 [`PACKAGING.md`](PACKAGING.md)。素材来源见 [`CREDITS_CC0.md`](CREDITS_CC0.md)。
