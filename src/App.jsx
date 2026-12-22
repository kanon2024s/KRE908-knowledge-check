import React, { useState, useEffect, useRef, useMemo } from "react";
import "./App.css";
import quizData from "./quizData";
import newsData from "./newsData";
import RankingPage from "./components/RankingPage";
import ScoreSubmitForm from "./components/ScoreSubmitForm";
import {
  recordPlayLog,
  recordQuestionResults,
  fetchQuestionStats,
} from "./supabaseHelpers";
import { getAnonymousId } from "./anonymousId";
import { loadRandomIllustration, generateResultImage } from "./resultImage";

const shuffleArray = (array) => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const getRandomCommentForScore = (score) => {
  const commentsByScore = {
    10:["神の領域", "あまりに凄すぎて大人げないかも", "時代の最先端 wow!世界レベル", "完璧半ば腹立たしい", "スターの称号いっぱい授かってる一流シェフ", "祝おう 祝おう 祝おう", "自分だけが自分のキングになれる"],
    9: ["ライセンスならA級", "東西南北欲張りちゃんと満足", "認めざるを得ない", "軽く現代人のお手本", "そのチョイス間違いない自慢して良いぜ", "思わず唸る"],
    8: ["スキルを手に入れた一羽烏", "狙い外さねぇ", "ナイフの100倍勘鋭い", "ぶち上がって登れそうチョモランマに", "自由になる自分祝う", "軽く頭3つぐらい抜きん出る"],
    7: ["行けるとこまでどこまでも行こう", "最後は根性ってのが本当らしいぜ", "抱いてこう大成功の絵", "もう次の次元に行け", "デッカイとこ目指し限界に挑もう", "もっとのれるどんどん上に登れる", "いまだに学びばかりさ"],
    6: ["新人社長", "ぎこちない一歩でもいい", "進化し続けていくだろう", "ワンランクアップを目指そうぜ", "業界は実力主義ちゃんと生き抜ける", "もう向かおう次の次勝負とめどなく", "今日は昨日の自分を超える"],
    5: ["準備怠らずに挑め", "大切なのは気の持ちよう", "次のステージに前進", "信じたい無限大の潜在能力", "可も不可もある人生はカモフラ", "根拠の積み重ねは裏切らない"],
    4: ["大量にかく汗と赤っ恥", "下げんなテンション", "おぬしスキあり", "確認したいのは現在地どこ？", "こっからが本番だ", "時間は戻らない前進限定", "まだもぐり込める最下層から"],
    3: ["なさすぎんだよ手応えが", "なかなか降りてこない言葉たち", "調子悪い日もあるがネバり抜こう", "そろそろなってもいんじゃね？本気に", "納得しないならば1,000倍努力", "このままもう終わりはダサい"],
    2: ["daijoubu?", "意気地無くすな自分のスキル", "悩み苦しむ問題", "現実は残酷まるでプリズン", "人生は甘くない", "たまに喰らう肩透かし", "毎日毎日てんてこ舞い", "これが初めてだって全然いい"],
    1: ["ゼロが並ぶ選択ミス", "無いように感じられた成す術", "いつまでも同じじゃいられない", "甘えるケツひっぱたくだけ", "何があったって頑張る前提", "感傷に浸る暇はねぇ"],
    0: ["実力ないやつ墓場行く", "ものの見事に頭が真っ白", "寝てるみたいだよほら起きて" , "その頭は正常か?", "超くだらないジョーク", "必要なのはどおゆう勉強", "スタートはマイナスから", "お坊ちゃんお嬢ちゃん退場"],
  };

  const comments = commentsByScore[score] || ["お疲れ様！"];
  const randomIndex = Math.floor(Math.random() * comments.length);
  return comments[randomIndex];
};

const normalize = (str) => str.trim().replace(/\s/g, "").toLowerCase();

const isCorrectAnswer = (userAnswer, correctAnswer) => {
  const normalizedUser = normalize(userAnswer);
  const correctAnswers = correctAnswer.split(";").map((ans) => normalize(ans));
  return correctAnswers.includes(normalizedUser);
};

