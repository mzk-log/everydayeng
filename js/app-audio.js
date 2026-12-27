// 音声キャッシュをクリア
function clearAudioCache() {
  // メモリキャッシュをクリア
  audioCache = {};
  
  // localStorageのキャッシュをクリア
  try {
    var keysToRemove = [];
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key && key.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(function(key) {
      localStorage.removeItem(key);
    });
  } catch (e) {
    console.warn('キャッシュのクリアに失敗しました。', e);
  }
}

/**
 * 出題／解答欄の再生ボタン参照を返す
 * @param {string} fieldType - 'question' | 'answer'
 * @returns {HTMLElement|null}
 */
function getFieldPlayButton(fieldType) {
  return document.getElementById(fieldType === 'answer' ? 'answerPlayButton' : 'questionPlayButton');
}

/**
 * 再生ボタンに短押し再生／長押し再作成を割り当て（マウス・タッチ両対応）
 * @param {HTMLElement|null} button
 * @param {string} fieldType - 'question' | 'answer'
 */
function bindFieldPlayButton(button, fieldType) {
  if (!button) return;
  
  var pressTimer = null;
  var longPressFired = false;
  var pressActive = false;
  var activePointerId = null;
  
  function clearPressTimer() {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    button.classList.remove('is-long-pressing');
  }
  
  button.addEventListener('pointerdown', function(e) {
    if (button.disabled) return;
    if (typeof e.button === 'number' && e.button !== 0) return;
    
    pressActive = true;
    longPressFired = false;
    activePointerId = e.pointerId;
    clearPressTimer();
    
    try {
      button.setPointerCapture(e.pointerId);
    } catch (err) {
      // ignore
    }
    
    pressTimer = setTimeout(function() {
      pressTimer = null;
      if (!pressActive || button.disabled) return;
      // 取得／再生中は長押し再作成しない（短押しは一時停止／再開）
      if (isFieldAudioBusy()) {
        longPressFired = true;
        return;
      }
      longPressFired = true;
      button.classList.add('is-long-pressing');
      if (navigator.vibrate) {
        try { navigator.vibrate(30); } catch (err) { /* ignore */ }
      }
      if (fieldType === 'answer' && typeof isCategoryGuideAwaitingAdvance === 'function' &&
          isCategoryGuideAwaitingAdvance()) {
        if (typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn()) {
          replayCategoryGuideFromWait_(true);
        }
      } else if (fieldType === 'answer' && typeof isCompletionAnnounceReplayActive === 'function' &&
          isCompletionAnnounceReplayActive()) {
        replayCompletionAnnounce_(true);
      } else {
        recreateFieldAudio(fieldType);
      }
      button.classList.remove('is-long-pressing');
    }, FIELD_PLAY_LONG_PRESS_MS);
  });
  
  function handlePressEnd(e) {
    if (activePointerId != null && e.pointerId != null && e.pointerId !== activePointerId) {
      return;
    }
    var wasActive = pressActive;
    var wasLong = longPressFired;
    clearPressTimer();
    pressActive = false;
    activePointerId = null;
    
    try {
      if (e.pointerId != null && button.hasPointerCapture && button.hasPointerCapture(e.pointerId)) {
        button.releasePointerCapture(e.pointerId);
      }
    } catch (err) {
      // ignore
    }
    
    if (!wasActive || wasLong || button.disabled) return;
    if (fieldType === 'answer' && typeof isCategoryGuideAwaitingAdvance === 'function' &&
        isCategoryGuideAwaitingAdvance()) {
      if (typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn()) {
        replayCategoryGuideFromWait_(false);
      }
      return;
    }
    if (fieldType === 'answer' && typeof isCompletionAnnounceReplayActive === 'function' &&
        isCompletionAnnounceReplayActive()) {
      replayCompletionAnnounce_(false);
      return;
    }
    if (isFieldHtmlAudioPlaying_(fieldType)) {
      tryTogglePausePlayingFieldAudio_();
      return;
    }
    playFieldAudio(fieldType, false);
  }
  
  button.addEventListener('pointerup', handlePressEnd);
  button.addEventListener('pointercancel', function(e) {
    if (activePointerId != null && e.pointerId != null && e.pointerId !== activePointerId) {
      return;
    }
    longPressFired = true; // 短押し再生を抑止
    clearPressTimer();
    pressActive = false;
    activePointerId = null;
  });
  
  // click は pointer で処理済み（二重発火防止）
  button.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();
  });
  
  // 長押し時のコンテキストメニューを抑止
  button.addEventListener('contextmenu', function(e) {
    e.preventDefault();
  });
}

/**
 * 出題／解答の再生ボタン有効／無効を更新
 * 出題再生＝下ナビ（リトライとHOMEの間）、解答再生＝下ナビ左。無効時も枠維持し薄い表示（is-inactive）
 */
function updateFieldPlayButtons() {
  var item = getCurrentLearningItem();
  var qBtn = getFieldPlayButton('question');
  var aBtn = getFieldPlayButton('answer');
  var questionPlaySlot = dom.navQuestionPlaySlot;
  var answerPlaySlot = dom.navAnswerPlaySlot;
  var answerPlayLabel = dom.navAnswerPlayLabel;
  var guideWait = typeof isCategoryGuideAwaitingAdvance === 'function' &&
    isCategoryGuideAwaitingAdvance();
  
  function isLoading(btn) {
    return !!(btn && btn.querySelector('.play-button-spinner'));
  }

  var completionReplayUi = typeof isCompletionAnnounceReplayUiActive === 'function' &&
    isCompletionAnnounceReplayUiActive();
  var completionReplay = typeof isCompletionAnnounceReplayActive === 'function' &&
    isCompletionAnnounceReplayActive();
  var completionLabel = 'Title';
  if (completionReplayUi && categoryAnnounce.completionReplayKind === 'end') {
    completionLabel = 'End';
  }

  if (answerPlayLabel) {
    if (guideWait) {
      answerPlayLabel.textContent = 'Title';
    } else if (completionReplayUi) {
      answerPlayLabel.textContent = completionLabel;
    } else {
      answerPlayLabel.textContent = 'Ans';
    }
  }
  
  var bothOn = typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
  if (guideWait) {
    if (qBtn && !isLoading(qBtn)) qBtn.disabled = true;
    if (aBtn && !isLoading(aBtn)) aBtn.disabled = !bothOn;
    if (questionPlaySlot) {
      questionPlaySlot.classList.add('is-inactive');
    }
    if (answerPlaySlot) {
      if (bothOn) {
        answerPlaySlot.classList.remove('is-inactive');
      } else {
        answerPlaySlot.classList.add('is-inactive');
      }
    }
    refreshAdvanceNavControls();
    return;
  }

  if (completionReplayUi) {
    var replayBlocked = !!isCategoryTransitionInProgress ||
      (typeof startAudioPrepare !== 'undefined' && startAudioPrepare && startAudioPrepare.busy) ||
      !bothOn;
    if (qBtn && !isLoading(qBtn)) qBtn.disabled = true;
    if (aBtn && !isLoading(aBtn)) aBtn.disabled = replayBlocked;
    if (questionPlaySlot) {
      questionPlaySlot.classList.add('is-inactive');
    }
    if (answerPlaySlot) {
      if (replayBlocked) {
        answerPlaySlot.classList.add('is-inactive');
      } else {
        answerPlaySlot.classList.remove('is-inactive');
      }
    }
    return;
  }
  
  if (!item || studyEnd.done) {
    if (qBtn && !isLoading(qBtn)) qBtn.disabled = true;
    if (aBtn && !isLoading(aBtn)) aBtn.disabled = true;
    if (questionPlaySlot) {
      questionPlaySlot.classList.add('is-inactive');
    }
    if (answerPlaySlot) {
      answerPlaySlot.classList.add('is-inactive');
    }
    // 学習完了時はナビの再入更新ループを避ける
    if (!studyEnd.done) {
      refreshAdvanceNavControls();
    }
    return;
  }
  
  var qText = getEffectiveQuestion(item);
  var audioBusy = fieldPlay.field !== null;
  var playingQuestion = isFieldHtmlAudioPlaying_('question');
  var playingAnswer = isFieldHtmlAudioPlaying_('answer');
  // 取得待ちは不可。自欄セッション中は短押しの一時停止／再開のため有効
  var canPlayQuestion = !!qText && !isImageUrl(qText) && (!audioBusy || playingQuestion);
  if (qBtn && !isLoading(qBtn)) {
    qBtn.disabled = !canPlayQuestion;
  }
  if (questionPlaySlot) {
    questionPlaySlot.classList.toggle('is-inactive', !canPlayQuestion || isLoading(qBtn));
  }
  
  var aText = getEffectiveAnswer(item);
  var canPlayAnswer = !!questionCursor.answerShown && !!aText && !isImageUrl(aText) &&
    (!audioBusy || playingAnswer);
  if (aBtn && !isLoading(aBtn)) {
    aBtn.disabled = !canPlayAnswer;
  }
  if (answerPlaySlot) {
    // 取得中スピナー表示中は操作不可だが、枠は維持（薄い表示）
    answerPlaySlot.classList.toggle('is-inactive', !canPlayAnswer || isLoading(aBtn));
  }
  
  refreshAdvanceNavControls();
}

/**
 * 出題／解答の TTS 取得中または再生中か
 * @returns {boolean}
 */
function isFieldAudioBusy() {
  return fieldPlay.field !== null;
}

/**
 * 指定欄の HTMLAudio セッション中か（再生中・一時停止中。取得待ち・pending は含まない）
 * @param {string} fieldType - 'question' | 'answer'
 * @returns {boolean}
 */
function isFieldHtmlAudioPlaying_(fieldType) {
  if (!fieldType || fieldPlay.field !== fieldType) {
    return false;
  }
  var a = fieldPlay.audio;
  return !!(a && a.kind === 'html' && a.element && !a.stopped);
}

/**
 * ハンドルの再生倍率を取得
 * @param {{playbackRate?: number, element?: HTMLAudioElement}|null} handle
 * @returns {number}
 */
function getFieldAudioPlaybackRate_(handle) {
  var rate = Number(handle && handle.playbackRate);
  if ((!isFinite(rate) || rate <= 0) && handle && handle.element) {
    rate = Number(handle.element.playbackRate);
  }
  if (!isFinite(rate) || rate <= 0) {
    return 1;
  }
  return rate;
}

/**
 * 無音未解析時のフォールバック戻し量（メディア秒）
 * 目標＝壁時計秒×playbackRate を、メディア下限〜上限でクランプ
 * @param {{duration?: number, element?: HTMLAudioElement, playbackRate?: number}|null} handle
 * @returns {number}
 */
function getFieldAudioRewindMediaSec_(handle) {
  var wall = typeof FIELD_AUDIO_REWIND_WALL_SEC === 'number' ? FIELD_AUDIO_REWIND_WALL_SEC : 5.5;
  if (!(isFinite(wall) && wall > 0)) {
    wall = 5.5;
  }
  var minSec = typeof FIELD_AUDIO_REWIND_MEDIA_MIN_SEC === 'number'
    ? FIELD_AUDIO_REWIND_MEDIA_MIN_SEC
    : 2;
  var maxSec = typeof FIELD_AUDIO_REWIND_MEDIA_MAX_SEC === 'number'
    ? FIELD_AUDIO_REWIND_MEDIA_MAX_SEC
    : 12;
  if (!(isFinite(minSec) && minSec > 0)) {
    minSec = 2;
  }
  if (!(isFinite(maxSec) && maxSec > 0)) {
    maxSec = 12;
  }
  if (maxSec < minSec) {
    maxSec = minSec;
  }
  var media = wall * getFieldAudioPlaybackRate_(handle);
  if (media < minSec) {
    media = minSec;
  }
  if (media > maxSec) {
    media = maxSec;
  }
  var d = Number(handle && handle.duration);
  if (!(isFinite(d) && d > 0) && handle && handle.element) {
    d = Number(handle.element.duration);
  }
  if (isFinite(d) && d > 0 && handle &&
      !(typeof handle.duration === 'number' && isFinite(handle.duration) && handle.duration > 0)) {
    handle.duration = d;
  }
  return media;
}

/**
 * AudioBuffer から句区切り用の無音区間を抽出
 * @param {AudioBuffer} buffer
 * @returns {{start: number, end: number}[]}
 */
function computeSilenceRegionsFromAudioBuffer_(buffer) {
  if (!buffer || typeof buffer.getChannelData !== 'function') {
    return [];
  }
  var sr = buffer.sampleRate || 44100;
  var data = buffer.getChannelData(0);
  var frameMs = typeof FIELD_AUDIO_SILENCE_FRAME_MS === 'number' ? FIELD_AUDIO_SILENCE_FRAME_MS : 20;
  if (!(isFinite(frameMs) && frameMs > 0)) {
    frameMs = 20;
  }
  var frame = Math.max(1, Math.floor(sr * frameMs / 1000));
  var nFrames = Math.floor(data.length / frame);
  if (nFrames <= 0) {
    return [];
  }
  var rms = new Float32Array(nFrames);
  var i;
  var j;
  for (i = 0; i < nFrames; i++) {
    var sum = 0;
    var base = i * frame;
    for (j = 0; j < frame; j++) {
      var v = data[base + j];
      sum += v * v;
    }
    rms[i] = Math.sqrt(sum / frame + 1e-12);
  }
  var sorted = Array.prototype.slice.call(rms);
  sorted.sort(function(a, b) { return a - b; });
  var peakIdx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  var peak = sorted[peakIdx];
  if (!(peak > 0)) {
    return [];
  }
  var ratio = typeof FIELD_AUDIO_SILENCE_PEAK_RATIO === 'number' ? FIELD_AUDIO_SILENCE_PEAK_RATIO : 0.12;
  if (!(isFinite(ratio) && ratio > 0)) {
    ratio = 0.12;
  }
  var thr = peak * ratio;
  var minMs = typeof FIELD_AUDIO_SILENCE_MIN_MS === 'number' ? FIELD_AUDIO_SILENCE_MIN_MS : 250;
  if (!(isFinite(minMs) && minMs > 0)) {
    minMs = 250;
  }
  var frameSec = frame / sr;
  var regions = [];
  i = 0;
  while (i < nFrames) {
    if (rms[i] >= thr) {
      i += 1;
      continue;
    }
    var startIdx = i;
    while (i < nFrames && rms[i] < thr) {
      i += 1;
    }
    var durMs = (i - startIdx) * frameSec * 1000;
    if (durMs >= minMs) {
      regions.push({
        start: startIdx * frameSec,
        end: i * frameSec
      });
    }
  }
  return regions;
}

/**
 * 近い無音を1区切りに結合（巻き戻し用）。間隔が壁時計閾値×倍率未満なら同一とみなす。
 * @param {{start: number, end: number}[]} regions
 * @param {number} playbackRate
 * @returns {{start: number, end: number}[]}
 */
function mergeSilenceRegionsForRewind_(regions, playbackRate) {
  if (!regions || !regions.length) {
    return [];
  }
  var rate = Number(playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 1;
  }
  var wallGap = typeof FIELD_AUDIO_SILENCE_MERGE_WALL_SEC === 'number'
    ? FIELD_AUDIO_SILENCE_MERGE_WALL_SEC
    : 0.3;
  if (!(isFinite(wallGap) && wallGap >= 0)) {
    wallGap = 0.3;
  }
  var maxGap = wallGap * rate;
  var merged = [];
  var cur = null;
  var i;
  for (i = 0; i < regions.length; i++) {
    var r = regions[i];
    if (!r) {
      continue;
    }
    var rs = Number(r.start);
    var re = Number(r.end);
    if (!isFinite(rs) || !isFinite(re) || re < rs) {
      continue;
    }
    if (!cur) {
      cur = { start: rs, end: re };
      continue;
    }
    // 直前無音の終わり〜次の始まりが近ければ同一区切り
    if (rs - cur.end <= maxGap) {
      if (re > cur.end) {
        cur.end = re;
      }
      if (rs < cur.start) {
        cur.start = rs;
      }
    } else {
      merged.push(cur);
      cur = { start: rs, end: re };
    }
  }
  if (cur) {
    merged.push(cur);
  }
  return merged;
}

/**
 * 現在位置より前の無音開始時刻（既定は2つ前）。候補が steps 未満なら先頭 0。
 * 近い無音は結合してから数える。いま無音の真っ中／無音終了直後は候補外。
 * @param {{start: number, end: number}[]} regions
 * @param {number} currentTime
 * @param {number} [playbackRate]
 * @param {number} [stepsOverride] - 指定時は FIELD_AUDIO_SILENCE_REWIND_STEPS より優先
 * @returns {number}
 */
function findPrevSilenceStart_(regions, currentTime, playbackRate, stepsOverride) {
  if (!regions || !regions.length) {
    return 0;
  }
  var t = Number(currentTime);
  if (!isFinite(t) || t < 0) {
    t = 0;
  }
  var pad = typeof FIELD_AUDIO_SILENCE_LOOKBACK_PAD_SEC === 'number'
    ? FIELD_AUDIO_SILENCE_LOOKBACK_PAD_SEC
    : 0.12;
  if (!(isFinite(pad) && pad >= 0)) {
    pad = 0.12;
  }
  var wallAfter = typeof FIELD_AUDIO_SILENCE_MIN_SPEECH_WALL_SEC === 'number'
    ? FIELD_AUDIO_SILENCE_MIN_SPEECH_WALL_SEC
    : 1.0;
  if (!(isFinite(wallAfter) && wallAfter > 0)) {
    wallAfter = 1.0;
  }
  var rate = Number(playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 1;
  }
  // 無音終了からこのメディア秒以上進んで初めて、その無音を戻り先にしてよい
  var minAfter = wallAfter * rate;
  var steps = Number(stepsOverride);
  if (!(isFinite(steps) && steps >= 1)) {
    steps = typeof FIELD_AUDIO_SILENCE_REWIND_STEPS === 'number'
      ? FIELD_AUDIO_SILENCE_REWIND_STEPS
      : 2;
  }
  if (!(isFinite(steps) && steps >= 1)) {
    steps = 2;
  }
  steps = Math.floor(steps);
  var merged = mergeSilenceRegionsForRewind_(regions, rate);
  var candidates = [];
  var i;
  for (i = 0; i < merged.length; i++) {
    var r = merged[i];
    if (!r) {
      continue;
    }
    var rs = Number(r.start);
    var re = Number(r.end);
    if (!isFinite(rs) || !isFinite(re)) {
      continue;
    }
    // いまこの無音の中（または直後）→ スキップしてより前を探す
    if (t >= rs && t <= re + 0.05) {
      continue;
    }
    // 現在位置より十分前に始まった無音だけ
    if (rs >= t - pad) {
      continue;
    }
    // 無音のあと少ししか再生していない（戻した直後の再2タップ等）→ この無音は候補外
    if (t < re + minAfter) {
      continue;
    }
    candidates.push(rs);
  }
  // 候補が steps 未満（例：2つ前だが無音が1つだけ）→ 先頭へ
  if (candidates.length < steps) {
    return 0;
  }
  // 時間順の末尾が直近。steps=2 なら末尾から2番目＝2つ前
  return candidates[candidates.length - steps];
}

/**
 * audioData の無音区間を用意し、再生ハンドルへ載せる
 * @param {{sourceAudioData?: Object, silenceRegions?: Array}|null} handle
 * @returns {Promise<{start: number, end: number}[]>}
 */
function ensureSilenceRegionsOnHandle_(handle) {
  if (!handle) {
    return Promise.resolve([]);
  }
  if (handle.silenceRegions && handle.silenceRegions.length) {
    return Promise.resolve(handle.silenceRegions);
  }
  var ad = handle.sourceAudioData;
  if (!ad) {
    return Promise.resolve([]);
  }
  if (ad.silenceAnalyzeFailed) {
    return Promise.resolve([]);
  }
  if (ad.silenceRegions) {
    handle.silenceRegions = ad.silenceRegions;
    return Promise.resolve(ad.silenceRegions);
  }
  if (ad.silencePromise) {
    return ad.silencePromise.then(function(regions) {
      if (fieldPlay.audio === handle ||
          (typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
           categoryAnnounce.audio === handle)) {
        handle.silenceRegions = regions;
      }
      return regions;
    });
  }
  ad.silencePromise = decodeAudioDataToBuffer_(ad).then(function(buffer) {
    var regions = computeSilenceRegionsFromAudioBuffer_(buffer);
    ad.silenceRegions = regions;
    ad.silencePromise = null;
    if (fieldPlay.audio && fieldPlay.audio.sourceAudioData === ad) {
      fieldPlay.audio.silenceRegions = regions;
    }
    if (typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
        categoryAnnounce.audio && categoryAnnounce.audio.sourceAudioData === ad) {
      categoryAnnounce.audio.silenceRegions = regions;
    }
    if (typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
        categoryAnnounce.endedReplay &&
        categoryAnnounce.endedReplay.sourceAudioData === ad &&
        regions && regions.length) {
      categoryAnnounce.endedReplay.silenceRegions =
        typeof regions.slice === 'function' ? regions.slice() : regions;
    }
    return regions;
  }, function() {
    ad.silencePromise = null;
    ad.silenceAnalyzeFailed = true;
    return [];
  });
  return ad.silencePromise;
}

/**
 * @returns {number}
 */
function getHtmlAudioMuteGateMs_() {
  var ms = typeof FIELD_AUDIO_MUTE_GATE_MS === 'number' ? FIELD_AUDIO_MUTE_GATE_MS : 50;
  if (!(isFinite(ms) && ms >= 0)) {
    return 50;
  }
  return ms;
}

/**
 * ゲート用に元音量を覚える
 * @param {HTMLAudioElement|null} el
 * @param {Object|null} handle
 * @returns {number}
 */
function rememberHtmlAudioGateVolume_(el, handle) {
  if (handle && typeof handle.gateVolume === 'number' && handle.gateVolume > 0) {
    return handle.gateVolume;
  }
  var v = Number(el && el.volume);
  if (!isFinite(v) || v <= 0) {
    v = 1;
  }
  if (handle) {
    handle.gateVolume = v;
  }
  return v;
}

/**
 * 短い無音ゲートのあと音量を戻す（Android のシーク／再開ノイズ対策）
 * @param {HTMLAudioElement|null} el
 * @param {Object|null} handle
 */
function unmuteHtmlAudioAfterGate_(el, handle) {
  var vol = rememberHtmlAudioGateVolume_(el, handle);
  var ms = getHtmlAudioMuteGateMs_();
  setTimeout(function() {
    if (!el || !handle || handle.stopped) {
      return;
    }
    var isFieldHandle = fieldPlay.audio === handle;
    var isAnnounceHandle = typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
      categoryAnnounce.audio === handle;
    if (!isFieldHandle && !isAnnounceHandle) {
      return;
    }
    if (isFieldHandle && fieldPlay.userPaused) {
      return;
    }
    if (isAnnounceHandle && categoryAnnounce.userPaused) {
      return;
    }
    try {
      el.volume = vol;
    } catch (err) {
      // ignore
    }
  }, ms);
}

/**
 * 再生位置を移動して再生を続ける（前後を短く mute）
 * @param {HTMLAudioElement} el
 * @param {Object} handle
 * @param {number} nextTime
 * @returns {boolean}
 */
function seekPlayingFieldAudioTo_(el, handle, nextTime) {
  var next = Number(nextTime);
  if (!isFinite(next) || next < 0) {
    next = 0;
  }
  rememberHtmlAudioGateVolume_(el, handle);
  try {
    el.volume = 0;
  } catch (errVol) {
    // ignore
  }
  try {
    el.currentTime = next;
  } catch (err) {
    try {
      el.currentTime = 0;
      next = 0;
    } catch (err2) {
      try {
        el.volume = rememberHtmlAudioGateVolume_(el, handle);
      } catch (err3) {
        // ignore
      }
      return false;
    }
  }
  fieldPlay.userPaused = false;
  if (el.paused) {
    var playRet = el.play();
    if (playRet && typeof playRet.catch === 'function') {
      playRet.catch(function() { /* ignore */ });
    }
  }
  unmuteHtmlAudioAfterGate_(el, handle);
  armAudioBusyWatchdog_(handle);
  return true;
}

/**
 * 再生中でなければ無音解析を進める（再生中はデコードしない）
 * @param {Object|null} handle
 */
function scheduleSilenceAnalyzeWhenIdle_(handle) {
  if (!handle || !handle.sourceAudioData) {
    return;
  }
  var ad = handle.sourceAudioData;
  if (ad.silenceRegions) {
    handle.silenceRegions = ad.silenceRegions;
    return;
  }
  if (ad.silenceAnalyzeFailed) {
    return;
  }
  var el = handle.element;
  var activelyPlaying = !!(el && !el.paused && !fieldPlay.userPaused && !handle.stopped);
  if (activelyPlaying) {
    ad.silenceAnalyzeDeferred = true;
    return;
  }
  ensureSilenceRegionsOnHandle_(handle).then(function(regions) {
    if (fieldPlay.endedReplay && regions && regions.length) {
      fieldPlay.endedReplay.silenceRegions =
        typeof regions.slice === 'function' ? regions.slice() : regions;
    }
  });
}

/**
 * 一時停止からの再開位置（直近の無音始まり。未解析時は壁時計フォールバック）
 * @param {Object} handle
 * @param {HTMLAudioElement} el
 * @returns {number}
 */
function getResumeFieldAudioSeekTime_(handle, el) {
  var t = Number(el && el.currentTime);
  if (!isFinite(t) || t < 0) {
    t = 0;
  }
  var regions = handle && handle.silenceRegions;
  if ((!regions || !regions.length) && handle && handle.sourceAudioData &&
      handle.sourceAudioData.silenceRegions) {
    regions = handle.sourceAudioData.silenceRegions;
    handle.silenceRegions = regions;
  }
  if (regions && regions.length) {
    return findPrevSilenceStart_(
      regions,
      t,
      getFieldAudioPlaybackRate_(handle),
      1
    );
  }
  if (handle && handle.sourceAudioData) {
    handle.sourceAudioData.silenceAnalyzeDeferred = true;
  }
  var mediaDelta = getFieldAudioRewindMediaSec_(handle);
  return (t <= mediaDelta) ? 0 : (t - mediaDelta);
}

/**
 * 再生／一時停止中の出題／解答を一時停止または再開する。成功したら true。
 * 再開時は直近の無音始まり（steps=1）へ戻してから再生。未解析時は壁時計フォールバック。
 * 切替前後を短く mute する。
 * @returns {boolean}
 */
function tryTogglePausePlayingFieldAudio_() {
  if (!fieldPlay.field || !isFieldHtmlAudioPlaying_(fieldPlay.field)) {
    return false;
  }
  var a = fieldPlay.audio;
  var el = a.element;
  if (fieldPlay.userPaused || el.paused) {
    return seekPlayingFieldAudioTo_(el, a, getResumeFieldAudioSeekTime_(a, el));
  }
  rememberHtmlAudioGateVolume_(el, a);
  try {
    el.volume = 0;
  } catch (errVol2) {
    // ignore
  }
  fieldPlay.userPaused = true;
  // 一時停止中は busy 期限を止め、意図的 pause をスタック扱いにしない
  clearAudioBusyWatchdogs_();
  try {
    el.pause();
  } catch (err) {
    fieldPlay.userPaused = false;
    try {
      el.volume = rememberHtmlAudioGateVolume_(el, a);
    } catch (err2) {
      // ignore
    }
    armAudioBusyWatchdog_(a);
    return false;
  }
  // 一時停止中に無音解析（再生音が無いあいだ）
  scheduleSilenceAnalyzeWhenIdle_(a);
  return true;
}

/**
 * 再生／一時停止中の出題／解答を直近の無音始まりへ戻して再生する。成功したら true。
 * 無音未解析時は壁時計フォールバック。一時停止中なら戻して再生開始。
 * @returns {boolean}
 */
/**
 * 再生／一時停止中の出題／解答を無音区切りへ巻き戻す。成功したら true。
 * @param {number} [stepsOverride] - 省略時は FIELD_AUDIO_SILENCE_REWIND_STEPS（2タップ）
 * @returns {boolean}
 */
function tryRewindPlayingFieldAudio_(stepsOverride) {
  if (!fieldPlay.field || !isFieldHtmlAudioPlaying_(fieldPlay.field)) {
    return false;
  }
  var a = fieldPlay.audio;
  var el = a.element;
  var t = Number(el.currentTime);
  if (!isFinite(t) || t < 0) {
    t = 0;
  }
  var regions = a.silenceRegions;
  if ((!regions || !regions.length) && a.sourceAudioData && a.sourceAudioData.silenceRegions) {
    regions = a.sourceAudioData.silenceRegions;
    a.silenceRegions = regions;
  }
  if (regions && regions.length) {
    return seekPlayingFieldAudioTo_(
      el,
      a,
      findPrevSilenceStart_(regions, t, getFieldAudioPlaybackRate_(a), stepsOverride)
    );
  }
  // 再生中はデコードしない。壁時計フォールバックのみ（解析は一時停止／終了後）
  if (a.sourceAudioData) {
    a.sourceAudioData.silenceAnalyzeDeferred = true;
  }
  var mediaDelta = getFieldAudioRewindMediaSec_(a);
  var next = (t <= mediaDelta) ? 0 : (t - mediaDelta);
  return seekPlayingFieldAudioTo_(el, a, next);
}

/**
 * 出題／解答音声の自然終了直後か
 * @returns {boolean}
 */
function isFieldAudioEndedReplayActive() {
  return !!(fieldPlay.endedReplay && fieldPlay.endedReplay.field);
}

function clearFieldEndedReplay_() {
  fieldPlay.endedReplay = null;
}

/**
 * 自然終了時に聞き直し用の終了状態を残す
 * @param {string} fieldType
 * @param {Object|null} handle
 */
function setFieldEndedReplayFromHandle_(fieldType, handle) {
  if (!fieldType || !handle || handle.kind !== 'html') {
    clearFieldEndedReplay_();
    return;
  }
  var regions = handle.silenceRegions;
  if ((!regions || !regions.length) && handle.sourceAudioData && handle.sourceAudioData.silenceRegions) {
    regions = handle.sourceAudioData.silenceRegions;
  }
  var dur = Number(handle.duration);
  if (!(isFinite(dur) && dur > 0) && handle.element) {
    dur = Number(handle.element.duration);
  }
  if (!(isFinite(dur) && dur > 0)) {
    dur = 0;
  }
  var ad = handle.sourceAudioData || null;
  fieldPlay.endedReplay = {
    field: fieldType,
    silenceRegions: (regions && typeof regions.slice === 'function') ? regions.slice() : (regions || null),
    playbackRate: getFieldAudioPlaybackRate_(handle),
    duration: dur,
    sourceAudioData: ad
  };
  // 再生は終わっているので、ここで無音解析してよい
  if ((!regions || !regions.length) && ad && !ad.silenceAnalyzeFailed) {
    ensureSilenceRegionsOnHandle_({ sourceAudioData: ad }).then(function(regs) {
      if (!fieldPlay.endedReplay || fieldPlay.endedReplay.field !== fieldType) {
        return;
      }
      if (regs && regs.length) {
        fieldPlay.endedReplay.silenceRegions =
          typeof regs.slice === 'function' ? regs.slice() : regs;
      }
    });
  }
}

/**
 * 終了直後の2タップ：最後の文の頭へ戻して再生
 * @returns {boolean}
 */
function tryReplayLastSentenceAfterEnded_() {
  var er = fieldPlay.endedReplay;
  if (!er || !er.field) {
    return false;
  }
  var field = er.field;
  var dur = Number(er.duration);
  var rate = Number(er.playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 1;
  }
  var startAt = 0;
  if (er.silenceRegions && er.silenceRegions.length && isFinite(dur) && dur > 0) {
    // 末尾からは「1つ前」＝最後の文の始まり
    startAt = findPrevSilenceStart_(er.silenceRegions, dur, rate, 1);
  } else if (isFinite(dur) && dur > 0) {
    var mediaDelta = getFieldAudioRewindMediaSec_({
      playbackRate: rate,
      duration: dur
    });
    startAt = (dur <= mediaDelta) ? 0 : (dur - mediaDelta);
  }
  playFieldAudio(field, false, { seekToMediaSec: startAt });
  return true;
}

/**
 * 終了直後の3タップ：その欄を先頭から再生
 * 出題欄は設問番号案内のあと出題を再生する
 * @returns {boolean}
 */
function tryReplayFieldFromStartAfterEnded_() {
  var er = fieldPlay.endedReplay;
  if (!er || !er.field) {
    return false;
  }
  if (er.field === 'question' && typeof playQuestionIndexAnnounceThen_ === 'function') {
    playQuestionIndexAnnounceThen_({ playQuestion: true });
    return true;
  }
  playFieldAudio(er.field, false);
  return true;
}

/**
 * 再生開始直後の保留シークを適用
 * @param {Object|null} handle
 */
function applyPendingFieldSeek_(handle) {
  var seekTo = fieldPlay.pendingSeekMediaSec;
  fieldPlay.pendingSeekMediaSec = null;
  if (seekTo == null || !handle || !handle.element) {
    return;
  }
  var n = Number(seekTo);
  if (!isFinite(n) || n < 0) {
    return;
  }
  seekPlayingFieldAudioTo_(handle.element, handle, n);
}

