// 結果シェア用イラストの枚数（public/illustrations/illustration-XX.txt）
export const ILLUSTRATION_COUNT = 19;

// ランダムに1枚選んで、画像データ（data URL）として読み込む。
// イラストはGitHub連携の制約でバイナリを直接置けないため、
// WebPをbase64化したテキストファイルとして public/illustrations/ に置いている。
export const loadRandomIllustration = async (excludeIndex = null) => {
  let index = Math.floor(Math.random() * ILLUSTRATION_COUNT) + 1;
  if (excludeIndex !== null && ILLUSTRATION_COUNT > 1) {
    while (index === excludeIndex) {
      index = Math.floor(Math.random() * ILLUSTRATION_COUNT) + 1;
    }
  }
  const name = String(index).padStart(2, "0");
  const response = await fetch(`/illustrations/illustration-${name}.txt`);
  if (!response.ok) throw new Error("イラストの読み込みに失敗しました");
  const dataUrl = (await response.text()).trim();
  return { index, dataUrl };
};

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

const roundRectPath = (ctx, x, y, width, height, radius) => {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
};

// 文字が幅に収まるまでフォントサイズを下げる
const fitFontSize = (ctx, text, maxWidth, startSize, weight = "bold") => {
  let size = startSize;
  while (size > 24) {
    ctx.font = `${weight} ${size}px sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  }
  return size;
};

/**
 * Instagramストーリーズ用の結果画像（1080×1920）を生成する。
 * @returns {Promise<Blob>} PNG画像
 */
export const generateResultImage = async ({
  score,
  total,
  comment,
  isPerfect = false,
  illustrationDataUrl,
}) => {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // 背景（アプリの紫系グラデーション＋円の装飾）
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#a6a5c4");
  gradient.addColorStop(1, "#8b84b8");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.arc(980, 180, 340, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(60, 1780, 300, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.fillStyle = "#2e2a4a";
  ctx.font = "bold 96px sans-serif";
  ctx.fillText("KREVA クイズ", width / 2, 280);
  ctx.font = "44px sans-serif";
  ctx.fillStyle = "#45406b";
  ctx.fillText("KREVA Knowledge Check", width / 2, 348);

  // カード
  roundRectPath(ctx, 70, 400, 940, 1310, 48);
  ctx.fillStyle = "#f3f0f7";
  ctx.fill();
  if (isPerfect) {
    // 全問正解の特別仕様: カードに金の枠
    roundRectPath(ctx, 70, 400, 940, 1310, 48);
    ctx.strokeStyle = "#d4a017";
    ctx.lineWidth = 10;
    ctx.stroke();
  }

  ctx.fillStyle = "#4a4470";
  ctx.font = "bold 84px sans-serif";
  ctx.fillText(`${total}問中 ${score}問正解！`, width / 2, 540);

  ctx.font = "40px sans-serif";
  ctx.fillStyle = "#666";
  ctx.fillText("一言コメントは", width / 2, 612);

  const commentText = `『${comment}』`;
  const commentSize = fitFontSize(ctx, commentText, 860, 56);
  ctx.font = `bold ${commentSize}px sans-serif`;
  ctx.fillStyle = "#2e2a4a";
  ctx.fillText(commentText, width / 2, 688);

  // イラスト（正方形枠に収める）
  const frameX = 140;
  const frameY = 730;
  const frameSize = 800;
  const illustration = await loadImage(illustrationDataUrl);
  ctx.save();
  roundRectPath(ctx, frameX, frameY, frameSize, frameSize, 32);
  ctx.clip();
  ctx.drawImage(illustration, frameX, frameY, frameSize, frameSize);
  ctx.restore();
  roundRectPath(ctx, frameX, frameY, frameSize, frameSize, 32);
  ctx.strokeStyle = isPerfect ? "#d4a017" : "#8b84b8";
  ctx.lineWidth = isPerfect ? 8 : 4;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#2e2a4a";
  ctx.font = "bold 46px sans-serif";
  ctx.fillText("同じ問題に挑戦してね", width / 2, 1628);
  ctx.font = "36px sans-serif";
  ctx.fillStyle = "#666";
  ctx.fillText("kreva-knowledge-check.netlify.app", width / 2, 1686);

  if (isPerfect) {
    // 全問正解スタンプ
    ctx.save();
    ctx.translate(872, 512);
    ctx.rotate(-0.18);
    ctx.beginPath();
    ctx.arc(0, 0, 104, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 248, 220, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "#d4a017";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#b8860b";
    ctx.font = "bold 52px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("全問", 0, -8);
    ctx.fillText("正解！", 0, 52);
    ctx.restore();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = "bold 52px sans-serif";
  ctx.fillText("#KREVAクイズ", width / 2, 1820);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("画像生成に失敗しました"))),
      "image/png"
    );
  });
};
