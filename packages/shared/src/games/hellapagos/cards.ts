// 配列順は items.webp の左上から。最後の2枠は木材といかだ。
export const hellapagosCards = {
  bottle: {
    name: "水入りボトル",
    count: 7,
    hint: "水 ＋1",
    effect: "みんなの水を1増やす。水が足りないときは1人を直接助けることもできる。",
  },
  coconut: {
    name: "ココナッツの実",
    count: 1,
    hint: "水 ＋3",
    effect: "水3人分。指名された人を助けると残り2は共有へ。在庫0で配給を始めたときは最大3人を選べる。",
  },
  dirty: {
    name: "にごった水",
    count: 1,
    hint: "水 ＋1・マヒ",
    effect: "水1人分。飲んだ人は翌日の行動終了までマヒ。マッチ箱と一緒に使えば安全になり、共有もできる。",
  },
  sandwich: {
    name: "サンドウィッチ",
    count: 7,
    hint: "食料 ＋1",
    effect: "みんなの食料を1増やす。食料が足りないときは1人を直接助けることもできる。",
  },
  sardines: {
    name: "イワシの缶詰め",
    count: 1,
    hint: "食料 ＋2",
    effect: "食料2人分。指名された人を助けると残り1は共有へ。在庫0で配給を始めたときは最大2人を選べる。",
  },
  rotten: {
    name: "腐った魚",
    count: 1,
    hint: "食料 ＋1・マヒ",
    effect: "食料1人分。食べた人は翌日の行動終了までマヒ。マッチ箱と一緒に使えば安全になり、共有もできる。",
  },
  mill: {
    name: "フードミル",
    count: 1,
    hint: "食料2 → 水2",
    effect: "みんなの食料2を使って水2を作る。食料の配給分が残るか確かめよう。",
  },
  plank: {
    name: "木の板",
    count: 1,
    hint: "いかだ ＋1",
    effect: "すぐに1人乗りのいかだが完成。貯めた木材はそのまま。嵐の最終判定でも使える。",
  },
  matches: {
    name: "マッチ箱",
    count: 1,
    hint: "飲食のマヒを防ぐ",
    effect: "手札のにごった水か腐った魚のどちらか1枚を安全にし、両方捨てる。すでに受けたマヒは治せない。",
  },
  venom: {
    name: "Anti-venom",
    count: 1,
    hint: "ヘビの毒を解毒",
    effect:
      "伐採で黒玉が出た直後、今回の木材をすべて諦めてマヒを防ぐ。前からある木材は残る。他の人にも差し出せる。",
  },
  basket: {
    name: "フルーツバスケット",
    count: 1,
    hint: "全員の配給を完了",
    effect:
      "配給不足のとき、水・食料を両方0にして配給終了。今日の配給で脱落した人も元の体調で戻る。失った札は戻らない。射撃や航海には無効。",
  },
  bbq: {
    name: "人肉バーベキューセット",
    count: 1,
    hint: "今日の死者 × 食料2",
    effect: "日末に、今日脱落してまだ戻っていない人1人につき食料を2増やす。今日の配給には間に合わない。",
  },
  rod: {
    name: "釣り竿",
    count: 1,
    hint: "釣りで玉を2個",
    effect: "装備中、釣りで玉を2個続けて引き、魚の合計だけ食料を得る。最大5匹。",
  },
  flask: {
    name: "水筒",
    count: 1,
    hint: "水汲みが2倍",
    effect: "装備中、水汲みで雨量の2倍の水を得る。晴天では0、嵐なら4。",
  },
  axe: {
    name: "斧",
    count: 1,
    hint: "安全な木材2本",
    effect: "装備中、伐採の安全分が2本に。追加は最大5本。解毒したときは安全分も失う。",
  },
  club: {
    name: "棍棒",
    count: 1,
    hint: "投票が2票に",
    effect: "装備中、選んだ1人に2票を投じる。別々の人には分けられない。マヒ中は投票不可。",
  },
  orb: {
    name: "水晶玉",
    count: 1,
    hint: "開票後に投票",
    effect: "装備中、みんなの投票先を見てから最後に投票する。棍棒との併用も可能。開票後の装備は次回から。",
  },
  gun: {
    name: "銃",
    count: 3,
    hint: "弾丸で射撃",
    effect:
      "弾丸1枚で自分以外の生存者を撃つ。防がれなければ相手は脱落し、手札と装備した銃をすべて受け取る。撃った銃は残る。",
  },
  bullet: {
    name: "弾丸",
    count: 6,
    hint: "銃と一緒に使う",
    effect: "銃を装備して1人を撃つ。銃が手札にあれば同時に装備する。トタン板で防がれてもこの弾は失う。",
  },
  shield: {
    name: "トタン板",
    count: 2,
    hint: "射撃を1回防ぐ",
    effect: "自分が撃たれた直後に使うと、その1発を防げる。撃たれてから譲り受けることはできない。",
  },
  coffee: {
    name: "コーヒー",
    count: 1,
    hint: "もう1回行動",
    effect: "自分の手番が終わる前に使い、今日もう1回行動する。同じ行動でもよい。マヒしたら追加行動を失う。",
  },
  pendulum: {
    name: "Pendulum",
    count: 1,
    hint: "他人の行動を指定",
    effect: "手番の人が選ぶ前に、次の1回の行動を指定する。伐採の追加本数は本人が決める。",
  },
  pills: {
    name: "睡眠薬",
    count: 1,
    hint: "最大3人から奪う",
    effect:
      "手札のある他の生存者を3人（少なければ全員）選び、各自から無作為に1枚ずつ得る。指名されてからでも使える。",
  },
  scope: {
    name: "望遠鏡",
    count: 1,
    hint: "1人の手札を見る",
    effect: "他の生存者1人の今の手札を自分だけが見る。その後に受け取った札は見えない。",
  },
  barometer: {
    name: "気圧計",
    count: 1,
    hint: "天候を2枚見る",
    effect: "天候の山の上から最大2枚を順に自分だけが確認する。山の順番は変わらない。",
  },
  light: {
    name: "懐中電灯",
    count: 1,
    hint: "難破船を3枚見る",
    effect: "難破船の山の上から最大3枚を順に自分だけが確認する。取ったり並べ替えたりはできない。",
  },
  shell: {
    name: "ほら貝",
    count: 1,
    hint: "リーダーと投票免除",
    effect:
      "今すぐリーダーになり、今日は投票で指名されない。自分への指名も無効に。配給は必要で、射撃も防げない。",
  },
  clock: {
    name: "目覚まし時計",
    count: 1,
    hint: "明日のリーダーを選ぶ",
    effect: "翌朝のリーダーを生存者から選ぶ。今日の手番は変わらない。選んだ人が脱落したら右隣の生存者へ。",
  },
  doll: {
    name: "まじない人形",
    count: 1,
    hint: "朝に1人を復活",
    effect: "天候をめくる前に脱落者1人を元の席に健康な状態で戻す。手札・装備は戻らない。",
  },
  key: {
    name: "高級車の鍵",
    count: 1,
    hint: "効果なし",
    effect: "車は海の向こう。島では使えないが、伏せて交換や譲渡はできる。",
  },
  brush: {
    name: "トイレ掃除ブラシ",
    count: 1,
    hint: "効果なし",
    effect: "肝心のトイレがない。島では使えないが、伏せて交換や譲渡はできる。",
  },
  game: {
    name: "ボードゲーム『コリドール』",
    count: 1,
    hint: "効果なし",
    effect: "長い夜の暇つぶし。ゲーム上の効果はない。伏せて交換や譲渡はできる。",
  },
  pants: {
    name: "ボロのパンツ",
    count: 1,
    hint: "効果なし",
    effect: "潮風に吹かれて穴だらけ。島では使えないが、伏せて交換や譲渡はできる。",
  },
  ticket: {
    name: "宝くじの当選券",
    count: 1,
    hint: "効果なし",
    effect: "帰れたら大金持ち。島では使えないが、伏せて交換や譲渡はできる。",
  },
} as const;

export type HellapagosKind = keyof typeof hellapagosCards;
export const hellapagosKinds = Object.keys(hellapagosCards) as HellapagosKind[];
export const hellapagosGear: HellapagosKind[] = ["rod", "flask", "axe", "club", "orb", "gun"];

export type Resource = "water" | "food";
export const supplies: Partial<
  Record<HellapagosKind, { resource: Resource; amount: number; unsafe?: boolean }>
> = {
  bottle: { resource: "water", amount: 1 },
  coconut: { resource: "water", amount: 3 },
  dirty: { resource: "water", amount: 1, unsafe: true },
  sandwich: { resource: "food", amount: 1 },
  sardines: { resource: "food", amount: 2 },
  rotten: { resource: "food", amount: 1, unsafe: true },
  mill: { resource: "water", amount: 2 },
};
