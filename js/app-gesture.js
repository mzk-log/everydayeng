function getEventElement_(target) {
  if (!target) {
    return null;
  }
  if (target.nodeType === 1) {
    return target;
  }
  return target.parentElement || null;
}

function isLearningBodyGestureIgnoreTarget_(el) {
  if (!el || typeof el.closest !== 'function') {
    return true;
  }
  if (el.closest('#learningCategorySection')) {
    return true;
  }
  if (el.closest('.field-edit-pencil')) {
    return true;
  }
  if (el.closest('.field-text-edit')) {
    return true;
  }
  if (el.closest('.field-update-controls')) {
    return true;
  }
  if (el.closest('.navigation-bar')) {
    return true;
  }
  return false;
}

function clearBodyTripleChain_() {
  if (typeof bodyTripleChain === 'undefined' || !bodyTripleChain) {
    return;
  }
  bodyTripleChain.field = null;
  bodyTripleChain.armedAt = 0;
}

function armBodyTripleChain_(field) {
  if (typeof bodyTripleChain === 'undefined' || !bodyTripleChain) {
    return;
  }
  if (field !== 'question' && field !== 'answer') {
    clearBodyTripleChain_();
    return;
  }
  bodyTripleChain.field = field;
  bodyTripleChain.armedAt = Date.now();
}

/**
 * 先頭系連鎖がまだ有効か（1回目確定から LEARNING_BODY_TRIPLE_CHAIN_MS）
 * @returns {boolean}
 */
function isBodyTripleChainArmed_() {
  if (typeof bodyTripleChain === 'undefined' || !bodyTripleChain || !bodyTripleChain.field) {
    return false;
  }
  var windowMs = (typeof LEARNING_BODY_TRIPLE_CHAIN_MS === 'number')
    ? LEARNING_BODY_TRIPLE_CHAIN_MS
    : 2500;
  if (!bodyTripleChain.armedAt || (Date.now() - bodyTripleChain.armedAt) > windowMs) {
    return false;
  }
  return true;
}

/**
 * 先頭系3タップの窓内2回目：解答→出題／出題→開始案内
 * @returns {boolean}
 */
function tryConsumeBodyTripleChainSecond_() {
  if (!isBodyTripleChainArmed_()) {
    clearBodyTripleChain_();
    return false;
  }
  var field = bodyTripleChain.field;
  clearBodyTripleChain_();
  if (field === 'answer') {
    // 出題フェーズへ戻し、再 Ans（解答再生）できるようにする
    if (typeof returnToQuestionPhaseFromAnswerChain_ === 'function') {
      returnToQuestionPhaseFromAnswerChain_();
    } else if (typeof playFieldAudio === 'function') {
      playFieldAudio('question', false);
    }
    return true;
  }
  if (field === 'question') {
    if (typeof isCrossCategoryQuestionMethod === 'function' && isCrossCategoryQuestionMethod()) {
      return true;
    }
    var cat = (typeof findCatalogCategory_ === 'function')
      ? findCatalogCategory_(categoryCatalog.no)
      : null;
    var text = (typeof buildCategoryGuideText_ === 'function')
      ? buildCategoryGuideText_(cat)
      : '';
    if (!cat || !text || typeof playCategoryPhrase_ !== 'function') {
      return true;
    }
    playCategoryPhrase_(text, cat.no, {
      saveDrive: true,
      markHeard: false
    });
    return true;
  }
  return false;
}

