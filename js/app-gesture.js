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
  bodyTripleChain.state = null;
  bodyTripleChain.armedAt = 0;
}

function armBodyTripleChain_(state) {
  if (typeof bodyTripleChain === 'undefined' || !bodyTripleChain) {
    return;
  }
  if (!state) {
    clearBodyTripleChain_();
    return;
  }
  bodyTripleChain.field = null;
  bodyTripleChain.state = state;
  bodyTripleChain.armedAt = Date.now();
}

/**
 * 連続3タップがまだ有効か（1回目確定から LEARNING_BODY_TRIPLE_CHAIN_MS）
 * @returns {boolean}
 */
function isBodyTripleChainArmed_() {
  if (typeof bodyTripleChain === 'undefined' || !bodyTripleChain || !bodyTripleChain.state) {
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
 * 連続3タップの2回目：一つ前の再生状態へ戻す
 * @returns {boolean}
 */
function tryConsumeBodyTripleChainSecond_() {
  if (!isBodyTripleChainArmed_()) {
    clearBodyTripleChain_();
    return false;
  }
  var state = bodyTripleChain.state;
  clearBodyTripleChain_();
  if (typeof runContinuousTripleChain_ === 'function') {
    return !!runContinuousTripleChain_(state);
  }
  return false;
}

/**
 * いまのタップ状態（表の T/L）
 * @returns {string}
 */
function detectTapPlayState_() {
  var screen1 = dom.screen1;
  var onTop = !!(screen1 && screen1.classList.contains('active'));
  var announceOn = (typeof isCategoryAnnounceSessionActive_ === 'function' &&
    isCategoryAnnounceSessionActive_()) ||
    (typeof categoryAnnounce !== 'undefined' && categoryAnnounce && categoryAnnounce.playing);
  var playKind = (typeof categoryAnnounce !== 'undefined' && categoryAnnounce)
    ? categoryAnnounce.playKind
    : null;
  if (onTop) {
    if (typeof startAudioPrepare !== 'undefined' && startAudioPrepare && startAudioPrepare.busy) {
      return 'T2';
    }
    if (announceOn && playKind === 'guide') {
      return 'T1';
    }
    return 'T0';
  }
  if (typeof startAudioPrepare !== 'undefined' && startAudioPrepare && startAudioPrepare.busy) {
    return 'L0';
  }
  if (announceOn) {
    if (playKind === 'index') {
      return 'L3';
    }
    if (playKind === 'end') {
      return 'L8';
    }
    if (playKind === 'guide') {
      if (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done &&
          studyEnd.browseStarted && studyEnd.afterL9Next) {
        return 'L10';
      }
      return 'L1';
    }
  }
  if (typeof fieldPlay !== 'undefined' && fieldPlay && fieldPlay.field &&
      typeof isFieldHtmlAudioPlaying_ === 'function' &&
      isFieldHtmlAudioPlaying_(fieldPlay.field)) {
    return fieldPlay.field === 'answer' ? 'L6' : 'L4';
  }
  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    if (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done && studyEnd.browseStarted) {
      return (studyEnd.afterL9Next && isCompletionStartGuideHeard_()) ? 'L11' : 'L12';
    }
    return 'L2';
  }
  if (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done) {
    if (studyEnd.browseStarted) {
      if (studyEnd.afterL9Next && isCompletionStartGuideHeard_()) {
        return 'L11';
      }
      return isCompletionStartGuideHeard_() ? 'L12h' : 'L12';
    }
    return 'L9';
  }
  if (questionCursor && questionCursor.answerShown) {
    return 'L7';
  }
  return 'L5';
}

function isCompletionStartGuideHeard_() {
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(categoryCatalog.no)
    : null;
  var text = (typeof buildCategoryGuideText_ === 'function')
    ? buildCategoryGuideText_(cat)
    : '';
  return typeof wasStartGuideFullyHeard_ === 'function' && wasStartGuideFullyHeard_(cat, text);
}

function areBodyTapsEnabled_() {
  return typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
}

function isPrepareCancelTapAllowed_() {
  var state = detectTapPlayState_();
  return state === 'T2' || state === 'L0';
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
    // どちらかオフ：本文タップは数えない。L0 の4タップだけ開始中止
    if (!areBodyTapsEnabled_() && !isPrepareCancelTapAllowed_()) {
      return;
    }
    if (!areBodyTapsEnabled_() && isPrepareCancelTapAllowed_()) {
      if (count >= 4) {
        if (typeof cancelUiEffectOrPrepareThenHome_ === 'function') {
          cancelUiEffectOrPrepareThenHome_();
        } else {
          goToHome({ sfx: 'home' });
        }
      }
      return;
    }
    // 効果音／waiting：1〜3無効、4＝キャンセルHOME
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
    if (count >= 4) {
      clearBodyTripleChain_();
      if (typeof clearCategoryGuideWait_ === 'function') {
        clearCategoryGuideWait_();
      }
      stopCategoryAnnounce({ cancelPending: true });
      goToHome({ sfx: 'home' });
      return;
    }
    var state = detectTapPlayState_();
    var tripleSteps = (typeof FIELD_AUDIO_SILENCE_REWIND_STEPS_TRIPLE === 'number')
      ? FIELD_AUDIO_SILENCE_REWIND_STEPS_TRIPLE
      : 4;
    if (count === 3) {
      if (tryConsumeBodyTripleChainSecond_()) {
        return;
      }
      if (state === 'L1' || state === 'L3' || state === 'L8' || state === 'L10') {
        if (typeof tryRewindPlayingCategoryAnnounce_ === 'function') {
          tryRewindPlayingCategoryAnnounce_(tripleSteps);
        }
        armBodyTripleChain_(state);
        return;
      }
      if (state === 'L4' || state === 'L6') {
        if (typeof tryRewindPlayingFieldAudio_ === 'function') {
          tryRewindPlayingFieldAudio_(tripleSteps);
        }
        armBodyTripleChain_(state);
        return;
      }
      if (state === 'L2' || state === 'L9' || state === 'L11' || state === 'L12h') {
        if (typeof replayCategoryAnnounceFromWaitTap_ === 'function') {
          // 待ちの3タップは最初から。連続3タップは現行どおり
          replayCategoryAnnounceFromWaitTap_(0);
        }
        armBodyTripleChain_(state === 'L2' || state === 'L12h' ? 'L1' : (state === 'L9' ? 'L8' : 'L10'));
        return;
      }
      if (state === 'L5' || state === 'L7') {
        if (typeof tryReplayFieldWaitTap_ === 'function') {
          // 待ちの3タップは最初から。設問番号案内は読まない
          tryReplayFieldWaitTap_(0);
        } else {
          replayFieldFromBodyDoubleTap_();
        }
        armBodyTripleChain_(state === 'L5' ? 'L4' : 'L6');
        return;
      }
      return;
    }
    // 連続3タップ待ちの約2.5秒は、1／2タップを動作させない（3タップ判定のため内部では数える）
    if ((count === 1 || count === 2) && isBodyTripleChainArmed_()) {
      return;
    }
    if (count === 2) {
      clearBodyTripleChain_();
      if (state === 'L1' || state === 'L3' || state === 'L8' || state === 'L10') {
        if (typeof tryRewindPlayingCategoryAnnounce_ === 'function') {
          tryRewindPlayingCategoryAnnounce_();
        }
        return;
      }
      if (state === 'L4' || state === 'L6') {
        replayFieldFromBodyDoubleTap_();
        return;
      }
      if (state === 'L2' || state === 'L9' || state === 'L11' || state === 'L12h') {
        if (typeof replayCategoryAnnounceFromWaitTap_ === 'function') {
          replayCategoryAnnounceFromWaitTap_(1);
        }
        return;
      }
      if (state === 'L5' || state === 'L7') {
        replayFieldFromBodyDoubleTap_();
        return;
      }
      return;
    }
    if (count >= 1) {
      if (!isBodyTripleChainArmed_()) {
        clearBodyTripleChain_();
      }
      if (state === 'L1' || state === 'L3' || state === 'L8' || state === 'L10') {
        if (typeof tryTogglePauseCategoryAnnounce_ === 'function') {
          tryTogglePauseCategoryAnnounce_();
        }
        return;
      }
      if (state === 'L4' || state === 'L6') {
        if (typeof tryTogglePausePlayingFieldAudio_ === 'function') {
          tryTogglePausePlayingFieldAudio_();
        }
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
    if (!areBodyTapsEnabled_() && !isPrepareCancelTapAllowed_()) {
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
    if (!areBodyTapsEnabled_() && !isPrepareCancelTapAllowed_()) {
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
    if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
      return;
    }
    var btn = dom.startButton;
    if (!btn || btn.disabled) {
      return;
    }
    if (typeof detectTapPlayState_ === 'function' && detectTapPlayState_() === 'T1') {
      if (typeof stopCategoryAnnounce === 'function') {
        stopCategoryAnnounce({ cancelPending: true });
      }
      if (typeof categoryAnnounce !== 'undefined' && categoryAnnounce) {
        categoryAnnounce.heard = null;
      }
    }
    if (typeof studyEnd !== 'undefined' && studyEnd) {
      studyEnd.startGuidePath = 'top';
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
      var topState = detectTapPlayState_();
      if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
        return;
      }
      if (topState === 'T1') {
        var tripleSteps = (typeof FIELD_AUDIO_SILENCE_REWIND_STEPS_TRIPLE === 'number')
          ? FIELD_AUDIO_SILENCE_REWIND_STEPS_TRIPLE
          : 4;
        if (count === 1 && typeof tryTogglePauseCategoryAnnounce_ === 'function') {
          tryTogglePauseCategoryAnnounce_();
          return;
        }
        if (count === 2 && typeof tryRewindPlayingCategoryAnnounce_ === 'function') {
          tryRewindPlayingCategoryAnnounce_();
          return;
        }
        if (count === 3 && typeof tryRewindPlayingCategoryAnnounce_ === 'function') {
          tryRewindPlayingCategoryAnnounce_(tripleSteps);
        }
        return;
      }
      if (count === 1) {
        if (typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn()) {
          playTopCategoryGuideFromSingleClick_();
        }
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
    if (!areBodyTapsEnabled_() && !isPrepareCancelTapAllowed_()) {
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
      // T1 の一時停止／巻き戻しのため、開始案内中は止めない
      if (detectTapPlayState_() !== 'T1') {
        stopCategoryAnnounce({ cancelPending: true });
      }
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
    if (!areBodyTapsEnabled_() && !isPrepareCancelTapAllowed_()) {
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
      if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
        homeTapCount = 0;
        clearHomeTapTimer_();
        return;
      }
      if (detectTapPlayState_() === 'T1') {
        if (homeTapCount >= 4) {
          homeTapCount = 0;
          clearHomeTapTimer_();
          if (typeof stopCategoryAnnounce === 'function') {
            stopCategoryAnnounce({ cancelPending: true });
          }
          if (typeof clearStartGuideHeard_ === 'function') {
            clearStartGuideHeard_();
          }
          return;
        }
        armHomeTapTimer_();
        return;
      }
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
    if (swallowTopCancelClick) {
      swallowTopCancelClick = false;
      if (swallowTopCancelClickTimer) {
        clearTimeout(swallowTopCancelClickTimer);
        swallowTopCancelClickTimer = null;
      }
      e.preventDefault();
      e.stopPropagation();
      return;
    }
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

  // T2：指／PC は TOP のどこでも 4タップ／4クリックで開始中止（読みトグルに関係なく）
  var topCancelCount = 0;
  var topCancelTimer = null;
  var topCancelPress = false;
  var topCancelMoved = false;
  var topCancelX = 0;
  var topCancelY = 0;

  function clearTopCancelTimer_() {
    if (topCancelTimer) {
      clearTimeout(topCancelTimer);
      topCancelTimer = null;
    }
  }

  var swallowTopCancelClick = false;
  var swallowTopCancelClickTimer = null;

  function armSwallowTopCancelClick_() {
    swallowTopCancelClick = true;
    if (swallowTopCancelClickTimer) {
      clearTimeout(swallowTopCancelClickTimer);
    }
    swallowTopCancelClickTimer = setTimeout(function() {
      swallowTopCancelClickTimer = null;
      swallowTopCancelClick = false;
    }, 400);
  }

  function cancelTopPrepareFromTaps_() {
    topCancelCount = 0;
    clearTopCancelTimer_();
    armSwallowTopCancelClick_();
    if (typeof stopCategoryAnnounce === 'function') {
      stopCategoryAnnounce({ cancelPending: true });
    }
    if (typeof cancelStartAudioPrepare_ === 'function') {
      cancelStartAudioPrepare_();
    }
    if (typeof stopUiClickSfx === 'function') {
      stopUiClickSfx();
    }
  }

  document.addEventListener('pointerdown', function(e) {
    if (isAndroidMouseEvent_(e) || isAndroidMouseBlockedByOverlay_()) {
      return;
    }
    if (!isHomeScreenActive_() || detectTapPlayState_() !== 'T2') {
      return;
    }
    if (typeof e.button === 'number' && e.button !== 0) {
      return;
    }
    topCancelPress = true;
    topCancelMoved = false;
    topCancelX = e.clientX;
    topCancelY = e.clientY;
    clearTopCancelTimer_();
  }, true);

  document.addEventListener('pointermove', function(e) {
    if (!topCancelPress) {
      return;
    }
    var dx = e.clientX - topCancelX;
    var dy = e.clientY - topCancelY;
    if ((dx * dx + dy * dy) > (LEARNING_GESTURE_MOVE_PX * LEARNING_GESTURE_MOVE_PX)) {
      topCancelMoved = true;
    }
  }, true);

  document.addEventListener('pointerup', function(e) {
    if (!topCancelPress) {
      return;
    }
    topCancelPress = false;
    if (isAndroidMouseEvent_(e) || !isHomeScreenActive_() || detectTapPlayState_() !== 'T2') {
      topCancelCount = 0;
      clearTopCancelTimer_();
      return;
    }
    if (topCancelMoved || isAndroidMouseBlockedByOverlay_()) {
      topCancelCount = 0;
      clearTopCancelTimer_();
      return;
    }
    topCancelCount += 1;
    if (topCancelCount >= 4) {
      cancelTopPrepareFromTaps_();
      return;
    }
    clearTopCancelTimer_();
    topCancelTimer = setTimeout(function() {
      topCancelTimer = null;
      topCancelCount = 0;
    }, LEARNING_BODY_DOUBLE_TAP_MS);
  }, true);

  document.addEventListener('pointercancel', function() {
    if (!topCancelPress && topCancelCount <= 0) {
      return;
    }
    topCancelPress = false;
    topCancelCount = 0;
    clearTopCancelTimer_();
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
 * カテゴリ名編集鉛筆（Ans後の学習中のみ。出題／解答／noteと同条件）
 */
function updateCategoryNameEditPencil() {
  var learningPencil = dom.learningCategoryNameEditPencil;
  if (!learningPencil) {
    return;
  }
  var show = !updateMode.active && !studyEnd.done && questionCursor.answerShown;
  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    show = false;
  }
  var learningNo = categoryCatalog && categoryCatalog.no != null ? String(categoryCatalog.no) : '';
  learningPencil.hidden = !(show && !!learningNo);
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
  if (!(!studyEnd.done && questionCursor.answerShown && isFieldAudioBusy())) {
    return false;
  }
  if (typeof fieldPlay !== 'undefined' && fieldPlay && fieldPlay.userPaused &&
      !(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    return false;
  }
  return true;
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