/**
 * 効果音または本問音声のあいだ、START／Ans／Next／End を止めるか
 * @returns {boolean}
 */
function isNavActionLockedByAudio() {
  if (typeof isCompletionSfxPlaying_ === 'function' && isCompletionSfxPlaying_()) {
    return true;
  }
  var bothOn = typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
  if (typeof isCategoryAnnouncePlaying_ === 'function' && isCategoryAnnouncePlaying_()) {
    // どちらかオフの案内一時停止中は Ans／Next を受け付ける
    if (!(typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
        categoryAnnounce.userPaused && !bothOn)) {
      return true;
    }
  }
  if (uiSfx.clickPlaying) {
    return true;
  }
  if (!isFieldAudioBusy()) {
    return false;
  }
  // どちらかオフの一時停止中は Ans／Next を受け付ける
  if (fieldPlay.userPaused && !bothOn) {
    return false;
  }
  return true;
}

function clearAudioBusyWatchdogs_() {
  if (audioWatch.busyTimer) {
    clearTimeout(audioWatch.busyTimer);
    audioWatch.busyTimer = null;
  }
  if (audioWatch.pauseTimer) {
    clearTimeout(audioWatch.pauseTimer);
    audioWatch.pauseTimer = null;
  }
  if (audioWatch.playStartTimer) {
    clearTimeout(audioWatch.playStartTimer);
    audioWatch.playStartTimer = null;
  }
}

/**
 * 再生残り時間から操作復帰の期限を決める
 * @param {{buffer?: AudioBuffer, source?: AudioBufferSourceNode, kind?: string, element?: HTMLAudioElement, duration?: number, playbackRate?: number}|null} audio
 * @returns {number}
 */
function getAudioBusyDeadlineMs_(audio) {
  var d = 0;
  var rate = 1;
  var remaining = 0;
  if (audio && audio.kind === 'html') {
    d = Number(audio.duration);
    if (!(typeof d === 'number' && isFinite(d) && d > 0) && audio.element) {
      d = Number(audio.element.duration);
    }
    rate = getFieldAudioPlaybackRate_(audio);
    remaining = d;
    if (typeof d === 'number' && isFinite(d) && d > 0 && audio.element) {
      var ct = Number(audio.element.currentTime);
      if (isFinite(ct) && ct > 0) {
        remaining = Math.max(0, d - ct);
      }
    }
  } else {
    d = audio && audio.buffer ? audio.buffer.duration : 0;
    remaining = d;
    if (audio && audio.source && audio.source.playbackRate) {
      var rawRate = Number(audio.source.playbackRate.value);
      if (isFinite(rawRate) && rawRate > 0) {
        rate = rawRate;
      }
    }
  }
  if (typeof remaining === 'number' && isFinite(remaining) && remaining >= 0 &&
      typeof d === 'number' && isFinite(d) && d > 0) {
    return Math.ceil((remaining / rate) * 1000) + AUDIO_PLAY_END_GRACE_MS;
  }
  return AUDIO_PLAY_UNKNOWN_DURATION_MS;
}

function armAudioBusyWatchdog_(audio) {
  if (audioWatch.busyTimer) {
    clearTimeout(audioWatch.busyTimer);
    audioWatch.busyTimer = null;
  }
  var ms = getAudioBusyDeadlineMs_(audio);
  audioWatch.busyTimer = setTimeout(function() {
    audioWatch.busyTimer = null;
    forceReleaseFieldAudioBusy_('fail');
  }, ms);
}

/**
 * 音声 busy を強制解除（エラーバナーは出さない）
 * @param {string} [reason]
 */
function forceReleaseFieldAudioBusy_(reason) {
  var field = fieldPlay.field;
  clearAudioBusyWatchdogs_();
  if (field == null && !fieldPlay.audio) {
    fieldPlay.userPaused = false;
    clearFieldEndedReplay_();
    fieldPlay.pendingSeekMediaSec = null;
    return;
  }
  fieldPlay.field = null;
  fieldPlay.userPaused = false;
  clearFieldEndedReplay_();
  fieldPlay.pendingSeekMediaSec = null;
  releaseCurrentAudioElement();
  if (field) {
    hidePlayButtonLoading(field);
  } else {
    hidePlayButtonLoading('question');
    hidePlayButtonLoading('answer');
  }
  updateFieldPlayButtons();
  if (field === 'question') {
    onQuestionAudioSettled(reason || 'fail');
  }
  audioPrefetch.playBlocked = false;
  scheduleAudioPrefetch();
  processGasAudioFetchQueue();
}

/**
 * 現在の読み上げを止める。stop は最後まで鳴ったことにはしない。
 */
function releaseCurrentAudioElement() {
  if (!fieldPlay.audio) {
    return;
  }
  var audio = fieldPlay.audio;
  fieldPlay.audio = null;
  stopPcmPlayback_(audio);
}

/**
 * base64 文字列を Uint8Array に変換する
 * @param {string} base64
 * @returns {Uint8Array}
 */
function decodeBase64ToUint8Array(base64) {
  var raw = String(base64 || '').replace(/\s/g, '');
  var binary = atob(raw);
  var len = binary.length;
  var bytes = new Uint8Array(len);
  for (var i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * メモリ上の audioData に mp3 Blob を載せ、再利用する（再生ごとの base64 再デコードを避ける）
 * @param {Object} audioData
 * @returns {Blob|null}
 */
function ensureMp3BlobOnAudioData(audioData) {
  if (!audioData) {
    return null;
  }
  if (audioData.blob instanceof Blob && audioData.blob.size > 0) {
    return audioData.blob;
  }
  if (!audioData.audioContent) {
    return null;
  }
  var bytes = decodeBase64ToUint8Array(audioData.audioContent);
  audioData.blob = new Blob([bytes], { type: 'audio/mpeg' });
  return audioData.blob;
}

var pcmAudio = {
  ctx: null,
  urlBuffers: {},
  urlPromises: {}
};

/**
 * @returns {AudioContext}
 */
function getPcmAudioContext_() {
  if (!pcmAudio.ctx) {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio is not available');
    }
    pcmAudio.ctx = new AudioCtx();
  }
  return pcmAudio.ctx;
}

/**
 * Android は操作のあとで音声機能が眠るので、再生の直前に起こす。
 * @returns {Promise<AudioContext>}
 */
function kickPcmAudioContext_() {
  try {
    var ctx = getPcmAudioContext_();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume();
    }
  } catch (e) {
    // 再生側で失敗にする
  }
}

function resumePcmAudioContext_() {
  var ctx;
  try {
    ctx = getPcmAudioContext_();
  } catch (e) {
    return Promise.reject(e);
  }
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    return ctx.resume().then(function() {
      return ctx;
    }).catch(function() {
      return ctx;
    });
  }
  return Promise.resolve(ctx);
}

/**
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<AudioBuffer>}
 */
function decodeArrayBuffer_(arrayBuffer) {
  return resumePcmAudioContext_().then(function(ctx) {
    var copy = arrayBuffer.slice(0);
    return new Promise(function(resolve, reject) {
      var ret = ctx.decodeAudioData(copy, function(buffer) {
        resolve(buffer);
      }, function(err) {
        reject(err || new Error('decode failed'));
      });
      if (ret && typeof ret.then === 'function') {
        ret.then(resolve, reject);
      }
    });
  });
}

/**
 * 読み上げ mp3 を PCM にする。同じ audioData は画面を開いているあいだ使い回す。
 * @param {Object} audioData
 * @returns {Promise<AudioBuffer>}
 */
function decodeAudioDataToBuffer_(audioData) {
  if (!audioData) {
    return Promise.reject(new Error('empty audio'));
  }
  if (audioData.pcmBuffer) {
    return resumePcmAudioContext_().then(function() {
      return audioData.pcmBuffer;
    });
  }
  if (audioData.pcmPromise) {
    return audioData.pcmPromise;
  }
  var blob = ensureMp3BlobOnAudioData(audioData);
  if (!blob || typeof blob.arrayBuffer !== 'function') {
    return Promise.reject(new Error('empty audio'));
  }
  audioData.pcmPromise = blob.arrayBuffer().then(decodeArrayBuffer_).then(function(buffer) {
    audioData.pcmBuffer = buffer;
    audioData.pcmPromise = null;
    return buffer;
  }, function(err) {
    audioData.pcmPromise = null;
    throw err;
  });
  return audioData.pcmPromise;
}

/**
 * 効果音 URL を PCM にする。先に読んだ分はメモリに残す。
 * @param {string} url
 * @returns {Promise<AudioBuffer>}
 */
function decodeSfxUrl_(url) {
  if (!url) {
    return Promise.reject(new Error('empty sfx url'));
  }
  if (pcmAudio.urlBuffers[url]) {
    return resumePcmAudioContext_().then(function() {
      return pcmAudio.urlBuffers[url];
    });
  }
  if (pcmAudio.urlPromises[url]) {
    return pcmAudio.urlPromises[url];
  }
  pcmAudio.urlPromises[url] = fetch(url).then(function(response) {
    if (!response.ok) {
      throw new Error('sfx fetch failed');
    }
    return response.arrayBuffer();
  }).then(decodeArrayBuffer_).then(function(buffer) {
    pcmAudio.urlBuffers[url] = buffer;
    delete pcmAudio.urlPromises[url];
    if (typeof noteSfxLoadResult_ === 'function') {
      noteSfxLoadResult_(url, true);
    }
    return buffer;
  }, function(err) {
    delete pcmAudio.urlPromises[url];
    if (typeof noteSfxLoadResult_ === 'function') {
      noteSfxLoadResult_(url, false);
    }
    throw err;
  });
  return pcmAudio.urlPromises[url];
}

/**
 * @param {string} url
 * @returns {Promise}
 */
function preloadPcmUrl_(url) {
  return decodeSfxUrl_(url).catch(function() {});
}

/**
 * 必要なら PCM をタイムストレッチして返す（音程維持。結果は audioData にセッションキャッシュ）
 * @param {Object} audioData
 * @param {AudioBuffer} buffer
 * @param {number} timeScale
 * @returns {Promise<AudioBuffer>}
 */
function ensureStretchedPcmBuffer_(audioData, buffer, timeScale) {
  var scale = Number(timeScale);
  if (!buffer || !isFinite(scale) || scale <= 0 || Math.abs(scale - 1) < 0.001) {
    return Promise.resolve(buffer);
  }
  if (typeof stretchPcmBufferAsync_ !== 'function') {
    return Promise.resolve(buffer);
  }
  var key = String(Math.round(scale * 1000) / 1000);
  if (!audioData.pcmStretch) {
    audioData.pcmStretch = {};
  }
  if (audioData.pcmStretch[key]) {
    return Promise.resolve(audioData.pcmStretch[key]);
  }
  var ctx = getPcmAudioContext_();
  return stretchPcmBufferAsync_(ctx, buffer, scale).then(function(out) {
    audioData.pcmStretch[key] = out;
    return out;
  });
}

/**
 * PCM を1本鳴らす。onEnded は最後まで鳴ったときだけ。
 * @param {AudioBuffer} buffer
 * @param {{volume?: number, playbackRate?: number, onEnded?: function(): void}} [options]
 * @returns {{source: AudioBufferSourceNode, gain: GainNode, buffer: AudioBuffer, stopped: boolean, onEnded: function(): void|null}}
 */
function playPcmBuffer_(buffer, options) {
  options = options || {};
  var ctx = getPcmAudioContext_();
  var source = ctx.createBufferSource();
  var gain = ctx.createGain();
  source.buffer = buffer;
  var rate = Number(options.playbackRate);
  source.playbackRate.value = (isFinite(rate) && rate > 0) ? rate : 1;
  var volume = Number(options.volume);
  gain.gain.value = isFinite(volume) ? volume : 1;
  source.connect(gain);
  gain.connect(ctx.destination);
  var handle = {
    source: source,
    gain: gain,
    buffer: buffer,
    stopped: false,
    onEnded: typeof options.onEnded === 'function' ? options.onEnded : null
  };
  source.onended = function() {
    if (handle.stopped) {
      return;
    }
    handle.stopped = true;
    var cb = handle.onEnded;
    handle.onEnded = null;
    if (typeof cb === 'function') {
      cb();
    }
  };
  source.start(0);
  return handle;
}

/**
 * HTMLAudio の Blob URL を破棄する
 * @param {{objectUrl?: string|null}|null} handle
 */
function revokeHtmlAudioObjectUrl_(handle) {
  if (!handle || !handle.objectUrl) {
    return;
  }
  try {
    URL.revokeObjectURL(handle.objectUrl);
  } catch (e) {
    // ignore
  }
  handle.objectUrl = null;
}

/**
 * mp3 Blob を HTMLAudio で再生（playbackRate＋preservesPitch。data URI は使わない）
 * @param {Blob} blob
 * @param {number} playbackRate
 * @param {{onEnded?: function(): void, onError?: function(*): void, onMeta?: function(Object): void}|null} [options]
 * @returns {{kind: string, element: HTMLAudioElement, objectUrl: string, playbackRate: number, duration: number, stopped: boolean, onEnded: function(): void|null}}
 */
function playHtmlAudioBlob_(blob, playbackRate, options) {
  options = options || {};
  var rate = Number(playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 1;
  }
  var url = URL.createObjectURL(blob);
  var el = new Audio();
  el.preload = 'auto';
  el.src = url;
  el.playbackRate = rate;
  el.preservesPitch = true;
  el.mozPreservesPitch = true;
  el.webkitPreservesPitch = true;

  var handle = {
    kind: 'html',
    element: el,
    objectUrl: url,
    playbackRate: rate,
    duration: 0,
    stopped: false,
    onEnded: typeof options.onEnded === 'function' ? options.onEnded : null,
    source: null,
    buffer: null
  };

  function finishEnded_() {
    if (handle.stopped) {
      return;
    }
    handle.stopped = true;
    revokeHtmlAudioObjectUrl_(handle);
    var cb = handle.onEnded;
    handle.onEnded = null;
    if (typeof cb === 'function') {
      cb();
    }
  }

  function finishError_(err) {
    if (handle.stopped) {
      return;
    }
    handle.stopped = true;
    handle.onEnded = null;
    revokeHtmlAudioObjectUrl_(handle);
    if (typeof options.onError === 'function') {
      options.onError(err || new Error('html audio failed'));
    }
  }

  el.addEventListener('loadedmetadata', function() {
    var d = Number(el.duration);
    if (isFinite(d) && d > 0) {
      handle.duration = d;
      if (typeof options.onMeta === 'function') {
        options.onMeta(handle);
      }
    }
  });
  el.onended = finishEnded_;
  el.onerror = function() {
    finishError_(new Error('html audio error'));
  };

  var playRet = el.play();
  if (playRet && typeof playRet.then === 'function') {
    playRet.then(function() {
      // started
    }).catch(function(err) {
      if (isAbortError(err)) {
        if (!handle.stopped) {
          handle.stopped = true;
          handle.onEnded = null;
          revokeHtmlAudioObjectUrl_(handle);
        }
        return;
      }
      finishError_(err);
    });
  }
  return handle;
}

/**
 * 再生を止める。終了コールバックは呼ばない。
 * @param {{kind?: string, element?: HTMLAudioElement, objectUrl?: string, source?: AudioBufferSourceNode, gain?: GainNode, stopped?: boolean, onEnded?: function(): void}|null} handle
 */
function stopPcmPlayback_(handle) {
  if (!handle || handle.stopped) {
    return;
  }
  if (handle.kind === 'html' || handle.element) {
    handle.stopped = true;
    handle.onEnded = null;
    try {
      handle.element.onended = null;
      handle.element.onerror = null;
      handle.element.pause();
      handle.element.removeAttribute('src');
      handle.element.load();
    } catch (eHtml) {
      // ignore
    }
    revokeHtmlAudioObjectUrl_(handle);
    return;
  }
  if (!handle.source) {
    return;
  }
  handle.stopped = true;
  handle.onEnded = null;
  try {
    handle.source.onended = null;
  } catch (e0) {
    // ignore
  }
  try {
    handle.source.stop(0);
  } catch (e1) {
    // ignore
  }
  try {
    handle.source.disconnect();
  } catch (e2) {
    // ignore
  }
  try {
    if (handle.gain) {
      handle.gain.disconnect();
    }
  } catch (e3) {
    // ignore
  }
}

/**
 * 進行中の音声取得を無効化し、キューを空にする
 */
function invalidateGasAudioFetches() {
  audioFetch.generation += 1;
  audioFetch.queue = [];
  audioFetch.prefetchQueue = [];
  audioPrefetch.playBlocked = false;
  if (audioFetch.abort) {
    try {
      audioFetch.abort.abort();
    } catch (e) {
      // ignore
    }
    audioFetch.abort = null;
  }
}

/**
 * 実行中の先読みだけ中断する（本問の generation は変えない）
 */
function abortRunningAudioPrefetch() {
  audioFetch.prefetchQueue = [];
  if (audioFetch.prefetchRunning && audioFetch.abort) {
    try {
      audioFetch.abort.abort();
    } catch (e) {
      // ignore
    }
  }
}

/**
 * 音声取得ジョブを直列キューへ追加（同時1本）
 * @param {function(AbortSignal|null, number, function(): void): void} taskFn
 * @param {{prefetch?: boolean}} [options]
 */
function enqueueGasAudioFetch(taskFn, options) {
  if (typeof taskFn !== 'function') {
    return;
  }
  options = options || {};
  if (options.prefetch) {
    if (!ENABLE_AUDIO_PREFETCH || audioPrefetch.stopped) {
      return;
    }
    audioFetch.prefetchQueue.push(taskFn);
  } else {
    abortRunningAudioPrefetch();
    audioPrefetch.playBlocked = true;
  audioFetch.queue.push(taskFn);
  }
  processGasAudioFetchQueue();
}

/**
 * 問題追加の GAS 待ち中は、先読み／準備音声を動かさない。
 * 保存後の音声準備待ち（awaitingAudioPrepare）のあいだは準備を動かす。
 * @returns {boolean}
 */
function isAddStudyDeferringAudio_() {
  if (addStudy.awaitingAudioPrepare) {
    return false;
  }
  return !!(addStudy.formBusy || addStudy.moveBusy || addStudy.modalBusy);
}

/**
 * 学習中または追加の音声準備待ち中は、全カテゴリ先読みを動かさない
 * @returns {boolean}
 */
function shouldSuppressAudioPrefetch_() {
  if (addStudy.awaitingAudioPrepare) {
    return true;
  }
  if (startAudioPrepare && startAudioPrepare.busy) {
    return true;
  }
  if (typeof isActiveLearningSession === 'function' && isActiveLearningSession()) {
    return true;
  }
  return false;
}

/**
 * 追加操作の開始時：実行中の先読みだけ止める（本問キューは触らない）
 */
function pauseBackgroundAudioForAddStudy_() {
  abortRunningAudioPrefetch();
}

/**
 * 追加の待ちが解けたら、保存後準備と先読みを再開する
 */
function notifyAddStudyAudioGateChanged() {
  if (isAddStudyDeferringAudio_()) {
    pauseBackgroundAudioForAddStudy_();
    return;
  }
  flushStudyAudioPrepareQueue_();
  scheduleAudioPrefetch();
}

function processGasAudioFetchQueue() {
  if (audioFetch.running) {
    return;
  }
  var task = null;
  var isPrefetch = false;
  if (audioFetch.queue.length > 0) {
    task = audioFetch.queue.shift();
  } else if (
    !isAddStudyDeferringAudio_() &&
    ENABLE_AUDIO_PREFETCH &&
    !audioPrefetch.playBlocked &&
    !isFieldAudioBusy() &&
    studyAudioPrepare.queue.length > 0
  ) {
    // 保存後準備／Start前準備：先読みより前。queue に残すので本問再生の abort で消えない
    var prepJob = studyAudioPrepare.queue.shift();
    studyAudioPrepare.activeItemId = prepJob && prepJob.item
      ? String(prepJob.item.id)
      : (prepJob && prepJob.kind ? String(prepJob.kind) : '');
    task = function(signal, generation, done) {
      function afterPrep() {
        if (studyAudioPrepare.activeItemId && prepJob && prepJob.item &&
            studyAudioPrepare.activeItemId === String(prepJob.item.id)) {
          var stillPending = false;
          for (var pi = 0; pi < studyAudioPrepare.queue.length; pi++) {
            var pending = studyAudioPrepare.queue[pi];
            if (pending && pending.item &&
                String(pending.item.id) === String(prepJob.item.id)) {
              stillPending = true;
              break;
            }
          }
          if (!stillPending) {
            studyAudioPrepare.activeItemId = '';
          }
        } else {
          studyAudioPrepare.activeItemId = '';
        }
        notifyAddStudyAudioPrepareProgress_();
        notifyStudyAudioPrepareMaybeIdle_();
        done();
      }
      if (prepJob && prepJob.kind === 'categoryGuide') {
        prefetchOneCategoryGuide_(prepJob, signal, generation, function(requeued) {
          if (!requeued) {
            noteStudyAudioPrepareProgressStep_();
          }
          afterPrep();
        });
        return;
      }
      if (prepJob && (prepJob.kind === 'categoryEnd' || prepJob.kind === 'questionIndex')) {
        prefetchOneCategoryEnd_(prepJob, signal, generation, function(requeued) {
          if (!requeued) {
            noteStudyAudioPrepareProgressStep_();
          }
          afterPrep();
        });
        return;
      }
      ensureStudyItemFieldAudio_(prepJob, signal, generation, afterPrep);
    };
    isPrefetch = true;
  } else if (
    !isAddStudyDeferringAudio_() &&
    !shouldSuppressAudioPrefetch_() &&
    ENABLE_AUDIO_PREFETCH &&
    !audioPrefetch.stopped &&
    !audioPrefetch.playBlocked &&
    !isFieldAudioBusy() &&
    audioFetch.prefetchQueue.length > 0
  ) {
    task = audioFetch.prefetchQueue.shift();
    isPrefetch = true;
  }
  if (!task) {
    if (!isFieldAudioBusy()) {
      audioPrefetch.playBlocked = false;
    }
    return;
  }

  audioFetch.running = true;
  audioFetch.prefetchRunning = isPrefetch;
  var generation = audioFetch.generation;
  var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  audioFetch.abort = controller;
  var finished = false;

  function done() {
    if (finished) {
      return;
    }
    finished = true;
    if (audioFetch.abort === controller) {
      audioFetch.abort = null;
    }
    audioFetch.running = false;
    audioFetch.prefetchRunning = false;
    if (!isPrefetch) {
      audioPrefetch.playBlocked = audioFetch.queue.length > 0;
    }
    processGasAudioFetchQueue();
    if (!isPrefetch && audioFetch.queue.length === 0 && !isFieldAudioBusy()) {
      audioPrefetch.playBlocked = false;
      flushStudyAudioPrepareQueue_();
      scheduleAudioPrefetch();
    } else if (
      isPrefetch &&
      studyAudioPrepare.queue.length === 0 &&
      audioFetch.prefetchQueue.length === 0 &&
      audioFetch.queue.length === 0 &&
      !isFieldAudioBusy()
    ) {
      onAudioPrefetchQueueIdle_();
    }
    if (resumePrefetchAfterStartCancel_ && !audioFetch.running) {
      resumePrefetchAfterStartCancel_ = false;
      scheduleAudioPrefetch();
    }
  }

  try {
    task(controller ? controller.signal : null, generation, done);
  } catch (e) {
    done();
  }
}

/**
 * 音声取得の中断時UI復帰（切替・停止時。時間打ち切りは行わない）
 * @param {string} fieldType
 */
function handleAudioFetchAbortOrTimeout(fieldType) {
  hidePlayButtonLoading(fieldType);
  // 切替直後は新再生が fieldPlay／addStudy busy を立て直していることがあるため、
  // ここでは addStudy busy を触らない（停止は stopCurrentAudioPlayback／再生終了側）
  if (fieldPlay.field === fieldType) {
    fieldPlay.field = null;
    fieldPlay.fetchGen = null;
    fieldPlay.userPaused = false;
  }
  updateFieldPlayButtons();
  if (typeof refreshAddStudyListPlayButtons === 'function') {
    refreshAddStudyListPlayButtons();
  }
  refreshAdvanceNavControls();
  if (fieldType === 'question') {
    onQuestionAudioSettled('abort');
  }
}

/**
 * 世代が進んだ本問取得のあと、この取得がまだ欄を持っているときだけ表示を戻す
 * @param {string} fieldType
 * @param {number} generation
 */
function restoreStaleFieldAudioFetch_(fieldType, generation) {
  if (!fieldType || fieldPlay.fetchGen !== generation) {
    return;
  }
  if (fieldPlay.field !== fieldType) {
    return;
  }
  handleAudioFetchAbortOrTimeout(fieldType);
}

/**
 * fetch が Abort か判定
 * @param {*} error
 * @returns {boolean}
 */
function isAbortError(error) {
  if (!error) {
    return false;
  }
  if (error.name === 'AbortError' || error.code === 20) {
    return true;
  }
  var msg = String(error.message || error);
  return /interrupted by a call to pause/i.test(msg);
}

/**
 * 再生中の音声を停止し、欄の再生ボタン状態を戻す
 * @param {{ skipButtonUpdate?: boolean, preserveBusy?: boolean, keepAudioQueue?: boolean }} [options]
 */
function stopCurrentAudioPlayback(options) {
  options = options || {};
  if (!options.keepCategoryAnnounce) {
    stopCategoryAnnounce({ cancelPending: true });
  }
  var prevField = fieldPlay.field;
  clearAudioBusyWatchdogs_();
  releaseCurrentAudioElement();
  if (!options.preserveBusy) {
    fieldPlay.field = null;
    fieldPlay.fetchGen = null;
    fieldPlay.userPaused = false;
    if (!options.keepEndedReplay) {
      clearFieldEndedReplay_();
    }
    if (!options.keepPendingSeek) {
      fieldPlay.pendingSeekMediaSec = null;
    }
    if (!options.keepAddStudyAudioBusy && typeof clearAddStudyAudioBusy_ === 'function') {
      clearAddStudyAudioBusy_();
    }
  }
  if (!options.keepAudioQueue) {
    invalidateGasAudioFetches();
  }
  if (prevField) {
    var prevBtn = getFieldPlayButton(prevField);
    if (prevBtn && prevBtn.querySelector('.play-button-spinner')) {
      hidePlayButtonLoading(prevField);
      if (!options.skipButtonUpdate) {
        updateFieldPlayButtons();
      }
      return;
    }
  }
  if (!options.skipButtonUpdate) {
    updateFieldPlayButtons();
  }
}

/**
 * 表示上の出題／解答をシート列（question／answer）に変換
 * @param {string} displayFieldType - 'question' | 'answer'
 * @returns {string}
 */
function getSheetAudioFieldType(displayFieldType) {
  return displayFieldType === 'answer' ? 'answer' : 'question';
}

/**
 * 問題の Category_No を解決
 * @param {Object} item
 * @returns {string|number|null}
 */
function resolveItemCategoryNo(item) {
  if (item && item.category_no != null && String(item.category_no) !== '') {
    return item.category_no;
  }
  if (categoryCatalog.no != null && categoryCatalog.no !== '') {
    return categoryCatalog.no;
  }
  return null;
}

/**
 * Drive 音声メタとして使えるか
 * @param {Object} item
 * @returns {boolean}
 */
function canUseDriveAudioMeta(item) {
  if (!item || item.id == null || String(item.id) === '') {
    return false;
  }
  if (item.no == null || String(item.no) === '') {
    return false;
  }
  var catNo = resolveItemCategoryNo(item);
  return catNo != null && String(catNo) !== '';
}

/**
 * 指定テキストのローカル音声キャッシュを声・速さ違い含めて削除
 * @param {string} text
 */
function clearLocalAudioCachesForText(text) {
  if (!text) {
    return;
  }
  // female も消す（旧キャッシュ掃除。新規は male のみ）
  var genders = ['male', 'female'];
  var speeds = ['fast', 'medium', 'slow'];
  for (var i = 0; i < genders.length; i++) {
    for (var j = 0; j < speeds.length; j++) {
      removeCachedAudio(text, genders[i], speeds[j]);
    }
  }
}

/**
 * Drive へ音声を保存（失敗は無視）
 * @param {Object} item
 * @param {string} sheetField
 * @param {string} voiceGender
 * @param {string} speed
 * @param {string} audioContent
 */
/**
 * Drive へ音声を保存（失敗は無視。Promise を返す）
 * @param {Object} item
 * @param {string} sheetField
 * @param {string} voiceGender
 * @param {string} speed
 * @param {string} audioContent
 * @returns {Promise<*>}
 */
function saveDriveAudioAsync(item, sheetField, voiceGender, speed, audioContent) {
  if (!isAudioDownloadEnabled()) {
    return Promise.resolve(null);
  }
  if (!canUseDriveAudioMeta(item) || !audioContent || !googleAuth.email) {
    return Promise.resolve(null);
  }
  if (sheetField !== 'question' && sheetField !== 'answer') {
    return Promise.resolve(null);
  }
  try {
    var params = new URLSearchParams();
    params.append('action', 'saveDriveAudio');
    params.append('id', String(item.id));
    params.append('categoryNo', String(resolveItemCategoryNo(item)));
    params.append('no', String(item.no));
    params.append('field', sheetField);
    params.append('voiceGender', voiceGender || AUDIO_VOICE_DEFAULT);
    params.append('speed', speed || AUDIO_SPEED_FIXED);
    params.append('audioContent', audioContent);
    var textForHash = sheetField === 'answer'
      ? (item.answer != null ? String(item.answer) : '')
      : (item.question != null ? String(item.question) : '');
    if (textForHash) {
      params.append('text', textForHash);
    }
    appendAuthParams(params);
    params.append('referer', window.location.origin);
    return postGasJson(params).catch(function() {
      return null;
    });
  } catch (e) {
    return Promise.resolve(null);
  }
}

/**
 * 音声DL OFF のまま再生／再作成しようとしたときの案内
 */
function notifyAudioDownloadRequired_() {
  if (typeof showError === 'function') {
    showError('音声ダウンロードがOFFです。ヘッダーの音声DLをONにしてください。');
  }
}

/**
 * 先読みの認証停止を解除（音声DL ON 時など）
 */
function clearAudioPrefetchAuthStop_() {
  audioPrefetch.stopped = false;
  audioPrefetch.failStreak = 0;
  if (typeof syncAudioStockStatusUi === 'function') {
    syncAudioStockStatusUi();
  }
}

/**
 * 先読みを認証失敗で止める（案内表示あり。音声DL ON または再読込で解除）
 */
function markAudioPrefetchAuthStopped_() {
  audioPrefetch.stopped = true;
  audioFetch.prefetchQueue = [];
  clearAudioPrefetchRecheck_();
  if (typeof syncAudioStockStatusUi === 'function') {
    syncAudioStockStatusUi();
  }
}

/**
 * Drive／TTS 応答や例外から認証失敗文を取り出す
 * @param {*} errorOrData
 * @returns {string}
 */
function audioAuthFailureMessage_(errorOrData) {
  var msg = '';
  if (errorOrData && typeof errorOrData === 'object') {
    if (errorOrData.error) {
      msg = String(errorOrData.error);
    } else if (errorOrData.message) {
      msg = String(errorOrData.message);
    }
  } else if (errorOrData) {
    msg = String(errorOrData);
  }
  if (msg && typeof isGoogleAuthFailureMessage === 'function' &&
      isGoogleAuthFailureMessage(msg)) {
    return msg;
  }
  return '';
}

/**
 * Start／追加の準備中か
 * @returns {boolean}
 */
function isStudyAudioPrepareNetActive_() {
  var startBusy = typeof startAudioPrepare !== 'undefined' && startAudioPrepare &&
    startAudioPrepare.busy;
  var addBusy = typeof addStudy !== 'undefined' && addStudy && addStudy.awaitingAudioPrepare;
  return !!(startBusy || addBusy);
}

/**
 * 準備ジョブの認証失敗。先読みは止め、Start／追加の残り準備は打ち切って待ちを解く
 */
function finishPrepareAuthFail_(generation) {
  if (generation != null && generation !== audioFetch.generation) {
    return;
  }
  markAudioPrefetchAuthStopped_();
  if (isStudyAudioPrepareNetActive_() && typeof studyAudioPrepare !== 'undefined' &&
      studyAudioPrepare) {
    studyAudioPrepare.queue = [];
  }
}

/**
 * Start／追加の準備で認証失敗したとき、TTS せずログイン処理へ進む
 * @param {number} generation
 * @param {*} [errorOrData]
 */