const isMultiFieldCorrectAnswer = (userAnswers, correctAnswer) => {
  const correctParts = correctAnswer.split(";"); 
  const normalizedUser = userAnswers.map((ans) => normalize(ans));

  if (correctParts.length !== normalizedUser.length) {
    return false;
  }

  return correctParts.every((correctPart, i) => {
    const candidates = correctPart.split(",").map((ans) => normalize(ans)); // カンマで区切った候補たち
    return candidates.includes(normalizedUser[i]); // 入力が候補に含まれてたらOK
  });
};

// 挑戦URL（?q=問題ID,問題ID,...&d=難易度）から、同じ問題セットを復元する。
// 共有されたURLで開かれたときに、友達と同じ問題に挑戦できるようにするためのもの。
const getChallengeFromUrl = () => {
  try {
    const params = new URLSearchParams(window.location.search);
    const ids = (params.get("q") || "")
      .split(",")
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);
    const uniqueIds = [...new Set(ids)].slice(0, 10);
    const questions = uniqueIds
      .map((id) => quizData.find((q) => q.FIELD1 === id))
      .filter(Boolean);
    const difficulty = params.get("d");
    return {
      questions,
      difficulty: ["all", "easy", "normal", "hard"].includes(difficulty)
        ? difficulty
        : "all",
    };
  } catch {
    return { questions: [], difficulty: "all" };
  }
};

function App() {
  // 挑戦URLで開かれた場合は、その問題セットと難易度を初期値にする
  const [challenge] = useState(getChallengeFromUrl);
  const [selectedDifficulty, setSelectedDifficulty] = useState(
    challenge.questions.length > 0 ? challenge.difficulty : "all"
  );
  const [isChallengeMode, setIsChallengeMode] = useState(false); // 挑戦URLの問題で遊んでいるか
  const [questionStats, setQuestionStats] = useState({}); // みんなの正答率 {問題ID: {total, correct}}
  const [shareCopied, setShareCopied] = useState(false); // 挑戦URLをコピーした直後か
  const [resultImage, setResultImage] = useState(null); // 結果画像 {blob, url, illustrationIndex}
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [page, setPage] = useState("top"); // ←ここ追加！！
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [timeLeft, setTimeLeft] = useState(548);
  const [timerActive, setTimerActive] = useState(true);
  const [shuffledQuestions, setShuffledQuestions] = useState(() =>
    shuffleArray(quizData).slice(0, 10)
  );
  const [inputValues, setInputValues] = useState([]);
  const [selectedChoiceIndex, setSelectedChoiceIndex] = useState(null); // ← 今選ばれている選択肢の番号（iOSのフォーカス残留対策）
  const choiceButtonRefs = useRef([]); // ← 各選択肢ボタンのDOM要素を直接保持する（iOS対策の最終手段）
  const [openNoteIndex, setOpenNoteIndex] = useState(null); // ← 結果画面で、今どの問題の補足（吹き出し）が開いているか
  // 一言コメントは結果が確定した時点で1回だけ決めて固定する。
  // レンダリングのたびにランダムで選び直すと、補足を開く等の再描画で
  // コメントが変わってしまうため、showResult/scoreが変わらない間は同じ値を返す。
  // 全問正解かどうか（結果画像の特別仕様の判定に使う）
  const isPerfectScore = shuffledQuestions.length === 10 && score === 10;

  const resultComment = useMemo(
    () => getRandomCommentForScore(score),
    [showResult, score]
  );

  const currentQuestion = shuffledQuestions[currentQuestionIndex];

  useEffect(() => {
    if (!timerActive || showResult || page !== "quiz") return; // ← ここにpageチェック追加
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setShowResult(true);
          setPage("result");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timerActive, showResult, page]); // ← pageも依存配列に追加

  (() => {
    if (
      currentQuestion?.type === "text" ||
      currentQuestion?.type === "text-multi-field"
    ) {
      const labels = currentQuestion.fields
        ? currentQuestion.fields.split(";")
        : [];
      const savedAnswer =
        answers[currentQuestionIndex]?.yourAnswer?.split(" / ") || [];
      const initValues = Array(labels.length).fill("");
      savedAnswer.forEach((ans, i) => {
        if (i < initValues.length) initValues[i] = ans;
      });
      setInputValues(initValues);
    }
  }, [currentQuestionIndex]);

  useEffect(() => {
  if (page === "top") {
    // スクロール位置をリセット
    window.scrollTo(0, 0);

    // スクロール禁止
    const originalStyle = window.getComputedStyle(document.body).overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = originalStyle;
    };
  }
}, [page]);

