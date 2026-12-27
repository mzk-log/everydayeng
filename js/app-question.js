// ========================================
// 出題（カテゴリ毎・ノーマル）
// ========================================

/**
 * 学習画面（screen2）表示中か
 * @returns {boolean}
 */
function isQuestionMethodLockedOnLearningScreen() {
  var screen2 = dom.screen2;
  return !!(screen2 && screen2.classList.contains('active'));
}

/**
 * Categoryセクション見出し（◆付きはCSS）
 * @returns {string}
 */
function getCategorySectionLabelText() {
  return 'Category';
}

/**
 * Category 欄の見出しを仕様どおりにする
 */
function applyQuestionMethodModeUi() {
  var sectionLabel = dom.categorySectionLabel;
  var learningSectionLabel = dom.learningCategorySectionLabel;
  var categorySectionText = getCategorySectionLabelText();
  if (sectionLabel) {
    sectionLabel.textContent = categorySectionText;
  }
  if (learningSectionLabel) {
    learningSectionLabel.textContent = categorySectionText;
  }
}