function handlePrepareAuthFail_(generation, errorOrData) {
  if (generation != null && generation !== audioFetch.generation) {
    return;
  }
  var msg = audioAuthFailureMessage_(errorOrData) ||
    'Access denied: Session expired. Please sign in with Google.';
  var startBusy = typeof startAudioPrepare !== 'undefined' && startAudioPrepare &&
    startAudioPrepare.busy;
  var addBusy = typeof addStudy !== 'undefined' && addStudy && addStudy.awaitingAudioPrepare;
  finishPrepareAuthFail_(generation);
  if (startBusy && typeof cancelStartAudioPrepare_ === 'function') {
    cancelStartAudioPrepare_();
  }
  if (addBusy) {
    if (typeof studyAudioPrepare !== 'undefined' && studyAudioPrepare) {
      studyAudioPrepare.waiters = [];
    }
    addStudy.awaitingAudioPrepare = false;
    if (typeof handleAddStudyItemAuthFailure_ === 'function') {
      handleAddStudyItemAuthFailure_(msg);
    } else if (typeof showError === 'function') {
      showError(msg);
    }
    if (typeof finishAddStudyItemFormConfirm === 'function') {
      finishAddStudyItemFormConfirm();
    }
    return;
  }
  if (typeof showError === 'function') {
    showError(msg);
  }
}

/**
 * 本問取得などで中断された Start／追加の準備ジョブをキュー先頭へ戻す
 * @param {Object} job
 * @returns {boolean}
 */
function requeueInterruptedPrepareJob_(job) {
  var startBusy = typeof startAudioPrepare !== 'undefined' && startAudioPrepare &&
    startAudioPrepare.busy;
  var addBusy = typeof addStudy !== 'undefined' && addStudy && addStudy.awaitingAudioPrepare;
  if (!(startBusy || addBusy) || !job || typeof studyAudioPrepare === 'undefined' ||
      !studyAudioPrepare) {
    return false;
  }
  studyAudioPrepare.queue.unshift(job);
  return true;
}

/**
 * Drive 上の当該フィールド音声を削除（失敗は無視。Promise を返す）
 * @param {Object} item
 * @param {string} sheetField
 * @returns {Promise<*>}
 */
function deleteDriveAudioAsync(item, sheetField) {
  if (!canUseDriveAudioMeta(item) || !googleAuth.email) {
    return Promise.resolve(null);
  }
  if (sheetField !== 'question' && sheetField !== 'answer') {
    return Promise.resolve(null);
  }
  try {
    var params = new URLSearchParams();
    params.append('action', 'deleteDriveAudio');
    params.append('id', String(item.id));
    params.append('categoryNo', String(resolveItemCategoryNo(item)));
    params.append('no', String(item.no));
    params.append('field', sheetField);
    appendAuthParams(params);
    params.append('referer', window.location.origin);
    return postGasJson(params).catch(function() {
      return null;
    });
  } catch (e) {
    return Promise.resolve(null);
  }
}

/**
 * 指定欄のテキストを読み上げる
 * @param {string} fieldType - 'question' | 'answer'
 * @param {boolean} [forceRefresh=false] - true のときキャッシュ／Driveを使わず再生成
 * @param {{onSettled?: function(): void}} [options] - ネット取得不要または完了時（キャッシュヒット含む）
 */
function playFieldAudio(fieldType, forceRefresh, options) {
  if (uiSfx.clickPlaying) {
    runAfterUiClickSfx(function() {
      playFieldAudio(fieldType, forceRefresh, options);
    });
    return;
  }
  options = options || {};
  var onSettled = typeof options.onSettled === 'function' ? options.onSettled : null;
  var seekToMediaSec = options.seekToMediaSec;
  var settled = false;
  function settleAudioNetwork() {
    if (settled) {
      return;
    }
    settled = true;
    if (onSettled) {
      try {
        onSettled();
      } catch (eSettle) {
        console.warn(eSettle);
      }
    }
  }

  var item = getCurrentLearningItem();
  if (!item || studyEnd.done) {
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    settleAudioNetwork();
    return;
  }
  
  if (fieldType === 'answer' && !questionCursor.answerShown) {
    settleAudioNetwork();
    return;
  }
  
  var text = fieldType === 'answer' ? getEffectiveAnswer(item) : getEffectiveQuestion(item);
  if (!text || isImageUrl(text)) {
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    settleAudioNetwork();
    return;
  }
  
  if (!WEB_APP_URL || WEB_APP_URL === 'YOUR_WEB_APP_URL_HERE') {
    showError('音声読み上げの設定が完了していません。WebアプリURLを設定してください。');
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    settleAudioNetwork();
    return;
  }
  
  // 停止〜取得開始のあいだも busy を維持（Ans直後の Q/Next 押下防止）
  // 終了直後の聞き直しから来る seek は stop で消さない
  stopCurrentAudioPlayback({
    skipButtonUpdate: true,
    keepAudioQueue: false,
    keepPendingSeek: true
  });
  clearFieldEndedReplay_();
  var seekNum = Number(seekToMediaSec);
  fieldPlay.pendingSeekMediaSec = (isFinite(seekNum) && seekNum >= 0) ? seekNum : null;
  fieldPlay.field = fieldType;
  fieldPlay.userPaused = false;
  updateFieldPlayButtons();
  
  var voiceGender = fieldType === 'question' ? getAudioVoice('question') : getAudioVoice('answer');
  var speed = typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED;
  var sheetField = getSheetAudioFieldType(fieldType);
  
  if (!forceRefresh) {
    var cachedResult = getCachedAudio(text, voiceGender, speed);
    if (cachedResult && cachedResult.audioData) {
      beginLoadDiag('run', 'Mem', 0, {
        status: 'OK',
        bytes: cachedResult.audioData.audioContent
          ? String(cachedResult.audioData.audioContent).length
          : null
      });
      finishLoadDiag('run', 'OK', {
        ok: true,
        bytes: cachedResult.audioData.audioContent
          ? String(cachedResult.audioData.audioContent).length
          : null
      });
      setTimeout(function() {
        playAudioFromCache(cachedResult.audioData, fieldType, cachedResult.source);
      }, 0);
      settleAudioNetwork();
      return;
    }
    getCachedAudioFromIdb(text, voiceGender, speed, function(idbResult) {
      if (getCurrentLearningItem() !== item) {
          settleAudioNetwork();
        return;
      }
      if (idbResult && idbResult.audioData) {
        beginLoadDiag('run', 'IdB', 0, {
          status: 'OK',
          bytes: idbResult.audioData.audioContent
            ? String(idbResult.audioData.audioContent).length
            : null
        });
        finishLoadDiag('run', 'OK', {
          ok: true,
          bytes: idbResult.audioData.audioContent
            ? String(idbResult.audioData.audioContent).length
            : null
        });
        setTimeout(function() {
          playAudioFromCache(idbResult.audioData, fieldType, 'indexedDB');
        }, 0);
        settleAudioNetwork();
        return;
      }
      if (!isAudioDownloadEnabled()) {
        hidePlayButtonLoading(fieldType);
        fieldPlay.field = null;
        updateFieldPlayButtons();
        if (fieldType === 'question') onQuestionAudioSettled('fail');
        notifyAudioDownloadRequired_();
        settleAudioNetwork();
        return;
      }
      enqueuePlayAudioFetch(text, voiceGender, speed, fieldType, sheetField, item, settleAudioNetwork, forceRefresh);
    });
    return;
  }

  if (!isAudioDownloadEnabled()) {
    hidePlayButtonLoading(fieldType);
    fieldPlay.field = null;
    notifyAudioDownloadRequired_();
    updateFieldPlayButtons();
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    settleAudioNetwork();
    return;
  }
  enqueuePlayAudioFetch(text, voiceGender, speed, fieldType, sheetField, item, settleAudioNetwork, forceRefresh);
}

/**
 * 問題追加一覧：保存済み本文の出題／解答を再生（自動再生なし）
 * 短押しで同一欄再押しなら停止。長押し（forceRefresh）は Drive を読まず再TTS
 * @param {Object} item
 * @param {'question'|'answer'} fieldType - シート列
 * @param {boolean} [forceRefresh=false]
 */
function playAddStudyItemFieldAudio(item, fieldType, forceRefresh) {
  if (!item || (fieldType !== 'question' && fieldType !== 'answer')) {
    return;
  }
  var itemId = String(item.id);
  if (!forceRefresh && addStudy.audioBusy && addStudy.audioPlayId === itemId &&
      addStudy.audioPlayField === fieldType) {
    stopCurrentAudioPlayback();
    return;
  }

  var text = fieldType === 'answer'
    ? (item.answer != null ? String(item.answer) : '')
    : (item.question != null ? String(item.question) : '');
  if (!text || !String(text).trim() || isImageUrl(text)) {
    return;
  }
  if (!WEB_APP_URL || WEB_APP_URL === 'YOUR_WEB_APP_URL_HERE') {
    showError('音声読み上げの設定が完了していません。WebアプリURLを設定してください。');
    return;
  }

  // 切替時は addStudy busy をいったん残し、すぐ下で付け直す
  stopCurrentAudioPlayback({ skipButtonUpdate: true, keepAudioQueue: false, keepAddStudyAudioBusy: true });
  addStudy.audioBusy = true;
  addStudy.audioPlayId = itemId;
  addStudy.audioPlayField = fieldType;
  fieldPlay.field = fieldType;
  if (typeof syncAddStudyItemEditorUi === 'function') {
    syncAddStudyItemEditorUi();
  } else {
    updateFieldPlayButtons();
  }

  var voiceGender = fieldType === 'question' ? getAudioVoice('question') : getAudioVoice('answer');
  var speed = typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED;
  var sheetField = fieldType;

  function settleAudioNetwork() {
    // ネット取得完了。再生開始／失敗は playAudioFromCache／fail 側で busy 解除
  }

  function stillSameTarget_() {
    return addStudy.audioBusy && addStudy.audioPlayId === itemId &&
      addStudy.audioPlayField === fieldType;
  }

  if (!forceRefresh) {
    var cachedResult = getCachedAudio(text, voiceGender, speed);
    if (cachedResult && cachedResult.audioData) {
      beginLoadDiag('run', 'Mem', 0, {
        status: 'OK',
        bytes: cachedResult.audioData.audioContent
          ? String(cachedResult.audioData.audioContent).length
          : null
      });
      finishLoadDiag('run', 'OK', {
        ok: true,
        bytes: cachedResult.audioData.audioContent
          ? String(cachedResult.audioData.audioContent).length
          : null
      });
      setTimeout(function() {
        if (!stillSameTarget_()) {
          return;
        }
        playAudioFromCache(cachedResult.audioData, fieldType, cachedResult.source);
      }, 0);
      settleAudioNetwork();
      return;
    }
    getCachedAudioFromIdb(text, voiceGender, speed, function(idbResult) {
      if (!stillSameTarget_()) {
        settleAudioNetwork();
        return;
      }
      if (idbResult && idbResult.audioData) {
        beginLoadDiag('run', 'IdB', 0, {
          status: 'OK',
          bytes: idbResult.audioData.audioContent
            ? String(idbResult.audioData.audioContent).length
            : null
        });
        finishLoadDiag('run', 'OK', {
          ok: true,
          bytes: idbResult.audioData.audioContent
            ? String(idbResult.audioData.audioContent).length
            : null
        });
        setTimeout(function() {
          if (!stillSameTarget_()) {
            return;
          }
          playAudioFromCache(idbResult.audioData, fieldType, 'indexedDB');
        }, 0);
        settleAudioNetwork();
        return;
      }
      if (!isAudioDownloadEnabled()) {
        if (typeof clearAddStudyAudioBusy_ === 'function') {
          clearAddStudyAudioBusy_();
        }
        fieldPlay.field = null;
        if (typeof syncAddStudyItemEditorUi === 'function') {
          syncAddStudyItemEditorUi();
        } else {
          updateFieldPlayButtons();
        }
        notifyAudioDownloadRequired_();
        settleAudioNetwork();
        return;
      }
      enqueuePlayAudioFetch(text, voiceGender, speed, fieldType, sheetField, item, settleAudioNetwork, forceRefresh);
    });
    return;
  }

  // 長押し再TTS：ローカルキャッシュ削除のうえ Drive スキップ
  if (!isAudioDownloadEnabled()) {
    if (typeof clearAddStudyAudioBusy_ === 'function') {
      clearAddStudyAudioBusy_();
    }
    fieldPlay.field = null;
    if (typeof syncAddStudyItemEditorUi === 'function') {
      syncAddStudyItemEditorUi();
    } else {
      updateFieldPlayButtons();
    }
    notifyAudioDownloadRequired_();
    settleAudioNetwork();
    return;
  }
  removeCachedAudio(text, voiceGender, speed);
  enqueuePlayAudioFetch(text, voiceGender, speed, fieldType, sheetField, item, settleAudioNetwork, true);
}

/**
 * 本問の Drive／TTS 取得をキューへ（トークン更新つき）
 * @param {boolean} [forceRefresh=false] - true のとき Drive を読まず TTS で再作成（Drive 同名は TTS 成功後に上書き）
 */
function enqueuePlayAudioFetch(text, voiceGender, speed, fieldType, sheetField, item, settleAudioNetwork, forceRefresh) {
  enqueueGasAudioFetch(function(signal, generation, done) {
    fieldPlay.fetchGen = generation;
    ensureFreshGoogleAuthToken(function() {
      if (generation !== audioFetch.generation) {
        restoreStaleFieldAudioFetch_(fieldType, generation);
        done();
        settleAudioNetwork();
        return;
      }
      var after = function() {
        done();
        settleAudioNetwork();
      };
      // 長押し再作成：古い Drive 音声を返さない（仕様：TTS → Drive 上書き）
      if (forceRefresh || !canUseDriveAudioMeta(item)) {
        fetchAudioFromAPI(text, voiceGender, speed, fieldType, item, sheetField, signal, generation, after);
      } else {
        fetchAudioFromDriveOrTts(text, voiceGender, speed, fieldType, sheetField, item, signal, generation, after);
      }
    }, function() {
      done();
      settleAudioNetwork();
      if (fieldPlay.field === fieldType) {
        hidePlayButtonLoading(fieldType);
        clearAudioBusyWatchdogs_();
        fieldPlay.field = null;
        updateFieldPlayButtons();
        if (fieldType === 'question') onQuestionAudioSettled('fail');
      }
    });
  });
}

/**
 * 指定欄のキャッシュを消して音声を再作成・再生する
 * @param {string} fieldType - 'question' | 'answer'
 */
function recreateFieldAudio(fieldType) {
  var item = getCurrentLearningItem();
  if (!item || studyEnd.done) return;
  if (fieldType === 'answer' && !questionCursor.answerShown) return;
  
  var text = fieldType === 'answer' ? getEffectiveAnswer(item) : getEffectiveQuestion(item);
  if (!text || isImageUrl(text)) return;
  
  var voiceGender = fieldType === 'question' ? getAudioVoice('question') : getAudioVoice('answer');
  var speed = typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED;
  
  removeCachedAudio(text, voiceGender, speed);
  playFieldAudio(fieldType, true);
}

/**
 * 指定キーの音声キャッシュをメモリ／localStorage から削除
 * @param {string} text
 * @param {string} voiceGender
 * @param {string} speed
 */
function removeCachedAudio(text, voiceGender, speed) {
  var normalizedText = normalizeTextForTTS(text);
  var cacheKey = normalizedText + '_' + (voiceGender || AUDIO_VOICE_DEFAULT) + '_' + (speed || AUDIO_SPEED_FIXED);
  if (audioCache[cacheKey]) {
    delete audioCache[cacheKey];
  }
  deleteAudioIdbRecord(audioIdbRecordId(cacheKey));
  try {
    localStorage.removeItem(CACHE_PREFIX + hashText(cacheKey));
  } catch (e) {
    // ignore
  }
  setTimeout(refreshAudioIdbStats, 0);
}

/**
 * デバッグ用：再生音声の取得元を表示（ENABLE_AUDIO_SOURCE_DEBUG が true のときのみ）
 * @param {string} source - 'memory' | 'localStorage' | 'Drive' | 'TTS'
 */
function showAudioSourceDebug(source) {
  var el = dom.audioSourceDebug;
  if (!el) {
    return;
  }
  if (ENABLE_AUDIO_SOURCE_DEBUG !== true) {
    el.style.display = 'none';
    el.textContent = '';
    return;
  }
  var labelMap = {
    memory: 'Mem',
    localStorage: 'IdB',
    indexedDB: 'IdB',
    Drive: 'Drv',
    TTS: 'TTS'
  };
  var label = labelMap[source] || String(source || '');
  el.textContent = label;
  el.style.display = 'inline-block';
}

/**
 * ヘッダーの音声取得元デバッグ表示を消す
 */
function clearAudioSourceDebug() {
  var el = dom.audioSourceDebug;
  if (!el) {
    return;
  }
  el.textContent = '';
  el.style.display = 'none';
}

/**
 * 音声保管世代変更時：IdB の clips を全削除
 */
function clearAllAudioIdbClips_() {
  openAudioIdb().then(function(db) {
    if (!db) {
      return;
    }
    try {
      var tx = db.transaction(AUDIO_IDB_STORE, 'readwrite');
      tx.objectStore(AUDIO_IDB_STORE).clear();
      if (typeof audioStock !== 'undefined' && audioStock) {
        audioStock.idbIds = {};
        audioStock.idbHashes = {};
        audioStock.idbReady = 0;
        audioStock.idbInventoryReady = false;
        audioStock.idbStatsAt = 0;
      }
      if (typeof refreshAudioStockStatusUi === 'function') {
        refreshAudioStockStatusUi();
      }
    } catch (eClear) {
      console.warn('IdB audio clear failed', eClear);
    }
  });
}

function openAudioIdb() {
  if (audioDb.conn) {
    return Promise.resolve(audioDb.conn);
  }
  if (audioDb.opening) {
    return audioDb.opening;
  }
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  audioDb.opening = new Promise(function(resolve) {
    try {
      var req = indexedDB.open(AUDIO_IDB_NAME, AUDIO_IDB_VERSION);
      req.onupgradeneeded = function() {
        var db = req.result;
        if (!db.objectStoreNames.contains(AUDIO_IDB_STORE)) {
          var store = db.createObjectStore(AUDIO_IDB_STORE, { keyPath: 'id' });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
      req.onsuccess = function() {
        audioDb.conn = req.result;
        resolve(audioDb.conn);
      };
      req.onerror = function() {
        audioDb.opening = null;
        resolve(null);
      };
    } catch (e) {
      audioDb.opening = null;
      resolve(null);
    }
  });
  return audioDb.opening;
}

/**
 * @param {string} cacheKey
 * @returns {string}
 */
function audioIdbRecordId(cacheKey) {
  return hashText(cacheKey);
}

/**
 * 旧 localStorage 音声を IndexedDB へ移す
 */
function migrateLocalStorageAudioToIdb() {
  openAudioIdb().then(function(db) {
    if (!db) {
      return;
    }
    var toMove = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && key.indexOf(CACHE_PREFIX) === 0) {
          toMove.push(key);
        }
      }
    } catch (e) {
      return;
    }
    toMove.forEach(function(key) {
      try {
        var raw = localStorage.getItem(key);
        if (!raw) {
          return;
        }
        var parsed = JSON.parse(raw);
        if (!parsed || !parsed.audioContent) {
          return;
        }
        var id = key.replace(CACHE_PREFIX, '');
        putAudioIdbRecord({
          id: id,
          audioContent: parsed.audioContent,
          timestamp: parsed.timestamp || Date.now(),
          textHash: parsed.textHash || id,
          byteLength: String(parsed.audioContent).length
        });
        localStorage.removeItem(key);
      } catch (e2) {
        // ignore
      }
    });
    refreshAudioIdbStats();
  });
}

/**
 * IndexedDB へ1件保存する。完了後に onDone(ok) を呼ぶ。
 * @param {Object} record
 * @param {function(boolean): void} [onDone]
 */
function putAudioIdbRecord(record, onDone) {
  var done = typeof onDone === 'function' ? onDone : function() {};
  // 同期でカウンタを上げ、準備完了判定が Mem 先行で走らないようにする
  noteStudyAudioIdbWriteBegin_();
  function finishPut(ok) {
    // markAudioIdbIdReady_ 等を先に走らせてから準備待ちを進める
    done(!!ok);
    noteStudyAudioIdbWriteEnd_();
  }
  openAudioIdb().then(function(db) {
    if (!db || !record || !record.id) {
      finishPut(false);
      return;
    }
    evictAudioIdbIfNeeded(record.byteLength || 0, function() {
      try {
        var tx = db.transaction(AUDIO_IDB_STORE, 'readwrite');
        tx.objectStore(AUDIO_IDB_STORE).put(record);
        var settled = false;
        function finish(ok) {
          if (settled) {
            return;
          }
          settled = true;
          finishPut(!!ok);
        }
        tx.oncomplete = function() {
          finish(true);
        };
        tx.onerror = function() {
          finish(false);
        };
        tx.onabort = function() {
          finish(false);
        };
      } catch (e) {
        finishPut(false);
      }
    });
  }).catch(function() {
    finishPut(false);
  });
}

/**
 * Start／追加の準備完了を IdB put 完了まで遅らせる
 */
function noteStudyAudioIdbWriteBegin_() {
  studyAudioPrepare.pendingIdbWrites = (studyAudioPrepare.pendingIdbWrites || 0) + 1;
}

/**
 * IdB put 終了。残が 0 なら準備待ちコールバックを進める
 */
function noteStudyAudioIdbWriteEnd_() {
  studyAudioPrepare.pendingIdbWrites = Math.max(0, (studyAudioPrepare.pendingIdbWrites || 0) - 1);
  notifyStudyAudioPrepareMaybeIdle_();
}

/**
 * IdB 揃いフラグを立てる（put 成功後専用）
 * @param {string} idbId
 */
function markAudioIdbIdReady_(idbId) {
  if (!idbId) {
    return;
  }
  if (!audioStock.idbIds) {
    audioStock.idbIds = {};
  }
  if (!audioStock.idbIds[idbId]) {
    audioStock.idbIds[idbId] = true;
    audioStock.idbReady = (audioStock.idbReady || 0) + 1;
  }
  invalidateCategoryIdbProgressCache();
  if (typeof startAudioPrepare !== 'undefined' && startAudioPrepare && startAudioPrepare.busy &&
      typeof refreshStartAudioPrepareProgressUi_ === 'function') {
    refreshStartAudioPrepareProgressUi_();
  }
}

/**
 * Mem にある音声を IdB へ書き戻す（既に idbIds にあれば何もしない）
 * @param {string} text
 * @param {string} voice
 * @param {string} speed
 * @param {function(boolean): void} [onDone]
 */
function ensureAudioPersistedToIdb_(text, voice, speed, onDone) {
  var done = typeof onDone === 'function' ? onDone : function() {};
  var phrase = normalizeTextForTTS(text || '');
  if (!phrase) {
    done(true);
    return;
  }
  var v = voice || AUDIO_VOICE_DEFAULT;
  var sp = speed || AUDIO_SPEED_FIXED;
  var cacheKey = phrase + '_' + v + '_' + sp;
  var idbId = audioIdbRecordId(cacheKey);
  if (audioStock.idbIds && audioStock.idbIds[idbId]) {
    done(true);
    return;
  }
  var mem = audioCache[cacheKey];
  if (!mem || !mem.audioContent) {
    done(false);
    return;
  }
  putAudioIdbRecord({
    id: idbId,
    audioContent: mem.audioContent,
    timestamp: mem.timestamp || Date.now(),
    textHash: mem.textHash || hashText(cacheKey),
    byteLength: String(mem.audioContent || '').length
  }, function(ok) {
    if (ok) {
      markAudioIdbIdReady_(idbId);
      if (typeof syncAudioStockStatusUi === 'function') {
        syncAudioStockStatusUi();
      }
    }
    done(ok);
  });
}

/**
 * @param {string} id
 * @param {function(Object|null): void} onDone
 */
function getAudioIdbRecord(id, onDone) {
  openAudioIdb().then(function(db) {
    if (!db) {
      onDone(null);
      return;
    }
    try {
      var tx = db.transaction(AUDIO_IDB_STORE, 'readonly');
      var req = tx.objectStore(AUDIO_IDB_STORE).get(id);
      req.onsuccess = function() {
        onDone(req.result || null);
      };
      req.onerror = function() {
        onDone(null);
      };
  } catch (e) {
      onDone(null);
    }
  });
}

/**
 * @param {string} id
 */
function deleteAudioIdbRecord(id) {
  openAudioIdb().then(function(db) {
    if (!db || !id) {
      return;
    }
    try {
      var tx = db.transaction(AUDIO_IDB_STORE, 'readwrite');
      tx.objectStore(AUDIO_IDB_STORE).delete(id);
    } catch (e) {
      // ignore
    }
  });
}

/**
 * IdB をカーソルで走査し、本文は保持せずメタだけ集める（低メモリ端末向け）
 * @param {IDBObjectStore} store
 * @param {function(Array<{id: string, byteLength: number, timestamp: number}>): void} onDone
 */
function scanAudioIdbMeta_(store, onDone) {
  var rows = [];
  var req = store.openCursor();
  req.onsuccess = function(ev) {
    var cursor = ev.target.result;
    if (!cursor) {
      onDone(rows);
      return;
    }
    var row = cursor.value || {};
    rows.push({
      id: row.id,
      byteLength: Number(row.byteLength || 0),
      timestamp: Number(row.timestamp || 0),
      textHash: row.textHash ? String(row.textHash) : ''
    });
    cursor.continue();
  };
  req.onerror = function() {
    onDone(rows);
  };
}

/**
 * 300MB を超えそうなら古い順に削除（音声本文の全件 getAll は使わない）
 * @param {number} incomingBytes
 * @param {function(): void} onReady
 */
function evictAudioIdbIfNeeded(incomingBytes, onReady) {
  var done = typeof onReady === 'function' ? onReady : function() {};
  var incoming = Number(incomingBytes) || 0;
  // メモリ上の概算で足りるなら全件走査しない
  if ((audioStock.idbBytes || 0) + incoming <= MAX_AUDIO_IDB_BYTES &&
      audioStock.idbInventoryReady) {
    done();
    return;
  }
  openAudioIdb().then(function(db) {
    if (!db) {
      done();
      return;
    }
    try {
      var tx = db.transaction(AUDIO_IDB_STORE, 'readwrite');
      var store = tx.objectStore(AUDIO_IDB_STORE);
      scanAudioIdbMeta_(store, function(rows) {
        var total = incoming;
        rows.forEach(function(row) {
          total += Number(row.byteLength || 0);
        });
        audioStock.idbBytes = Math.max(0, total - incoming);
        if (total <= MAX_AUDIO_IDB_BYTES) {
          done();
          return;
        }
        rows.sort(function(a, b) {
          return (a.timestamp || 0) - (b.timestamp || 0);
        });
        var i = 0;
        while (total > MAX_AUDIO_IDB_BYTES && i < rows.length) {
          total -= Number(rows[i].byteLength || 0);
          store.delete(rows[i].id);
          if (audioStock.idbIds && rows[i].id && audioStock.idbIds[rows[i].id]) {
            delete audioStock.idbIds[rows[i].id];
            audioStock.idbReady = Math.max(0, (audioStock.idbReady || 0) - 1);
          }
          if (audioStock.idbHashes && rows[i].id && audioStock.idbHashes[rows[i].id]) {
            delete audioStock.idbHashes[rows[i].id];
          }
          i++;
        }
        audioStock.idbBytes = Math.max(0, total - incoming);
        done();
      });
    } catch (e) {
      done();
    }
  });
}

function notifyVisibleCategoriesAfterIdbStats() {
  if (typeof syncVisibleCategoriesAfterIdbChange === 'function') {
    syncVisibleCategoriesAfterIdbChange();
    return;
  }
  if (typeof updateVisibleCategoriesIdbLabels === 'function') {
    updateVisibleCategoriesIdbLabels();
  }
}

function invalidateCategoryIdbProgressCache() {
  categoryIdbProgressCache.key = '';
  categoryIdbProgressCache.map = null;
}

/**
 * 再生可否用：Mem または IdB（IdB 未集計時は Mem のみ）
 * @param {string} text
 * @param {string} voice
 * @param {string} speed
 * @returns {boolean|null} null=確認中
 */
function isTextAudioLocalReady_(text, voice, speed) {
  var phrase = normalizeTextForTTS(text || '');
  if (!phrase) {
    return true;
  }
  if (getCachedAudio(phrase, voice, speed)) {
    return true;
  }
  if (!audioStock.idbInventoryReady) {
    return null;
  }
  var idbId = audioIdbRecordId(phrase + '_' + voice + '_' + speed);
  return !!(audioStock.idbIds && audioStock.idbIds[idbId]);
}

/**
 * メニュー／状況表示用：IdB 実在のみ（Mem だけでは済にしない）
 * @param {string} text
 * @param {string} voice
 * @param {string} speed
 * @returns {boolean|null} null=確認中
 */
function isTextAudioIdbReady_(text, voice, speed) {
  var phrase = normalizeTextForTTS(text || '');
  if (!phrase) {
    return true;
  }
  if (!audioStock.idbInventoryReady) {
    return null;
  }
  var idbId = audioIdbRecordId(phrase + '_' + voice + '_' + speed);
  return !!(audioStock.idbIds && audioStock.idbIds[idbId]);
}

/**
 * カテゴリ案内の IdB キー（本文・表示順に依存しない。再起動後の件数ズレ防止）
 * @param {string|number} categoryNo
 * @param {string} [voice]
 * @param {string} [speed]
 * @returns {string}
 */
function categoryGuideIdbId_(categoryNo, voice, speed) {
  return 'cg_' + String(categoryNo) + '_' +
    (voice || AUDIO_VOICE_DEFAULT) + '_' +
    (speed || AUDIO_SPEED_FIXED);
}

/**
 * 開始案内の本文ハッシュ（再生時の IdB 照合と同じ）
 * @param {string} text
 * @param {string} [voice]
 * @param {string} [speed]
 * @returns {string}
 */
function categoryGuideExpectedHash_(text, voice, speed) {
  var phrase = normalizeTextForTTS(text || '');
  var v = voice || AUDIO_VOICE_DEFAULT;
  var sp = speed || AUDIO_SPEED_FIXED;
  return hashText(phrase + '_' + v + '_' + sp);
}

/**
 * IdB メタの textHash を記録する
 * @param {string} idbId
 * @param {string} textHash
 */
function noteAudioIdbHash_(idbId, textHash) {
  if (!idbId || !textHash) {
    return;
  }
  if (!audioStock.idbHashes) {
    audioStock.idbHashes = {};
  }
  audioStock.idbHashes[idbId] = String(textHash);
}

/**
 * 開始案内の cg_ が、今の本文ハッシュと一致するか
 * @param {string|number} categoryNo
 * @param {string} text
 * @param {string} [voice]
 * @param {string} [speed]
 * @returns {boolean}
 */
function isCategoryGuideIdbCurrent_(categoryNo, text, voice, speed) {
  if (categoryNo == null || String(categoryNo) === '') {
    return false;
  }
  var v = voice || AUDIO_VOICE_DEFAULT;
  var sp = speed || AUDIO_SPEED_FIXED;
  var stableId = categoryGuideIdbId_(categoryNo, v, sp);
  if (!(audioStock.idbIds && audioStock.idbIds[stableId])) {
    return false;
  }
  var have = audioStock.idbHashes && audioStock.idbHashes[stableId];
  if (!have) {
    return false;
  }
  return String(have) === String(categoryGuideExpectedHash_(text, v, sp));
}

/**
 * 先読み／準備ジョブの IdB が今の本文で済か
 * @param {{kind?: string, idbId?: string, categoryNo?: *, text?: string, voice?: string, speed?: string}|null} job
 * @returns {boolean}
 */
function isIdbJobCurrent_(job) {
  if (!job || !job.idbId) {
    return false;
  }
  if (job.kind === 'categoryGuide') {
    return isCategoryGuideIdbCurrent_(job.categoryNo, job.text, job.voice, job.speed);
  }
  return !!(audioStock.idbIds && audioStock.idbIds[job.idbId]);
}

/**
 * 「{名前}、終わり」が端末 IdB にあるか
 * @param {Object|null} cat
 * @returns {boolean|null} null=対象外または確認中／true=済／false=未
 */
function isCategoryEndAudioReady(cat) {
  var text = typeof buildCategoryEndText_ === 'function' ? buildCategoryEndText_(cat) : '';
  if (!cat || !text) {
    return null;
  }
  if (!audioStock.idbInventoryReady) {
    return null;
  }
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  return isTextAudioIdbReady_(text, voice, AUDIO_SPEED_FIXED) === true;
}

/**
 * カテゴリ案内が端末 IdB にあるか（cg_ または旧本文キー）
 * @param {Object|null} cat
 * @returns {boolean|null}
 */
function isCategoryGuideAudioReady_(cat) {
  var text = buildCategoryGuideText_(cat);
  if (!cat || !text) {
    return null;
  }
  if (!audioStock.idbInventoryReady) {
    return null;
  }
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  // cg_ は今の本文ハッシュと一致するときだけ済（表示順・名前変更後の旧音声は未完成）
  if (isCategoryGuideIdbCurrent_(cat.no, text, voice, AUDIO_SPEED_FIXED)) {
    return true;
  }
  // 旧：本文ハッシュキーで保存済みのものも済とみなす
  return isTextAudioIdbReady_(text, voice, AUDIO_SPEED_FIXED) === true;
}