useEffect(() => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}, [currentQuestionIndex]);

useEffect(() => {
  // 問題が切り替わるたびに「選んだ選択肢」の状態を必ずリセットする
  // （iOSでボタンの見た目がそのまま残ってしまう現象を防ぐための明示的な初期化）
  setSelectedChoiceIndex(null);

  // ↓最終手段：Reactのstateだけでなく、DOM要素そのものに対して
  // 直接 blur() / 強制的な状態リセットを試みる。
  // iOSでは要素の「視覚的なアクティブ状態」がReactのstateとは
  // 独立してDOM要素自身に残ることがあるため、要素を直接操作する。
  requestAnimationFrame(() => {
    choiceButtonRefs.current.forEach((btn) => {
      if (btn) {
        btn.blur();
      }
    });
  });
}, [currentQuestionIndex]);

  useEffect(() => {
  if (page === "quiz") {
    // スクロール許可
    document.body.style.overflow = 'auto';

    // ページ最上部へスクロール
    window.scrollTo(0, 0);
  }
}, [page]);

  useEffect(() => {
    // クイズ中でchoice問題の時にフォーカスを外す
    if (page === "quiz" && currentQuestion?.type === "choice") {
      // 1フレーム後にアクティブ要素をぼかす
      setTimeout(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      }, 0);
    }
  }, [page, currentQuestionIndex]);

  useEffect(() => {
  // 選択肢表示後にフォーカスを外す（スマホ誤タップ防止）
  setTimeout(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, 100); // 若干遅らせることで次のボタンにblurが効く
}, [currentQuestionIndex]);

