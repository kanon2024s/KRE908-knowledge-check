import { supabase } from "./supabaseClient";

/**
 * ランキングにスコアを登録する
 * @param {string} name - プレイヤーの名前
 * @param {number} score - 得点（0〜10）
 * @param {string} difficulty - 難易度（all / easy / normal / hard）
 */
export const submitRanking = async (name, score, difficulty) => {
  const { data, error } = await supabase
    .from("rankings")
    .insert([{ name, score, difficulty }]);

  if (error) {
    console.error("ランキング登録エラー:", error.message);
    return { success: false, error };
  }
  return { success: true, data };
};

/**
 * ランキング上位を取得する（デフォルト上位20件、スコア高い順→新しい順）
 * @param {number} limit
 * @param {string} difficulty - 絞り込みたい難易度（"all" / "easy" / "normal" / "hard"）。
 *                              "all" を渡すと難易度を絞り込まず全件対象にする。
 */
export const fetchRanking = async (limit = 20, difficulty = "all") => {
  let query = supabase
    .from("rankings")
    .select("*")
    .order("score", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  // "all" タブ以外が選ばれている場合は、その難易度のレコードだけに絞り込む
  if (difficulty !== "all") {
    query = query.eq("difficulty", difficulty);
  }

  const { data, error } = await query;

  if (error) {
    console.error("ランキング取得エラー:", error.message);
    return { success: false, error, data: [] };
  }
  return { success: true, data };
};

/**
 * プレイ1回分のログを記録する（プレイ回数カウント＋集計用）。
 * クイズが終わった（結果画面に着いた）タイミングで呼ぶことを想定している。
 * @param {object} params
 * @param {string} params.anonymousId - このブラウザの匿名ID
 * @param {number} params.score - 得点（0〜10）
 * @param {string} params.difficulty - 難易度（all / easy / normal / hard）
 * @param {string[]} params.wrongQuestions - 間違えた問題文の配列
 */
export const recordPlayLog = async ({
  anonymousId = null,
  score = null,
  difficulty = null,
  wrongQuestions = [],
} = {}) => {
  const { error } = await supabase.from("play_logs").insert([
    {
      anonymous_id: anonymousId,
      score,
      difficulty,
      // 「;」で連結して1つのテキストとして保存する（quizData.jsの選択肢の区切り方に合わせている）
      wrong_questions: wrongQuestions.join(";"),
    },
  ]);

  if (error) {
    console.error("プレイログ記録エラー:", error.message);
    return { success: false, error };
  }
  return { success: true };
};

/**
 * プレイ回数の合計を取得する（開発者用）
 */
export const fetchPlayCount = async () => {
  const { count, error } = await supabase
    .from("play_logs")
    .select("*", { count: "exact", head: true });

  if (error) {
    console.error("プレイ回数取得エラー:", error.message);
    return { success: false, error, count: 0 };
  }
  return { success: true, count };
};

/**
 * みんなの正答率用に、問題ごとの正誤を記録する。
 * question_results テーブルが必要（docs/supabase-question-stats.sql 参照）。
 * テーブルが未作成でもアプリが壊れないよう、エラーは握りつぶして結果だけ返す。
 * @param {object} params
 * @param {string} params.anonymousId - このブラウザの匿名ID
 * @param {string} params.difficulty - 難易度（all / easy / normal / hard）
 * @param {{questionId: number, isCorrect: boolean}[]} params.results - 問題ごとの正誤
 */
export const recordQuestionResults = async ({
  anonymousId = null,
  difficulty = null,
  results = [],
} = {}) => {
  if (results.length === 0) return { success: true };
  const rows = results.map((r) => ({
    question_id: r.questionId,
    is_correct: r.isCorrect,
    difficulty,
    anonymous_id: anonymousId,
  }));
  const { error } = await supabase.from("question_results").insert(rows);
  if (error) {
    console.error("問題ごとの結果記録エラー:", error.message);
    return { success: false, error };
  }
  return { success: true };
};

/**
 * 指定した問題のみんなの正答率を取得する。
 * question_stats ビュー（question_id / total / correct）から読む。
 * テーブル未作成や取得失敗のときは空オブジェクトを返し、正答率は表示されない。
 * @param {number[]} questionIds
 * @returns {Promise<Object<number, {total: number, correct: number}>>}
 */
export const fetchQuestionStats = async (questionIds = []) => {
  if (questionIds.length === 0) return {};
  const { data, error } = await supabase
    .from("question_stats")
    .select("question_id, total, correct")
    .in("question_id", questionIds);
  if (error) {
    console.error("正答率取得エラー:", error.message);
    return {};
  }
  const stats = {};
  for (const row of data || []) {
    stats[row.question_id] = {
      total: Number(row.total) || 0,
      correct: Number(row.correct) || 0,
    };
  }
  return stats;
};