/**
 * タイトル（案内全文＋「終わり」）が端末 IdB に揃っているか（メニュー／一覧用）
 * @param {Object|null} cat
 * @returns {boolean|null} null=対象外または確認中
 */
function isCategoryTitleAudioReady(cat) {
  var guideReady = isCategoryGuideAudioReady_(cat);
  if (guideReady !== true) {
    return guideReady;
  }
  var endText = typeof buildCategoryEndText_ === 'function' ? buildCategoryEndText_(cat) : '';
  if (!endText) {
    return true;
  }
  var endReady = isCategoryEndAudioReady(cat);
  if (endReady === null) {
    return null;
  }
  return endReady === true;
}

/**
 * カテゴリ内の学習対象問題（No 昇順）
 * @param {string|number} categoryNo
 * @returns {Object[]}
 */
function getCategoryStudyItemsSorted_(categoryNo) {
  if (categoryNo == null || categoryNo === '') {
    return [];
  }
  var key = String(categoryNo);
  var items = (typeof getMemoryAllStudyItems === 'function')
    ? getMemoryAllStudyItems()
    : [];
  var out = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || String(it.category_no) !== key) {
      continue;
    }
    out.push(it);
  }
  out.sort(function(a, b) {
    return (Number(a.no) || 0) - (Number(b.no) || 0);
  });
  return out;
}

/**
 * 設問番号案内の IdB ジョブ（本文キー。Drive 非対象）
 * @param {Object|null} cat
 * @param {Object|null} item
 * @param {number} index1
 * @param {number} total
 * @param {{focus?: boolean}} [options]
 * @returns {Object|null}
 */
function buildQuestionIndexAnnounceJob_(cat, item, index1, total, options) {
  options = options || {};
  if (!cat || !item || !(index1 > 0) || !(total > 0)) {
    return null;
  }
  if (typeof buildQuestionIndexAnnounceText_ !== 'function') {
    return null;
  }
  var text = buildQuestionIndexAnnounceText_(cat, index1, total);
  var phrase = normalizeTextForTTS(text || '');
  if (!phrase || phrase.length > TTS_TEXT_MAX_LENGTH) {
    return null;
  }
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  var speed = AUDIO_SPEED_FIXED;
  return {
    kind: 'questionIndex',
    categoryNo: cat.no,
    itemId: item.id,
    text: phrase,
    voice: voice,
    speed: speed,
    idbId: audioIdbRecordId(phrase + '_' + voice + '_' + speed),
    focus: !!options.focus
  };
}

/**
 * 問題に対応する設問番号案内が IdB にあるか
 * @param {Object|null} item
 * @returns {boolean}
 */
function isQuestionIndexAnnounceIdbReadyForItem_(item) {
  if (!item) {
    return true;
  }
  if (!audioStock.idbInventoryReady) {
    return false;
  }
  var catNo = item.category_no != null ? item.category_no : resolveItemCategoryNo(item);
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(catNo)
    : (typeof findCategoryByNo === 'function' ? findCategoryByNo(catNo) : null);
  var items = getCategoryStudyItemsSorted_(catNo);
  var total = items.length;
  if (!(total > 0)) {
    return true;
  }
  var index1 = 0;
  var i;
  for (i = 0; i < items.length; i++) {
    if (items[i] && String(items[i].id) === String(item.id)) {
      index1 = i + 1;
      break;
    }
  }
  if (!(index1 > 0) && item.no != null && item.no !== '') {
    index1 = Math.floor(Number(item.no)) || 0;
  }
  if (!(index1 > 0)) {
    return true;
  }
  var job = buildQuestionIndexAnnounceJob_(cat, item, index1, total);
  if (!job) {
    return true;
  }
  return !!(audioStock.idbIds && audioStock.idbIds[job.idbId]);
}

/**
 * カテゴリ内の準備進捗（連番。分母＝問題数）
 * 各問は設問番号案内＋出題・解答。先頭に開始案内・末尾に終了案内
 * @param {Object} cat
 * @returns {{ready: number, target: number, setComplete: boolean, checking: boolean}}
 */
function getCategoryPrepProgressCounts_(cat) {
  if (!cat || cat.no == null) {
    return { ready: 0, target: 0, setComplete: false, checking: !audioStock.idbInventoryReady };
  }
  if (!audioStock.idbInventoryReady) {
    return { ready: 0, target: 0, setComplete: false, checking: true };
  }
  var items = getCategoryStudyItemsSorted_(cat.no);
  var target = items.length;
  if (target <= 0) {
    return { ready: 0, target: 0, setComplete: true, checking: false };
  }
  var ready = 0;
  var i;
  for (i = 0; i < items.length; i++) {
    var isFirst = i === 0;
    var isLast = i === items.length - 1;
    // isStudyItemQaIdbReady に設問番号案内＋出題・解答を含む
    if (!isStudyItemQaIdbReady(items[i])) {
      break;
    }
    if (isFirst && isCategoryGuideAudioReady_(cat) !== true) {
      break;
    }
    if (isLast && isCategoryEndAudioReady(cat) !== true) {
      break;
    }
    ready = i + 1;
  }
  return {
    ready: ready,
    target: target,
    setComplete: ready >= target,
    checking: false
  };
}

/**
 * 学習セット（開始案内＋各問の番号案内・出題・解答＋終了案内）が IdB で完成しているか
 * @param {Object} cat
 * @returns {boolean}
 */
function isCategoryLearningSetComplete(cat) {
  return getCategoryPrepProgressCounts_(cat).setComplete === true;
}

/**
 * メモリ音声キャッシュが膨らみすぎたら古い順に捨てる
 */
function evictAudioMemCacheIfNeeded_() {
  var keys = Object.keys(audioCache || {});
  var total = 0;
  var rows = [];
  var i;
  for (i = 0; i < keys.length; i++) {
    var mem = audioCache[keys[i]];
    var len = mem && mem.audioContent != null ? String(mem.audioContent).length : 0;
    total += len;
    rows.push({ key: keys[i], timestamp: (mem && mem.timestamp) || 0, len: len });
  }
  if (total <= MAX_AUDIO_MEM_CACHE_BYTES) {
    return;
  }
  rows.sort(function(a, b) {
    return a.timestamp - b.timestamp;
  });
  for (i = 0; i < rows.length && total > MAX_AUDIO_MEM_CACHE_BYTES; i++) {
    delete audioCache[rows[i].key];
    total -= rows[i].len;
  }
}

/**
 * 問題の出題・解答が両方揃っているか（Mem／IdB。学習フィルタ用）
 * @param {Object} item
 * @returns {boolean}
 */
function isStudyItemQaLocalReady(item) {
  return typeof isStudyItemLocalAudioReady === 'function'
    ? isStudyItemLocalAudioReady(item)
    : getStudyItemMissingAudioFields(item).length === 0;
}

/**
 * 問題の出題・解答が IdB に揃っているか（メニュー／一覧の済未用）
 * @param {Object} item
 * @returns {boolean}
 */
function isStudyItemQaIdbReady(item) {
  if (!item) {
    return false;
  }
  if (!audioStock.idbInventoryReady) {
    return false;
  }
  if (!isQuestionIndexAnnounceIdbReadyForItem_(item)) {
    return false;
  }
  return getStudyItemMissingAudioFields(item, { idbOnly: true }).length === 0;
}

/**
 * 学習画面の表示側（出題／解答）テキストが IdB にあるか
 * @param {Object|null} item
 * @param {'question'|'answer'} displaySide
 * @returns {boolean|null} true=揃い／対象外、false=未、null=確認中
 */
function isStudyDisplaySideIdbReady(item, displaySide) {
  if (!item || (displaySide !== 'question' && displaySide !== 'answer')) {
    return true;
  }
  if (!audioStock.idbInventoryReady) {
    return null;
  }
  var text = displaySide === 'answer'
    ? (typeof getEffectiveAnswer === 'function' ? getEffectiveAnswer(item) : item.answer)
    : (typeof getEffectiveQuestion === 'function' ? getEffectiveQuestion(item) : item.question);
  if (!text || (typeof isImageUrl === 'function' && isImageUrl(text))) {
    return true;
  }
  var voice = (typeof getAudioVoice === 'function')
    ? getAudioVoice(displaySide)
    : AUDIO_VOICE_DEFAULT;
  var speed = typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED;
  return isTextAudioIdbReady_(text, voice, speed) === true;
}

/**
 * カテゴリ別：準備連番＋互換の title／item
 * @returns {Object.<string, {titleReady: boolean|null, itemReady: number, itemTarget: number, prepReady: number, prepTarget: number, setComplete: boolean, checking: boolean}>}
 */
function buildCategoryAudioStatusMap() {
  var qVoice = getAudioVoice('question');
  var qSpeed = typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED;
  var aVoice = getAudioVoice('answer');
  var aSpeed = qSpeed;
  var items = getMemoryAllStudyItems();
  var cacheKey = [
    'status',
    qVoice,
    qSpeed,
    aVoice,
    aSpeed,
    audioStock.idbReady,
    audioStock.idbTarget,
    audioStock.idbInventoryReady ? '1' : '0',
    items.length,
    Object.keys(audioStock.idbIds || {}).length
  ].join('|');
  if (categoryIdbProgressCache.map && categoryIdbProgressCache.key === cacheKey) {
    return categoryIdbProgressCache.map;
  }

  var map = {};
  var cats = (typeof getConfigurableCategories === 'function')
    ? getConfigurableCategories()
    : [];
  var i;
  for (i = 0; i < cats.length; i++) {
    var cat = cats[i];
    if (!cat || cat.no == null) {
      continue;
    }
    var catKey = String(cat.no);
    var titleReady = isCategoryTitleAudioReady(cat);
    var prep = getCategoryPrepProgressCounts_(cat);
    map[catKey] = {
      titleReady: titleReady,
      itemReady: 0,
      itemTarget: 0,
      prepReady: prep.ready,
      prepTarget: prep.target,
      setComplete: prep.setComplete,
      checking: prep.checking || (titleReady === null && !!buildCategoryGuideText_(cat))
    };
  }

  items.forEach(function(item) {
    if (!item || item.category_no == null || item.category_no === '') {
      return;
    }
    var catKey = String(item.category_no);
    if (!map[catKey]) {
      map[catKey] = {
        titleReady: null,
        itemReady: 0,
        itemTarget: 0,
        prepReady: 0,
        prepTarget: 0,
        setComplete: false,
        checking: !audioStock.idbInventoryReady
      };
    }
    map[catKey].itemTarget += 1;
    if (isStudyItemQaIdbReady(item)) {
      map[catKey].itemReady += 1;
    } else if (!audioStock.idbInventoryReady) {
      map[catKey].checking = true;
    }
  });

  categoryIdbProgressCache.key = cacheKey;
  categoryIdbProgressCache.map = map;
  return map;
}

/**
 * セット完成サマリ（メニュー用。希望／全体 × IdB／Drive）
 * @returns {{titleReady: number, titleTarget: number, itemReady: number, itemTarget: number, prepReady: number, prepTarget: number, allIdbReady: number, allIdbTarget: number, drivePrefReady: number, drivePrefTarget: number, driveAllReady: number, driveAllTarget: number, sfxReady: number, sfxTarget: number, idbChecking: boolean, driveChecking: boolean, driveDisabled: boolean, sfxChecking: boolean}}
 */
function getAudioStockStatusSummary() {
  var map = buildCategoryAudioStatusMap();
  var titleReady = 0;
  var titleTarget = 0;
  var itemReady = 0;
  var itemTarget = 0;
  var prepReady = 0;
  var prepTarget = 0;
  var allIdbReady = 0;
  var allIdbTarget = 0;
  var drivePrefReady = 0;
  var drivePrefTarget = 0;
  var driveAllReady = 0;
  var driveAllTarget = 0;
  var dlOn = typeof isAudioDownloadEnabled === 'function' && isAudioDownloadEnabled();
  var driveDisabled = !dlOn;
  var driveChecking = dlOn && !audioStock.driveSetsInventoryReady;
  var driveMap = audioStock.driveCategorySets || {};
  var keys = Object.keys(map);
  var i;
  for (i = 0; i < keys.length; i++) {
    var row = map[keys[i]];
    var cat = findCatalogCategory_(keys[i]);
    var inPref = (typeof isCategoryNoInVisiblePreference === 'function')
      ? isCategoryNoInVisiblePreference(keys[i])
      : true;
    if (buildCategoryGuideText_(cat)) {
      titleTarget += 1;
      if (row.titleReady === true) {
        titleReady += 1;
      }
    }
    allIdbTarget += 1;
    if (row.setComplete) {
      allIdbReady += 1;
    }
    if (inPref) {
      prepTarget += 1;
      if (row.setComplete) {
        prepReady += 1;
      }
    }
    if (!driveDisabled) {
      driveAllTarget += 1;
      var dRow = driveMap[String(keys[i])];
      var dComplete = !!(dRow && dRow.complete);
      if (dComplete) {
        driveAllReady += 1;
      }
      if (inPref) {
        drivePrefTarget += 1;
        if (dComplete) {
          drivePrefReady += 1;
        }
      }
    }
    itemReady += row.itemReady || 0;
    itemTarget += row.itemTarget || 0;
  }
  audioStock.titleReady = titleReady;
  audioStock.titleTarget = titleTarget;
  audioStock.itemReady = itemReady;
  audioStock.itemTarget = itemTarget;
  return {
    titleReady: titleReady,
    titleTarget: titleTarget,
    itemReady: itemReady,
    itemTarget: itemTarget,
    prepReady: prepReady,
    prepTarget: prepTarget,
    allIdbReady: allIdbReady,
    allIdbTarget: allIdbTarget,
    drivePrefReady: drivePrefReady,
    drivePrefTarget: drivePrefTarget,
    driveAllReady: driveAllReady,
    driveAllTarget: driveAllTarget,
    sfxReady: sfxStock.ready || 0,
    sfxTarget: sfxStock.target || 8,
    idbChecking: !audioStock.idbInventoryReady,
    driveChecking: driveChecking,
    driveDisabled: driveDisabled,
    sfxChecking: !sfxStock.inventoryReady
  };
}

/**
 * セット完成セルの表示を更新
 * @param {HTMLElement|null} el
 * @param {string} text
 * @param {'ok'|'lack'|'wait'} kind
 */
function setAudioStockMatrixCell_(el, text, kind) {
  if (!el) {
    return;
  }
  el.textContent = text;
  el.classList.remove('is-ok', 'is-lack', 'is-wait');
  el.classList.add(kind === 'ok' ? 'is-ok' : (kind === 'wait' ? 'is-wait' : 'is-lack'));
}

/**
 * n/m セルの色種
 * @param {number} ready
 * @param {number} target
 * @returns {'ok'|'lack'}
 */
function audioStockRatioKind_(ready, target) {
  return ready >= target && target > 0 ? 'ok' : 'lack';
}

/**
 * メニュー／表示カテゴリ／追加編集の音声状況表示を同期
 */
function syncAudioStockStatusUi() {
  var summary = getAudioStockStatusSummary();
  if (summary.idbChecking) {
    setAudioStockMatrixCell_(dom.setCompletePrefIdb, '確認中', 'wait');
    setAudioStockMatrixCell_(dom.setCompleteAllIdb, '確認中', 'wait');
  } else {
    setAudioStockMatrixCell_(
      dom.setCompletePrefIdb,
      summary.prepReady + '/' + summary.prepTarget,
      audioStockRatioKind_(summary.prepReady, summary.prepTarget)
    );
    setAudioStockMatrixCell_(
      dom.setCompleteAllIdb,
      summary.allIdbReady + '/' + summary.allIdbTarget,
      audioStockRatioKind_(summary.allIdbReady, summary.allIdbTarget)
    );
  }
  if (summary.driveDisabled) {
    setAudioStockMatrixCell_(dom.setCompletePrefDrive, '—/—', 'lack');
    setAudioStockMatrixCell_(dom.setCompleteAllDrive, '—/—', 'lack');
  } else if (summary.driveChecking) {
    setAudioStockMatrixCell_(dom.setCompletePrefDrive, '確認中', 'wait');
    setAudioStockMatrixCell_(dom.setCompleteAllDrive, '確認中', 'wait');
  } else {
    setAudioStockMatrixCell_(
      dom.setCompletePrefDrive,
      summary.drivePrefReady + '/' + summary.drivePrefTarget,
      audioStockRatioKind_(summary.drivePrefReady, summary.drivePrefTarget)
    );
    setAudioStockMatrixCell_(
      dom.setCompleteAllDrive,
      summary.driveAllReady + '/' + summary.driveAllTarget,
      audioStockRatioKind_(summary.driveAllReady, summary.driveAllTarget)
    );
  }
  // 効果音の内部集計は継続するが、メニューには出さない
  if (typeof updateVisibleCategoriesIdbLabels === 'function') {
    updateVisibleCategoriesIdbLabels();
  }
  if (typeof syncAddStudyItemAudioStatusUi === 'function') {
    syncAddStudyItemAudioStatusUi();
  }
  if (typeof refreshHomeCategoryAudioDlUi === 'function') {
    refreshHomeCategoryAudioDlUi();
  }
  if (typeof refreshLearningIdbStatusUi === 'function') {
    refreshLearningIdbStatusUi();
  }
}

/**
 * カテゴリの Drive 側セット進捗（終了案内は Drive 無しのためセット判定に含めない）
 * @param {Object} cat
 * @returns {{ready: number, target: number, setComplete: boolean, checking: boolean, disabled: boolean}}
 */
function getCategoryDrivePrepProgressCounts_(cat) {
  var dlOn = typeof isAudioDownloadEnabled === 'function' && isAudioDownloadEnabled();
  if (!dlOn) {
    return { ready: 0, target: 0, setComplete: false, checking: false, disabled: true };
  }
  if (!audioStock.driveSetsInventoryReady) {
    return { ready: 0, target: 0, setComplete: false, checking: true, disabled: false };
  }
  if (!cat || cat.no == null) {
    return { ready: 0, target: 0, setComplete: false, checking: false, disabled: false };
  }
  var row = (audioStock.driveCategorySets || {})[String(cat.no)];
  if (!row) {
    var items = typeof getCategoryStudyItemsSorted_ === 'function'
      ? getCategoryStudyItemsSorted_(cat.no)
      : [];
    var target = items.length;
    return {
      ready: 0,
      target: target,
      setComplete: target <= 0,
      checking: false,
      disabled: false
    };
  }
  return {
    ready: Number(row.ready) || 0,
    target: Number(row.target) || 0,
    setComplete: !!row.complete,
    checking: false,
    disabled: false
  };
}

/**
 * Drive セット集計をクリア（音声DL OFF 時）
 */
function clearDriveAudioCoverageState_() {
  audioStock.driveReady = null;
  audioStock.driveTarget = null;
  audioStock.driveCategorySets = null;
  audioStock.driveSetsInventoryReady = false;
}

/**
 * 効果音の読み込み結果を記録
 * @param {string} url
 * @param {boolean} ok
 */
function noteSfxLoadResult_(url, ok) {
  if (!url) {
    return;
  }
  var prev = sfxStock.byUrl[url];
  sfxStock.byUrl[url] = !!ok;
  if (prev === true && !ok && sfxStock.ready > 0) {
    sfxStock.ready -= 1;
  } else if (prev !== true && ok) {
    sfxStock.ready += 1;
  }
  var keys = Object.keys(sfxStock.byUrl);
  if (keys.length >= sfxStock.target) {
    sfxStock.inventoryReady = true;
  }
  if (typeof syncAudioStockStatusUi === 'function') {
    syncAudioStockStatusUi();
  }
}

/**
 * START 前の IdB 再集計を省略できる鮮度か
 * @returns {boolean}
 */
function isAudioIdbStatsFresh_() {
  if (typeof audioStock === 'undefined' || !audioStock || !audioStock.idbInventoryReady) {
    return false;
  }
  var at = Number(audioStock.idbStatsAt || 0);
  if (!(at > 0)) {
    return false;
  }
  var freshMs = (typeof AUDIO_IDB_STATS_FRESH_MS === 'number' && AUDIO_IDB_STATS_FRESH_MS > 0)
    ? AUDIO_IDB_STATS_FRESH_MS
    : 30000;
  return (Date.now() - at) <= freshMs;
}

function refreshAudioIdbStats(onDone) {
  var done = typeof onDone === 'function' ? onDone : function() {};
  // 学習中は IdB 全件 getAll を抑止（タップ応答性優先。Mem キャッシュは別途更新される）
  if (typeof isActiveLearningSession === 'function' && isActiveLearningSession()) {
    done();
    return;
  }
  var targets = collectAudioPrefetchJobs();
  audioStock.idbTarget = targets.length;
  openAudioIdb().then(function(db) {
    if (!db) {
      audioStock.idbIds = {};
      audioStock.idbHashes = {};
      audioStock.idbReady = 0;
      audioStock.idbBytes = 0;
      audioStock.idbInventoryReady = true;
      audioStock.idbStatsAt = Date.now();
      invalidateCategoryIdbProgressCache();
      refreshLoadDiagUi();
      notifyVisibleCategoriesAfterIdbStats();
      if (typeof syncAudioStockStatusUi === 'function') {
        syncAudioStockStatusUi();
      }
      done();
      return;
    }
    try {
      var tx = db.transaction(AUDIO_IDB_STORE, 'readonly');
      var store = tx.objectStore(AUDIO_IDB_STORE);
      // 音声本文を配列に載せない（カーソルでメタのみ）
      scanAudioIdbMeta_(store, function(rows) {
        try {
          var bytes = 0;
          var ready = 0;
          var have = {};
          var hashes = {};
          rows.forEach(function(row) {
            bytes += Number(row.byteLength || 0);
            if (row && row.id) {
              have[row.id] = true;
              if (row.textHash) {
                hashes[row.id] = String(row.textHash);
              }
            }
          });
          targets.forEach(function(job) {
            if (have[job.idbId]) {
              ready++;
            }
          });
          audioStock.idbIds = have;
          audioStock.idbHashes = hashes;
          audioStock.idbBytes = bytes;
          audioStock.idbReady = ready;
          audioStock.idbInventoryReady = true;
          audioStock.idbStatsAt = Date.now();
          invalidateCategoryIdbProgressCache();
          refreshLoadDiagUi();
          notifyVisibleCategoriesAfterIdbStats();
          if (typeof syncAudioStockStatusUi === 'function') {
            syncAudioStockStatusUi();
          }
        } finally {
          done();
        }
      });
    } catch (e) {
      try {
        audioStock.idbInventoryReady = true;
        audioStock.idbStatsAt = Date.now();
        refreshLoadDiagUi();
        notifyVisibleCategoriesAfterIdbStats();
        if (typeof syncAudioStockStatusUi === 'function') {
          syncAudioStockStatusUi();
        }
      } finally {
        done();
      }
    }
  });
}

/**
 * カテゴリ別の揃い。ready/target は準備連番 k/m
 * @returns {Object.<string, {ready: number, target: number, prepReady: number, prepTarget: number, setComplete: boolean, titleReady: boolean|null, checking: boolean}>}
 */
function buildCategoryIdbProgressMap() {
  var status = buildCategoryAudioStatusMap();
  var out = {};
  var keys = Object.keys(status);
  var i;
  for (i = 0; i < keys.length; i++) {
    var row = status[keys[i]];
    var prepReady = row.prepReady != null ? row.prepReady : (row.itemReady || 0);
    var prepTarget = row.prepTarget != null ? row.prepTarget : (row.itemTarget || 0);
    out[keys[i]] = {
      ready: prepReady,
      target: prepTarget,
      prepReady: prepReady,
      prepTarget: prepTarget,
      setComplete: !!row.setComplete,
      titleReady: row.titleReady,
      checking: !!row.checking
    };
  }
  return out;
}

/**
 * メモリキャッシュから取得（同期）
 */
function getCachedAudio(text, voiceGender, speed) {
  var normalizedText = normalizeTextForTTS(text);
  var cacheKey = normalizedText + '_' + (voiceGender || AUDIO_VOICE_DEFAULT) + '_' + (speed || AUDIO_SPEED_FIXED);
  if (audioCache[cacheKey]) {
    return { audioData: audioCache[cacheKey], source: 'memory' };
  }
  return null;
}

/**
 * IndexedDB から取得してメモリへ載せる
 * @param {function({ audioData: Object, source: string }|null): void} onDone
 */
function getCachedAudioFromIdb(text, voiceGender, speed, onDone) {
  var normalizedText = normalizeTextForTTS(text);
  var cacheKey = normalizedText + '_' + (voiceGender || AUDIO_VOICE_DEFAULT) + '_' + (speed || AUDIO_SPEED_FIXED);
  var mem = getCachedAudio(text, voiceGender, speed);
  if (mem) {
    onDone(mem);
    return;
  }
  var idbId = audioIdbRecordId(cacheKey);
  getAudioIdbRecord(idbId, function(record) {
    if (!record || !record.audioContent) {
      // idbIds が残っていても実体が無いときは欠落とみなし、準備スキップを防ぐ
      clearStaleAudioIdbId_(idbId);
      onDone(null);
      return;
    }
    var audioData = {
      audioContent: record.audioContent,
      timestamp: record.timestamp,
      textHash: record.textHash
    };
    ensureMp3BlobOnAudioData(audioData);
    audioCache[cacheKey] = audioData;
    onDone({ audioData: audioData, source: 'indexedDB' });
  });
}

/**
 * IdB 実体が無いのに idbIds だけ残っている場合の補正
 * @param {string} idbId
 */
function clearStaleAudioIdbId_(idbId) {
  if (!idbId || !audioStock.idbIds || !audioStock.idbIds[idbId]) {
    return;
  }
  delete audioStock.idbIds[idbId];
  if (audioStock.idbHashes && audioStock.idbHashes[idbId]) {
    delete audioStock.idbHashes[idbId];
  }
  if (audioStock.idbReady > 0) {
    audioStock.idbReady -= 1;
  }
  invalidateCategoryIdbProgressCache();
}

/**
 * 音声データをキャッシュに保存（Mem は即時。IdB は put 成功後に揃い扱い）
 */
function saveAudioToCache(text, audioContent, voiceGender, speed) {
  var normalizedText = normalizeTextForTTS(text);
  var cacheKey = normalizedText + '_' + (voiceGender || AUDIO_VOICE_DEFAULT) + '_' + (speed || AUDIO_SPEED_FIXED);
  var audioData = {
    audioContent: audioContent,
    timestamp: Date.now(),
    textHash: hashText(cacheKey)
  };
  ensureMp3BlobOnAudioData(audioData);
  audioCache[cacheKey] = audioData;
  evictAudioMemCacheIfNeeded_();
  var idbId = audioIdbRecordId(cacheKey);
  putAudioIdbRecord({
    id: idbId,
    audioContent: audioContent,
    timestamp: audioData.timestamp,
    textHash: audioData.textHash,
    byteLength: String(audioContent || '').length
  }, function(ok) {
    if (!ok) {
      return;
    }
    markAudioIdbIdReady_(idbId);
    if (typeof syncAudioStockStatusUi === 'function') {
      syncAudioStockStatusUi();
    }
    // 学習中は全件 getAll を避け、アイドル時のみ診断用に更新
    if (!(typeof isActiveLearningSession === 'function' && isActiveLearningSession())) {
      setTimeout(refreshAudioIdbStats, 0);
    }
  });
  return audioData;
}

/** 空行（段落）マーカー。GAS Gas_Tts.gs の TTS_PARA_MARK_ と同一（キャッシュキー整合） */
var TTS_PARA_MARK = '\uE000';
/** 引用符マーカー。GAS Gas_Tts.gs の TTS_QUOTE_BREAK_MARK_ と同一（キャッシュキー整合） */
var TTS_QUOTE_BREAK_MARK = '\uE001';

/**
 * 読み上げ本文中の二重引用符だけを引用マーカーへ（表示用の「」は対象外）
 * GAS replaceQuotesInSpokenTextForTts_ と同じ規則
 * @param {string} s
 * @returns {string}
 */
function replaceQuotesInSpokenTextForTts_(s) {
  return String(s || '').replace(/[\u0022\u201C\u201D\u201E\u201F]/g, TTS_QUOTE_BREAK_MARK);
}

/**
 * phoneme／lang タグ構文は残し、タグ外と内側本文だけ引用置換（GAS 同名関数と同一）
 * 属性の " まで置換すると SSML 変換でタグが壊れ less/greater than になる
 * @param {string} text
 * @returns {string}
 */
function replaceQuotesOutsideTtsMarkup_(text) {
  var re = new RegExp(
    '<phoneme\\s+alphabet="yomigana"\\s+ph="([^"]*)">([\\s\\S]*?)<\\/phoneme>' +
      '|<lang\\s+xml:lang="en-US">([\\s\\S]*?)<\\/lang>',
    'g'
  );
  var out = '';
  var last = 0;
  var match;
  while ((match = re.exec(text)) !== null) {
    out += replaceQuotesInSpokenTextForTts_(text.substring(last, match.index));
    if (match[3] != null) {
      out += '<lang xml:lang="en-US">' + replaceQuotesInSpokenTextForTts_(match[3]) + '</lang>';
    } else {
      out += '<phoneme alphabet="yomigana" ph="' + match[1] + '">' +
        replaceQuotesInSpokenTextForTts_(match[2]) + '</phoneme>';
    }
    last = match.index + match[0].length;
  }
  out += replaceQuotesInSpokenTextForTts_(text.substring(last));
  return out;
}

/**
 * TTS用にテキストを正規化（GAS normalizeTextForTTS と同じ規則）
 * - 空行は段落マーカーとして残す（GAS 側 SSML では 1.2s break＝普通再生で約 0.6s）
 * - 単一改行・特殊空白はスペースへ。連続スペースは1つに
 * - 二重引用符は引用マーカーへ（GAS 側 SSML では 150ms break。"quote" 読み防止）
 * - phoneme／lang の属性引用符は置換しない（タグ破損→less/greater than 防止）
 */
function normalizeTextForTTS(text) {
  if (!text || typeof text !== 'string') {
    return '';
  }
  var normalized = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  normalized = normalized.replace(/\n[ \t\u3000]*\n+/g, TTS_PARA_MARK);
  normalized = normalized.replace(/[\u3000\u0009\u000A\u000D\u00A0\u2000-\u200B\u2028\u2029]/g, ' ');
  normalized = normalized.replace(/ +/g, ' ');
  normalized = replaceQuotesOutsideTtsMarkup_(normalized);
  normalized = normalized.replace(new RegExp(TTS_QUOTE_BREAK_MARK + '+', 'g'), TTS_QUOTE_BREAK_MARK);
  normalized = normalized.replace(new RegExp(TTS_PARA_MARK + '+', 'g'), TTS_PARA_MARK);
  normalized = normalized.replace(new RegExp(' +' + TTS_PARA_MARK, 'g'), TTS_PARA_MARK);
  normalized = normalized.replace(new RegExp(TTS_PARA_MARK + ' +', 'g'), TTS_PARA_MARK);
  normalized = normalized.replace(new RegExp('^' + TTS_PARA_MARK + '+|' + TTS_PARA_MARK + '+$', 'g'), '');
  normalized = normalized.replace(new RegExp('^' + TTS_QUOTE_BREAK_MARK + '+|' + TTS_QUOTE_BREAK_MARK + '+$', 'g'), '');
  normalized = normalized.replace(/^ +| +$/g, '');
  return normalized;
}

var TTS_TEXT_MAX_LENGTH = 1500;

/**
 * 出題／解答が読み上げ上限を超えたら、入力欄の下へ知らせる
 * @param {HTMLTextAreaElement|null} textarea
 * @param {HTMLElement|null} warningEl
 * @param {boolean} [forceHide]
 */
function refreshTtsLengthWarning(textarea, warningEl, forceHide) {
  if (!warningEl) {
    return;
  }
  var n = normalizeTextForTTS(textarea ? textarea.value : '').length;
  var over = !forceHide && n > TTS_TEXT_MAX_LENGTH;
  warningEl.hidden = !over;
  warningEl.textContent = over
    ? (TTS_TEXT_MAX_LENGTH + '文字を超えています（' + n + '文字）。このままでは読み上げできません。')
    : '';
  if (textarea) {
    textarea.classList.toggle('is-tts-too-long', over);
  }
}

function ttsLengthWarningElFor_(textarea) {
  if (!textarea) {
    return null;
  }
  if (textarea.id === 'questionTextEdit') {
    return dom.questionTtsLengthWarning;
  }
  if (textarea.id === 'answerTextEdit') {
    return dom.answerTtsLengthWarning;
  }
  if (textarea.id === 'addStudyItemQuestion') {
    return dom.addStudyItemQuestionTtsWarning;
  }
  if (textarea.id === 'addStudyItemAnswer') {
    return dom.addStudyItemAnswerTtsWarning;
  }
  return null;
}

function refreshTtsLengthWarningFor(textarea, forceHide) {
  refreshTtsLengthWarning(textarea, ttsLengthWarningElFor_(textarea), forceHide);
}

/**
 * テキストをハッシュ化（localStorageのキー用）
 */
function hashText(text) {
  var hash = 0;
  for (var i = 0; i < text.length; i++) {
    var char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36);
}

/**
 * キャッシュから音声を再生
 * @param {Object} audioData - キャッシュ音声データ
 * @param {string} fieldType - 'question' | 'answer'
 * @param {string} [source]
 */
