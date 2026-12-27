function getEffectiveQuestion(item) {
  if (!item) return '';
  return item.question || item.Question || '';
}

function getEffectiveAnswer(item) {
  if (!item) return '';
  return item.answer || '';
}

function getEffectiveQTitle(item) {
  if (!item) return '';
  return item.q_title || '';
}

function getEffectiveATitle(item) {
  if (!item) return '';
  return item.a_title || '';
}

/**
 * 出題読み／解答読みトグルの localStorage キー
 * @param {'question'|'answer'} type
 * @returns {string}
 */
function getReadToggleStorageKey(type) {
  return type === 'answer' ? 'readToggle_answer' : 'readToggle_question';
}

/**
 * 出題読み／解答読みトグルを保存
 * @param {'question'|'answer'} type
 * @param {boolean} isOn
 */
function saveReadToggle(type, isOn) {
  try {
    localStorage.setItem(getReadToggleStorageKey(type), isOn ? 'on' : 'off');
    scheduleUserSettingsSync();
  } catch (e) {
    // localStorage が使えない場合は無視
  }
}

/**
 * 出題読み／解答読みトグルを取得（未設定は off）
 * @param {'question'|'answer'} type
 * @returns {boolean}
 */
function getReadToggle(type) {
  try {
    return localStorage.getItem(getReadToggleStorageKey(type)) === 'on';
  } catch (e) {
    return false;
  }
}

/**
 * 出題読み／解答読みトグルの見た目を現在値に合わせる（ロック状態は触らない）
 */
function applyReadToggleButtonUi() {
  var questionToggleButton = dom.questionToggleButton;
  var answerToggleButton = dom.answerToggleButton;
  if (questionToggleButton) {
    if (readToggle.question) {
      questionToggleButton.classList.add('active');
    } else {
      questionToggleButton.classList.remove('active');
    }
  }
  if (answerToggleButton) {
    if (readToggle.answer) {
      answerToggleButton.classList.add('active');
    } else {
      answerToggleButton.classList.remove('active');
    }
  }
}

/**
 * 出題読み／解答読みトグルを localStorage から読み込み
 */
function loadReadToggles() {
  readToggle.question = getReadToggle('question');
  readToggle.answer = getReadToggle('answer');
  applyReadToggleButtonUi();
}

/**
 * 出題読みと解答読みが両方オンか
 * @returns {boolean}
 */
function areBothReadTogglesOn() {
  return !!(typeof readToggle !== 'undefined' && readToggle &&
    readToggle.question && readToggle.answer);
}
