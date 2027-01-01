export interface Inscription {
  id: string
  title: string
  district: string
  text: string
  clue?: string
  x: number
  z: number
}

export const INSCRIPTIONS: Inscription[] = [
  {
    id: 'gate-stele',
    title: '瓮城门额',
    district: '城门与瓮城',
    text: '澜城旧额：潮落三更，门向乾、离、坎。非其序者，石环不转。',
    clue: '城门三环：外乾、中离、内坎。',
    x: 0,
    z: 14,
  },
  {
    id: 'lion-base',
    title: '石狮座铭',
    district: '城门与瓮城',
    text: '左狮守市，右狮守庙。淤泥覆其爪，先刷后读。',
    x: -6.5,
    z: 10,
  },
  {
    id: 'market-wall',
    title: '市坊界碑',
    district: '市坊街巷',
    text: '东市卖瓷，西市铸钟。桥下青瓷碎片，可还于修复案。',
    x: -8,
    z: -16,
  },
  {
    id: 'bridge-rail',
    title: '拱桥栏板',
    district: '市坊街巷',
    text: '桥通钟楼。钟鸣之序，见钟楼壁画：徵、宫、羽、商、角。',
    clue: '编钟顺序：徵 → 宫 → 羽 → 商 → 角。',
    x: 4,
    z: -28,
  },
  {
    id: 'tower-mural',
    title: '钟楼壁画',
    district: '藏经阁钟楼',
    text: '五音列于壁：徵为火，宫为土，羽为水，商为金，角为木。击之如其序，楼门自开。',
    clue: '编钟：徵宫羽商角。',
    x: 34,
    z: -36,
  },
  {
    id: 'palace-screen',
    title: '太庙影壁',
    district: '水下宫殿',
    text: '铜镜三面，光归中印。镜面向日则明，背日则晦。',
    clue: '旋转铜镜，使光束落到殿印。',
    x: 0,
    z: -54,
  },
  {
    id: 'palace-ding',
    title: '殿前鼎铭',
    district: '水下宫殿',
    text: '鼎分三足两耳。足在淤中，耳在阶侧。合之，方可陈于架。',
    x: 6,
    z: -68,
  },
  {
    id: 'tomb-epitaph',
    title: '地宫墓志',
    district: '地宫',
    text: '澜城非沉于战，乃沉于潮。守城者以玉璧封水脉，后人当以礼启之，勿以力夺。',
    x: 0,
    z: -92,
  },
]

export const INTRO_CARDS = [
  {
    eyebrow: '家书 · 其一',
    title: '潮声里的名字',
    body: '祖父临终留下半页日记：东海之下有一座城，名曰澜城。城未毁于兵火，而没于一夜大潮。',
  },
  {
    eyebrow: '家书 · 其二',
    title: '不是逃难，是寻访',
    body: '你不是来求生的潜水者。你带着软毛刷、拓包与风水盘，要从淤泥里读回一座城的名字。',
  },
  {
    eyebrow: '家书 · 其三',
    title: '考古船已下锚',
    body: '漆木船坞泊在城北。潜水钟的气量与灯油会慢慢消耗，回到船上即可补满。真正要解开的，是城门、编钟与铜镜。',
  },
  {
    eyebrow: '下潜',
    title: '澜城在雾里',
    body: '先刷开瓮城石碑，再取拓片。日志会记下你读到的每一个字。城在等一个肯弯腰的人。',
  },
]

export const ENDING_TEXT =
  '地宫石印退去。玉璧归位，水脉不再吞城。日记最后一行终于可读：澜城沉了，名字还在。你把修复好的鼎、瓷与璧陈于船坞架上，潮声像一声迟到的回答。'