function playAudioFromCache(audioData, fieldType, source) {
  if (!audioData || !audioData.audioContent) {
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    if (fieldPlay.field === fieldType) {
      clearAudioBusyWatchdogs_();
      fieldPlay.field = null;
      if (typeof clearAddStudyAudioBusy_ === 'function') {
        clearAddStudyAudioBusy_();
      }
      updateFieldPlayButtons();
    }
    return;
  }

  if (source) {
    showAudioSourceDebug(source);
  }
  
  try {
    kickPcmAudioContext_();
    clearAudioBusyWatchdogs_();
    releaseCurrentAudioElement();

    var token = { kind: 'pending' };
    fieldPlay.audio = token;
    fieldPlay.field = fieldType || null;
    updateFieldPlayButtons();
    if (typeof refreshAddStudyListPlayButtons === 'function') {
      refreshAddStudyListPlayButtons();
    }

    var settled = false;

    function isThisPlay_() {
      return fieldPlay.audio === token ||
        (fieldPlay.audio && fieldPlay.audio.owner === token);
    }

    function settleThisPlay_(reason) {
      if (settled) {
        return;
      }
      if (!isThisPlay_() && fieldPlay.field !== fieldType) {
        return;
      }
      settled = true;
      clearAudioBusyWatchdogs_();
      if (reason === 'ended' && isThisPlay_()) {
        setFieldEndedReplayFromHandle_(fieldType, fieldPlay.audio);
      } else {
        clearFieldEndedReplay_();
      }
      if (isThisPlay_()) {
        fieldPlay.field = null;
        fieldPlay.userPaused = false;
        releaseCurrentAudioElement();
      } else if (fieldPlay.field === fieldType) {
        fieldPlay.field = null;
        fieldPlay.userPaused = false;
      }
      if (typeof clearAddStudyAudioBusy_ === 'function') {
        clearAddStudyAudioBusy_();
      }
      updateFieldPlayButtons();
      if (fieldType === 'question') {
        onQuestionAudioSettled(reason);
      }
      if (reason === 'ended' || reason === 'fail') {
        audioPrefetch.playBlocked = false;
        scheduleAudioPrefetch();
        processGasAudioFetchQueue();
      }
    }

    audioWatch.playStartTimer = setTimeout(function() {
      audioWatch.playStartTimer = null;
      if (!isThisPlay_()) {
        return;
      }
      settleThisPlay_('fail');
    }, AUDIO_PLAY_START_TIMEOUT_MS);

    // 保管 mp3（TTS 0.5）を HTMLAudio + playbackRate（UI×2）で再生
    var playRate = typeof getAudioHtmlPlaybackRate_ === 'function'
      ? getAudioHtmlPlaybackRate_(fieldType)
      : (typeof getAudioSlowTimeScale === 'function' ? getAudioSlowTimeScale(fieldType) : 2);
    try {
      var playBlob = ensureMp3BlobOnAudioData(audioData);
      if (!playBlob) {
        throw new Error('empty audio');
      }
      var htmlHandle = playHtmlAudioBlob_(playBlob, playRate, {
        onEnded: function() {
          if (fieldPlay.audio !== htmlHandle) {
            return;
          }
          settleThisPlay_('ended');
        },
        onError: function(err) {
          if (fieldPlay.audio !== htmlHandle &&
              !(fieldPlay.audio && fieldPlay.audio.owner === token)) {
            return;
          }
          showError('音声の再生に失敗しました: ' + (err && err.toString ? err.toString() : String(err)));
          settleThisPlay_('fail');
        },
        onMeta: function(h) {
          if (fieldPlay.audio === h) {
            armAudioBusyWatchdog_(h);
          }
        }
      });
      if (audioWatch.playStartTimer) {
        clearTimeout(audioWatch.playStartTimer);
        audioWatch.playStartTimer = null;
      }
      htmlHandle.owner = token;
      htmlHandle.sourceAudioData = audioData;
      htmlHandle.gateVolume = 1;
      // 再生中は PCM デコードしない。既に解析済みなら載せるだけ
      if (audioData.silenceRegions) {
        htmlHandle.silenceRegions = audioData.silenceRegions;
      }
      fieldPlay.audio = htmlHandle;
      armAudioBusyWatchdog_(htmlHandle);
      applyPendingFieldSeek_(htmlHandle);
      // 取得待ち→再生中：自欄ボタンを巻き戻し用に有効化
      updateFieldPlayButtons();
    } catch (htmlErr) {
      showError('音声の再生に失敗しました: ' + htmlErr.toString());
      settleThisPlay_('fail');
    }
  } catch (error) {
    showError('音声の再生に失敗しました: ' + error.toString());
    clearAudioBusyWatchdogs_();
    fieldPlay.field = null;
    fieldPlay.pendingSeekMediaSec = null;
    clearFieldEndedReplay_();
    releaseCurrentAudioElement();
    if (typeof clearAddStudyAudioBusy_ === 'function') {
      clearAddStudyAudioBusy_();
    }
    updateFieldPlayButtons();
    if (fieldType === 'question') onQuestionAudioSettled('fail');
  }
}

/**
 * ローディング表示を開始
 * @param {string} fieldType - 'question' | 'answer'
 */
function showPlayButtonLoading(fieldType) {
  var playButton = getFieldPlayButton(fieldType);
  if (playButton) {
    playButton.disabled = true;
    var spinner = document.createElement('div');
    spinner.className = 'play-button-spinner';
    playButton.innerHTML = '';
    playButton.appendChild(spinner);
  }
}

/**
 * ローディング表示を終了
 * @param {string} fieldType - 'question' | 'answer'
 */
function hidePlayButtonLoading(fieldType) {
  var playButton = getFieldPlayButton(fieldType);
  if (playButton) {
    var playButtonImg = document.createElement('img');
    playButtonImg.src = 'img/play-button.png';
    playButtonImg.alt = '';
    playButton.innerHTML = '';
    playButton.appendChild(playButtonImg);
  }
  updateFieldPlayButtons();
}

/**
 * Drive から音声を取得し、無ければ TTS
 * @param {string} text
 * @param {string} voiceGender
 * @param {string} speed
 * @param {string} fieldType
 * @param {string} sheetField
 * @param {Object} item
 * @param {AbortSignal|null} signal
 * @param {number} generation
 * @param {function(): void} done
 */
function fetchAudioFromDriveOrTts(text, voiceGender, speed, fieldType, sheetField, item, signal, generation, done) {
  if (!isAudioDownloadEnabled()) {
    hidePlayButtonLoading(fieldType);
    fieldPlay.field = null;
    updateFieldPlayButtons();
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    done();
    return;
  }
  fieldPlay.field = fieldType || null;
  fieldPlay.fetchGen = generation;
  showPlayButtonLoading(fieldType);
  refreshAdvanceNavControls();
  beginLoadDiag('run', 'Drv', AUDIO_FETCH_MAX_ATTEMPTS, {
    queueWait: audioFetch.queue.length
  });

  function attemptDrive(attemptIndex) {
    if (generation !== audioFetch.generation) {
      restoreStaleFieldAudioFetch_(fieldType, generation);
      done();
      return;
    }
    updateLoadDiag('run', {
      phase: 'Drv',
      attempt: attemptIndex,
      maxAttempts: AUDIO_FETCH_MAX_ATTEMPTS,
      status: '取得中',
      queueWait: audioFetch.queue.length
    });

    var params = new URLSearchParams();
    params.append('action', 'getDriveAudio');
    params.append('id', String(item.id));
    params.append('categoryNo', String(resolveItemCategoryNo(item)));
    params.append('no', String(item.no));
    params.append('field', sheetField);
    params.append('voiceGender', voiceGender || AUDIO_VOICE_DEFAULT);
    params.append('speed', speed || AUDIO_SPEED_FIXED);
    if (text) {
      params.append('text', text);
    }
    appendAuthParams(params);
    params.append('referer', window.location.origin);

    postGasJson(params, {
      signal: signal,
      httpErrorPrefix: 'drive fetch failed: '
    })
    .then(function(data) {
      if (generation !== audioFetch.generation) {
        restoreStaleFieldAudioFetch_(fieldType, generation);
        done();
        return;
      }
      if (data && data.success && data.found && data.audioContent) {
        hidePlayButtonLoading(fieldType);
        var cachedData = saveAudioToCache(text, data.audioContent, voiceGender || AUDIO_VOICE_DEFAULT, speed || AUDIO_SPEED_FIXED);
        finishLoadDiag('run', 'OK', {
          ok: true,
          bytes: String(data.audioContent).length
        });
        done();
        setTimeout(function() {
          if (generation !== audioFetch.generation) return;
          playAudioFromCache(cachedData, fieldType, 'Drive');
        }, 0);
        return;
      }
      var businessError = (data && data.error) ? String(data.error) : '';
      if (
        businessError &&
        attemptIndex + 1 < AUDIO_FETCH_MAX_ATTEMPTS &&
        isTransientAudioBusinessError(businessError)
      ) {
        updateLoadDiag('run', {
          attempt: attemptIndex,
          status: loadDiagStatusFromError(businessError)
        });
        var bizDelay = AUDIO_FETCH_RETRY_BASE_DELAY_MS * Math.pow(2, attemptIndex);
        setTimeout(function() {
          attemptDrive(attemptIndex + 1);
        }, bizDelay);
        return;
      }
      finishLoadDiag('run', data && data.success && data.found === false ? 'miss' : loadDiagStatusFromError(businessError || 'miss'), {
        ok: false
      });
      fetchAudioFromAPI(text, voiceGender, speed, fieldType, item, sheetField, signal, generation, done);
    })
    .catch(function(error) {
      if (generation !== audioFetch.generation) {
        restoreStaleFieldAudioFetch_(fieldType, generation);
        done();
        return;
      }
      if (isAbortError(error)) {
        finishLoadDiag('run', 'abort', { ok: false });
        handleAudioFetchAbortOrTimeout(fieldType);
        done();
        return;
      }
      if (
        attemptIndex + 1 < AUDIO_FETCH_MAX_ATTEMPTS &&
        isTransientAudioNetworkError(error)
      ) {
        updateLoadDiag('run', {
          attempt: attemptIndex,
          status: loadDiagStatusFromError(error)
        });
        var netDelay = AUDIO_FETCH_RETRY_BASE_DELAY_MS * Math.pow(2, attemptIndex);
        setTimeout(function() {
          attemptDrive(attemptIndex + 1);
        }, netDelay);
        return;
      }
      finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
      fetchAudioFromAPI(text, voiceGender, speed, fieldType, item, sheetField, signal, generation, done);
    });
  }

  attemptDrive(0);
}

/**
 * APIから音声データを取得
 * @param {string} text - 読み上げるテキスト
 * @param {string} voiceGender - 音声の性別（現行は male 固定）
 * @param {string} speed - 読み上げの速さ（'fast', 'medium', 'slow'）
 * @param {string} fieldType - 'question' | 'answer'
 * @param {Object} [item]
 * @param {string} [sheetField]
 * @param {AbortSignal|null} [signal]
 * @param {number} [generation]
 * @param {function(): void} [done]
 */
function fetchAudioFromAPI(text, voiceGender, speed, fieldType, item, sheetField, signal, generation, done) {
  if (!isAudioDownloadEnabled()) {
    hidePlayButtonLoading(fieldType);
    fieldPlay.field = null;
    updateFieldPlayButtons();
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    done();
    return;
  }
  fieldPlay.field = fieldType || null;
  fieldPlay.fetchGen = (generation == null) ? audioFetch.generation : generation;
  showPlayButtonLoading(fieldType);
  refreshAdvanceNavControls();

  var gen = (generation == null) ? audioFetch.generation : generation;
  var finish = typeof done === 'function' ? done : function() {};

  beginLoadDiag('run', 'TTS', AUDIO_FETCH_MAX_ATTEMPTS, {
    queueWait: audioFetch.queue.length
  });

  function failAudio(errorText) {
    finishLoadDiag('run', loadDiagStatusFromError(errorText), { ok: false });
    hidePlayButtonLoading(fieldType);
    fieldPlay.field = null;
    if (typeof clearAddStudyAudioBusy_ === 'function') {
      clearAddStudyAudioBusy_();
    }
    updateFieldPlayButtons();
    showError(errorText);
    if (fieldType === 'question') onQuestionAudioSettled('fail');
    finish();
  }

  function attemptTts(attemptIndex) {
    if (gen !== audioFetch.generation) {
      restoreStaleFieldAudioFetch_(fieldType, gen);
      finish();
      return;
    }
    updateLoadDiag('run', {
      phase: 'TTS',
      attempt: attemptIndex,
      maxAttempts: AUDIO_FETCH_MAX_ATTEMPTS,
      status: '取得中',
      queueWait: audioFetch.queue.length
    });

    var params = new URLSearchParams();
    params.append('text', text);
    params.append('voiceGender', voiceGender || AUDIO_VOICE_DEFAULT);
    params.append('speed', speed || AUDIO_SPEED_FIXED);
    appendAuthParams(params);
    params.append('referer', window.location.origin);

    postGasJson(params, { signal: signal })
    .then(function(data) {
      if (gen !== audioFetch.generation) {
        restoreStaleFieldAudioFetch_(fieldType, gen);
        finish();
        return;
      }

      if (data && data.success && data.audioContent) {
        hidePlayButtonLoading(fieldType);
        var cachedData = saveAudioToCache(text, data.audioContent, voiceGender || AUDIO_VOICE_DEFAULT, speed || AUDIO_SPEED_FIXED);
        if (item && sheetField) {
          saveDriveAudioAsync(item, sheetField, voiceGender || AUDIO_VOICE_DEFAULT, speed || AUDIO_SPEED_FIXED, data.audioContent);
        }
        finishLoadDiag('run', 'OK', {
          ok: true,
          bytes: String(data.audioContent).length
        });
        finish();
        setTimeout(function() {
          if (gen !== audioFetch.generation) return;
          playAudioFromCache(cachedData, fieldType, 'TTS');
        }, 0);
        return;
      }

      var errMsg = (data && data.error) || 'Unknown error';
      if (
        attemptIndex + 1 < AUDIO_FETCH_MAX_ATTEMPTS &&
        isTransientAudioBusinessError(errMsg)
      ) {
        updateLoadDiag('run', {
          attempt: attemptIndex,
          status: loadDiagStatusFromError(errMsg)
        });
        var bizDelay = AUDIO_FETCH_RETRY_BASE_DELAY_MS * Math.pow(2, attemptIndex);
        setTimeout(function() {
          attemptTts(attemptIndex + 1);
        }, bizDelay);
        return;
      }
      failAudio('音声の生成に失敗しました: ' + errMsg);
    })
    .catch(function(error) {
      if (gen !== audioFetch.generation) {
        restoreStaleFieldAudioFetch_(fieldType, gen);
        finish();
        return;
      }
      if (isAbortError(error)) {
        finishLoadDiag('run', 'abort', { ok: false });
        handleAudioFetchAbortOrTimeout(fieldType);
        finish();
        return;
      }
      if (
        attemptIndex + 1 < AUDIO_FETCH_MAX_ATTEMPTS &&
        isTransientAudioNetworkError(error)
      ) {
        updateLoadDiag('run', {
          attempt: attemptIndex,
          status: loadDiagStatusFromError(error)
        });
        var netDelay = AUDIO_FETCH_RETRY_BASE_DELAY_MS * Math.pow(2, attemptIndex);
        setTimeout(function() {
          attemptTts(attemptIndex + 1);
        }, netDelay);
        return;
      }
      failAudio('音声読み上げエラー: ' + error.toString());
    });
  }

  attemptTts(0);
}

function preloadAudioForCurrentAndNext() {
  scheduleAudioPrefetch();
}

function preloadNextQuestions() {
  scheduleAudioPrefetch();
}

/**
 * 先読み対象から除外するカテゴリか（END のみ。表示カテゴリ OFF でも先読みする）
 * @param {string|number|null} categoryNo
 * @returns {boolean}
 */
function isAudioPrefetchExcludedCategory_(categoryNo) {
  if (categoryNo == null || categoryNo === '') {
    return true;
  }
  var cat = findCategoryByNo(categoryNo);
  return !!(cat && isEndCategory(cat));
}

/**
 * 先読み対象アイテム（END 以外の全カテゴリ、重複なし）
 * @returns {Object[]}
 */
function collectAudioPrefetchItems() {
  var byId = {};
  function addList(list) {
    (list || []).forEach(function(it) {
      if (!it || it.id == null) {
        return;
      }
      var catNo = it.category_no != null ? it.category_no : resolveItemCategoryNo(it);
      if (isAudioPrefetchExcludedCategory_(catNo)) {
        return;
      }
      byId[String(it.id)] = it;
    });
  }
  addList(categoryCatalog.items);
  Object.keys(categoryCatalog.byNo).forEach(function(key) {
    addList(categoryCatalog.byNo[key]);
  });
  addList(readLocalAllStudyItems());
  var items = [];
  Object.keys(byId).forEach(function(id) {
    items.push(byId[id]);
  });
  return items;
}

/**
 * Drive／IdB 揃い用ジョブ（出題＋解答、いまの声・速さ）
 * @returns {Array<{item: Object, text: string, voice: string, speed: string, field: string, idbId: string, priority: number}>}
 */
function collectAudioPrefetchJobs() {
  var qVoice = getAudioVoice('question');
  var qSpeed = typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED;
  var aVoice = getAudioVoice('answer');
  var aSpeed = qSpeed;
  var jobs = [];
  var currentId = null;
  var current = getCurrentLearningItem();
  if (current && current.id != null) {
    currentId = String(current.id);
  }
  var sessionIds = {};
  (categoryCatalog.items || []).forEach(function(it, idx) {
    if (it && it.id != null) {
      sessionIds[String(it.id)] = idx;
    }
  });
  var items = collectAudioPrefetchItems();
  items.forEach(function(item) {
    var idStr = String(item.id);
    var sessionIdx = sessionIds.hasOwnProperty(idStr) ? sessionIds[idStr] : 9999;
    var catNo = item.category_no != null ? item.category_no : resolveItemCategoryNo(item);
    // 先読み優先の「表示カテゴリON」は希望（IdB未完了でも優先して埋める）
    var inVisiblePref = (typeof isCategoryNoInVisiblePreference === 'function')
      ? isCategoryNoInVisiblePreference(catNo)
      : (typeof isCategoryNoVisible === 'function' && isCategoryNoVisible(catNo));
    // いまの問題 → 学習List近傍 → 表示カテゴリ希望ON → その他
    var pri = inVisiblePref ? 40 : 50;
    if (currentId && idStr === currentId) {
      pri = 0;
    } else if (sessionIdx >= 0 && sessionIdx < 9999) {
      var dist = Math.abs(sessionIdx - (questionCursor.index || 0));
      pri = dist <= 2 ? dist : 10 + dist;
    }
    function pushField(displayField, text, voice, speed) {
      if (!text || isImageUrl(text)) {
        return;
      }
      var cacheKey = normalizeTextForTTS(text) + '_' + voice + '_' + speed;
      jobs.push({
        item: item,
        text: text,
        voice: voice,
        speed: speed,
        field: getSheetAudioFieldType(displayField),
        idbId: audioIdbRecordId(cacheKey),
        priority: pri
      });
    }
    pushField('question', getEffectiveQuestion(item), qVoice, qSpeed);
    pushField('answer', getEffectiveAnswer(item), aVoice, aSpeed);
  });
  jobs.sort(function(a, b) {
    return a.priority - b.priority;
  });
  return jobs;
}

/**
 * 先読みの再確認タイマーを止める
 */
function clearAudioPrefetchRecheck_() {
  if (audioPrefetch.recheckTimer) {
    clearTimeout(audioPrefetch.recheckTimer);
    audioPrefetch.recheckTimer = null;
  }
}

/**
 * 先読み失敗後の再開間隔
 * @returns {number}
 */
function audioPrefetchBackoffMs_() {
  var exp = Math.max(0, audioPrefetch.failStreak - 1);
  var ms = AUDIO_PREFETCH_FAIL_BACKOFF_MS * Math.pow(2, exp);
  return Math.min(AUDIO_PREFETCH_FAIL_BACKOFF_MAX_MS, ms);
}

/**
 * 未取得が残るとき、間隔後に先読みを組み直す
 * @param {number} delayMs
 */
function armAudioPrefetchRecheck_(delayMs) {
  clearAudioPrefetchRecheck_();
  if (!ENABLE_AUDIO_PREFETCH || audioPrefetch.stopped) {
    return;
  }
  audioPrefetch.recheckTimer = setTimeout(function() {
    audioPrefetch.recheckTimer = null;
    scheduleAudioPrefetch();
  }, delayMs);
}

/**
 * 先読みキューが空になったあと、未取得が残れば再確認する
 */
function onAudioPrefetchQueueIdle_() {
  refreshAudioIdbStats(function() {
    if (typeof refreshDriveAudioCoverageThrottled_ === 'function') {
      refreshDriveAudioCoverageThrottled_();
    }
    if (audioPrefetch.stopped) {
    return;
    }
    var studyReady = audioStock.idbTarget > 0 && audioStock.idbReady >= audioStock.idbTarget;
    if (studyReady && !categoryGuidePrefetchPending_()) {
      return;
    }
    // 失敗バックオフ中は約30秒の再確認で上書きしない
    if (audioPrefetch.recheckTimer) {
      return;
    }
    armAudioPrefetchRecheck_(AUDIO_PREFETCH_RECHECK_MS);
  });
}

/**
 * 先読みの通信失敗。完全停止せず間隔を空けて再開する
 */
function noteAudioPrefetchFailure_() {
  audioPrefetch.failStreak += 1;
  audioFetch.prefetchQueue = [];
  armAudioPrefetchRecheck_(audioPrefetchBackoffMs_());
}

/**
 * カテゴリ案内の先読み（出題・解答の idbReady/target には入れない）
 * 今のカテゴリ（カテゴリ毎だけ）は focus。ほかは出題ジョブの後ろ。
 * @returns {Array<{kind: string, categoryNo: *, text: string, voice: string, speed: string, idbId: string, focus: boolean}>}
 */
function collectCategoryGuidePrefetchJobs_() {
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  var speed = AUDIO_SPEED_FIXED;
  var cats = (typeof getConfigurableCategories === 'function') ? getConfigurableCategories() : [];
  var focusNo = '';
  if (categoryCatalog && categoryCatalog.no != null && categoryCatalog.no !== '') {
    focusNo = String(categoryCatalog.no);
  }
  var jobs = [];
  var i;
  for (i = 0; i < cats.length; i++) {
    var cat = cats[i];
    var text = buildCategoryGuideText_(cat);
    if (!cat || cat.no == null || String(cat.no) === '' || !text) {
      continue;
    }
    var phrase = normalizeTextForTTS(text);
    if (!phrase || phrase.length > TTS_TEXT_MAX_LENGTH) {
      continue;
    }
    jobs.push({
      kind: 'categoryGuide',
      categoryNo: cat.no,
      text: phrase,
      voice: voice,
      speed: speed,
      idbId: categoryGuideIdbId_(cat.no, voice, speed),
      focus: focusNo !== '' && String(cat.no) === focusNo
    });
  }
  return jobs;
}

/**
 * 設問番号案内の先読み（Drive 無し。ON時 TTS）
 * @returns {Array<Object>}
 */
function collectQuestionIndexPrefetchJobs_() {
  var cats = (typeof getConfigurableCategories === 'function') ? getConfigurableCategories() : [];
  var focusNo = '';
  if (categoryCatalog && categoryCatalog.no != null && categoryCatalog.no !== '') {
    focusNo = String(categoryCatalog.no);
  }
  var jobs = [];
  var ci;
  for (ci = 0; ci < cats.length; ci++) {
    var cat = cats[ci];
    if (!cat || cat.no == null || String(cat.no) === '') {
      continue;
    }
    var items = getCategoryStudyItemsSorted_(cat.no);
    var total = items.length;
    var ii;
    for (ii = 0; ii < items.length; ii++) {
      var job = buildQuestionIndexAnnounceJob_(cat, items[ii], ii + 1, total, {
        focus: focusNo !== '' && String(cat.no) === focusNo
      });
      if (job) {
        jobs.push(job);
      }
    }
  }
  return jobs;
}

/**
 * 「終わり」の先読み（Drive 無し。ON時 TTS。出題・解答の idbReady/target には入れない）
 * @returns {Array<{kind: string, categoryNo: *, text: string, voice: string, speed: string, idbId: string, focus: boolean}>}
 */
function collectCategoryEndPrefetchJobs_() {
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  var speed = AUDIO_SPEED_FIXED;
  var cats = (typeof getConfigurableCategories === 'function') ? getConfigurableCategories() : [];
  var focusNo = '';
  if (categoryCatalog && categoryCatalog.no != null && categoryCatalog.no !== '') {
    focusNo = String(categoryCatalog.no);
  }
  var jobs = [];
  var i;
  for (i = 0; i < cats.length; i++) {
    var cat = cats[i];
    var text = typeof buildCategoryEndText_ === 'function' ? buildCategoryEndText_(cat) : '';
    if (!cat || cat.no == null || String(cat.no) === '' || !text) {
      continue;
    }
    var phrase = normalizeTextForTTS(text);
    if (!phrase || phrase.length > TTS_TEXT_MAX_LENGTH) {
      continue;
    }
    var cacheKey = phrase + '_' + voice + '_' + speed;
    jobs.push({
      kind: 'categoryEnd',
      categoryNo: cat.no,
      text: phrase,
      voice: voice,
      speed: speed,
      idbId: audioIdbRecordId(cacheKey),
      focus: focusNo !== '' && String(cat.no) === focusNo
    });
  }
  return jobs;
}

/**
 * 案内全文または「終わり」がメモリにも端末にも無い
 * @returns {boolean}
 */
