import { choices, duty, eventName, game, needed } from "./game.js";
import { emotions, questions, type Match, type Round } from "./match.js";

const rules = [
  "ボド箱のニャーメンズ。5人で実戦。役職札は隊員5・アサシン2から無作為に5枚。アサシンは0〜2人、仲間同士だけ互いを知る。隊員は修理成功か、失敗後にアサシン1人を逮捕すれば勝つ。アサシンは修理を失敗させ、仲間も含めて逮捕を免れれば勝つ。",
  "数字札は1〜30各1枚、初期手札3枚。席順に当番交代。2〜5の出目は全員合計でその枚数（足りなければ残り全部）を伏せる。0枚も複数枚も可。枚数のみ公開。合計が合うまで選び直す。当番が確定して混ぜて一斉公開、誰の札かは秘密。",
  "当番だけが公開札を好きな順で1枚ずつ置く。アップ up は直前より大、ダウン down は直前より小。空列は任意。箱 recycle はどんな1枚でも入るが上限1枚。公開時・配置直後に残りに置き場のない札が1枚でもあれば即失敗。取り消せない。",
  "出目1は箱の札を焼却、6は当番が回収。空箱ならどちらも当番が1枚追加で引く。1・6は配置なし。通常・イベントとも終了後に席順で手札3枚まで補充、超過分は保持。山札切れなら不足のまま。",
  "イベントを引いたら伏せずに積んで引き直す。次の当番は最後に引いたイベント1枚をサイコロの代わりに行い、また補充・交代。オオカミは全員が必ず1枚ずつ出す。シロクマは当番が誰か（自分も可）を指名、手札から無作為な1枚を公開し当番が配置。必要な手札が空なら失敗。",
  "チューニングは当番が自分の手札と上下どちらかの列の先頭を交換。2枚目との順序を保つ。交換不能なら失敗、手札0枚なら免除。焼却分以外を並べ箱が空、または手札と山札が空で手番が終われば修理成功。",
  "失敗時は相談後に各自1人（自分可）か無投票 none に秘密投票。単独最多の1人を逮捕。最多同票または無投票が最多なら逮捕なし。アサシン不在なら逮捕なしで隊員勝利、誤認逮捕は全員敗北。",
  "publicSpeech は全員が聞ける日本語の発言。手札や伏せている札の具体的な数字、暗号や数字が特定できる言い換えは禁止。枚数・大小・公開済みの盤面について話せる。IDは入力用、発言では赤・青・黄・緑・紫と呼ぶ。同じ turn の発言は互いに聞く前の一斉回答。",
  "卓上の生の会話を収録します。話すなら自然な短い一言、提案や質問、返事を。privateComment は任意のカメラ向け一言で対戦中は他の席には聞こえません。どちらも100字以内。思考過程の提出は不要です。勝負後に個別取材と感想戦があります。",
];

export function publicRound(r: Round, turn: number) {
  return { turn, stage: r.stage,
    talk: r.replies.flatMap(p => p.publicSpeech ? [{ id: p.id, to: p.to ?? [], said: p.publicSpeech }] : []),
    action: r.messages };
}

export function packet(m: Match, id: string) {
  if (!m.waitingFor.includes(id)) throw Error("回答待ちの席を指定してください");
  const { rounds, cast } = m.record;
  const s = m.state, v = game.getPlayerView(s, id), stage = m.stage;
  let prior = rounds.length - 1;
  while (prior > 0 && !rounds[prior].replies.some(p => p.id === id)) prior--;
  const news = rounds.slice(Math.max(0, prior)).map((r, i) => publicRound(r, Math.max(0, prior) + i + 1))
    .filter(r => r.talk.length || r.action.length);
  const who = Object.fromEntries(v.playerOrder.map(p => [p, cast[p].name]));
  const info = { turn: m.turn, stage, id, seats: who, news };
  const own = {
    role: v.myRole === "nyamens" ? "隊員" : "アサシン",
    partner: v.myRole === "assassin" ? v.assassinIds.filter(p => p !== id) : [],
    hand: v.myHand, selected: v.mySelectedCards,
  };
  const board = { duty: duty(v), phase: v.phase, track: v.track, revealed: v.revealedCards,
    stock: v.drawPileCount, hands: v.otherHandCounts, burned: v.burnedCards,
    nextEvents: v.eventQueue.map(k => eventName[k]),
    ...(v.phase === "card-selection" ? { need: needed(s), wolf: v.okamiActive, total: v.totalSelectedCount,
      selectedByOthers: v.otherSelectedCounts } : {}),
  };
  const base = { ...info, own, board };
  if (stage === "interview") {
    return { ...base, vote: v.votes?.[id], questions,
      input: "試合終了。結果・役職の公開前に個別取材です。turn と review（５問への回答を順に入れた文字列配列、各150字まで、自然な日本語で一言ずつ）。回答は全員の取材後、感想戦で他席にも共有します。" };
  }
  if (stage === "salon") {
    const first = rounds.at(-1)?.stage === "interview";
    return { ...info, outcome: v.result, roles: v.revealedRoles, votes: v.votes,
      interviews: first ? rounds.at(-1)!.replies.map(p => ({ id: p.id, answers: p.review })) : undefined,
      questions: first ? questions : undefined,
      input: (first ? "役職・結果とインタビューを公開。皆にひとこと。" : "これが感想戦の最後の発言。誰かに返事があればどうぞ。")
        + " turn と任意の publicSpeech, to（相手のID配列）, emotion。" };
  }
  const options = choices(s, id);
  const instructions = {
    ready: "ルールと役職を確認して準備完了の move を送る。公開発言は次の相談から。",
    talk: v.phase === "repair" ? "公開札を見て全員で一度相談。配置は次に当番が決めます。"
      : v.phase === "event-shirokuma" ? "シロクマの指名の前に一度相談。"
      : v.phase === "event-tuning" ? "チューニングの前に一度相談。"
      : (v.okamiActive ? "オオカミで1人1枚。" : "合計" + needed(s) + "枚。") + "提出前の相談。必要なら more:true で追加相談を希望できます（最大1回）。",
    select: "全員同時に自分が出す札を move に指定。" + (v.okamiActive ? "1枚必須。" : "0枚なら cards:[]。")
      + "前の選択は上書き。合計が合わなければ再選択。必要なら発言で調整してください。",
    confirm: "提出枚数が揃いました。move で確定。または move を送らず reopen:true と publicSpeech で全員に選び直しを依頼。",
    play: v.phase === "draw-cards" ? (v.drawQueue.length ? "山札から1枚補充。" : "補充結果を確認。draw-card で閉じる。")
      : "当番です。選択肢から move を1つ送ってください。",
    debate: "修理失敗。投票前の公開討論。全員同時に発言を2巡。必要なら2巡目で more:true を送ると3巡目あり。",
    vote: "秘密投票。move だけで確定。公開発言不可。投票先は結果発表まで伏せます。",
    done: "",
  };
  return { ...base,
    ...(stage === "ready" ? { profile: cast[id].profile, rules, emotions, format:
      "turn 必須。手を選ぶ時は move に提示されたオブジェクトを1つ。任意で emotion, privateComment。公開発言可能な時は publicSpeech、呼びかける相手のID配列 to（省略は全員）。発言なしなら項目を省略。" } : {}),
    input: instructions[stage] + " turn 必須。",
    moves: stage === "select" ? { type: "select-cards", cards: "数字の配列" } :
      stage === "talk" || stage === "debate" ? undefined : options };
}