function bindLearningBodyGestures() {
  var root = dom.screen2;
  if (!root || root.getAttribute('data-learn-gesture-bound') === '1') {
    return;
  }
  root.setAttribute('data-learn-gesture-bound', '1');

  var pressActive = false;
  var startX = 0;
  var startY = 0;
  var moved = false;
  var tapCount = 0;
  var tapTimer = null;
  var sequenceFromJ09 = true;
  var homeTapCount = 0;
  var homeTapTimer = null;
  var homePressActive = false;
  var homeStartX = 0;
  var homeStartY = 0;
  var homeMoved = false;
  var swallowAndroidMouseClick = false;
  var swallowAndroidDblclick = false;
  var androidDblclickTimer = null;

  function clearTapTimer_() {
    if (tapTimer) {
      clearTimeout(tapTimer);
      tapTimer = null;
    }
  }

  function replayFieldFromBodyDoubleTap_() {
    // 再生／一時停止中なら無音区切りへ巻き戻し。取得待ちは何もしない
    if (typeof isFieldAudioBusy === 'function' && isFieldAudioBusy()) {
      if (typeof tryRewindPlayingFieldAudio_ === 'function') {
        tryRewindPlayingFieldAudio_();
      }
      return;
    }
    // 自然終了直後：最後の文の頭から
    if (typeof isFieldAudioEndedReplayActive === 'function' && isFieldAudioEndedReplayActive() &&
        typeof tryReplayLastSentenceAfterEnded_ === 'function') {
      tryReplayLastSentenceAfterEnded_();
      return;
    }
    var fieldType = questionCursor.answerShown ? 'answer' : 'question';
    var btn = fieldType === 'answer' ? dom.answerPlayButton : dom.questionPlayButton;
    if (!btn || btn.disabled) {
      return;
    }
    playFieldAudio(fieldType, false);
  }

  function isLearningScreenActive() {
    var s2 = dom.screen2;
    return !!(s2 && s2.classList.contains('active'));
  }

  function fireBodyTapSequence_() {
    var count = tapCount;
    tapTimer = null;
    tapCount = 0;
    sequenceFromJ09 = true;
    if (!isLearningScreenActive() || updateMode.active) {
      return;
    }
    // 効果音／waiting／開始・終了案内再生中：1〜3無効、4＝キャンセルHOME
    if (typeof isUiEffectTapLockActive_ === 'function' && isUiEffectTapLockActive_()) {
      if (count >= 4) {
        if (typeof cancelUiEffectOrPrepareThenHome_ === 'function') {
          cancelUiEffectOrPrepareThenHome_();
        } else {
          goToHome({ sfx: 'home' });
        }
      }
      return;
    }
    if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
      // 開始案内再生中は上のロックで弾く。ここは再生後の無音待ち用
      if (typeof isCategoryAnnouncePlaying_ === 'function' && isCategoryAnnouncePlaying_()) {
        if (count >= 4) {
          if (typeof cancelUiEffectOrPrepareThenHome_ === 'function') {
            cancelUiEffectOrPrepareThenHome_();
          } else {
            goToHome({ sfx: 'home' });
          }
        }
        return;
      }
      if (count >= 4) {
        if (typeof clearCategoryGuideWait_ === 'function') {
          clearCategoryGuideWait_();
        }
        goToHome({ sfx: 'home' });
        return;
      }
      if (count === 3) {
        // 案内待ちの開始案内聞き直し（Title 短押しと同じ。2タップは何もしない）
        if (typeof replayCategoryGuideFromWait_ === 'function') {
          replayCategoryGuideFromWait_(false);
        }
        return;
      }
      if (count === 2) {
        return;
      }
      if (count >= 1) {
        if (typeof advanceFromCategoryGuideWait_ === 'function') {
          advanceFromCategoryGuideWait_();
        }
      }
      return;
    }
    if (count >= 4) {
      clearBodyTripleChain_();
      stopCategoryAnnounce({ cancelPending: true });
      goToHome({ sfx: 'home' });
      return;
    }
    if (count === 3) {
      // カテゴリ毎完了画面：最終問やり直し（Plus全問再学習は下ナビのみ）
      if (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done) {
        clearBodyTripleChain_();
        if (typeof isCrossCategoryQuestionMethod === 'function' && isCrossCategoryQuestionMethod()) {
          // 学習日優先・解答時間優先：中央ボタン1回
          handleNavAnswerButtonClick();
          return;
        }
        // pirorin／終了案内中の抑止は restartLastCompletedQuestionLearning_ 側。
        // Next後の開始案内中は止めて最終解答へ戻せる。効果音なし（学習中の3タップ連鎖と同じ）
        if (typeof restartLastCompletedQuestionLearning_ === 'function') {
          restartLastCompletedQuestionLearning_();
        }
        return;
      }
      if (stopCategoryAnnounce({ continueStart: true })) {
        return;
      }
      // 先頭系2段目（約1秒以内）：解答→出題／出題→開始案内。再生中でも連鎖を優先
      if (tryConsumeBodyTripleChainSecond_()) {
        return;
      }
      // 再生中／一時停止中：無音を複数個前へ巻き戻し（既定4つ前）。連鎖の1回目には数えない
      if (typeof fieldPlay !== 'undefined' && fieldPlay && fieldPlay.field &&
          typeof isFieldHtmlAudioPlaying_ === 'function' &&
          isFieldHtmlAudioPlaying_(fieldPlay.field)) {
        if (typeof tryRewindPlayingFieldAudio_ === 'function') {
          var tripleSteps = (typeof FIELD_AUDIO_SILENCE_REWIND_STEPS_TRIPLE === 'number')
            ? FIELD_AUDIO_SILENCE_REWIND_STEPS_TRIPLE
            : 4;
          tryRewindPlayingFieldAudio_(tripleSteps);
        }
        return;
      }
      // 自然終了直後：その欄を先頭から聞き直し＝先頭系1回目
      if (typeof isFieldAudioEndedReplayActive === 'function' && isFieldAudioEndedReplayActive() &&
          typeof tryReplayFieldFromStartAfterEnded_ === 'function') {
        var endedField = fieldPlay.endedReplay && fieldPlay.endedReplay.field;
        tryReplayFieldFromStartAfterEnded_();
        armBodyTripleChain_(endedField);
        return;
      }
      return;
    }
    if (count === 2 && !studyEnd.done) {
      clearBodyTripleChain_();
      if (stopCategoryAnnounce({ continueStart: true })) {
        return;
      }
      replayFieldFromBodyDoubleTap_();
      return;
    }
    if (count === 2 && studyEnd.done &&
        typeof isCompletionAnnounceReplayActive === 'function' &&
        isCompletionAnnounceReplayActive()) {
      clearBodyTripleChain_();
      if (typeof replayCompletionAnnounce_ === 'function') {
        replayCompletionAnnounce_(false);
      }
      return;
    }
    if (count >= 1) {
      // 連鎖窓内の1タップ（一時停止等）では2段目の機会を消さない
      if (!isBodyTripleChainArmed_()) {
        clearBodyTripleChain_();
      }
      if (stopCategoryAnnounce({ continueStart: true })) {
        return;
      }
      // 出題／解答セッション中（再生・一時停止）は一時停止トグル。取得待ちは中央ロックのまま無視
      if (typeof fieldPlay !== 'undefined' && fieldPlay && fieldPlay.field &&
          typeof isFieldHtmlAudioPlaying_ === 'function' &&
          isFieldHtmlAudioPlaying_(fieldPlay.field) &&
          typeof tryTogglePausePlayingFieldAudio_ === 'function') {
        tryTogglePausePlayingFieldAudio_();
        return;
      }
      handleNavAnswerButtonClick();
    }
  }

  function armBodyTapTimer_() {
    clearTapTimer_();
    if (tapCount <= 0) {
      return;
    }
    tapTimer = setTimeout(fireBodyTapSequence_, LEARNING_BODY_DOUBLE_TAP_MS);
  }

  root.addEventListener('pointerdown', function(e) {
    if (typeof e.button === 'number' && e.button !== 0) {
      return;
    }
    if (!isLearningScreenActive() || updateMode.active) {
      return;
    }
    var el = getEventElement_(e.target);
    if (isLearningBodyGestureIgnoreTarget_(el)) {
      return;
    }
    pressActive = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    clearTapTimer_();
    // 開始／終了案内の再生中は止めない（止めると playing が外れ、同じ1タップで設問へ進んでしまう）
    if (typeof isCategoryAnnouncePlaying_ !== 'function' || !isCategoryAnnouncePlaying_()) {
      stopCategoryAnnounce({ keepPending: true });
    }
  });

  root.addEventListener('pointermove', function(e) {
    if (!pressActive) {
      return;
    }
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    if ((dx * dx + dy * dy) > (LEARNING_GESTURE_MOVE_PX * LEARNING_GESTURE_MOVE_PX)) {
      moved = true;
    }
  });

  function endPress(e) {
    var wasActive = pressActive;
    var wasMoved = moved;
    pressActive = false;
    if (!wasActive) {
      return;
    }
    if (!isLearningScreenActive() || updateMode.active) {
      armBodyTapTimer_();
      return;
    }
    var el = getEventElement_(e && e.target);
    if (wasMoved || isLearningBodyGestureIgnoreTarget_(el)) {
      if (wasMoved && (typeof isCategoryAnnouncePlaying_ !== 'function' || !isCategoryAnnouncePlaying_())) {
        stopCategoryAnnounce({ cancelPending: true });
      }
      armBodyTapTimer_();
      return;
    }
    tapCount += 1;
    sequenceFromJ09 = false;
    if (tapCount >= 4) {
      fireBodyTapSequence_();
      return;
    }
    armBodyTapTimer_();
  }

  root.addEventListener('pointerup', endPress);
  root.addEventListener('pointercancel', function() {
    if (!pressActive) {
      return;
    }
    pressActive = false;
    if (typeof isCategoryAnnouncePlaying_ !== 'function' || !isCategoryAnnouncePlaying_()) {
      stopCategoryAnnounce({ cancelPending: true });
    }
    armBodyTapTimer_();
  });

  function isAndroidMouseEvent_(e) {
    if (!e || e.pointerType !== 'mouse') {
      return false;
    }
    if (typeof e.button === 'number' && e.button !== 0) {
      return false;
    }
    return /Android/i.test(navigator.userAgent || '');
  }

  function isShownOverlay_(el) {
    if (!el) {
      return false;
    }
    if (el.classList && el.classList.contains('active')) {
      return true;
    }
    return !!(el.style && el.style.display && el.style.display !== 'none');
  }

  function isAndroidMouseBlockedByOverlay_() {
    return isShownOverlay_(dom.modalOverlay) ||
      isShownOverlay_(dom.addStudyItemOverlay) ||
      isShownOverlay_(dom.visibleCategoriesOverlay) ||
      isShownOverlay_(dom.googleLoginOverlay);
  }

  function isHomeScreenActive_() {
    var s1 = dom.screen1;
    return !!(s1 && s1.classList.contains('active'));
  }

  function clearHomeTapTimer_() {
    if (homeTapTimer) {
      clearTimeout(homeTapTimer);
      homeTapTimer = null;
    }
  }

  function clearAndroidDblclickSwallow_() {
    swallowAndroidDblclick = false;
    if (androidDblclickTimer) {
      clearTimeout(androidDblclickTimer);
      androidDblclickTimer = null;
    }
  }

  function armAndroidDblclickSwallow_() {
    swallowAndroidDblclick = true;
    if (androidDblclickTimer) {
      clearTimeout(androidDblclickTimer);
    }
    androidDblclickTimer = setTimeout(function() {
      androidDblclickTimer = null;
      swallowAndroidDblclick = false;
    }, 500);
  }

  function fireHomeDoubleClickStart_() {
    var count = homeTapCount;
    homeTapCount = 0;
    homeTapTimer = null;
    if (count < 2 || !isHomeScreenActive_()) {
      return;
    }
    // waiting／効果音中は START しない
    if (typeof isUiEffectTapLockActive_ === 'function' && isUiEffectTapLockActive_()) {
      return;
    }
    var btn = dom.startButton;
    if (!btn || btn.disabled) {
      return;
    }
    startLearningAfterAudioPrepare({ playStartIfNoPrepare: true });
  }

  function armHomeTapTimer_() {
    clearHomeTapTimer_();
    if (homeTapCount <= 0) {
      return;
    }
    homeTapTimer = setTimeout(function() {
      var count = homeTapCount;
      homeTapCount = 0;
      homeTapTimer = null;
      // waiting／効果音中の1〜3は何もしない（4は pointerup 側で処理）
      if (typeof isUiEffectTapLockActive_ === 'function' && isUiEffectTapLockActive_()) {
        return;
      }
      if (count === 1) {
        playTopCategoryGuideFromSingleClick_();
      }
    }, LEARNING_BODY_DOUBLE_TAP_MS);
  }

  /**
   * TOP（J09）：waiting／効果音中は1〜3無効、4＝開始中止
   * @returns {boolean} ロック中に処理したら true
   */
  function handleTopTapDuringEffectLock_(e) {
    if (typeof isUiEffectTapLockActive_ !== 'function' || !isUiEffectTapLockActive_()) {
      return false;
    }
    homeTapCount += 1;
    if (homeTapCount >= 4) {
      clearHomeTapTimer_();
      homeTapCount = 0;
      if (typeof stopCategoryAnnounce === 'function') {
        stopCategoryAnnounce({ cancelPending: true });
      }
      if (typeof cancelStartAudioPrepare_ === 'function') {
        cancelStartAudioPrepare_();
      }
      if (typeof stopUiClickSfx === 'function') {
        stopUiClickSfx();
      }
      if (e && typeof e.preventDefault === 'function') {
        e.preventDefault();
        e.stopPropagation();
      }
      return true;
    }
    armHomeTapTimer_();
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
      e.stopPropagation();
    }
    return true;
  }

  function noteAndroidLearningTap_() {
    if (!pressActive) {
      return;
    }
    var wasMoved = moved;
    pressActive = false;
    if (!isLearningScreenActive() || updateMode.active) {
      armBodyTapTimer_();
      return;
    }
    if (wasMoved) {
      if (typeof isCategoryAnnouncePlaying_ !== 'function' || !isCategoryAnnouncePlaying_()) {
        stopCategoryAnnounce({ cancelPending: true });
      }
      armBodyTapTimer_();
      return;
    }
    tapCount += 1;
    if (tapCount >= 4) {
      fireBodyTapSequence_();
      return;
    }
    armBodyTapTimer_();
  }

  document.addEventListener('pointerdown', function(e) {
    if (!isAndroidMouseEvent_(e) || isAndroidMouseBlockedByOverlay_()) {
      return;
    }
    if (isHomeScreenActive_()) {
      stopCategoryAnnounce({ cancelPending: true });
      swallowAndroidMouseClick = true;
      armAndroidDblclickSwallow_();
      homePressActive = true;
      homeMoved = false;
      homeStartX = e.clientX;
      homeStartY = e.clientY;
      clearHomeTapTimer_();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!isLearningScreenActive() || updateMode.active) {
      return;
    }
    swallowAndroidMouseClick = true;
    pressActive = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    clearTapTimer_();
    // 開始／終了案内の再生中は止めない（止めると同じ1タップで設問へ進む）
    if (typeof isCategoryAnnouncePlaying_ !== 'function' || !isCategoryAnnouncePlaying_()) {
      stopCategoryAnnounce({ keepPending: true });
    }
    e.preventDefault();
    e.stopPropagation();
  }, true);

  document.addEventListener('pointermove', function(e) {
    if (homePressActive) {
      var hdx = e.clientX - homeStartX;
      var hdy = e.clientY - homeStartY;
      if ((hdx * hdx + hdy * hdy) > (LEARNING_GESTURE_MOVE_PX * LEARNING_GESTURE_MOVE_PX)) {
        homeMoved = true;
      }
    }
    if (!pressActive || !isAndroidMouseEvent_(e)) {
      return;
    }
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    if ((dx * dx + dy * dy) > (LEARNING_GESTURE_MOVE_PX * LEARNING_GESTURE_MOVE_PX)) {
      moved = true;
    }
  }, true);

  document.addEventListener('pointerup', function(e) {
    if (!isAndroidMouseEvent_(e)) {
      return;
    }
    if (homePressActive) {
      var wasHomeMoved = homeMoved;
      homePressActive = false;
      e.preventDefault();
      e.stopPropagation();
      if (!isHomeScreenActive_() || wasHomeMoved) {
        armHomeTapTimer_();
        return;
      }
      if (handleTopTapDuringEffectLock_(e)) {
        return;
      }
      homeTapCount += 1;
      if (homeTapCount >= 2) {
        fireHomeDoubleClickStart_();
        return;
      }
      armHomeTapTimer_();
      return;
    }
    if (!swallowAndroidMouseClick && !pressActive) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    noteAndroidLearningTap_();
  }, true);

  document.addEventListener('pointercancel', function(e) {
    if (homePressActive) {
      homePressActive = false;
      armHomeTapTimer_();
    }
    if (!pressActive || !isAndroidMouseEvent_(e)) {
      return;
    }
    pressActive = false;
    if (typeof isCategoryAnnouncePlaying_ !== 'function' || !isCategoryAnnouncePlaying_()) {
      stopCategoryAnnounce({ cancelPending: true });
    }
    armBodyTapTimer_();
  }, true);

  document.addEventListener('click', function(e) {
    if (!swallowAndroidMouseClick) {
      return;
    }
    swallowAndroidMouseClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  document.addEventListener('dblclick', function(e) {
    if (!swallowAndroidDblclick) {
      return;
    }
    clearAndroidDblclickSwallow_();
    e.preventDefault();
    e.stopPropagation();
  }, true);
}

function updateFieldEditPencils() {
  var show = !updateMode.active && !studyEnd.done && questionCursor.answerShown;
  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    show = false;
  }
  var q = dom.questionEditPencil;
  var a = dom.answerEditPencil;
  if (q) {
    q.hidden = !show;
  }
  if (a) {
    var ans = dom.answerTextDisplay;
    a.hidden = !show || !ans || ans.style.display === 'none';
  }
  var eye = dom.noteEyeButton;
  var notePencil = dom.noteEditPencil;
  var noteItem = getCurrentLearningItem();
  var hasNote = !!(noteItem && String(noteItem.note || '').trim());
  if (eye) {
    eye.hidden = !(show && hasNote && !learningNote.expanded);
  }
  if (notePencil) {
    notePencil.hidden = !(show && (!hasNote || learningNote.expanded));
  }
  if (typeof updateCategoryNameEditPencil === 'function') {
    updateCategoryNameEditPencil();
  }
}