function categoryGuidePrefetchPending_() {
  var jobs = collectCategoryGuidePrefetchJobs_()
    .concat(collectCategoryEndPrefetchJobs_())
    .concat(collectQuestionIndexPrefetchJobs_());
  var i;
  for (i = 0; i < jobs.length; i++) {
    var job = jobs[i];
    if (getCachedAudio(job.text, job.voice, job.speed)) {
      continue;
    }
    if (isIdbJobCurrent_(job)) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * 先読みで取った案内を端末フラグに反映（IdB put 成功後に呼ぶ）
 * @param {string} idbId
 */
function noteCategoryGuideCached_(idbId) {
  if (!idbId) {
    return;
  }
  markAudioIdbIdReady_(idbId);
  if (typeof syncAudioStockStatusUi === 'function') {
    syncAudioStockStatusUi();
  }
}

var resumePrefetchAfterStartCancel_ = false;

/**
 * T2 開始中止のあと、通信中止が終わってから TOP の先読みを再開する
 */
function resumeAudioPrefetchAfterStartCancel_() {
  resumePrefetchAfterStartCancel_ = true;
  if (!audioFetch.running) {
    resumePrefetchAfterStartCancel_ = false;
    scheduleAudioPrefetch();
  }
}

/**
 * 先読みキューを組み直す（Driveのみ。TTSしない）
 */
function scheduleAudioPrefetch() {
  if (!ENABLE_AUDIO_PREFETCH || audioPrefetch.stopped) {
    return;
  }
  if (!isAudioDownloadEnabled()) {
    // OFF でも端末集計は更新する（起動直後のタイトル 0 誤表示を防ぐ）
    refreshAudioIdbStats();
    return;
  }
  if (!WEB_APP_URL || WEB_APP_URL === 'YOUR_WEB_APP_URL_HERE') {
    return;
  }
  if (!googleAuth.email || !hasUsableAuth()) {
    return;
  }
  if (shouldSuppressAudioPrefetch_()) {
    return;
  }
  if (isAddStudyDeferringAudio_()) {
    // 失敗後の待ちが残っていれば上書きしない
    if (!audioPrefetch.recheckTimer) {
      armAudioPrefetchRecheck_(AUDIO_PREFETCH_RECHECK_MS);
    }
    return;
  }
  if (audioFetch.prefetchQueue.length > 0 || audioFetch.prefetchRunning) {
    return;
  }
  if (isFieldAudioBusy() || audioPrefetch.playBlocked) {
    // 失敗後の待ちが残っていれば上書きしない
    if (!audioPrefetch.recheckTimer) {
      armAudioPrefetchRecheck_(AUDIO_PREFETCH_RECHECK_MS);
    }
    return;
  }
  clearAudioPrefetchRecheck_();
  // カテゴリ単位：開始案内 →（各問）番号案内・出題・解答 → 終了案内。希望ONを前に
  var qaJobs = collectAudioPrefetchJobs();
  audioStock.idbTarget = qaJobs.length;
  var guideJobs = collectCategoryGuidePrefetchJobs_();
  var endJobs = collectCategoryEndPrefetchJobs_();
  var indexJobs = collectQuestionIndexPrefetchJobs_();
  var guideByCat = {};
  var endByCat = {};
  var qaByCat = {};
  var indexByCat = {};
  var gi;
  for (gi = 0; gi < guideJobs.length; gi++) {
    guideByCat[String(guideJobs[gi].categoryNo)] = guideJobs[gi];
  }
  for (gi = 0; gi < endJobs.length; gi++) {
    endByCat[String(endJobs[gi].categoryNo)] = endJobs[gi];
  }
  for (gi = 0; gi < indexJobs.length; gi++) {
    var ij = indexJobs[gi];
    var iCat = String(ij.categoryNo);
    if (!indexByCat[iCat]) {
      indexByCat[iCat] = [];
    }
    indexByCat[iCat].push(ij);
  }
  for (gi = 0; gi < qaJobs.length; gi++) {
    var qj = qaJobs[gi];
    var qCat = String(qj.item && (qj.item.category_no != null
      ? qj.item.category_no
      : resolveItemCategoryNo(qj.item)));
    if (!qaByCat[qCat]) {
      qaByCat[qCat] = [];
    }
    qaByCat[qCat].push(qj);
  }
  var cats = (typeof getConfigurableCategories === 'function')
    ? getConfigurableCategories()
    : [];
  var focusNo = (categoryCatalog && categoryCatalog.no != null)
    ? String(categoryCatalog.no)
    : '';
  var orderedNos = [];
  var seenNo = {};
  function pushCatNo(no, front) {
    var k = String(no);
    if (!k || seenNo[k] || isAudioPrefetchExcludedCategory_(no)) {
      return;
    }
    seenNo[k] = true;
    if (front) {
      orderedNos.unshift(k);
    } else {
      orderedNos.push(k);
    }
  }
  if (focusNo) {
    pushCatNo(focusNo, true);
  }
  for (gi = 0; gi < cats.length; gi++) {
    if (!cats[gi] || cats[gi].no == null) {
      continue;
    }
    var inPref = (typeof isCategoryNoInVisiblePreference === 'function')
      ? isCategoryNoInVisiblePreference(cats[gi].no)
      : true;
    if (inPref) {
      pushCatNo(cats[gi].no, false);
    }
  }
  for (gi = 0; gi < cats.length; gi++) {
    if (cats[gi] && cats[gi].no != null) {
      pushCatNo(cats[gi].no, false);
    }
  }
  var jobs = [];
  var basePri = 0;
  for (gi = 0; gi < orderedNos.length; gi++) {
    var ckey = orderedNos[gi];
    var band = basePri + gi * 100;
    if (guideByCat[ckey]) {
      guideByCat[ckey].priority = band;
      jobs.push(guideByCat[ckey]);
    }
    var qlist = qaByCat[ckey] || [];
    qlist.sort(function(a, b) {
      return (Number(a.item && a.item.no) || 0) - (Number(b.item && b.item.no) || 0) ||
        ((a.field === 'answer') - (b.field === 'answer'));
    });
    var indexList = indexByCat[ckey] || [];
    var indexByItemId = {};
    var ix;
    for (ix = 0; ix < indexList.length; ix++) {
      if (indexList[ix] && indexList[ix].itemId != null) {
        indexByItemId[String(indexList[ix].itemId)] = indexList[ix];
      }
    }
    var qi;
    var lastItemId = '';
    var subPri = 1;
    for (qi = 0; qi < qlist.length; qi++) {
      var itemId = qlist[qi].item && qlist[qi].item.id != null
        ? String(qlist[qi].item.id)
        : '';
      if (itemId && itemId !== lastItemId && indexByItemId[itemId]) {
        indexByItemId[itemId].priority = band + subPri;
        jobs.push(indexByItemId[itemId]);
        delete indexByItemId[itemId];
        subPri += 0.01;
        lastItemId = itemId;
      }
      qlist[qi].priority = band + subPri;
      jobs.push(qlist[qi]);
      subPri += 0.01;
    }
    // QA が無いカテゴリ向けに残った番号案内も積む
    Object.keys(indexByItemId).forEach(function(idKey) {
      indexByItemId[idKey].priority = band + subPri;
      jobs.push(indexByItemId[idKey]);
      subPri += 0.01;
    });
    if (endByCat[ckey]) {
      endByCat[ckey].priority = band + 50;
      jobs.push(endByCat[ckey]);
    }
  }
  jobs.sort(function(a, b) {
    return a.priority - b.priority;
  });
  var queued = 0;
  jobs.forEach(function(job) {
    if (getCachedAudio(job.text, job.voice, job.speed)) {
      // Mem だけでスキップせず、IdB 未書き込み／本文不一致なら書き戻す
      if (!isIdbJobCurrent_(job)) {
        if (job.kind === 'categoryGuide') {
          ensureCategoryGuidePersistedToIdb_(job);
        } else {
          ensureAudioPersistedToIdb_(job.text, job.voice, job.speed);
        }
      }
      return;
    }
    if (isIdbJobCurrent_(job)) {
      return;
    }
    queued += 1;
    enqueueGasAudioFetch(function(signal, generation, done) {
      if (job.kind === 'categoryGuide') {
        prefetchOneCategoryGuide_(job, signal, generation, done);
        return;
      }
      if (job.kind === 'categoryEnd' || job.kind === 'questionIndex') {
        prefetchOneCategoryEnd_(job, signal, generation, done);
        return;
      }
      prefetchOneDriveAudio(job, signal, generation, done);
    }, { prefetch: true });
  });
  if (queued === 0) {
    onAudioPrefetchQueueIdle_();
    return;
  }
  refreshAudioIdbStats();
  processGasAudioFetchQueue();
}

function ensureAudioPrefetchInventory() {
  if (getMemoryAllStudyItems().length) {
    scheduleAudioPrefetch();
    return;
  }
  fetchAllStudyItemsFromServer(function(err, items, meta) {
    if (items && items.length) {
      writeLocalStudyBundle(items, meta && meta.dataGeneration);
    }
    scheduleAudioPrefetch();
  });
}

/**
 * 先読み1本（Drive hit のみ。miss は TTS しない）
 */
function prefetchOneDriveAudio(job, signal, generation, done) {
  if (generation !== audioFetch.generation) {
    done();
    return;
  }
  if (!canUseDriveAudioMeta(job.item)) {
    done();
    return;
  }
  getCachedAudioFromIdb(job.text, job.voice, job.speed, function(cached) {
    if (cached) {
      done();
      return;
    }
    ensureFreshGoogleAuthToken(function() {
      if (generation !== audioFetch.generation) {
        done();
        return;
      }
      beginLoadDiag('run', '先読み', 1, {
        status: '取得中',
        queueWait: audioFetch.prefetchQueue.length
      });
      var timedOut = false;
      var timeoutId = setTimeout(function() {
        timedOut = true;
        try {
          if (signal && typeof signal.throwIfAborted !== 'function' && audioFetch.abort) {
            audioFetch.abort.abort();
          } else if (audioFetch.abort) {
            audioFetch.abort.abort();
          }
        } catch (eAbort) {
          // ignore
        }
      }, AUDIO_PREFETCH_TIMEOUT_MS);

      var params = new URLSearchParams();
      params.append('action', 'getDriveAudio');
      params.append('id', String(job.item.id));
      params.append('categoryNo', String(resolveItemCategoryNo(job.item)));
      params.append('no', String(job.item.no));
      params.append('field', job.field);
      params.append('voiceGender', job.voice);
      params.append('speed', job.speed);
      if (job.text) {
        params.append('text', job.text);
      }
      appendAuthParams(params);
      params.append('referer', window.location.origin);

      postGasJson(params, {
        signal: signal,
        httpErrorPrefix: 'drive fetch failed: '
      })
        .then(function(data) {
          if (timedOut) {
            throw new Error('タイムアウト');
          }
          clearTimeout(timeoutId);
          if (generation !== audioFetch.generation) {
            done();
          return;
        }
          if (data && data.success && data.found && data.audioContent) {
            saveAudioToCache(job.text, data.audioContent, job.voice, job.speed);
            finishLoadDiag('run', 'OK', { ok: true, bytes: String(data.audioContent).length });
            audioPrefetch.failStreak = 0;
            done();
            return;
          }
          if (audioAuthFailureMessage_(data)) {
            finishLoadDiag('run', loadDiagStatusFromError(data.error), { ok: false });
            if (generation === audioFetch.generation) {
              markAudioPrefetchAuthStopped_();
            }
            done();
            return;
          }
          finishLoadDiag('run', 'miss', { ok: false });
          audioPrefetch.failStreak = 0;
          done();
        })
        .catch(function(error) {
          clearTimeout(timeoutId);
          if (generation !== audioFetch.generation || isAbortError(error)) {
            if (timedOut) {
              finishLoadDiag('run', 'timeout', { ok: false });
              noteAudioPrefetchFailure_();
            }
            done();
            return;
          }
          finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
          if (audioAuthFailureMessage_(error)) {
            markAudioPrefetchAuthStopped_();
            done();
            return;
          }
          noteAudioPrefetchFailure_();
          done();
        });
    }, function() {
      if (generation === audioFetch.generation) {
        markAudioPrefetchAuthStopped_();
      }
      done();
    });
  });
}

/**
 * Start準備中か（先読みと打ち切り・リトライ方針を分ける）
 * @returns {boolean}
 */
function isStartPrepareNetPolicy_() {
  return !!(typeof startAudioPrepare !== 'undefined' && startAudioPrepare &&
    startAudioPrepare.busy);
}

/**
 * 準備1回分の打ち切り。Start準備は親 abort を切らず、再試行できるようにする
 * @param {AbortSignal|null} parentSignal
 * @returns {{signal: AbortSignal|null, timedOut: function(): boolean, clear: function(): void, startPolicy: boolean}}
 */
function beginAudioPrepareAttempt_(parentSignal) {
  var startPolicy = isStartPrepareNetPolicy_();
  var timeoutMs = (startPolicy && typeof AUDIO_START_PREPARE_TIMEOUT_MS === 'number')
    ? AUDIO_START_PREPARE_TIMEOUT_MS
    : AUDIO_PREFETCH_TIMEOUT_MS;
  var nested = null;
  var attemptSignal = parentSignal;
  if (startPolicy && typeof AbortController !== 'undefined') {
    nested = new AbortController();
    attemptSignal = nested.signal;
    if (parentSignal) {
      if (parentSignal.aborted) {
        nested.abort();
      } else if (typeof parentSignal.addEventListener === 'function') {
        parentSignal.addEventListener('abort', function() {
          try {
            nested.abort();
          } catch (eNest) {
            // ignore
          }
        });
      }
    }
  }
  var timedOut = false;
  var timeoutId = setTimeout(function() {
    timedOut = true;
    try {
      if (startPolicy && nested) {
        nested.abort();
      } else if (audioFetch.abort) {
        audioFetch.abort.abort();
      }
    } catch (eAbort) {
      // ignore
    }
  }, timeoutMs);
  return {
    signal: attemptSignal,
    timedOut: function() {
      return timedOut;
    },
    clear: function() {
      clearTimeout(timeoutId);
    },
    startPolicy: startPolicy
  };
}

/**
 * Start準備の一時失敗を再試行してよいか
 * @param {number} attemptIndex
 * @param {*} error
 * @param {boolean} timedOut
 * @param {AbortSignal|null} parentSignal
 * @returns {boolean}
 */
function canRetryStartPrepareAttempt_(attemptIndex, error, timedOut, parentSignal) {
  if (!isStartPrepareNetPolicy_()) {
    return false;
  }
  if (audioAuthFailureMessage_(error)) {
    return false;
  }
  if (parentSignal && parentSignal.aborted) {
    return false;
  }
  if (attemptIndex + 1 >= AUDIO_FETCH_MAX_ATTEMPTS) {
    return false;
  }
  if (timedOut) {
    return true;
  }
  if (error && isAbortError(error)) {
    return false;
  }
  if (error && typeof isTransientAudioNetworkError === 'function' &&
      isTransientAudioNetworkError(error)) {
    return true;
  }
  var msg = error && (error.message || error);
  return !!(msg && typeof isTransientAudioBusinessError === 'function' &&
    isTransientAudioBusinessError(String(msg)));
}

/**
 * Start準備リトライ待ち
 * @param {number} attemptIndex
 * @param {function(): void} fn
 */
function delayStartPrepareRetry_(attemptIndex, fn) {
  var delay = AUDIO_FETCH_RETRY_BASE_DELAY_MS * Math.pow(2, attemptIndex);
  setTimeout(fn, delay);
}

/**
 * カテゴリ案内の先読み1本。
 * 通常：Drive hit のみ（miss は TTS しない）。
 * 英語枠（Category. …）：旧日本語 Drive を避け、TTS → IdB／Mem（Drive へも保存）。
 * Start準備：日本語枠も Drive miss なら TTS。1回約60秒・最大3回。
 */
function prefetchOneCategoryGuide_(job, signal, generation, done) {
  if (generation !== audioFetch.generation) {
    done();
    return;
  }
  if (!job || job.categoryNo == null || String(job.categoryNo) === '' || !job.text) {
    done();
    return;
  }
  var englishGuide = isEnglishCategoryGuidePhrase_(job.text);
  getCategoryGuideFromIdb_(job.categoryNo, job.text, job.voice, job.speed, function(cached) {
    if (cached) {
      if (isCategoryGuideIdbCurrent_(job.categoryNo, job.text, job.voice, job.speed)) {
        noteCategoryGuideCached_(job.idbId);
        done();
        return;
      }
      ensureCategoryGuidePersistedToIdb_(job, function() {
        done();
      });
      return;
    }
    if (!isAudioDownloadEnabled()) {
      done();
      return;
    }
    ensureFreshGoogleAuthToken(function() {
      if (generation !== audioFetch.generation) {
        done();
        return;
      }
      if (!isAudioDownloadEnabled()) {
        done();
        return;
      }
      var startPolicy = isStartPrepareNetPolicy_();
      var allowGuideTts = englishGuide || startPolicy;

      function finishGuideOk_(audioContent) {
        rememberCategoryGuideAudio_(job.text, audioContent, job.voice, job.speed, job.categoryNo);
        if (typeof saveCategoryGuideDriveAudio_ === 'function') {
          saveCategoryGuideDriveAudio_(job.categoryNo, audioContent, job.voice, job.speed, job.text);
        }
        finishLoadDiag('run', 'OK', { ok: true, bytes: String(audioContent).length });
        audioPrefetch.failStreak = 0;
        done();
      }

      function runGuideTts_(attemptIndex) {
        if (generation !== audioFetch.generation) {
          done();
          return;
        }
        beginLoadDiag('run', startPolicy ? '準備' : '先読み', startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1, {
          status: 'TTS',
          attempt: attemptIndex,
          maxAttempts: startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1,
          queueWait: audioFetch.prefetchQueue.length
        });
        var attempt = beginAudioPrepareAttempt_(signal);
        synthesizeTtsAudioContent_(job.text, job.voice, job.speed, attempt.signal)
          .then(function(audioContent) {
            if (attempt.timedOut()) {
              throw new Error('タイムアウト');
            }
            attempt.clear();
            if (generation !== audioFetch.generation) {
              done();
              return;
            }
            finishGuideOk_(audioContent);
          })
          .catch(function(error) {
            var timedOut = attempt.timedOut();
            attempt.clear();
            if (generation !== audioFetch.generation) {
              done();
              return;
            }
            if (canRetryStartPrepareAttempt_(attemptIndex, error, timedOut, signal)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runGuideTts_(attemptIndex + 1);
              });
              return;
            }
            if (isAbortError(error) || timedOut) {
              var ttsRequeued = false;
              if (timedOut) {
                finishLoadDiag('run', 'timeout', { ok: false });
                if (!startPolicy) {
                  noteAudioPrefetchFailure_();
                }
              } else {
                ttsRequeued = requeueInterruptedPrepareJob_(job);
              }
              done(ttsRequeued);
              return;
            }
            finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
            if (audioAuthFailureMessage_(error)) {
              if (isStudyAudioPrepareNetActive_()) {
                handlePrepareAuthFail_(generation, error);
              } else if (generation === audioFetch.generation) {
                markAudioPrefetchAuthStopped_();
              }
              done();
              return;
            }
            if (!startPolicy) {
              noteAudioPrefetchFailure_();
            }
            done();
          });
      }

      function runGuideDrive_(attemptIndex) {
        if (generation !== audioFetch.generation) {
          done();
          return;
        }
        beginLoadDiag('run', startPolicy ? '準備' : '先読み', startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1, {
          status: '取得中',
          attempt: attemptIndex,
          maxAttempts: startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1,
          queueWait: audioFetch.prefetchQueue.length
        });
        var attempt = beginAudioPrepareAttempt_(signal);
        var params = new URLSearchParams();
        params.append('action', 'getDriveAudio');
        params.append('field', 'category');
        params.append('categoryNo', String(job.categoryNo));
        params.append('voiceGender', job.voice);
        params.append('speed', job.speed);
        appendAuthParams(params);
        params.append('referer', window.location.origin || '');

        postGasJson(params, {
          signal: attempt.signal,
          httpErrorPrefix: 'drive fetch failed: '
        })
          .then(function(data) {
            if (attempt.timedOut()) {
              throw new Error('タイムアウト');
            }
            attempt.clear();
            if (generation !== audioFetch.generation) {
              done();
              return;
            }
            if (data && data.success && data.found && data.audioContent) {
              rememberCategoryGuideAudio_(job.text, data.audioContent, job.voice, job.speed, job.categoryNo);
              finishLoadDiag('run', 'OK', { ok: true, bytes: String(data.audioContent).length });
              audioPrefetch.failStreak = 0;
              done();
              return;
            }
            var businessError = (data && data.error) ? String(data.error) : '';
            if (audioAuthFailureMessage_(data) || audioAuthFailureMessage_(businessError)) {
              finishLoadDiag('run', loadDiagStatusFromError(businessError), { ok: false });
              if (isStudyAudioPrepareNetActive_()) {
                handlePrepareAuthFail_(generation, data);
              } else if (generation === audioFetch.generation) {
                markAudioPrefetchAuthStopped_();
              }
              done();
              return;
            }
            if (startPolicy && businessError &&
                attemptIndex + 1 < AUDIO_FETCH_MAX_ATTEMPTS &&
                typeof isTransientAudioBusinessError === 'function' &&
                isTransientAudioBusinessError(businessError)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runGuideDrive_(attemptIndex + 1);
              });
              return;
            }
            finishLoadDiag('run', 'miss', { ok: false });
            audioPrefetch.failStreak = 0;
            if (allowGuideTts) {
              runGuideTts_(0);
              return;
            }
            done();
          })
          .catch(function(error) {
            var timedOut = attempt.timedOut();
            attempt.clear();
            if (generation !== audioFetch.generation) {
              done();
              return;
            }
            if (canRetryStartPrepareAttempt_(attemptIndex, error, timedOut, signal)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runGuideDrive_(attemptIndex + 1);
              });
              return;
            }
            // 先読み打ち切りは親 signal を abort するため、中止判定より先に失敗記録する
            if (timedOut) {
              finishLoadDiag('run', 'timeout', { ok: false });
              if (!startPolicy) {
                noteAudioPrefetchFailure_();
              } else {
                runGuideTts_(0);
                return;
              }
              done();
              return;
            }
            if ((signal && signal.aborted) || isAbortError(error)) {
              done(!!requeueInterruptedPrepareJob_(job));
              return;
            }
            finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
            if (audioAuthFailureMessage_(error)) {
              if (isStudyAudioPrepareNetActive_()) {
                handlePrepareAuthFail_(generation, error);
              } else if (generation === audioFetch.generation) {
                markAudioPrefetchAuthStopped_();
              }
              done();
              return;
            }
            if (!startPolicy) {
              noteAudioPrefetchFailure_();
            }
            if (startPolicy) {
              runGuideTts_(0);
              return;
            }
            done();
          });
      }

      if (englishGuide) {
        runGuideTts_(0);
        return;
      }
      runGuideDrive_(0);
    }, function() {
      if (isStudyAudioPrepareNetActive_()) {
        handlePrepareAuthFail_(generation);
      } else {
        finishPrepareAuthFail_(generation);
      }
      done();
    });
  });
}

/**
 * 「終わり」の先読み1本（Drive 無し。Cloud TTS → IdB／Mem。再生しない）
 */
function prefetchOneCategoryEnd_(job, signal, generation, done) {
  if (generation !== audioFetch.generation) {
    done();
    return;
  }
  if (!job || !job.text) {
    done();
    return;
  }
  getCachedAudioFromIdb(job.text, job.voice, job.speed, function(cached) {
    if (cached) {
      if (cached.source === 'indexedDB' || (audioStock.idbIds && audioStock.idbIds[job.idbId])) {
        markAudioIdbIdReady_(job.idbId);
        if (typeof syncAudioStockStatusUi === 'function') {
          syncAudioStockStatusUi();
        }
        done();
        return;
      }
      ensureAudioPersistedToIdb_(job.text, job.voice, job.speed, function() {
        done();
      });
      return;
    }
    if (!isAudioDownloadEnabled()) {
      done();
      return;
    }
    ensureFreshGoogleAuthToken(function() {
      if (generation !== audioFetch.generation) {
        done();
        return;
      }
      if (!isAudioDownloadEnabled()) {
        done();
        return;
      }
      var startPolicy = isStartPrepareNetPolicy_();

      function runEndTts_(attemptIndex) {
        if (generation !== audioFetch.generation) {
          done();
          return;
        }
        beginLoadDiag('run', startPolicy ? '準備' : '先読み', startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1, {
          status: 'TTS',
          attempt: attemptIndex,
          maxAttempts: startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1,
          queueWait: audioFetch.prefetchQueue.length
        });
        var attempt = beginAudioPrepareAttempt_(signal);
        synthesizeTtsAudioContent_(job.text, job.voice, job.speed, attempt.signal)
          .then(function(audioContent) {
            if (attempt.timedOut()) {
              throw new Error('タイムアウト');
            }
            attempt.clear();
            if (generation !== audioFetch.generation) {
              done();
              return;
            }
            saveAudioToCache(job.text, audioContent, job.voice, job.speed);
            finishLoadDiag('run', 'OK', { ok: true, bytes: String(audioContent).length });
            audioPrefetch.failStreak = 0;
            done();
          })
          .catch(function(error) {
            var timedOut = attempt.timedOut();
            attempt.clear();
            if (generation !== audioFetch.generation) {
              done();
              return;
            }
            if (canRetryStartPrepareAttempt_(attemptIndex, error, timedOut, signal)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runEndTts_(attemptIndex + 1);
              });
              return;
            }
            if (isAbortError(error) || timedOut) {
              var endRequeued = false;
              if (timedOut) {
                finishLoadDiag('run', 'timeout', { ok: false });
                if (!startPolicy) {
                  noteAudioPrefetchFailure_();
                }
              } else {
                endRequeued = requeueInterruptedPrepareJob_(job);
              }
              done(endRequeued);
              return;
            }
            finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
            if (audioAuthFailureMessage_(error)) {
              if (isStudyAudioPrepareNetActive_()) {
                handlePrepareAuthFail_(generation, error);
              } else if (generation === audioFetch.generation) {
                markAudioPrefetchAuthStopped_();
              }
              done();
              return;
            }
            if (!startPolicy) {
              noteAudioPrefetchFailure_();
            }
            done();
          });
      }

      runEndTts_(0);
    }, function() {
      if (isStudyAudioPrepareNetActive_()) {
        handlePrepareAuthFail_(generation);
      } else {
        finishPrepareAuthFail_(generation);
      }
      done();
    });
  });
}

/**
 * Cloud TTS のみ（再生しない）
 * @param {string} text
 * @param {string} voiceGender
 * @param {string} speed
 * @param {AbortSignal|null} [signal]
 * @returns {Promise<string>}
 */
function synthesizeTtsAudioContent_(text, voiceGender, speed, signal) {
  var params = new URLSearchParams();
  params.append('text', text);
  params.append('voiceGender', voiceGender || AUDIO_VOICE_DEFAULT);
  params.append('speed', speed || AUDIO_SPEED_FIXED);
  appendAuthParams(params);
  params.append('referer', window.location.origin || '');
  return postGasJson(params, { signal: signal }).then(function(data) {
    if (data && data.success && data.audioContent) {
      return String(data.audioContent);
    }
    throw new Error((data && data.error) || 'TTS failed');
  });
}

/**
 * Start前準備キューへ1ジョブを積む（欠けている分だけ）
 * @param {Object|null} job
 * @returns {number} 追加した数（0 or 1）
 */
function pushStudyAudioPrepareJob_(job) {
  if (!job || !job.idbId) {
    return 0;
  }
  if (isIdbJobCurrent_(job)) {
    return 0;
  }
  if (getCachedAudio(job.text, job.voice, job.speed)) {
    if (job.kind === 'categoryGuide') {
      ensureCategoryGuidePersistedToIdb_(job);
    } else {
      ensureAudioPersistedToIdb_(job.text, job.voice, job.speed);
    }
    return 0;
  }
  var q;
  for (q = 0; q < studyAudioPrepare.queue.length; q++) {
    if (studyAudioPrepare.queue[q] && studyAudioPrepare.queue[q].idbId === job.idbId) {
      return 0;
    }
  }
  studyAudioPrepare.queue.push(job);
  return 1;
}

/**
 * Start前準備：カテゴリの開始案内・終了案内・全問の設問番号案内を準備キューへ（欠けている分だけ）
 * @param {string|number} categoryNo
 * @returns {number} 追加したジョブ数
 */
function enqueueCategoryGuideEndPrepare_(categoryNo) {
  if (!isAudioDownloadEnabled()) {
    return 0;
  }
  var cat = typeof findCategoryByNo === 'function' ? findCategoryByNo(categoryNo) : null;
  if (!cat || isEndCategory(cat)) {
    return 0;
  }
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  var speed = AUDIO_SPEED_FIXED;
  var added = 0;
  var guideText = buildCategoryGuideText_(cat);
  if (guideText) {
    var gPhrase = normalizeTextForTTS(guideText);
    if (gPhrase && gPhrase.length <= TTS_TEXT_MAX_LENGTH) {
      added += pushStudyAudioPrepareJob_({
        kind: 'categoryGuide',
        categoryNo: cat.no,
        text: gPhrase,
        voice: voice,
        speed: speed,
        idbId: categoryGuideIdbId_(cat.no, voice, speed),
        focus: true
      });
    }
  }
  var items = getCategoryStudyItemsSorted_(cat.no);
  var total = items.length;
  var ii;
  for (ii = 0; ii < items.length; ii++) {
    var indexJob = buildQuestionIndexAnnounceJob_(cat, items[ii], ii + 1, total, { focus: true });
    added += pushStudyAudioPrepareJob_(indexJob);
  }
  var endText = typeof buildCategoryEndText_ === 'function' ? buildCategoryEndText_(cat) : '';
  if (endText) {
    var ePhrase = normalizeTextForTTS(endText);
    if (ePhrase && ePhrase.length <= TTS_TEXT_MAX_LENGTH) {
      added += pushStudyAudioPrepareJob_({
        kind: 'categoryEnd',
        categoryNo: cat.no,
        text: ePhrase,
        voice: voice,
        speed: speed,
        idbId: audioIdbRecordId(ePhrase + '_' + voice + '_' + speed),
        focus: true
      });
    }
  }
  if (added) {
    flushStudyAudioPrepareQueue_();
  }
  return added;
}

/**
 * 保存成功後の音声準備ジョブを積む（追加の GAS 待ちが明けてから実行）
 * @param {Object} item
 * @param {{fields?: string[]}} [options] fields は sheet 基準 'question'|'answer'
 */
function enqueueStudyItemAudioPrepare(item, options) {
  if (!item || item.id == null || !canUseDriveAudioMeta(item)) {
    return;
  }
  if (!ENABLE_AUDIO_PREFETCH) {
    return;
  }
  if (!WEB_APP_URL || WEB_APP_URL === 'YOUR_WEB_APP_URL_HERE') {
    return;
  }
  if (!googleAuth.email || !hasUsableAuth()) {
    return;
  }
  options = options || {};
  var fields = options.fields && options.fields.length
    ? options.fields.slice()
    : ['question', 'answer'];
  // Drive ファイル名は列基準。Q列／A列の本文で準備する
  var qVoice = getAudioVoice('question');
  var aVoice = getAudioVoice('answer');
  var speed = AUDIO_SPEED_FIXED;
  for (var i = 0; i < fields.length; i++) {
    var sheetField = fields[i] === 'answer' ? 'answer' : 'question';
    var text = sheetField === 'answer'
      ? (item.answer != null ? String(item.answer) : '')
      : (item.question != null ? String(item.question) : '');
    text = normalizeTextForTTS(text);
    if (!text || isImageUrl(text)) {
      continue;
    }
    var voice = sheetField === 'answer' ? aVoice : qVoice;
    var cacheKey = text + '_' + voice + '_' + speed;
    var idbId = audioIdbRecordId(cacheKey);
    var dup = false;
    for (var q = 0; q < studyAudioPrepare.queue.length; q++) {
      var pending = studyAudioPrepare.queue[q];
      if (pending && pending.idbId === idbId &&
          String(pending.item && pending.item.id) === String(item.id) &&
          pending.field === sheetField) {
        dup = true;
        break;
      }
    }
    if (dup) {
      continue;
    }
    studyAudioPrepare.queue.push({
      item: {
        id: item.id,
        no: item.no,
        category_no: item.category_no != null ? item.category_no : resolveItemCategoryNo(item),
        question: item.question,
        answer: item.answer
      },
      text: text,
      voice: voice,
      speed: speed,
      field: sheetField,
      idbId: idbId
    });
  }
  flushStudyAudioPrepareQueue_();
}

/**
 * 準備キューを処理開始する（追加の GAS 待ち・本問再生中は process 側で動かさない）
 */
function flushStudyAudioPrepareQueue_() {
  if (isAddStudyDeferringAudio_()) {
    return;
  }
  if (!studyAudioPrepare.queue.length) {
    notifyStudyAudioPrepareMaybeIdle_();
    return;
  }
  processGasAudioFetchQueue();
}

/**
 * 音声準備が動いているか（キュー／実行中／IdB 書込中）
 * @returns {boolean}
 */
function isStudyAudioPrepareBusy() {
  return studyAudioPrepare.queue.length > 0 ||
    !!studyAudioPrepare.activeItemId ||
    (studyAudioPrepare.pendingIdbWrites || 0) > 0;
}

/**
 * 準備キューが空かつ IdB 書込が終わったら待ちコールバックを実行
 */
function notifyStudyAudioPrepareMaybeIdle_() {
  if (isStudyAudioPrepareBusy()) {
    return;
  }
  var waiters = studyAudioPrepare.waiters.slice();
  studyAudioPrepare.waiters = [];
  for (var i = 0; i < waiters.length; i++) {
    try {
      waiters[i]();
    } catch (e) {
      // ignore
    }
  }
}

/**
 * 追加画面の進捗バーを更新（準備待ち中のみ）
 */
function refreshAddStudyAudioPrepareProgressUi_() {
  if (!studyAudioPrepare.progressActive) {
    return;
  }
  if (typeof updateAddStudyItemStatusProgress !== 'function') {
    return;
  }
  if (!addStudy.awaitingAudioPrepare) {
    return;
  }
  var total = studyAudioPrepare.progressTotal || 0;
  if (total <= 0) {
    updateAddStudyItemStatusProgress(1);
    return;
  }
  updateAddStudyItemStatusProgress(studyAudioPrepare.progressDone / total);
}

/**
 * Start 前準備の進捗表示を更新
 */
function refreshStartAudioPrepareProgressUi_() {
  if (typeof syncStartAudioPrepareUi === 'function') {
    syncStartAudioPrepareUi();
  }
}

/**
 * 準備1本が完了（再キューしない経路）したときの進捗
 */
function noteStudyAudioPrepareProgressStep_() {
  if (!studyAudioPrepare.progressActive) {
    return;
  }
  studyAudioPrepare.progressDone += 1;
  if (studyAudioPrepare.progressDone > studyAudioPrepare.progressTotal) {
    studyAudioPrepare.progressDone = studyAudioPrepare.progressTotal;
  }
  refreshAddStudyAudioPrepareProgressUi_();
  refreshStartAudioPrepareProgressUi_();
}

/**
 * 進捗トラッキング終了
 */
function clearStudyAudioPrepareProgress_() {
  studyAudioPrepare.progressActive = false;
  studyAudioPrepare.progressTotal = 0;
  studyAudioPrepare.progressDone = 0;
  if (typeof hideAddStudyItemStatusProgress === 'function' && !addStudy.awaitingAudioPrepare) {
    hideAddStudyItemStatusProgress();
  }
  if (typeof syncStartAudioPrepareUi === 'function' && startAudioPrepare && !startAudioPrepare.busy) {
    syncStartAudioPrepareUi();
  }
}

/**
 * 複数問題の不足音声を準備し、完了後に onDone
 * @param {Object[]} items
 * @param {function(): void} [onDone]
 * @param {{skipIdbRefresh?: boolean}} [options] Start 直前に既に再集計済みなら skip
 */
function prepareStudyItemsAudio(items, onDone, options) {
  var done = typeof onDone === 'function' ? onDone : function() {};
  var list = items || [];
  if (!list.length) {
    done();
    return;
  }
  options = options || {};
  function runPrepare() {
    var total = 0;
    var seenCat = {};
    for (var i = 0; i < list.length; i++) {
      var missing = getStudyItemMissingAudioFields(list[i]);
      total += missing.length;
      if (missing.length) {
        enqueueStudyItemAudioPrepare(list[i], { fields: missing });
      }
      var cno = list[i] && (list[i].category_no != null
        ? list[i].category_no
        : resolveItemCategoryNo(list[i]));
      if (cno != null && !seenCat[String(cno)]) {
        seenCat[String(cno)] = true;
        // 開始案内・当該カテゴリ全問の番号案内・終了案内
        total += enqueueCategoryGuideEndPrepare_(cno);
      }
    }
    // 追加画面：シート保存完了を1ステップ数え、音声準備中に入った時点でバーを進める
    if (addStudy.awaitingAudioPrepare) {
      studyAudioPrepare.progressActive = true;
      studyAudioPrepare.progressTotal = total + 1;
      studyAudioPrepare.progressDone = 1;
      refreshAddStudyAudioPrepareProgressUi_();
    } else if (startAudioPrepare && startAudioPrepare.busy) {
      // Start 前準備：不足欄数だけ（保存ステップは無し）
      studyAudioPrepare.progressActive = true;
      studyAudioPrepare.progressTotal = total;
      studyAudioPrepare.progressDone = 0;
      refreshStartAudioPrepareProgressUi_();
    }
    if (!isStudyAudioPrepareBusy()) {
      if (addStudy.awaitingAudioPrepare || (startAudioPrepare && startAudioPrepare.busy)) {
        studyAudioPrepare.progressDone = studyAudioPrepare.progressTotal;
        refreshAddStudyAudioPrepareProgressUi_();
        refreshStartAudioPrepareProgressUi_();
        clearStudyAudioPrepareProgress_();
      }
      done();
      return;
    }
    studyAudioPrepare.waiters.push(function() {
      clearStudyAudioPrepareProgress_();
      done();
    });
    flushStudyAudioPrepareQueue_();
  }
  // idbIds の陳腐化で不足判定を誤らないよう、準備前に IdB 実在を再集計する
  if (!options.skipIdbRefresh && typeof refreshAudioIdbStats === 'function') {
    refreshAudioIdbStats(runPrepare);
    return;
  }
  runPrepare();
}

/**
 * 音声の Drive／TTS 取得が許可されているか（セッション。起動時回線既定＋手動）
 * @returns {boolean}
 */
function isAudioDownloadEnabled() {
  if (typeof applyAudioDownloadDefaultOnce_ === 'function') {
    applyAudioDownloadDefaultOnce_();
  }
  return audioDownloadEnabled === true;
}

/**
 * 出題・解答の必要音声が Mem／IdB に揃っているか
 * @param {Object} item
 * @returns {boolean}
 */
function isStudyItemLocalAudioReady(item) {
  if (!item) {
    return false;
  }
  return getStudyItemMissingAudioFields(item).length === 0;
}

/**
 * カテゴリ内のローカル音声揃い問題数
 * @param {string|number} categoryNo
 * @returns {number}
 */
function countLocalReadyItemsInCategory(categoryNo) {
  if (categoryNo == null || categoryNo === '') {
    return 0;
  }
  var key = String(categoryNo);
  var items = (typeof getMemoryAllStudyItems === 'function')
    ? getMemoryAllStudyItems()
    : [];
  var n = 0;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || String(it.category_no) !== key) {
      continue;
    }
    if (isStudyItemLocalAudioReady(it)) {
      n += 1;
    }
  }
  return n;
}

/**
 * 音声ダウンロード OFF 時はセット完成カテゴリの問題だけ残す
 * IdB 集計前は完成判定不能のため落とさない（空 List が固定されるのを防ぐ。集計後に再フィルタ）
 * @param {Array} items
 * @returns {Array}
 */
function filterItemsForAudioDownloadMode(items) {
  if (isAudioDownloadEnabled()) {
    return items || [];
  }
  if (typeof audioStock !== 'undefined' && audioStock && !audioStock.idbInventoryReady) {
    return items || [];
  }
  return (items || []).filter(function(it) {
    if (!it) {
      return false;
    }
    var cat = typeof findCategoryByNo === 'function'
      ? findCategoryByNo(it.category_no != null ? it.category_no : resolveItemCategoryNo(it))
      : null;
    return !!(cat && isCategoryLearningSetComplete(cat));
  });
}

