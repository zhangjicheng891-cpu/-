export interface Inscription {
  id: string
  title: string
  district: string
  text: string
  clue?: string
  flavor: string
  x: number
  z: number
}

export const INSCRIPTIONS: Inscription[] = [
  {
    id: 'gate-stele',
    title: '瓮城门额',
    district: '瓮城城门',
    text: '澜城门额：潮落三更，开闸之序外乾、中离、内坎。非其序者，石环不转。此城以潮为门。',
    clue: '城门三环：外乾、中离、内坎。',
    flavor: '门额上的潮时刻痕还在，像一份没人再执行的值班簿。',
    x: 0,
    z: 14,
  },
  {
    id: 'lion-base',
    title: '石狮座铭',
    district: '瓮城城门',
    text: '左狮守市，右狮守庙。裴衡题：淤能掩字，不能掩潮。先刷后读。',
    flavor: '石狮爪下压着旧印泥，守潮官的名字只剩一半。',
    x: -6.5,
    z: 10,
  },
  {
    id: 'market-wall',
    title: '市坊界碑',
    district: '市坊街巷',
    text: '东市卖龙泉青瓷，西市铸钟。顾汀兰记：桥下瓷可碎，名不可弃。残片请还于修复案。',
    flavor: '界碑背面有一行小字，是瓷铺女儿匆忙写下的。',
    x: -8,
    z: -16,
  },
  {
    id: 'bridge-rail',
    title: '拱桥栏板',
    district: '市坊街巷',
    text: '桥通钟楼。闻砧刻：钟鸣之序不可乱，见壁画——徵、宫、羽、商、角。',
    clue: '编钟顺序：徵 → 宫 → 羽 → 商 → 角。',
    flavor: '栏板上有锤痕，像铸钟匠走前又敲了一下。',
    x: 4,
    z: -28,
  },
  {
    id: 'tower-mural',
    title: '钟楼壁画',
    district: '藏经阁钟楼',
    text: '潮祭五音：徵为火，宫为土，羽为水，商为金，角为木。先定城，后顺潮。击之如其序，楼门自开。',
    clue: '编钟：徵宫羽商角。',
    flavor: '壁画颜色淡了，五音的位置还清楚。',
    x: 34,
    z: -36,
  },
  {
    id: 'palace-screen',
    title: '太庙影壁',
    district: '太庙宫殿',
    text: '铜镜三面，本为测潮光路。光归中印，则潮位可读。镜面向明则开，背明则闭。',
    clue: '旋转铜镜，使光束落到殿中潮印。',
    flavor: '影壁后的甬道通向后寝，灰尘里有铜锈味。',
    x: 0,
    z: -54,
  },
  {
    id: 'palace-ding',
    title: '殿前鼎铭',
    district: '太庙宫殿',
    text: '潮祭用鼎，三足两耳。足在淤中，耳在阶侧。合之，方可陈于太庙，不可作炊器。',
    flavor: '鼎铭称这是礼器，不是厨房里的锅。',
    x: 6,
    z: -68,
  },
  {
    id: 'sluice-tablet',
    title: '北闸残碣',
    district: '考古船坞',
    text: '大潮前三日，潮先于月。裴衡奉命闭北闸、停潮祭，曰先护库藏。渔户谏曰：闸闭则水无出路。',
    flavor: '残碣倒在船坞边，像一份来不及上报的潮簿。',
    x: 5.6,
    z: 36.5,
  },
  {
    id: 'tomb-epitaph',
    title: '地宫墓志',
    district: '地宫',
    text: '澜城非沉于战，乃沉于一夜大潮，亦沉于一念闭闸。玉璧礼水，后人当以礼启之，勿以力夺。沈观澜未竟，后来者可读。',
    flavor: '墓志末行有新刻的铅笔痕，是祖父留下的。',
    x: 0,
    z: -92,
  },
]

export const JOURNAL_PREFACE =
  '沈疏桐据祖父沈观澜的家书下潜。澜城沉于一夜大潮，也沉于一念闭闸。每收一份拓片，被水盖住的名字就清楚一分。'

export const FRAGMENT_LABELS: Record<string, string> = {
  'ding-a': '鼎足',
  'ding-b': '鼎耳',
  'ding-c': '鼎腹',
  'vase-a': '梅瓶口',
  'vase-b': '梅瓶腹',
  'vase-c': '梅瓶足',
  'bi-a': '璧缘',
  'bi-b': '璧心',
}

export const INTRO_CARDS = [
  {
    eyebrow: '家书 · 其一',
    title: '潮声里的城名',
    body: '疏桐：东海之下有一座港城，名曰澜城。它不是毁于兵火，是一夜大潮没顶。祖父沈观澜。',
  },
  {
    eyebrow: '家书 · 其二',
    title: '你不是来逃难的',
    body: '你是去读碑的。软毛刷、拓包、风水盘和提灯都在船上。先把淤泥底下的字取回来，再谈别的。',
  },
  {
    eyebrow: '家书 · 其三',
    title: '船坞可以回去',
    body: '潜水钟的气由船上送来，提灯烧的是油。两者都会用完，回到船坞就能补满。城里要开的，是石环、编钟和铜镜。',
  },
  {
    eyebrow: '下潜',
    title: '先读门额',
    body: '从船坞向南，灯笼会引你到瓮城。刷开门额，再用拓包收字。日志会记下你读到的每一句。城在等一个肯弯腰的人。',
  },
]

export const ENDING_TEXT =
  '地宫石印退去。玉璧归位，潮却没有停，城也没有浮起。日记最后一行终于可读：澜城沉于一夜大潮，也沉于一念闭闸。沈疏桐把修复好的鼎、青瓷与璧陈上架，在日志末页写下——名字还在。'

export const ARTIFACT_FLAVOR: Record<string, { name: string; desc: string; pickup: string }> = {
  ding: {
    name: '潮祭铜鼎',
    desc: '太庙潮祭用鼎。三足两耳，腹有祭潮铭。不是炊器。',
    pickup: '拾得鼎的残片，铜上还有潮泥。',
  },
  vase: {
    name: '龙泉青瓷梅瓶',
    desc: '东市顾氏铺中的龙泉青瓷，釉色粉青，开片细密。顾汀兰曾把它们藏到桥下。',
    pickup: '拾得青瓷残片，釉面还是梅子青。',
  },
  bi: {
    name: '礼水玉璧',
    desc: '地宫潮祭结尾所用玉璧。旧信仰说它礼水，其实只是把仪式做完。',
    pickup: '拾得玉璧残片，边缘仍温润。',
  },
}

export function fragmentFlavor(id: string): string {
  if (id.startsWith('ding')) return ARTIFACT_FLAVOR.ding.pickup
  if (id.startsWith('vase')) return ARTIFACT_FLAVOR.vase.pickup
  if (id.startsWith('bi')) return ARTIFACT_FLAVOR.bi.pickup
  return '拾得一件残片。'
}