/**
 * カテゴリ名編集鉛筆（Ans後の学習中のみ。出題／解答／noteと同条件。横断は出さない）
 */
function updateCategoryNameEditPencil() {
  var learningPencil = dom.learningCategoryNameEditPencil;
  if (!learningPencil) {
    return;
  }
  var cross = typeof isCrossCategoryQuestionMethod === 'function' && isCrossCategoryQuestionMethod();
  var show = !updateMode.active && !studyEnd.done && questionCursor.answerShown;
  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    show = false;
  }
  var learningNo = categoryCatalog && categoryCatalog.no != null ? String(categoryCatalog.no) : '';
  learningPencil.hidden = !(show && !cross && !!learningNo);
}

/**
 * 学習中の鉛筆からカテゴリ名編集を開く
 */
function openCategoryNameEditFromPencil_() {
  var no = categoryCatalog && categoryCatalog.no != null ? categoryCatalog.no : '';
  if (!no) {
    return;
  }
  if (typeof openAddStudyItemOverlayForCategoryRename === 'function') {
    openAddStudyItemOverlayForCategoryRename(no);
  }
}

/**
 * Ans 後の次へ系操作が音声処理中にブロックされるか
 * @returns {boolean}
 */
function isAdvanceNavBlockedByAudio() {
  return !studyEnd.done && questionCursor.answerShown && isFieldAudioBusy();
}