/**
 * カテゴリにセット完成のローカル問題があるか（OFF時の表示判定）
 * @param {string|number} categoryNo
 * @returns {boolean}
 */
function isCategoryLocalSetReadyForOffMode_(categoryNo) {
  var cat = typeof findCategoryByNo === 'function' ? findCategoryByNo(categoryNo) : null;
  return !!(cat && isCategoryLearningSetComplete(cat));
}

/**
 * 当該問題で無い欄（sheet 基準。Start前準備・追加保存後準備で使用）
 * @param {Object} item
 * @param {{idbOnly?: boolean}} [options] - true なら IdB のみ（メニュー済未用）。省略時は Mem／IdB
 * @returns {string[]} 'question'|'answer'
 */
function getStudyItemMissingAudioFields(item, options) {
  var missing = [];
  options = options || {};
  var idbOnly = !!options.idbOnly;
  if (!item || item.id == null) {
    return missing;
  }
  var qVoice = getAudioVoice('question');
  var aVoice = getAudioVoice('answer');
  var speed = AUDIO_SPEED_FIXED;
  var fields = [
    { field: 'question', text: item.question, voice: qVoice },
    { field: 'answer', text: item.answer, voice: aVoice }
  ];
  for (var i = 0; i < fields.length; i++) {
    var sheetField = fields[i].field;
    var text = normalizeTextForTTS(fields[i].text != null ? String(fields[i].text) : '');
    if (!text || isImageUrl(text)) {
      continue;
    }
    var voice = fields[i].voice;
    if (!idbOnly && getCachedAudio(text, voice, speed)) {
      continue;
    }
    var idbId = audioIdbRecordId(text + '_' + voice + '_' + speed);
    if (audioStock.idbIds && audioStock.idbIds[idbId]) {
      continue;
    }
    missing.push(sheetField);
  }
  return missing;
}

/**
 * 追加の音声準備進捗に合わせ、表示カテゴリの IdB ラベル等を更新
 */
function notifyAddStudyAudioPrepareProgress_() {
  if (typeof refreshAudioIdbStats !== 'function') {
    if (typeof syncAudioStockStatusUi === 'function') {
      syncAudioStockStatusUi();
    }
    return;
  }
  refreshAudioIdbStats(function() {
    if (typeof syncAudioStockStatusUi === 'function') {
      syncAudioStockStatusUi();
    }
  });
}

/**
 * 1欄：Mem／IdB → Drive → 無ければ TTS→Drive保存→IdB（再生しない）
 * @param {Object} job
 * @param {AbortSignal|null} signal
 * @param {number} generation
 * @param {function(): void} done
 */
function ensureStudyItemFieldAudio_(job, signal, generation, done) {
  var settled = false;
  var requeued = false;
  function finish() {
    if (settled) {
      return;
    }
    settled = true;
    if (!requeued) {
      noteStudyAudioPrepareProgressStep_();
    }
    done();
  }
  function requeueAndFinish() {
    requeued = true;
    studyAudioPrepare.queue.unshift(job);
    finish();
  }

  if (!job || generation !== audioFetch.generation) {
    finish();
    return;
  }
  if (isAddStudyDeferringAudio_()) {
    requeueAndFinish();
    return;
  }
  if (getCachedAudio(job.text, job.voice, job.speed)) {
    finish();
    return;
  }
  getCachedAudioFromIdb(job.text, job.voice, job.speed, function(cached) {
    if (cached) {
      finish();
      return;
    }
    if (!isAudioDownloadEnabled()) {
      finish();
      return;
    }
    ensureFreshGoogleAuthToken(function() {
      if (generation !== audioFetch.generation) {
        finish();
        return;
      }
      if (!isAudioDownloadEnabled()) {
        finish();
        return;
      }
      if (isAddStudyDeferringAudio_()) {
        requeueAndFinish();
        return;
      }
      var startPolicy = isStartPrepareNetPolicy_();

      function runFieldTts_(attemptIndex) {
        if (generation !== audioFetch.generation) {
          finish();
          return;
        }
        beginLoadDiag('run', '準備', startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1, {
          status: 'TTS',
          attempt: attemptIndex,
          maxAttempts: startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1,
          queueWait: audioFetch.prefetchQueue.length
        });
        var attempt = startPolicy ? beginAudioPrepareAttempt_(signal) : null;
        var ttsSignal = attempt ? attempt.signal : signal;
        synthesizeTtsAudioContent_(job.text, job.voice, job.speed, ttsSignal)
          .then(function(audioContent) {
            if (attempt && attempt.timedOut()) {
              throw new Error('タイムアウト');
            }
            if (attempt) {
              attempt.clear();
            }
            if (generation !== audioFetch.generation) {
              finish();
              return;
            }
            saveAudioToCache(job.text, audioContent, job.voice, job.speed);
            saveDriveAudioAsync(
              job.item,
              job.field,
              job.voice,
              job.speed,
              audioContent
            );
            finishLoadDiag('run', 'OK', {
              ok: true,
              bytes: String(audioContent).length
            });
            finish();
          })
          .catch(function(error) {
            var timedOut = attempt ? attempt.timedOut() : false;
            if (attempt) {
              attempt.clear();
            }
            if (generation !== audioFetch.generation) {
              finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
              finish();
              return;
            }
            if (canRetryStartPrepareAttempt_(attemptIndex, error, timedOut, signal)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runFieldTts_(attemptIndex + 1);
              });
              return;
            }
            if (isAbortError(error) && !(signal && signal.aborted) && !timedOut) {
              finishLoadDiag('run', 'abort', { ok: false });
              requeueAndFinish();
              return;
            }
            if (isAbortError(error) && signal && signal.aborted) {
              finishLoadDiag('run', 'abort', { ok: false });
              requeueAndFinish();
              return;
            }
            finishLoadDiag('run', timedOut ? 'timeout' : loadDiagStatusFromError(error), { ok: false });
            if (audioAuthFailureMessage_(error)) {
              handlePrepareAuthFail_(generation, error);
              finish();
              return;
            }
            console.warn('study audio prepare failed:', error);
            finish();
          });
      }

      function runFieldDrive_(attemptIndex) {
        if (generation !== audioFetch.generation) {
          finish();
          return;
        }
        beginLoadDiag('run', '準備', startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1, {
          status: '取得中',
          attempt: attemptIndex,
          maxAttempts: startPolicy ? AUDIO_FETCH_MAX_ATTEMPTS : 1,
          queueWait: audioFetch.prefetchQueue.length
        });
        var attempt = startPolicy ? beginAudioPrepareAttempt_(signal) : null;
        var driveSignal = attempt ? attempt.signal : signal;
        var params = new URLSearchParams();
        params.append('action', 'getDriveAudio');
        params.append('id', String(job.item.id));
        params.append('categoryNo', String(resolveItemCategoryNo(job.item)));
        params.append('no', String(job.item.no));
        params.append('field', job.field);
        params.append('voiceGender', job.voice);
        params.append('speed', job.speed);
        if (job.text) {
          params.append('text', job.text);
        }
        appendAuthParams(params);
        params.append('referer', window.location.origin || '');

        postGasJson(params, {
          signal: driveSignal,
          httpErrorPrefix: 'drive fetch failed: '
        })
          .then(function(data) {
            if (attempt && attempt.timedOut()) {
              throw new Error('タイムアウト');
            }
            if (attempt) {
              attempt.clear();
            }
            if (generation !== audioFetch.generation) {
              finish();
              return;
            }
            if (data && data.success && data.found && data.audioContent) {
              saveAudioToCache(job.text, data.audioContent, job.voice, job.speed);
              finishLoadDiag('run', 'OK', {
                ok: true,
                bytes: String(data.audioContent).length
              });
              finish();
              return;
            }
            var businessError = (data && data.error) ? String(data.error) : '';
            if (audioAuthFailureMessage_(data) || audioAuthFailureMessage_(businessError)) {
              finishLoadDiag('run', loadDiagStatusFromError(businessError), { ok: false });
              handlePrepareAuthFail_(generation, data);
              finish();
              return;
            }
            if (startPolicy && businessError &&
                attemptIndex + 1 < AUDIO_FETCH_MAX_ATTEMPTS &&
                typeof isTransientAudioBusinessError === 'function' &&
                isTransientAudioBusinessError(businessError)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runFieldDrive_(attemptIndex + 1);
              });
              return;
            }
            updateLoadDiag('run', { phase: 'TTS', status: '取得中' });
            runFieldTts_(0);
          })
          .catch(function(error) {
            var timedOut = attempt ? attempt.timedOut() : false;
            if (attempt) {
              attempt.clear();
            }
            if (generation !== audioFetch.generation) {
              finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
              finish();
              return;
            }
            if (canRetryStartPrepareAttempt_(attemptIndex, error, timedOut, signal)) {
              delayStartPrepareRetry_(attemptIndex, function() {
                runFieldDrive_(attemptIndex + 1);
              });
              return;
            }
            if (isAbortError(error)) {
              finishLoadDiag('run', timedOut ? 'timeout' : 'abort', { ok: false });
              if (!timedOut) {
                requeueAndFinish();
                return;
              }
              if (startPolicy) {
                runFieldTts_(0);
                return;
              }
              finish();
              return;
            }
            if (audioAuthFailureMessage_(error)) {
              finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
              handlePrepareAuthFail_(generation, error);
              finish();
              return;
            }
            if (startPolicy) {
              runFieldTts_(0);
              return;
            }
            finishLoadDiag('run', loadDiagStatusFromError(error), { ok: false });
            console.warn('study audio prepare failed:', error);
            finish();
          });
      }

      runFieldDrive_(0);
    }, function() {
      handlePrepareAuthFail_(generation);
      finish();
    });
  });
}

/**
 * Drive Coverage を間引き再取得（先読み完了・メニュー表示用）
 */
function refreshDriveAudioCoverageThrottled_() {
  fetchDriveAudioCoverage({ force: false });
}

/**
 * Drive 上の揃い状況を取得（マトリクス／診断用）
 * @param {{force?: boolean}|boolean} [options] force 省略時・true＝起動／ON 時など必ず取得。false＝最短間隔で間引き
 */
function fetchDriveAudioCoverage(options) {
  var force = true;
  if (options === false) {
    force = false;
  } else if (options && typeof options === 'object' && options.force === false) {
    force = false;
  }
  if (!isAudioDownloadEnabled()) {
    clearDriveAudioCoverageState_();
    if (typeof syncAudioStockStatusUi === 'function') {
      syncAudioStockStatusUi();
    }
    return;
  }
  if (!googleAuth.email || !hasUsableAuth()) {
    return;
  }
  if (driveCoverageFetch.inFlight) {
    return;
  }
  var now = Date.now();
  if (!force && driveCoverageFetch.lastAt > 0 &&
      (now - driveCoverageFetch.lastAt) < DRIVE_COVERAGE_MIN_INTERVAL_MS) {
    return;
  }
  // IdB／先読みと同じく END 以外全カテゴリ（表示カテゴリ ON/OFF に依存しない）
  var nos = (typeof getConfigurableCategories === 'function'
    ? getConfigurableCategories()
    : (categoryCatalog.list || []).filter(function(cat) {
      return cat && !isEndCategory(cat);
    })).map(function(cat) {
    return cat.no;
  });
  var params = new URLSearchParams();
  params.append('action', 'getDriveAudioCoverage');
  params.append('categoryNos', JSON.stringify(nos || []));
  params.append('voiceGenderQuestion', getAudioVoice('question'));
  params.append(
    'speedQuestion',
    typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED
  );
  params.append('voiceGenderAnswer', getAudioVoice('answer'));
  params.append(
    'speedAnswer',
    typeof getAudioStorageSpeed === 'function' ? getAudioStorageSpeed() : AUDIO_SPEED_FIXED
  );
  appendAuthParams(params);
  params.append('referer', window.location.origin);
  driveCoverageFetch.inFlight = true;
  postGasJson(params)
      .then(function(data) {
      if (data && data.success) {
        audioStock.driveTarget = Number(data.target) || 0;
        audioStock.driveReady = Number(data.ready) || 0;
        audioStock.driveCategorySets = (data.categorySets && typeof data.categorySets === 'object')
          ? data.categorySets
          : {};
        audioStock.driveSetsInventoryReady = true;
        driveCoverageFetch.lastAt = Date.now();
        refreshLoadDiagUi();
        if (typeof syncAudioStockStatusUi === 'function') {
          syncAudioStockStatusUi();
        }
      }
      })
      .catch(function() {
      // 診断用。失敗しても学習は続ける
    })
      .then(function() {
      driveCoverageFetch.inFlight = false;
      }, function() {
      driveCoverageFetch.inFlight = false;
    });
}

/**
 * カテゴリ案内（カテゴリ毎だけ）。揃い件数はタイトルとしてメニュー等で表示する。
 */
var categoryAnnounce = {
  generation: 0,
  audio: null,
  pendingStart: null,
  heard: null,
  editPlaying: false,
  finish: null,
  awaitingAdvance: false,
  waitShowFirst: null,
  waitCategoryNo: null,
  // 完了画面の聞き直し（中央は奪わない）。'end' | 'title' | null
  completionReplayKind: null,
  completionReplayCategoryNo: null,
  // 再生中の種別（開始案内割り込み判定用）
  playKind: null, // 'guide' | 'end' | 'index' | null
  netFetching: false, // 開始／終了／設問番号の Drive／TTS 取得中
  playing: false, // 取得待ち〜再生完了まで true（一時停止中も含む）
  userPaused: false, // 本文1タップの意図的一時停止
  sourceAudioData: null, // 再生中案内の audioData（無音解析用）
  pendingSeekMediaSec: null, // 再生開始直後にシークするメディア秒
  lastPlay: null, // 直前の playCategoryPhrase_ 引数。待ちの聞き直し用
  endedReplay: null // 自然終了直後の聞き直し { kind, categoryNo, duration, playbackRate, silenceRegions, sourceAudioData }
};

/**
 * @param {*} categoryNo
 * @returns {Object|null}
 */
function findCatalogCategory_(categoryNo) {
  if (categoryNo == null || String(categoryNo) === '') {
    return null;
  }
  var want = String(categoryNo);
  var list = (categoryCatalog && categoryCatalog.list) ? categoryCatalog.list : [];
  var i;
  for (i = 0; i < list.length; i++) {
    if (list[i] && String(list[i].no) === want) {
      return list[i];
    }
  }
  if (typeof getConfigurableCategories === 'function') {
    var cats = getConfigurableCategories();
    for (i = 0; i < cats.length; i++) {
      if (cats[i] && String(cats[i].no) === want) {
        return cats[i];
      }
    }
  }
  return null;
}

/**
 * 英語枠のカテゴリ案内か（表示名にひらがな・カタカナ・漢字が無い）。
 * 該当時は開始案内／終了案内の枠文言を英語にする。
 * @param {string} visibleName
 * @returns {boolean}
 */
function isEnglishCategoryAnnounceVisible_(visibleName) {
  var s = String(visibleName || '').replace(/^\s+|\s+$/g, '');
  if (!s) {
    return false;
  }
  return !/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(s);
}

/**
 * 英語枠の案内全文か（先読み／Drive 判定用）
 * @param {string} phrase
 * @returns {boolean}
 */
function isEnglishCategoryGuidePhrase_(phrase) {
  return /^Category\./.test(String(phrase || ''));
}

/**
 * 開始案内／設問番号用の問数（カテゴリ全問。再開・List選択の残り件数は使わない）
 * getItemsForCategoryFromLocal は音声OFF時の
 * filterItemsForAudioDownloadMode → セット完成判定 → 本関数へ戻るため使わない
 * @param {Object|null} cat
 * @returns {number}
 */
function countQuestionsForCategoryAnnounce_(cat) {
  if (!cat || cat.no == null || cat.no === '') {
    return 0;
  }
  // 準備判定を経由しない生件数（循環呼び出し防止）。session の items は使わない
  var raw = (typeof getCategoryStudyItemsSorted_ === 'function')
    ? getCategoryStudyItemsSorted_(cat.no)
    : [];
  if (raw.length > 0) {
    return raw.length;
  }
  var n = Number(cat.count);
  return (isFinite(n) && n > 0) ? n : 0;
}

/**
 * 設問番号案内の絶対位置（カテゴリ内）。再開後もシート順の何問目か
 * @param {Object|null} cat
 * @returns {{index1: number, total: number}}
 */
function resolveQuestionIndexAnnouncePosition_(cat) {
  var total = countQuestionsForCategoryAnnounce_(cat);
  var item = (typeof getCurrentLearningItem === 'function')
    ? getCurrentLearningItem()
    : (categoryCatalog.items && categoryCatalog.items[questionCursor.index]) || null;
  var raw = (cat && typeof getCategoryStudyItemsSorted_ === 'function')
    ? getCategoryStudyItemsSorted_(cat.no)
    : [];
  var index1 = 0;
  if (item && item.id != null && raw.length) {
    var i;
    for (i = 0; i < raw.length; i++) {
      if (raw[i] && String(raw[i].id) === String(item.id)) {
        index1 = i + 1;
        break;
      }
    }
  }
  if (!(index1 > 0) && item && item.no != null && item.no !== '') {
    var byNo = Math.floor(Number(item.no));
    if (byNo > 0) {
      index1 = byNo;
    }
  }
  if (!(index1 > 0)) {
    index1 = questionCursor.index + 1;
  }
  if (!(total > 0)) {
    total = (categoryCatalog.items && categoryCatalog.items.length) || 0;
  }
  return { index1: index1, total: total };
}

/**
 * @param {Object|null} cat
 * @param {{questionCount?: number}} [options]
 * @returns {string}
 */
function buildCategoryGuideText_(cat, options) {
  options = options || {};
  if (!cat) {
    return '';
  }
  var raw = String(cat.name || cat.category || '').trim();
  var visible = (typeof categoryVisibleName_ === 'function')
    ? categoryVisibleName_(raw)
    : raw;
  if (!visible || visible === 'END') {
    return '';
  }
  var order = (typeof getCategoryOrderSortValue === 'function')
    ? getCategoryOrderSortValue(cat)
    : (cat.no != null ? cat.no : '');
  var n = options.questionCount;
  if (n == null || !isFinite(Number(n)) || Number(n) < 0) {
    n = countQuestionsForCategoryAnnounce_(cat);
  }
  n = Math.floor(Number(n));
  if (isEnglishCategoryAnnounceVisible_(visible)) {
    if (n > 0) {
      return 'Category. ' + order + '. ' + raw + '. ' + n + ' questions.';
    }
    return 'Category. ' + order + '. ' + raw;
  }
  if (n > 0) {
    return 'カテゴリ。' + order + '。' + raw + '。' + n + '問。';
  }
  return 'カテゴリ。' + order + '。' + raw;
}

/**
 * 設問番号案内用の整数の日本語読み（1〜9999。分数の「ぶん」向けに濁音規則付き）
 * @param {number} n
 * @returns {string}
 */
function japaneseIntegerYomiForAnnounce_(n) {
  n = Math.floor(Number(n));
  if (!(n >= 1) || n > 9999) {
    return '';
  }
  var dig = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  function under100(x) {
    if (x <= 0) {
      return '';
    }
    if (x < 10) {
      return dig[x];
    }
    var t = Math.floor(x / 10);
    var o = x % 10;
    var ts = (t === 1) ? 'じゅう' : (dig[t] + 'じゅう');
    return ts + (o ? dig[o] : '');
  }
  function under1000(x) {
    if (x < 100) {
      return under100(x);
    }
    var h = Math.floor(x / 100);
    var r = x % 100;
    var hs;
    if (h === 1) {
      hs = 'ひゃく';
    } else if (h === 3) {
      hs = 'さんびゃく';
    } else if (h === 6) {
      hs = 'ろっぴゃく';
    } else if (h === 8) {
      hs = 'はっぴゃく';
    } else {
      hs = dig[h] + 'ひゃく';
    }
    return hs + under100(r);
  }
  if (n < 1000) {
    return under1000(n);
  }
  var th = Math.floor(n / 1000);
  var rest = n % 1000;
  var ths;
  if (th === 1) {
    ths = 'せん';
  } else if (th === 3) {
    ths = 'さんぜん';
  } else if (th === 8) {
    ths = 'はっせん';
  } else {
    ths = dig[th] + 'せん';
  }
  return ths + under1000(rest);
}

/**
 * 設問直前の番号案内（英語枠／日本語枠はカテゴリ名に合わせる）
 * 日本語はひらがな本文（「はちぶんのいち。」）で読み上げ、数字＋「分の」の誤読を避ける
 * @param {Object|null} cat
 * @param {number} index1 1始まり（カテゴリ内絶対位置）
 * @param {number} total カテゴリ全問数
 * @returns {string}
 */
function buildQuestionIndexAnnounceText_(cat, index1, total) {
  var i = Math.floor(Number(index1));
  var n = Math.floor(Number(total));
  if (!(i > 0) || !(n > 0)) {
    return '';
  }
  var raw = cat ? String(cat.name || cat.category || '').trim() : '';
  var visible = (typeof categoryVisibleName_ === 'function')
    ? categoryVisibleName_(raw)
    : raw;
  if (!visible || isEnglishCategoryAnnounceVisible_(visible)) {
    return 'Question ' + i + ' of ' + n + '.';
  }
  var nYomi = japaneseIntegerYomiForAnnounce_(n);
  var iYomi = japaneseIntegerYomiForAnnounce_(i);
  if (!nYomi || !iYomi) {
    return n + '分の' + i + '。';
  }
  return nYomi + 'ぶんの' + iYomi + '。';
}

/**
 * 設問番号案内のあと、必要なら出題を再生する。
 * @param {{playQuestion?: boolean, forceRefresh?: boolean, seekToMediaSec?: *, onSettled?: function(): void}} [options]
 *   playQuestion 省略時 true
 */
function playQuestionIndexAnnounceThen_(options) {
  options = options || {};
  var playQuestion = options.playQuestion !== false;
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(categoryCatalog.no)
    : null;
  var pos = resolveQuestionIndexAnnouncePosition_(cat);
  var text = buildQuestionIndexAnnounceText_(cat, pos.index1, pos.total);
  function afterIndex() {
    if (playQuestion && typeof playFieldAudio === 'function') {
      playFieldAudio('question', !!options.forceRefresh, {
        seekToMediaSec: options.seekToMediaSec,
        onSettled: options.onSettled
      });
      return;
    }
    if (typeof options.onSettled === 'function') {
      options.onSettled();
    }
  }
  if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn()) ||
      !text || categoryCatalog.no == null || categoryCatalog.no === '' ||
      typeof playCategoryPhrase_ !== 'function') {
    afterIndex();
    return;
  }
  playCategoryPhrase_(text, categoryCatalog.no, {
    kind: 'index',
    saveDrive: false,
    markHeard: false,
    onDone: function(reason) {
      if (reason === 'abort') {
        return;
      }
      afterIndex();
    }
  });
}

/**
 * @param {Object|null} cat
 * @returns {string}
 */
function buildCategoryEndText_(cat) {
  if (!cat) {
    return '';
  }
  var raw = String(cat.name || cat.category || '').trim();
  var visible = (typeof categoryVisibleName_ === 'function')
    ? categoryVisibleName_(raw)
    : raw;
  if (!visible || visible === 'END') {
    return '';
  }
  var order = (typeof getCategoryOrderSortValue === 'function')
    ? getCategoryOrderSortValue(cat)
    : (cat.no != null ? cat.no : '');
  if (isEnglishCategoryAnnounceVisible_(visible)) {
    return 'Category. ' + order + '. ' + raw + '. End.';
  }
  return 'カテゴリ。' + order + '。' + raw + '、終わり';
}

function releaseCategoryAnnounceAudio_() {
  var audio = categoryAnnounce.audio;
  categoryAnnounce.audio = null;
  stopPcmPlayback_(audio);
}

/**
 * 案内の自然終了直後の聞き直し情報を残す
 * @param {Object|null} handle
 */
function rememberCategoryAnnounceEndedReplay_(handle) {
  if (!handle || typeof categoryAnnounce === 'undefined' || !categoryAnnounce) {
    return;
  }
  var dur = Number(handle.duration);
  if ((!isFinite(dur) || dur <= 0) && handle.element) {
    dur = Number(handle.element.duration);
  }
  var regions = handle.silenceRegions;
  if ((!regions || !regions.length) && handle.sourceAudioData &&
      handle.sourceAudioData.silenceRegions) {
    regions = handle.sourceAudioData.silenceRegions;
  }
  categoryAnnounce.endedReplay = {
    kind: categoryAnnounce.playKind,
    categoryNo: categoryAnnounce.lastPlay ? categoryAnnounce.lastPlay.categoryNo : null,
    duration: dur,
    playbackRate: handle.playbackRate,
    silenceRegions: (regions && typeof regions.slice === 'function') ? regions.slice() : (regions || null),
    sourceAudioData: handle.sourceAudioData || categoryAnnounce.sourceAudioData
  };
  if ((!regions || !regions.length) && categoryAnnounce.endedReplay.sourceAudioData) {
    ensureSilenceRegionsOnHandle_({
      sourceAudioData: categoryAnnounce.endedReplay.sourceAudioData
    }).then(function(regs) {
      if (!categoryAnnounce.endedReplay) {
        return;
      }
      if (regs && regs.length) {
        categoryAnnounce.endedReplay.silenceRegions =
          typeof regs.slice === 'function' ? regs.slice() : regs;
      }
    });
  }
}

/**
 * 案内再生開始直後の保留シーク
 * @param {Object|null} handle
 */
function applyPendingCategoryAnnounceSeek_(handle) {
  var seekTo = categoryAnnounce.pendingSeekMediaSec;
  categoryAnnounce.pendingSeekMediaSec = null;
  if (seekTo == null || !handle || !handle.element) {
    return;
  }
  var n = Number(seekTo);
  if (!isFinite(n) || n < 0) {
    return;
  }
  seekHtmlAudioHandleTo_(handle, n);
}

/**
 * HTMLAudio ハンドルをシークして再生する（案内用。fieldPlay は触らない）
 * @param {Object} handle
 * @param {number} nextTime
 * @returns {boolean}
 */
function seekHtmlAudioHandleTo_(handle, nextTime) {
  if (!handle || !handle.element) {
    return false;
  }
  var el = handle.element;
  var next = Number(nextTime);
  if (!isFinite(next) || next < 0) {
    next = 0;
  }
  rememberHtmlAudioGateVolume_(el, handle);
  try {
    el.volume = 0;
  } catch (errVol) {
    // ignore
  }
  try {
    el.currentTime = next;
  } catch (err) {
    try {
      el.currentTime = 0;
    } catch (err2) {
      try {
        el.volume = rememberHtmlAudioGateVolume_(el, handle);
      } catch (err3) {
        // ignore
      }
      return false;
    }
  }
  categoryAnnounce.userPaused = false;
  if (el.paused) {
    var playRet = el.play();
    if (playRet && typeof playRet.catch === 'function') {
      playRet.catch(function() { /* ignore */ });
    }
  }
  unmuteHtmlAudioAfterGate_(el, handle);
  return true;
}

/**
 * 案内が再生中または一時停止中か
 * @returns {boolean}
 */
function isCategoryAnnounceSessionActive_() {
  if (typeof categoryAnnounce === 'undefined' || !categoryAnnounce) {
    return false;
  }
  var a = categoryAnnounce.audio;
  return !!(a && a.element);
}

/**
 * 案内の一時停止／再開。再開は直近の無音始まりへ戻す
 * @returns {boolean}
 */
function tryTogglePauseCategoryAnnounce_() {
  if (!isCategoryAnnounceSessionActive_()) {
    return false;
  }
  var a = categoryAnnounce.audio;
  var el = a.element;
  if (categoryAnnounce.userPaused || el.paused) {
    var resumeAt = getResumeAnnounceSeekTime_(a, el);
    return seekHtmlAudioHandleTo_(a, resumeAt);
  }
  rememberHtmlAudioGateVolume_(el, a);
  try {
    el.volume = 0;
  } catch (errVol2) {
    // ignore
  }
  categoryAnnounce.userPaused = true;
  try {
    el.pause();
  } catch (err) {
    categoryAnnounce.userPaused = false;
    try {
      el.volume = rememberHtmlAudioGateVolume_(el, a);
    } catch (err2) {
      // ignore
    }
    return false;
  }
  scheduleAnnounceSilenceAnalyzeWhenIdle_(a);
  return true;
}

/**
 * @param {Object} handle
 * @param {HTMLAudioElement} el
 * @returns {number}
 */
function getResumeAnnounceSeekTime_(handle, el) {
  var t = Number(el && el.currentTime);
  if (!isFinite(t) || t < 0) {
    t = 0;
  }
  var regions = handle && handle.silenceRegions;
  if ((!regions || !regions.length) && handle && handle.sourceAudioData &&
      handle.sourceAudioData.silenceRegions) {
    regions = handle.sourceAudioData.silenceRegions;
    handle.silenceRegions = regions;
  }
  var rate = Number(handle && handle.playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 2;
  }
  if (regions && regions.length) {
    return findPrevSilenceStart_(regions, t, rate, 1);
  }
  var mediaDelta = getFieldAudioRewindMediaSec_(handle);
  return (t <= mediaDelta) ? 0 : (t - mediaDelta);
}

/**
 * @param {Object|null} handle
 */
function scheduleAnnounceSilenceAnalyzeWhenIdle_(handle) {
  if (!handle || !handle.sourceAudioData) {
    return;
  }
  var ad = handle.sourceAudioData;
  if (ad.silenceRegions) {
    handle.silenceRegions = ad.silenceRegions;
    return;
  }
  if (ad.silenceAnalyzeFailed) {
    return;
  }
  ensureSilenceRegionsOnHandle_(handle);
}

/**
 * 再生中／一時停止中の案内を無音区切りへ巻き戻す
 * @param {number} steps
 * @returns {boolean}
 */
function tryRewindPlayingCategoryAnnounce_(steps) {
  if (!isCategoryAnnounceSessionActive_()) {
    return false;
  }
  if (!(typeof steps === 'number' && isFinite(steps) && steps >= 1)) {
    steps = (typeof FIELD_AUDIO_SILENCE_REWIND_STEPS === 'number')
      ? FIELD_AUDIO_SILENCE_REWIND_STEPS
      : 2;
  }
  var a = categoryAnnounce.audio;
  var el = a.element;
  var t = Number(el.currentTime);
  if (!isFinite(t) || t < 0) {
    t = 0;
  }
  var regions = a.silenceRegions;
  if ((!regions || !regions.length) && a.sourceAudioData && a.sourceAudioData.silenceRegions) {
    regions = a.sourceAudioData.silenceRegions;
    a.silenceRegions = regions;
  }
  var rate = Number(a.playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 2;
  }
  if (regions && regions.length) {
    return seekHtmlAudioHandleTo_(
      a,
      findPrevSilenceStart_(regions, t, rate, steps)
    );
  }
  if (a.sourceAudioData) {
    a.sourceAudioData.silenceAnalyzeDeferred = true;
  }
  var mediaDelta = getFieldAudioRewindMediaSec_(a);
  var next = (t <= mediaDelta) ? 0 : (t - mediaDelta);
  if (steps >= 4) {
    next = (t <= mediaDelta * 2) ? 0 : (t - mediaDelta * 2);
  }
  return seekHtmlAudioHandleTo_(a, next);
}

/**
 * 待ちでの案内聞き直し。stepsFromEnd=0 は最初から、1 は最後の区切り
 * @param {number} stepsFromEnd
 * @returns {boolean}
 */
function replayCategoryAnnounceFromWaitTap_(stepsFromEnd) {
  var last = categoryAnnounce.lastPlay;
  var er = categoryAnnounce.endedReplay;
  if (!last || !last.text || last.categoryNo == null) {
    return false;
  }
  if (categoryCatalog && categoryCatalog.no != null &&
      String(last.categoryNo) !== String(categoryCatalog.no)) {
    return false;
  }
  var startAt = 0;
  var dur = er ? Number(er.duration) : 0;
  var rate = er ? Number(er.playbackRate) : 2;
  if (!isFinite(rate) || rate <= 0) {
    rate = 2;
  }
  var steps = Number(stepsFromEnd);
  if (isFinite(steps) && steps >= 1) {
    if (er && er.silenceRegions && er.silenceRegions.length && isFinite(dur) && dur > 0) {
      startAt = findPrevSilenceStart_(er.silenceRegions, dur, rate, steps);
    } else if (isFinite(dur) && dur > 0) {
      var mediaDelta = getFieldAudioRewindMediaSec_({
        playbackRate: rate,
        duration: dur
      });
      startAt = (dur <= mediaDelta * steps) ? 0 : (dur - mediaDelta * steps);
    }
  }
  categoryAnnounce.pendingSeekMediaSec = startAt;
  playCategoryPhrase_(last.text, last.categoryNo, {
    kind: last.kind === 'guide' ? undefined : last.kind,
    saveDrive: !!last.saveDrive,
    markHeard: !!last.markHeard,
    keepEndedReplay: true
  });
  return true;
}

