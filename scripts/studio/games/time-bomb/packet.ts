import { available, game, roles, wires } from "./game.js";
import { emotions, questions, type Match, type Round } from "./match.js";

const rules = [
  "タイムボム（ボド箱の基本ルール）。時空警察3人とボマー団2人。スパイなし。仲間も互いを知らない。陣営は最後まで変わらない。嘘、ブラフ、沈黙、質問、誘導、申告は自由。自分の陣営の勝利が目的。",
  "解除 defuse を通算5枚切れば時空警察の勝ち。1枚だけの爆弾 BOOM (boom) を切るか、第4ラウンドの5手目を終えても解除が足りなければボマー団の勝ち。し〜ん… silent は空振りで1手消費。誰が誰の札を切っても効果は同じ。",
  "最初は解除5、爆弾1、し〜ん19を無作為に5枚ずつ。陣営と札は独立。本人が知るのは自分の未切断札の内訳だけ。順番は持ち主にも見えない。札の番号は左から1、2…と固定。公開済みは切れず、他の札は詰めない。",
  "ニッパー係 cutter だけが他の席の伏せ札を1枚切る。切られた人が次の係。直前の相手に切り返してよい。自分の札が尽きても係になる。卓全体で5回切ると残りだけを全部混ぜて配り直し、次の係と解除数は引き継ぐ。第2〜4ラウンドは各4、3、2枚。最大20手。",
  "各手の前に全員で相談。各ラウンド初手は相談を2巡。それから係が1人だけに追加で質問してから切ることもできる。publicSpeech は全員に聞こえる。一斉回答は同じ turn の人の発言を聞く前に行い、後でまとまって届く。宛先がある時は to に相手のID。発言中は赤・青・黄・緑・紫と呼ぶ。",
  "自然な日本語で短く会話してください。答えを強制するルールはない。publicSpeech と任意のカメラ向けの一言 privateComment は各80字以内。後者は対戦相手には届かない。思考過程の提出は不要。任意で表情 emotion。発言しない場合はその項目を省略。全入力に turn 必須。",
];

export function publicSpeech(r: Round) {
  return r.replies.flatMap(p => p.publicSpeech ? [{ id: p.id, to: p.to, said: p.publicSpeech }] : []);
}

export function packet(m: Match, id: string) {
  if (!m.waitingFor.includes(id)) throw Error("回答待ちの席を指定してください");
  const { rounds, cast } = m.record;
  const v = game.getPlayerView(m.state, id);
  const b = v.board;
  let previous = rounds.length - 1;
  while (previous > 0 && !rounds[previous].replies.some(p => p.id === id)) previous--;
  const news = rounds.flatMap((r, i) => {
    if (i < previous) return [];
    const talk = publicSpeech(r);
    const action = r.step?.move;
    const cut = action?.type === "cut" ? b.history[action.turn - 1] : undefined;
    return !talk.length && !cut ? [] : [{ turn: i + 1, talk, cut: cut && {
      from: cut.cutterId, target: cut.targetId, position: cut.position, result: wires[cut.wire],
    } }];
  });
  const info = { turn: m.turn, id, seats: Object.fromEntries(v.seats.map(p => [p.id, cast[p.id].name])), news };
  if (m.stage === "salon") {
    const first = m.last?.stage === "interview";
    return { ...info, stage: m.stage, outcome: b.outcome,
      roles: Object.fromEntries(v.seats.map(s => [s.id, roles[s.role!]])),
      ...(first && { questions, interviews: m.last!.replies.map(p => ({ id: p.id, answers: p.review })) }),
      input: (first ? "役職と取材回答を開示。皆に一言どうぞ。" : "感想戦の最後。返事などあればどうぞ。")
        + "turn と任意の publicSpeech, to, emotion。" };
  }
  // 終局した View は全員の陣営と勝者が分かる。個別取材が終わるまで本人の分だけを抽出。
  const own = { role: roles[v.seats.find(p => p.id === id)!.role!], counts: v.myCounts };
  const board = { round: b.round, cutsThisRound: b.cutsThisRound, totalCuts: b.history.length,
    defused: b.defused, cutter: b.cutterId, uncut: available(v) };
  const base = { ...info, own, board };
  if (m.stage === "interview") {
    return { ...base, stage: m.stage, reason: b.outcome!.reason, questions,
      input: "正体を明かす前の個別取材。turn と review に3問の答えを順に文字列の配列で。各120字以内、短い話し言葉で。全員が終わると取材回答も他の席に公開します。" };
  }
  const instructions = {
    talk: b.cutsThisRound ? "切断後の相談です。進展があれば一言。沈黙も可。" : "配札直後の相談。申告や提案などは自由。この後もう一度全員で相談できます。",
    respond: "全員の話を聞いて一言か、発言なし。この後ニッパー係が決めます。",
    choose: "ニッパー係です。targetId に他の席のID、position にその席の uncut にある番号を指定して1枚切る。切る前の発言も可。" +
      (m.canAsk ? " 先に誰かに質問するなら、代わりに ask:true と to と publicSpeech。回答後に切ります。" : " 質問済み、切断してください。"),
    answer: "係から指名されました。返答は全員に公開。無言も可。この後、係が切ります。",
    done: "",
  };
  return { ...base, stage: m.stage, ...(m.turn === 1 && { profile: cast[id].profile, rules, emotions }),
    input: instructions[m.stage] + " turn 必須。任意で publicSpeech, to, privateComment, emotion。" };
}