/**
 * 学習完了画面の Category ドロップダウン有効／無効
 * @param {boolean} disabled
 */
function setLearningCategorySelectDisabled(disabled) {
  var learningSelect = dom.learningCategorySelect;
  if (!learningSelect) return;
  learningSelect.disabled = !!disabled;
  syncCustomCategorySelect(learningSelect);
}

/**
 * HOME ボタンの有効／無効を更新
 */
function updateHomeButton() {
  var homeButton = dom.homeButton;
  if (!homeButton) return;
  
  var blocked = false;
  var title = '';
  
  if (isCategoryTransitionInProgress) {
    blocked = true;
    title = 'カテゴリの切り替え中です';
  } else if (typeof isUiEffectTapLockActive_ === 'function' && isUiEffectTapLockActive_()) {
    title = 'キャンセルしてHOMEへ';
  } else if (typeof isFieldAudioBusy === 'function' && isFieldAudioBusy()) {
    title = '音声を止めてHOMEへ';
  }
  
  homeButton.disabled = blocked;
  if (title) {
    homeButton.title = title;
  } else {
    homeButton.removeAttribute('title');
  }
}

/**
 * 音声状態・カテゴリ切替に応じて進行系ナビを再評価
 */
function refreshAdvanceNavControls() {
  if (isRefreshingAdvanceNavControls) return;
  isRefreshingAdvanceNavControls = true;
  try {
    updateNavigationButtons();
    updatePlusButton();
    updateHomeButton();
  } finally {
    isRefreshingAdvanceNavControls = false;
  }
}


/**
 * ヘッダーにフロント版を表示（タイトル右／狭い幅ではタイトル下）
 */
function syncAppHeaderVersionDisplay() {
  var el = dom.appHeaderVersion;
  if (!el) {
    return;
  }
  var ver = (typeof window.APP_FRONT_VERSION === 'string' && window.APP_FRONT_VERSION)
    ? window.APP_FRONT_VERSION
    : '';
  el.textContent = ver;
}

// 共通ヘッダーの高さを CSS 変数に反映
function syncAppHeaderHeight() {
  var header = dom.appHeader;
  if (!header) return;
  document.documentElement.style.setProperty('--app-header-height', header.offsetHeight + 'px');
}