/**
 * 終了直後の出題／解答を再生する。stepsFromEnd=0 は最初から、1 は最後の区切り
 * 設問番号案内は読まない
 * @param {number} stepsFromEnd
 * @returns {boolean}
 */
function tryReplayFieldWaitTap_(stepsFromEnd) {
  var er = fieldPlay.endedReplay;
  if (!er || !er.field) {
    return false;
  }
  var field = er.field;
  var dur = Number(er.duration);
  var rate = Number(er.playbackRate);
  if (!isFinite(rate) || rate <= 0) {
    rate = 1;
  }
  var steps = Number(stepsFromEnd);
  var startAt = 0;
  if (isFinite(steps) && steps >= 1) {
    if (er.silenceRegions && er.silenceRegions.length && isFinite(dur) && dur > 0) {
      startAt = findPrevSilenceStart_(er.silenceRegions, dur, rate, steps);
    } else if (isFinite(dur) && dur > 0) {
      var mediaDelta = getFieldAudioRewindMediaSec_({
        playbackRate: rate,
        duration: dur
      });
      startAt = (dur <= mediaDelta * steps) ? 0 : (dur - mediaDelta * steps);
    }
  }
  playFieldAudio(field, false, { seekToMediaSec: startAt });
  return true;
}

/**
 * 案内の再生を止める。
 * keepPending: 最初の出題はまだ出さない。
 * continueStart: 止めたあと最初の出題へ進む。
 * cancelPending: 最初の出題は出さない。
 * @param {{keepPending?: boolean, continueStart?: boolean, cancelPending?: boolean}} [options]
 * @returns {boolean} 案内待ちの最初の出題を出したとき true
 */
function stopCategoryAnnounce(options) {
  options = options || {};
  categoryAnnounce.generation += 1;
  categoryAnnounce.playKind = null;
  categoryAnnounce.netFetching = false;
  categoryAnnounce.playing = false;
  categoryAnnounce.userPaused = false;
  categoryAnnounce.pendingSeekMediaSec = null;
  categoryAnnounce.sourceAudioData = null;
  releaseCategoryAnnounceAudio_();
  if (typeof audioPrefetch !== 'undefined' && audioPrefetch) {
    audioPrefetch.playBlocked = false;
  }
  var fin = categoryAnnounce.finish;
  categoryAnnounce.finish = null;
  if (typeof fin === 'function') {
    fin('abort');
  }
  var next = null;
  if (!options.keepPending) {
    next = categoryAnnounce.pendingStart;
    categoryAnnounce.pendingStart = null;
  }
  if (typeof refreshAudioLockControls_ === 'function') {
    refreshAudioLockControls_();
  }
  if (options.continueStart && typeof next === 'function') {
    next();
    return true;
  }
  return false;
}

/**
 * 音声DL OFF 時、開始案内・終了案内の進行中ネット取得を止める。
 * 設問番号案内のその場 TTS は止めない。
 */
function stopCategoryGuideNetIfAudioDlOff_() {
  if (typeof isAudioDownloadEnabled === 'function' && isAudioDownloadEnabled()) {
    return;
  }
  if (!categoryAnnounce || !categoryAnnounce.netFetching) {
    return;
  }
  if (categoryAnnounce.playKind === 'index') {
    return;
  }
  stopCategoryAnnounce({ cancelPending: true });
}

/**
 * Mem にあるカテゴリ案内を安定キーで IdB へ書き戻す
 * @param {{categoryNo: *, text: string, voice: string, speed: string, idbId: string}} job
 * @param {function(boolean): void} [onDone]
 */
function ensureCategoryGuidePersistedToIdb_(job, onDone) {
  var done = typeof onDone === 'function' ? onDone : function() {};
  if (!job || !job.idbId) {
    done(false);
    return;
  }
  if (isCategoryGuideIdbCurrent_(job.categoryNo, job.text, job.voice, job.speed)) {
    done(true);
    return;
  }
  var mem = getCachedAudio(job.text, job.voice, job.speed);
  var audioData = mem && mem.audioData ? mem.audioData : null;
  if (!audioData || !audioData.audioContent) {
    done(false);
    return;
  }
  var persistHash = audioData.textHash || hashText(job.text + '_' + job.voice + '_' + job.speed);
  putAudioIdbRecord({
    id: job.idbId,
    audioContent: audioData.audioContent,
    timestamp: audioData.timestamp || Date.now(),
    textHash: persistHash,
    byteLength: String(audioData.audioContent || '').length,
    categoryNo: job.categoryNo != null ? String(job.categoryNo) : ''
  }, function(ok) {
    if (ok) {
      noteAudioIdbHash_(job.idbId, persistHash);
      noteCategoryGuideCached_(job.idbId);
    }
    done(ok);
  });
}

/**
 * IdB のカテゴリ案内を Mem に載せる（安定キー優先、旧本文キーも可）
 * @param {string|number} categoryNo
 * @param {string} text
 * @param {string} voice
 * @param {string} speed
 * @param {function({audioData: Object, source: string}|null): void} onDone
 */
function getCategoryGuideFromIdb_(categoryNo, text, voice, speed, onDone) {
  var done = typeof onDone === 'function' ? onDone : function() {};
  var v = voice || AUDIO_VOICE_DEFAULT;
  var sp = speed || AUDIO_SPEED_FIXED;
  var phrase = normalizeTextForTTS(text || '');
  var stableId = categoryGuideIdbId_(categoryNo, v, sp);
  var mem = getCachedAudio(phrase, v, sp);
  if (mem) {
    done(mem);
    return;
  }
  getAudioIdbRecord(stableId, function(record) {
    var cacheKey = phrase + '_' + v + '_' + sp;
    var expectedHash = hashText(cacheKey);
    // 本文が変わった旧案内（例: 日本語枠→英語枠）は安定キーでも破棄
    if (record && record.audioContent && record.textHash && record.textHash === expectedHash) {
      var audioData = {
        audioContent: record.audioContent,
        timestamp: record.timestamp || Date.now(),
        textHash: record.textHash
      };
      ensureMp3BlobOnAudioData(audioData);
      if (phrase) {
        audioCache[cacheKey] = audioData;
      }
      noteAudioIdbHash_(stableId, record.textHash);
      done({ audioData: audioData, source: 'indexedDB' });
      return;
    }
    getCachedAudioFromIdb(phrase, v, sp, function(legacy) {
      if (legacy && legacy.audioData && legacy.audioData.audioContent) {
        putAudioIdbRecord({
          id: stableId,
          audioContent: legacy.audioData.audioContent,
          timestamp: legacy.audioData.timestamp || Date.now(),
          textHash: legacy.audioData.textHash || hashText(phrase + '_' + v + '_' + sp),
          byteLength: String(legacy.audioData.audioContent || '').length,
          categoryNo: String(categoryNo)
        }, function(ok) {
          if (ok) {
            noteAudioIdbHash_(stableId, legacy.audioData.textHash || hashText(phrase + '_' + v + '_' + sp));
            noteCategoryGuideCached_(stableId);
          }
        });
      }
      done(legacy);
    });
  });
}

/**
 * 案内を Mem に置き、IdB put 成功後に揃いフラグを立てる（安定キー）。
 * @param {string} text
 * @param {string} audioContent
 * @param {string} voiceGender
 * @param {string} speed
 * @param {string|number} [categoryNo]
 * @returns {Object}
 */
function rememberCategoryGuideAudio_(text, audioContent, voiceGender, speed, categoryNo) {
  var normalizedText = normalizeTextForTTS(text);
  var cacheKey = normalizedText + '_' + (voiceGender || AUDIO_VOICE_DEFAULT) + '_' + (speed || AUDIO_SPEED_FIXED);
  var audioData = {
    audioContent: audioContent,
    timestamp: Date.now(),
    textHash: hashText(cacheKey)
  };
  ensureMp3BlobOnAudioData(audioData);
  audioCache[cacheKey] = audioData;
  var idbId = (categoryNo != null && String(categoryNo) !== '')
    ? categoryGuideIdbId_(categoryNo, voiceGender, speed)
    : audioIdbRecordId(cacheKey);
  putAudioIdbRecord({
    id: idbId,
    audioContent: audioContent,
    timestamp: audioData.timestamp,
    textHash: audioData.textHash,
    byteLength: String(audioContent || '').length,
    categoryNo: categoryNo != null ? String(categoryNo) : ''
  }, function(ok) {
    if (ok) {
      noteAudioIdbHash_(idbId, audioData.textHash);
      noteCategoryGuideCached_(idbId);
    }
  });
  return audioData;
}

function saveCategoryGuideDriveAudio_(categoryNo, audioContent, voiceGender, speed, text) {
  if (!isAudioDownloadEnabled()) {
    return;
  }
  if (!audioContent || !googleAuth.email || categoryNo == null || String(categoryNo) === '') {
    return;
  }
  try {
    var params = new URLSearchParams();
    params.append('action', 'saveDriveAudio');
    params.append('field', 'category');
    params.append('categoryNo', String(categoryNo));
    params.append('voiceGender', voiceGender || AUDIO_VOICE_DEFAULT);
    params.append('speed', speed || AUDIO_SPEED_FIXED);
    params.append('text', text || '');
    params.append('audioContent', audioContent);
    appendAuthParams(params);
    params.append('referer', window.location.origin || '');
    postGasJson(params).catch(function() {});
  } catch (e) {
    // 保存に失敗しても再生は続ける
  }
}

function deleteCategoryGuideAudio_(categoryNo) {
  if (categoryNo == null || String(categoryNo) === '' || !googleAuth.email) {
    return;
  }
  try {
    var params = new URLSearchParams();
    params.append('action', 'deleteDriveAudio');
    params.append('field', 'category');
    params.append('categoryNo', String(categoryNo));
    appendAuthParams(params);
    params.append('referer', window.location.origin || '');
    postGasJson(params).catch(function() {});
  } catch (e) {
    // 削除に失敗しても学習は続ける
  }
}

function startCategoryAnnouncePlayback_(audioData, gen, finish) {
  if (gen !== categoryAnnounce.generation) {
    return;
  }
  categoryAnnounce.netFetching = false;
  kickPcmAudioContext_();
  var token = { kind: 'pending', gen: gen };
  categoryAnnounce.audio = token;
  if (categoryAnnounce.editPlaying && typeof syncAddStudyItemEditorUi === 'function') {
    syncAddStudyItemEditorUi();
  }
  // 案内・「終わり」は常に実再生 2.0（普通）
  var guideRate = typeof getAudioGuidePlaybackRate_ === 'function'
    ? getAudioGuidePlaybackRate_()
    : (typeof AUDIO_PLAYBACK_RATE_FACTOR === 'number' ? AUDIO_PLAYBACK_RATE_FACTOR : 2);
  try {
    var slowBlob = ensureMp3BlobOnAudioData(audioData);
    if (!slowBlob) {
      throw new Error('empty audio');
    }
    var htmlHandle = playHtmlAudioBlob_(slowBlob, guideRate, {
      onEnded: function() {
        if (categoryAnnounce.audio !== htmlHandle) {
          return;
        }
        rememberCategoryAnnounceEndedReplay_(htmlHandle);
        categoryAnnounce.audio = null;
        finish('ended');
      },
      onError: function() {
        if (gen !== categoryAnnounce.generation) {
          return;
        }
        if (categoryAnnounce.audio !== htmlHandle && categoryAnnounce.audio !== token) {
          return;
        }
        categoryAnnounce.audio = null;
        finish('fail');
      }
    });
    if (gen !== categoryAnnounce.generation || categoryAnnounce.audio !== token) {
      stopPcmPlayback_(htmlHandle);
      return;
    }
    categoryAnnounce.audio = htmlHandle;
    htmlHandle.sourceAudioData = audioData;
    htmlHandle.gateVolume = 1;
    if (audioData && audioData.silenceRegions) {
      htmlHandle.silenceRegions = audioData.silenceRegions;
    }
    categoryAnnounce.sourceAudioData = audioData;
    applyPendingCategoryAnnounceSeek_(htmlHandle);
  } catch (eHtml) {
    if (gen !== categoryAnnounce.generation || categoryAnnounce.audio !== token) {
      return;
    }
    categoryAnnounce.audio = null;
    finish('fail');
  }
}

function fetchCategoryGuideFromNet_(phrase, categoryNo, voice, speed, gen, options, finish) {
  if (typeof audioPrefetch !== 'undefined' && audioPrefetch) {
    audioPrefetch.playBlocked = true;
  }
  var isEndPhrase = options && options.kind === 'end';
  var isIndexPhrase = options && options.kind === 'index';
  var isBodyKeyPhrase = isEndPhrase || isIndexPhrase;
  function abortGuideNetIfOff_() {
    if (isIndexPhrase || isAudioDownloadEnabled()) {
      return false;
    }
    if (gen !== categoryAnnounce.generation) {
      return true;
    }
    finish(options.forEdit ? 'fail' : 'skip');
    return true;
  }
  if (abortGuideNetIfOff_()) {
    return;
  }
  categoryAnnounce.netFetching = true;
  function useContent(audioContent, fromDrive) {
    if (gen !== categoryAnnounce.generation) {
      return;
    }
    categoryAnnounce.netFetching = false;
    if (!audioContent) {
      finish('fail');
      return;
    }
    // 「終わり」・設問番号は案内安定キー cg_ に書かない（本文キーの Mem／IdB のみ）
    var audioData = isBodyKeyPhrase
      ? saveAudioToCache(phrase, audioContent, voice, speed)
      : rememberCategoryGuideAudio_(phrase, audioContent, voice, speed, categoryNo);
    if (!isBodyKeyPhrase && options.saveDrive && !fromDrive) {
      saveCategoryGuideDriveAudio_(categoryNo, audioContent, voice, speed, phrase);
    }
    if (options.silent) {
      finish('ended');
      return;
    }
    startCategoryAnnouncePlayback_(audioData, gen, finish);
  }
  function tts() {
    if (abortGuideNetIfOff_()) {
      return;
    }
    var params = new URLSearchParams();
    params.append('text', phrase);
    params.append('voiceGender', voice);
    params.append('speed', speed);
    appendAuthParams(params);
    params.append('referer', window.location.origin || '');
    postGasJson(params).then(function(data) {
      if (gen !== categoryAnnounce.generation) {
        return;
      }
      if (data && data.success && data.audioContent) {
        useContent(data.audioContent);
        return;
      }
      finish('fail', data && data.error ? String(data.error) : '');
    }).catch(function(error) {
      if (gen === categoryAnnounce.generation) {
        finish('fail', error && error.message ? String(error.message) : '');
      }
    });
  }
  // 英語枠案内は旧日本語 Drive を読まず TTS（成功後 saveDrive で上書き）
  if (options.forceRefresh || !options.saveDrive || isEnglishCategoryGuidePhrase_(phrase)) {
    tts();
    return;
  }
  var params = new URLSearchParams();
  params.append('action', 'getDriveAudio');
  params.append('field', 'category');
  params.append('categoryNo', String(categoryNo));
  params.append('voiceGender', voice);
  params.append('speed', speed);
  appendAuthParams(params);
  params.append('referer', window.location.origin || '');
  postGasJson(params).then(function(data) {
    if (gen !== categoryAnnounce.generation) {
      return;
    }
    if (data && data.success && data.found && data.audioContent) {
      useContent(data.audioContent, true);
      return;
    }
    tts();
  }).catch(function() {
    if (gen === categoryAnnounce.generation) {
      tts();
    }
  });
}

/**
 * カテゴリ案内／「終わり」を再生する。
 * kind:'end'|'index' は案内安定キー cg_ を使わず、本文キーの Mem／IdB／TTS のみ。
 * @param {string} text
 * @param {string|number} categoryNo
 * @param {{kind?: 'guide'|'end'|'index', saveDrive?: boolean, silent?: boolean, forceRefresh?: boolean, markHeard?: boolean, forEdit?: boolean, onDone?: function(string): void}} [options]
 */
function playCategoryPhrase_(text, categoryNo, options) {
  options = options || {};
  var phrase = normalizeTextForTTS(text || '');
  var done = typeof options.onDone === 'function' ? options.onDone : function() {};
  var isEndPhrase = options.kind === 'end';
  var isIndexPhrase = options.kind === 'index';
  var isBodyKeyPhrase = isEndPhrase || isIndexPhrase;
  if (!phrase || categoryNo == null || String(categoryNo) === '' || phrase.length > TTS_TEXT_MAX_LENGTH) {
    done('skip');
    return;
  }
  if (!options.forEdit && !options.silent &&
      !(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    done('skip');
    return;
  }
  if (categoryAnnounce.finish || categoryAnnounce.audio || categoryAnnounce.playing) {
    stopCategoryAnnounce({ cancelPending: true });
  }
  categoryAnnounce.playKind = isEndPhrase ? 'end' : (isIndexPhrase ? 'index' : 'guide');
  categoryAnnounce.playing = !options.silent;
  categoryAnnounce.userPaused = false;
  categoryAnnounce.lastPlay = {
    text: phrase,
    categoryNo: categoryNo,
    kind: categoryAnnounce.playKind,
    saveDrive: !!options.saveDrive,
    markHeard: !!options.markHeard
  };
  if (!options.keepEndedReplay) {
    categoryAnnounce.endedReplay = null;
  }
  stopCurrentAudioPlayback({
    keepCategoryAnnounce: true,
    skipButtonUpdate: true,
    keepAddStudyAudioBusy: true
  });
  releaseCategoryAnnounceAudio_();
  var gen = ++categoryAnnounce.generation;
  if (typeof refreshAudioLockControls_ === 'function') {
    refreshAudioLockControls_();
  }
  var voice = (typeof getAudioVoice === 'function') ? getAudioVoice('question') : AUDIO_VOICE_DEFAULT;
  var speed = AUDIO_SPEED_FIXED;
  var settled = false;
  if (options.forEdit) {
    addStudy.audioBusy = true;
    addStudy.audioPlayId = String(categoryNo);
    addStudy.audioPlayField = 'category';
    categoryAnnounce.editPlaying = true;
    if (typeof syncAddStudyItemEditorUi === 'function') {
      syncAddStudyItemEditorUi();
    }
    if (typeof refreshAddStudyListPlayButtons === 'function') {
      refreshAddStudyListPlayButtons();
    }
  }
  if (typeof options.pendingStart === 'function') {
    categoryAnnounce.pendingStart = options.pendingStart;
  }
  function finish(reason, detail) {
    if (settled) {
      return;
    }
    if (reason !== 'abort' && gen !== categoryAnnounce.generation) {
      return;
    }
    settled = true;
    if (categoryAnnounce.finish === finish) {
      categoryAnnounce.finish = null;
    }
    if (typeof audioPrefetch !== 'undefined' && audioPrefetch) {
      audioPrefetch.playBlocked = false;
    }
    if (options.forEdit) {
      categoryAnnounce.editPlaying = false;
      if (typeof clearAddStudyAudioBusy_ === 'function') {
        clearAddStudyAudioBusy_();
      }
    }
    if (reason === 'fail' && options.forEdit && typeof setAddStudyItemStatus === 'function') {
      var failMsg = 'カテゴリ名の音声を用意できませんでした。';
      if (detail) {
        failMsg += ' ' + String(detail);
      }
      setAddStudyItemStatus(failMsg, false);
    }
    if (reason === 'ended' && options.markHeard) {
      categoryAnnounce.heard = { no: String(categoryNo), text: phrase };
    }
    if (categoryAnnounce.playKind === 'end' || categoryAnnounce.playKind === 'index' ||
        categoryAnnounce.playKind === 'guide') {
      categoryAnnounce.playKind = null;
    }
    categoryAnnounce.netFetching = false;
    categoryAnnounce.playing = false;
    categoryAnnounce.userPaused = false;
    if (typeof refreshAudioLockControls_ === 'function') {
      refreshAudioLockControls_();
    }
    var next = null;
    if (reason !== 'abort') {
      next = categoryAnnounce.pendingStart;
      categoryAnnounce.pendingStart = null;
    }
    done(reason);
    if (typeof next === 'function') {
      next();
    }
  }
  categoryAnnounce.finish = finish;
  function begin() {
    if (gen !== categoryAnnounce.generation) {
      return;
    }
    if (typeof uiSfx !== 'undefined' && uiSfx.clickPlaying && typeof runAfterUiClickSfx === 'function') {
      runAfterUiClickSfx(begin);
      return;
    }
    if (!options.forceRefresh) {
      var mem = getCachedAudio(phrase, voice, speed);
      if (mem && mem.audioData) {
        if (options.silent) {
          finish('ended');
          return;
        }
        startCategoryAnnouncePlayback_(mem.audioData, gen, finish);
        return;
      }
    }
    function afterIdb(idbResult) {
      if (gen !== categoryAnnounce.generation) {
        return;
      }
      if (!options.forceRefresh && idbResult && idbResult.audioData) {
        if (options.silent) {
          finish('ended');
          return;
        }
        startCategoryAnnouncePlayback_(idbResult.audioData, gen, finish);
        return;
      }
      // 設問番号は音声DL OFF でもその場 TTS。開始案内・終了案内はネット取得せず案内する
      if (!isAudioDownloadEnabled() && !isIndexPhrase) {
        if (!options.silent) {
          notifyAudioDownloadRequired_();
        }
        finish(options.forEdit ? 'fail' : 'skip');
        return;
      }
      fetchCategoryGuideFromNet_(phrase, categoryNo, voice, speed, gen, options, finish);
    }
    if (options.forceRefresh) {
      afterIdb(null);
      return;
    }
    if (isBodyKeyPhrase) {
      // 終了案内・設問番号は cg_（案内全文）を読まない
      getCachedAudioFromIdb(phrase, voice, speed, afterIdb);
      return;
    }
    getCategoryGuideFromIdb_(categoryNo, phrase, voice, speed, afterIdb);
  }
  begin();
}

/**
 * カテゴリ案内の操作待ち中か
 * @returns {boolean}
 */
function isCategoryGuideAwaitingAdvance() {
  return !!categoryAnnounce.awaitingAdvance;
}

/**
 * 案内待ち UI（Title／Next）を反映
 */
function syncCategoryGuideWaitUi_() {
  if (typeof updateNavAnswerButton === 'function') {
    updateNavAnswerButton();
  }
  if (typeof updateFieldPlayButtons === 'function') {
    updateFieldPlayButtons();
  }
  if (typeof updatePlusButton === 'function') {
    updatePlusButton();
  }
  if (typeof updateHomeButton === 'function') {
    updateHomeButton();
  }
}

/**
 * 案内待ちに入る（聞き直し機会のため、直前に聞いた案内でも待つ）
 * @param {Object|null} cat
 * @param {function(): void} showFirst
 */
function enterCategoryGuideWait_(cat, showFirst) {
  clearCompletionAnnounceReplay_();
  categoryAnnounce.awaitingAdvance = true;
  categoryAnnounce.waitShowFirst = typeof showFirst === 'function' ? showFirst : null;
  categoryAnnounce.waitCategoryNo = cat && cat.no != null ? cat.no : null;
  categoryAnnounce.pendingStart = null;
  if (typeof hideStudyFieldsForCategoryGuideWait_ === 'function') {
    hideStudyFieldsForCategoryGuideWait_();
  }
  syncCategoryGuideWaitUi_();
}

/**
 * 案内待ちを解除して1問目へ
 */
function advanceFromCategoryGuideWait_() {
  if (!categoryAnnounce.awaitingAdvance) {
    return;
  }
  // 開始案内の再生中は進めない（タップロックと一致）
  if (categoryAnnounce.playing ||
      (typeof isCategoryAnnouncePlaying_ === 'function' && isCategoryAnnouncePlaying_())) {
    return;
  }
  stopCategoryAnnounce({ cancelPending: true });
  var show = categoryAnnounce.waitShowFirst;
  categoryAnnounce.awaitingAdvance = false;
  categoryAnnounce.waitShowFirst = null;
  categoryAnnounce.waitCategoryNo = null;
  categoryAnnounce.heard = null;
  if (typeof showStudyFieldsAfterCategoryGuideWait_ === 'function') {
    showStudyFieldsAfterCategoryGuideWait_();
  }
  syncCategoryGuideWaitUi_();
  if (typeof show === 'function') {
    show();
  }
}

/**
 * 案内待ち中の Title 聞き直し
 * @param {boolean} [forceRefresh]
 */
function replayCategoryGuideFromWait_(forceRefresh) {
  if (!categoryAnnounce.awaitingAdvance) {
    return;
  }
  if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    return;
  }
  var cat = findCatalogCategory_(categoryAnnounce.waitCategoryNo);
  var text = buildCategoryGuideText_(cat);
  if (!cat || !text) {
    return;
  }
  playCategoryPhrase_(text, cat.no, {
    saveDrive: true,
    markHeard: true,
    forceRefresh: !!forceRefresh
  });
}

/**
 * HOME 等で案内待ちを破棄
 */
function clearCategoryGuideWait_() {
  if (!categoryAnnounce.awaitingAdvance) {
    return;
  }
  stopCategoryAnnounce({ cancelPending: true });
  categoryAnnounce.awaitingAdvance = false;
  categoryAnnounce.waitShowFirst = null;
  categoryAnnounce.waitCategoryNo = null;
  if (typeof showStudyFieldsAfterCategoryGuideWait_ === 'function') {
    showStudyFieldsAfterCategoryGuideWait_();
  }
  syncCategoryGuideWaitUi_();
}

/**
 * 完了画面の「終わり／着地タイトル」聞き直しが有効か
 * @returns {boolean}
 */
function isCompletionAnnounceReplayUiActive() {
  return !!(typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done) &&
    !!categoryAnnounce.completionReplayKind;
}

function isCompletionAnnounceReplayActive() {
  return isCompletionAnnounceReplayUiActive() &&
    (typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn());
}

function clearStartGuideHeard_() {
  if (typeof categoryAnnounce !== 'undefined' && categoryAnnounce) {
    categoryAnnounce.heard = null;
  }
}

/**
 * 完了画面の聞き直し UI を反映
 */
function syncCompletionAnnounceReplayUi_() {
  if (typeof updateFieldPlayButtons === 'function') {
    updateFieldPlayButtons();
  }
}

/**
 * 完了画面の聞き直しを開始／更新する
 * @param {'end'|'title'} kind
 * @param {string|number|null|undefined} categoryNo
 */
function setCompletionAnnounceReplay_(kind, categoryNo) {
  if (!studyEnd || !studyEnd.done || (kind !== 'end' && kind !== 'title') ||
      categoryNo == null || String(categoryNo) === '') {
    clearCompletionAnnounceReplay_();
    return;
  }
  categoryAnnounce.completionReplayKind = kind;
  categoryAnnounce.completionReplayCategoryNo = categoryNo;
  syncCompletionAnnounceReplayUi_();
}

/**
 * End 直後：「名前、終わり」の聞き直しを有効化
 */
function enterCompletionEndAnnounceReplay_() {
  if (!studyEnd || !studyEnd.done) {
    return;
  }
  var catNo = studyEnd.categoryNo != null ? studyEnd.categoryNo : categoryCatalog.no;
  setCompletionAnnounceReplay_('end', catNo);
}

/**
 * 完了画面の表示カテゴリに合わせて聞き直し種別を更新する
 */
function refreshCompletionAnnounceReplayForBrowse_() {
  if (!studyEnd || !studyEnd.done) {
    clearCompletionAnnounceReplay_();
    return;
  }
  var shownNo = categoryCatalog && categoryCatalog.no != null ? categoryCatalog.no : null;
  if (shownNo == null || String(shownNo) === '') {
    clearCompletionAnnounceReplay_();
    return;
  }
  if (studyEnd.categoryNo != null && String(shownNo) === String(studyEnd.categoryNo)) {
    setCompletionAnnounceReplay_('end', studyEnd.categoryNo);
    return;
  }
  setCompletionAnnounceReplay_('title', shownNo);
}

/**
 * 完了画面の聞き直しを解除
 */
function clearCompletionAnnounceReplay_() {
  if (!categoryAnnounce.completionReplayKind && categoryAnnounce.completionReplayCategoryNo == null) {
    return;
  }
  categoryAnnounce.completionReplayKind = null;
  categoryAnnounce.completionReplayCategoryNo = null;
  syncCompletionAnnounceReplayUi_();
}

/**
 * 完了画面：終わり／着地タイトルの聞き直し
 * @param {boolean} [forceRefresh]
 */
function replayCompletionAnnounce_(forceRefresh) {
  if (!isCompletionAnnounceReplayActive()) {
    return;
  }
  var cat = findCatalogCategory_(categoryAnnounce.completionReplayCategoryNo);
  if (!cat) {
    return;
  }
  if (categoryAnnounce.completionReplayKind === 'end') {
    playCategoryEndAnnouncement_(cat, { forceRefresh: !!forceRefresh });
    return;
  }
  var text = buildCategoryGuideText_(cat);
  if (!text) {
    return;
  }
  playCategoryPhrase_(text, cat.no, {
    saveDrive: true,
    markHeard: true,
    forceRefresh: !!forceRefresh
  });
}

/**
 * 同じ開始案内を直前に最後まで聞き終えているか
 * @param {Object|null} cat
 * @param {string} text
 * @returns {boolean}
 */
function wasStartGuideFullyHeard_(cat, text) {
  if (!cat || !categoryAnnounce.heard) {
    return false;
  }
  var phrase = normalizeTextForTTS(text || '');
  if (!phrase) {
    return false;
  }
  return String(categoryAnnounce.heard.no) === String(cat.no) &&
    String(categoryAnnounce.heard.text) === phrase;
}

/**
 * 効果音のあと、開始案内の行き先を表の当該行に合わせる。
 * 両方オンかつ聞き済み：TOP は再再生せず L2 待ち。L11／L12／Retry は設問番号案内へ。
 * どちらかオフなら開始案内も待ちもせず1問目へ。
 * @param {Object|null} cat
 * @param {function(): void} showFirst
 */
function playCategoryGuideThen_(cat, showFirst) {
  var show = typeof showFirst === 'function' ? showFirst : function() {};
  if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    show();
    return;
  }
  var text = buildCategoryGuideText_(cat);
  if (!cat || !text) {
    show();
    return;
  }
  var path = (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.startGuidePath)
    ? studyEnd.startGuidePath
    : 'top';
  var heard = wasStartGuideFullyHeard_(cat, text);
  // L11、または L12／Retry で聞き済み：開始案内は再再生せず設問番号案内へ
  if (path === 'l11' || ((path === 'l12' || path === 'retry') && heard)) {
    categoryAnnounce.heard = null;
    show();
    return;
  }
  // TOP で開始案内を聞き済み：再再生せず L2 待ち
  if (path === 'top' && heard) {
    enterCategoryGuideWait_(cat, show);
    return;
  }
  enterCategoryGuideWait_(cat, show);
  playCategoryPhrase_(text, cat.no, {
    saveDrive: true,
    markHeard: true
  });
}

function announceLandedCategoryGuide_() {
  if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    return;
  }
  var cat = findCatalogCategory_(categoryCatalog.no);
  var text = buildCategoryGuideText_(cat);
  if (!cat || !text) {
    return;
  }
  playCategoryPhrase_(text, cat.no, { saveDrive: true, markHeard: true });
}

function playTopCategoryGuideFromSingleClick_() {
  var screen1 = dom.screen1;
  if (!screen1 || !screen1.classList.contains('active')) {
    return;
  }
  if (!(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    return;
  }
  announceLandedCategoryGuide_();
}

/**
 * @param {Object|null} cat
 * @param {{forceRefresh?: boolean}} [options]
 */
function playCategoryEndAnnouncement_(cat, options) {
  options = options || {};
  if (!options.forEdit &&
      !(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn())) {
    return;
  }
  var text = buildCategoryEndText_(cat);
  if (!cat || !text) {
    return;
  }
  playCategoryPhrase_(text, cat.no, {
    kind: 'end',
    saveDrive: false,
    markHeard: false,
    forceRefresh: !!options.forceRefresh
  });
}

function prepareCategoryGuideAudio_(cat, onDone) {
  var text = buildCategoryGuideText_(cat);
  if (!cat || !text) {
    if (typeof onDone === 'function') {
      onDone();
    }
    return;
  }
  playCategoryPhrase_(text, cat.no, {
    saveDrive: true,
    silent: true,
    onDone: function() {
      if (typeof onDone === 'function') {
        onDone();
      }
    }
  });
}

function playSavedCategoryGuide_(forceRefresh) {
  if (typeof isAddStudyItemRenameVisible === 'function' && !isAddStudyItemRenameVisible()) {
    return;
  }
  var select = dom.addStudyItemCategorySelect;
  var categoryNo = select ? String(select.value || '') : '';
  var cat = findCatalogCategory_(categoryNo);
  var text = buildCategoryGuideText_(cat);
  if (!cat || !text) {
    return;
  }
  if (!forceRefresh && addStudy.audioBusy && addStudy.audioPlayField === 'category') {
    stopCategoryAnnounce({ cancelPending: true });
    return;
  }
  playCategoryPhrase_(text, cat.no, {
    saveDrive: true,
    markHeard: true,
    forEdit: true,
    forceRefresh: !!forceRefresh
  });
}