useEffect(() => {
  if (page === "quiz") {
    // 挑戦モードのときはランダムではなく、URLで指定された問題をその順番で出す
    const shuffled =
      isChallengeMode && challenge.questions.length > 0
        ? challenge.questions
        : shuffleArray(
            selectedDifficulty === "all"
              ? quizData
              : quizData.filter((q) => q.difficulty === selectedDifficulty)
          ).slice(0, 10);
    setShuffledQuestions(shuffled);
    setCurrentQuestionIndex(0);
    setScore(0);
    setShowResult(false);
    setAnswers([]);
    setTimeLeft(548);
    setTimerActive(true);
    setInputValues([]);
  }
}, [page, selectedDifficulty]); // ← selectedDifficulty を依存配列に追加

  const handleAnswer = (isCorrect, answerText) => {
    const prevAnswer = answers[currentQuestionIndex];
    const wasCorrect = prevAnswer?.isCorrect;

    setScore((prevScore) => {
      if (!prevAnswer) {
        return isCorrect ? prevScore + 1 : prevScore;
      } else {
        if (prevAnswer.isCorrect && !isCorrect) return prevScore - 1;
        if (!prevAnswer.isCorrect && isCorrect) return prevScore + 1;
        return prevScore;
      }
    });

    const newAnswer = {
      question: currentQuestion.text,
      yourAnswer: answerText,
      correctAnswer: currentQuestion.correctAnswer,
      isCorrect,
    };

    const newAnswers = [...answers];
    newAnswers[currentQuestionIndex] = newAnswer;
    setAnswers(newAnswers);

    // ここでinputValuesをリセット
    setInputValues([]);  // 次の問題に進む前にinputValuesをリセット

    const nextIndex = currentQuestionIndex + 1;

    // 選択状態のリセットと画面の切り替えを、間に遅延を挟まず同時に行う。
    // setTimeoutで間を空けると、その間にiOS側のタップ時の見た目の記憶が
    // 次の問題の同じ位置の要素に引き継がれてしまうため、遅延をやめて
    // 即座に切り替えることでズレが発生する余地を無くす。
    setSelectedChoiceIndex(null);
    if (nextIndex < shuffledQuestions.length) {
      setCurrentQuestionIndex(nextIndex);
    } else {
      setShowResult(true);
      setTimerActive(false);
      setPage("result");

      // クイズ終了時点で、最終的な点数と間違えた問題をその場で計算してログを記録する。
      // （setScoreは非同期更新のため、ここでは newAnswers から直接集計する）
      const finalScore = newAnswers.filter((a) => a?.isCorrect).length;
      const wrongQuestions = newAnswers
        .filter((a) => a && !a.isCorrect)
        .map((a) => a.question);

      recordPlayLog({
        anonymousId: getAnonymousId(),
        score: finalScore,
        difficulty: selectedDifficulty,
        wrongQuestions,
      });

      // みんなの正答率用に、問題ごとの正誤も記録する。
      // 記録が終わってから集計を取り直すことで、自分の結果も含めた正答率を表示する。
      const questionResults = shuffledQuestions.map((q, i) => ({
        questionId: q.FIELD1,
        isCorrect: Boolean(newAnswers[i]?.isCorrect),
      }));
      recordQuestionResults({
        anonymousId: getAnonymousId(),
        difficulty: selectedDifficulty,
        results: questionResults,
      }).then(() =>
        fetchQuestionStats(questionResults.map((r) => r.questionId)).then(
          (stats) => setQuestionStats(stats)
        )
      );
    }
  };

 const renderChoices = (choices) =>
    choices.split(";").map((choice, index) => (
      <button
        // 問題ごとにキーを変えてDOMを作り直し、前の問題の見た目を持ち越さない
        key={`q${currentQuestion.FIELD1}-${currentQuestionIndex}-c${index}`}
        ref={(el) => (choiceButtonRefs.current[index] = el)} // ← このボタン自身のDOM要素を保持する
        tabIndex={-1}
        onClick={(e) => {
          // 選択表示中（次の問題へ移る直前）の連打は受け付けない
          if (selectedChoiceIndex !== null) return;
          // スマホでタップ時のフォーカス／hoverの見た目が残らないよう外す
          e.currentTarget.blur();
          // まず選択したことが分かるよう紫枠を表示し、少し待ってから次へ進む。
          // 以前は選択と同時に次へ進んでいたため、紫枠が一瞬も見えないうえに
          // スマホのhover残留だけが次の問題に残って見えていた。
          setSelectedChoiceIndex(index);
          const isCorrect = choice.trim() === currentQuestion.correctAnswer.trim();
          setTimeout(() => handleAnswer(isCorrect, choice), 250);
        }}
        // 紫の枠は CSS の :hover や :focus に頼らず、
        // 「selectedChoiceIndex と一致しているかどうか」だけで判定する
        className={
          selectedChoiceIndex === index
            ? "choice-button choice-button-selected"
            : "choice-button"
        }
      >
        {choice}
      </button>
    ));

  const renderTextFields = () => {
    const labels = currentQuestion.fields
      ? currentQuestion.fields.split(";")
      : [];

    const handleInputChange = (index, value) => {
      const newValues = [...inputValues];
      newValues[index] = value;
      setInputValues(newValues);
    };

    const handleSubmit = () => {
      let isCorrect = false;

      if (currentQuestion.type === "text-multi-field") {
        isCorrect = isMultiFieldCorrectAnswer(
          inputValues,
          currentQuestion.correctAnswer
        );
      } else {
        isCorrect = isCorrectAnswer(
          inputValues[0] || "",
          currentQuestion.correctAnswer
        );
      }

      handleAnswer(isCorrect, inputValues.join(" / "));
    };

    return (
      <div>
        {labels.map((label, index) => (
          <div key={index}>
            {["人", "個", "色", "ver", "点", "県", "男", "ちゃん"].includes(label) ? (
              <>
                <input
                  type="text"
                  value={inputValues[index] || ""}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                />
                <span>{label}</span>
              </>
            ) : (
              <>
                <label>{label}</label>
                <input
                  type="text"
                  value={inputValues[index] || ""}
                  onChange={(e) => handleInputChange(index, e.target.value)}
                />
              </>
            )}
          </div>
        ))}
        <ul className="input-note">
          <li>ローマ字は全角でも半角でもOK！</li>
          <li>スペースは気にしなくていいよ！</li>
          <li>「漢字→ひらがな・カタカナ」は不正解扱いになるから要注意！</li>
        </ul>
        <button className="submit-button" onClick={handleSubmit}>送信</button>
      </div>
    );
  };

  useEffect(() => {
    if (page !== "result" || shuffledQuestions.length === 0) return;
    fetchQuestionStats(shuffledQuestions.map((q) => q.FIELD1)).then((stats) =>
      setQuestionStats(stats)
    );
    // shuffledQuestionsは結果画面の間は変わらないため、pageの変化だけを見る
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // 結果画像（イラスト入り）を生成する。全スコアで表示し、全問正解時は特別仕様になる
  const createResultImage = async (excludeIndex = null) => {
    setIsGeneratingImage(true);
    try {
      const illustration = await loadRandomIllustration(excludeIndex);
      const blob = await generateResultImage({
        score,
        total: shuffledQuestions.length,
        comment: resultComment,
        isPerfect: isPerfectScore,
        illustrationDataUrl: illustration.dataUrl,
      });
      setResultImage((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          blob,
          url: URL.createObjectURL(blob),
          illustrationIndex: illustration.index,
        };
      });
    } catch (error) {
      console.error("結果画像の生成に失敗しました:", error);
    } finally {
      setIsGeneratingImage(false);
    }
  };

  useEffect(() => {
    if (page !== "result") return;
    createResultImage();
    // 結果画面に入ったタイミングで1回だけ生成する
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // SNSシェア。結果画像を添付する（Xでも画像が付くことを優先）。
  // スマホでは共有メニューが開くので、投稿先（X / Instagram等）はユーザーが選ぶ。
  const handleShareOnSns = async () => {
    if (resultImage) {
      const file = new File([resultImage.blob], "kreva-quiz-result.png", {
        type: "image/png",
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: "KREVAクイズ | KREVA Knowledge Check",
            // Xでは画像＋このテキスト（挑戦URL入り）で投稿できる。
            // Instagramストーリーズではテキストは使われず画像だけが投稿される。
            text: `${buildShareText()}\n${buildChallengeUrl()}`,
          });
        } catch {
          // 共有をキャンセルした場合は何もしない
        }
        return;
      }
      // 共有メニューが使えない環境では画像をダウンロードする
      const link = document.createElement("a");
      link.href = resultImage.url;
      link.download = "kreva-quiz-result.png";
      link.click();
      return;
    }
    // 画像がまだ無いときはテキストと挑戦URLをシェアする
    if (navigator.share) {
      try {
        await navigator.share({
          title: "KREVAクイズ | KREVA Knowledge Check",
          text: buildShareText(),
          url: buildChallengeUrl(),
        });
      } catch {
        // 共有をキャンセルした場合は何もしない
      }
      return;
    }
    handleShareOnX();
  };

  // 今回の問題セットと同じ問題に挑戦できるURLを作る
  const buildChallengeUrl = () => {
    const ids = shuffledQuestions.map((q) => q.FIELD1).join(",");
    return `${window.location.origin}${window.location.pathname}?q=${ids}&d=${selectedDifficulty}`;
  };

  const buildShareText = () =>
    `KREVAクイズ「KREVA Knowledge Check」で${shuffledQuestions.length}問中${score}問正解！一言コメントは「${resultComment}」\n同じ問題に挑戦してみて！ #KREVAクイズ`;

  const handleShareOnX = () => {
    const text = encodeURIComponent(buildShareText());
    const url = encodeURIComponent(buildChallengeUrl());
    window.open(
      `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleCopyChallengeUrl = async () => {
    try {
      await navigator.clipboard.writeText(buildChallengeUrl());
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // クリップボードが使えない環境では、URLをそのまま表示して手動コピーしてもらう
      window.prompt("このURLをコピーしてね", buildChallengeUrl());
    }
  };

  const handleRetry = () => {
    setIsChallengeMode(false); // リトライはランダム出題に戻す
    setCurrentQuestionIndex(0);
    setScore(0);
    setShowResult(false);
    setAnswers([]);
    setTimeLeft(548);
    setTimerActive(true);
    setInputValues([]);
    setShuffledQuestions(shuffleArray(quizData).slice(0, 10));
    setPage("quiz"); // ←リトライ時はトップに戻らない！
  };

  const goBackOneQuestion = () => {
    if (currentQuestionIndex > 0)
      setCurrentQuestionIndex(currentQuestionIndex - 1);
  };

  const cleanAnswer = (answer) => {
    return answer || "";
  };

  // 補足情報（note）の中に [表示したい文字](URL) という書き方があれば、
  // クリックできるリンクとして表示できるようにHTMLに変換する。
  // 例: "詳しくは[こちら](https://example.com)を見てね"
  //     → 「こちら」の部分だけがリンクになった文章として表示される。
  const renderNoteWithLinks = (noteText) => {
    if (!noteText) return null;

    const linkPattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
    const parts = [];
    let lastIndex = 0;
    let match;
    let keyIndex = 0;

    while ((match = linkPattern.exec(noteText)) !== null) {
      // リンクの前にある、ふつうの文章部分
      if (match.index > lastIndex) {
        parts.push(noteText.slice(lastIndex, match.index));
      }
      const [, linkLabel, linkUrl] = match;
      parts.push(
        <a
          key={`note-link-${keyIndex++}`}
          href={linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="note-link"
        >
          {linkLabel}
        </a>
      );
      lastIndex = match.index + match[0].length;
    }

    // 最後のリンクより後ろに残っている、ふつうの文章部分
    if (lastIndex < noteText.length) {
      parts.push(noteText.slice(lastIndex));
    }

    return parts;
  };

  const difficultySelect = (
    <div className="difficulty-select">
      <p>難易度を選んでね：</p>
      <select
        value={selectedDifficulty}
        onChange={(e) => setSelectedDifficulty(e.target.value)}
      >
        <option value="all">すべて(4択と直接入力がまぜまぜ)</option>
        <option value="easy">簡単</option>
        <option value="normal">普通(4択で挑戦)</option>
        <option value="hard">難しい(答えを直接入力して挑戦)</option>
      </select>
    </div>
  );

  return (
    <div className="quiz-container">
      {page === "top" && (
  <div className="top-page">
    <h1 className="text-5xl font-bold title1">KREVA Knowledge Check</h1>

          {challenge.questions.length > 0 ? (
            <>
              {/* 挑戦URLで来た人には、まず挑戦を主役として見せる */}
              <div className="challenge-banner">
                <p>挑戦状が届いてるよ！友達と同じ{challenge.questions.length}問に挑戦しよう</p>
                <button
                  className="challenge-start-button"
                  onClick={() => {
                    setIsChallengeMode(true);
                    setPage("quiz");
                  }}
                >
                  同じ問題に挑戦する
                </button>
              </div>

              {/* 通常モードは、難易度選択とスタートボタンをひとまとめにして
                  「難易度は通常モード用」だと分かるようにする */}
              <div className="normal-mode-section">
                <p className="normal-mode-label">または、難易度を選んで通常モードで遊ぶ</p>
                {difficultySelect}
                <button
                  onClick={() => {
                    setIsChallengeMode(false);
                    setPage("quiz");
                  }}
                >
                  通常モードでスタート
                </button>
              </div>
            </>
          ) : (
            <>
              {difficultySelect}
              <button
                onClick={() => {
                  setIsChallengeMode(false);
                  setPage("quiz");
                }}
              >
                スタート
              </button>
            </>
          )}
          <button className="ranking-link-button" onClick={() => setPage("ranking")}>
            ランキングを見る
          </button>

          <div className="news-section">
            <h3 className="news-title">最新情報</h3>
            <ul className="news-list">
              {newsData.map((item, index) => (
                <li key={index} className="news-item">
                  <span className="news-date">
                    {new Date(item.date).getFullYear()}/
                    {new Date(item.date).getMonth() + 1}/
                    {new Date(item.date).getDate()}
                  </span>
                  <span className="news-text">{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {page === "ranking" && (
        <RankingPage onBack={() => setPage("top")} />
      )}

      {page === "quiz" && (
        <>
          <div className="question-container">
            <div className="question-progress">
            <h2>
              {currentQuestionIndex === 9
                ? "Q9.8："
                : `Q.${currentQuestionIndex + 1}：`}
              <span
                dangerouslySetInnerHTML={{
                  __html: currentQuestion.text,
                }}
              />
            </h2>
            </div>
            <div className="timer">
              残り時間：{Math.floor(timeLeft / 60)}:
              {(timeLeft % 60).toString().padStart(2, "0")}
            </div>
            {currentQuestion.type === "choice" ? (
              <div key={`choices-wrapper-${currentQuestion.FIELD1}-${currentQuestionIndex}`}>{renderChoices(currentQuestion.choices)}</div>
            ) : (
              <div>{renderTextFields()}</div>
            )}
          </div>

          {currentQuestionIndex > 0 && (
            <div className="back-button-container">
              <button onClick={goBackOneQuestion} disabled={selectedChoiceIndex !== null}>前に戻る</button>
            </div>
          )}
        </>
      )}

      {page === "result" && ( //リザルト画面は以下のコードをいじる
        <div className={`result-container ${score === 10 ? "special-background" : ""}`}>
          <h2 className="result-title">結果</h2>
          <p className="result-score">あなたの得点は {score} 点 / 10 点です。</p>
 
          <p className="comment-label">一言コメント</p>

          <div className="comment-box">{resultComment}</div>

          <div className="share-section">
            <p className="share-label">結果をシェアして、同じ問題で勝負しよう</p>
            {resultImage && (
              <img
                src={resultImage.url}
                alt="結果シェア用画像"
                className="result-image-preview"
              />
            )}
            <div className="share-buttons">
              <button
                type="button"
                className="share-button share-button-sns"
                onClick={handleShareOnSns}
                disabled={!resultImage || isGeneratingImage}
              >
                {isGeneratingImage ? "画像を作成中…" : "SNSでシェア"}
              </button>
              <button type="button" className="share-button" onClick={handleCopyChallengeUrl}>
                {shareCopied ? "コピーしたよ！" : "挑戦URLをコピー"}
              </button>
            </div>
          </div>

          <ScoreSubmitForm score={score} difficulty={selectedDifficulty} />

          <h3>各問題の結果</h3>
          <ul>
            {answers.map((answer, index) => {
              const correctAnswers = answer.correctAnswer?.split(";") || [];
              const representativeAnswer = correctAnswers[0];
              const tags = shuffledQuestions[index]?.tags || [];
              const showOnlyRepresentative = tags.includes("代表のみ");
              const note = shuffledQuestions[index]?.note; // ← この問題に補足情報があれば取得する
              const stat = questionStats[shuffledQuestions[index]?.FIELD1];
              const isNoteOpen = openNoteIndex === index;

              return (
                <li key={index}>
                  <p>
                    <strong dangerouslySetInnerHTML={{ 
                      __html: `Q.${index === 9 ? "9.8" : index + 1}: ${answer.question}` 
                    }} />
                    {note && (
                      <button
                        type="button"
                        className={
                          isNoteOpen
                            ? "note-trigger note-trigger-open"
                            : "note-trigger"
                        }
                        aria-label="補足情報を見る"
                        onClick={() =>
                          setOpenNoteIndex(isNoteOpen ? null : index)
                        }
                      >
                        💡 補足
                      </button>
                    )}
                  </p>

                  {note && isNoteOpen && (
                    <div className="note-bubble">
                      {renderNoteWithLinks(note)}
                    </div>
                  )}

                  <p>
                    あなたの回答: <strong>{answer.yourAnswer}</strong>
                  </p>
                  {stat && stat.total > 0 && (
                    <p className="question-stat">
                      みんなの正答率: {Math.round((stat.correct / stat.total) * 100)}%
                      （{stat.total}人中{stat.correct}人正解）
                    </p>
                  )}
                  <p>
                    {answer.isCorrect ? (
                      <span style={{ color: "green" }}>正解</span>
                    ) : (
                      <span style={{ color: "#cd5c5c" }}>不正解</span>
                    )}
                  </p>
                  <p>
                    正しい答え:{" "}
                    <strong>
                    {tags.includes("特別代表")
      ? cleanAnswer(
          correctAnswers
            .map((part) => part.split(",")[0])
            .join(" / ")
        )
      : showOnlyRepresentative
      ? cleanAnswer(representativeAnswer)
      : cleanAnswer(correctAnswers.join(" / "))
    }
  </strong>
</p>
                </li>
              );
            })}
          </ul>
          <div className="button-group">
  <button
    className="back-button"
    onClick={() => {
      setScore(0);
      setCurrentQuestionIndex(0);
      setAnswers([]);
      setPage("top");
    }}
  >
    トップページに戻る
  </button>

  <button onClick={handleRetry} className="retry-button">
    リトライ
  </button>
</div>
       </div>
      )}
    </div>
  );
}

export default App;
