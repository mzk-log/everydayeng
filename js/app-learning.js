/**
 * Start 時点で学習対象になる問題一覧（categoryCatalog.items はまだ変えない）
 * @returns {Object[]}
 */
function getItemsForStartLearning() {
  if (!categoryCatalog.items || categoryCatalog.items.length === 0) {
    return [];
  }
  var filtered;
  if (questionList.selected.length === 0) {
    filtered = categoryCatalog.items.slice();
  } else {
    filtered = [];
    var selected = questionList.selected.slice().sort(function(a, b) { return a - b; });
    selected.forEach(function(index) {
      if (index >= 0 && index < categoryCatalog.items.length) {
        filtered.push(categoryCatalog.items[index]);
      }
    });
    if (filtered.length === 0) {
      filtered = categoryCatalog.items.slice();
    }
  }
  if (typeof applyResumeAfterIdToStartItems_ === 'function') {
    filtered = applyResumeAfterIdToStartItems_(filtered);
  }
  if (typeof filterItemsForAudioDownloadMode === 'function') {
    return filterItemsForAudioDownloadMode(filtered);
  }
  return filtered;
}

/**
 * Start 前準備の waiting ループ音を止める
 */
function clearStartPrepareWaitingSfx_() {
  if (typeof stopStartPrepareWaitingSfx === 'function') {
    stopStartPrepareWaitingSfx();
  }
}

/**
 * 準備中は waiting.mp3 を控え目にフェードアウトループ
 */
function armStartPrepareWaitingSfx_() {
  if (typeof startStartPrepareWaitingSfx === 'function') {
    startStartPrepareWaitingSfx();
  }
}

/**
 * Start 前準備の進捗1系統を status／bar／count に反映
 * @param {HTMLElement|null} status
 * @param {HTMLElement|null} bar
 * @param {HTMLElement|null} countEl
 * @param {boolean} busy
 * @param {number} ratio
 * @param {number} done
 * @param {number} total
 */
function applyStartPrepareProgressToUi_(status, bar, countEl, busy, ratio, done, total) {
  if (status) {
    status.hidden = !busy;
    status.setAttribute('aria-hidden', busy ? 'false' : 'true');
  }
  if (bar) {
    bar.style.width = busy ? (Math.round(ratio * 100) + '%') : '0%';
  }
  if (countEl) {
    countEl.textContent = busy && total > 0 ? (done + '/' + total) : '0/0';
  }
}

/**
 * Start 前準備の画面表示（TOP バー＋学習／完了ナビ上バー＋中央ボタン）
 */
function syncStartAudioPrepareUi() {
  var busy = !!startAudioPrepare.busy;
  var startButton = dom.startButton;
  var total = 0;
  var done = 0;
  if (busy && typeof getCategoryPrepProgressCounts_ === 'function') {
    var prepCat = (typeof findCategoryByNo === 'function' && categoryCatalog.no != null)
      ? findCategoryByNo(categoryCatalog.no)
      : null;
    var prep = getCategoryPrepProgressCounts_(prepCat);
    done = prep && prep.ready ? prep.ready : 0;
    total = prep && prep.target ? prep.target : 0;
  } else {
    total = studyAudioPrepare.progressActive ? (studyAudioPrepare.progressTotal || 0) : 0;
    done = studyAudioPrepare.progressActive ? (studyAudioPrepare.progressDone || 0) : 0;
  }
  if (done > total) {
    done = total;
  }
  var ratio = total > 0 ? (done / total) : 0;

  applyStartPrepareProgressToUi_(
    dom.startPrepareStatus,
    dom.startPrepareProgressBar,
    dom.startPrepareCount,
    busy,
    ratio,
    done,
    total
  );
  applyStartPrepareProgressToUi_(
    dom.learningPrepareStatus,
    dom.learningPrepareProgressBar,
    dom.learningPrepareCount,
    busy,
    ratio,
    done,
    total
  );
  // 準備中も START／Start 文言はそのまま（無効化は updateStartButtonEnabled。進捗はバー側）
  if (startButton && startButton.textContent === '準備中...') {
    startButton.textContent = startAudioPrepare.buttonLabel || 'START';
  }
  if (typeof updateNavAnswerButton === 'function') {
    updateNavAnswerButton();
  }
  if (typeof updateStartButtonEnabled === 'function') {
    updateStartButtonEnabled();
  }
  if (typeof updatePlusButton === 'function') {
    updatePlusButton();
  }
  if (typeof updateFieldPlayButtons === 'function') {
    updateFieldPlayButtons();
  }
  if (typeof updateListNavButtons === 'function') {
    updateListNavButtons();
  }
  if (typeof setLearningCategorySelectDisabled === 'function' &&
      typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done) {
    setLearningCategorySelectDisabled(busy);
  }
  if (typeof updateHomeButton === 'function') {
    updateHomeButton();
  }
  if (typeof refreshAdvanceNavControls === 'function') {
    refreshAdvanceNavControls();
  }
}

/**
 * 学習開始の直前に start 効果音を鳴らしてから進む
 * @param {function(): void} thenFn
 */
function playStartSfxThenStartLearning_(thenFn) {
  var go = typeof thenFn === 'function' ? thenFn : startLearning;
  if (typeof playStartSfxThen === 'function') {
    playStartSfxThen(go);
    return;
  }
  go();
}

/**
 * 不足音声を準備してから学習開始（画面を見ない運用向け。警告に頼らない）
 * @param {{playStartIfNoPrepare?: boolean, afterPrepare?: string}} [options]
 *   playStartIfNoPrepare: 準備不要時も start を鳴らす（TOP／完了 Start）。Plus 再学習は false
 *   afterPrepare: 'l10' なら学習開始せず次カテゴリの開始案内へ
 */
function startLearningAfterAudioPrepare(options) {
  if (startAudioPrepare.busy) {
    return;
  }
  options = options || {};
  var playStartIfNoPrepare = !!options.playStartIfNoPrepare;
  var afterPrepare = options.afterPrepare || '';
  if (!categoryCatalog.items || categoryCatalog.items.length === 0) {
    showError('学習できる問題がありません。Categoryを選び直すか、音声DLを確認してください。');
    return;
  }
  var items = getItemsForStartLearning();
  if (afterPrepare === 'l10' && categoryCatalog.items && categoryCatalog.items.length) {
    items = categoryCatalog.items.slice();
  }
  // 準備・完成判定はカテゴリ全問。学習開始の出題は選択／再開の items のまま
  var prepareItems = items;
  if (categoryCatalog.no != null && typeof getCategoryStudyItemsSorted_ === 'function') {
    var allCatItems = getCategoryStudyItemsSorted_(categoryCatalog.no);
    if (allCatItems && allCatItems.length) {
      prepareItems = allCatItems;
    } else if (categoryCatalog.items && categoryCatalog.items.length) {
      prepareItems = categoryCatalog.items.slice();
    }
  } else if (categoryCatalog.items && categoryCatalog.items.length) {
    prepareItems = categoryCatalog.items.slice();
  }
  var dlOff = typeof isAudioDownloadEnabled === 'function' && !isAudioDownloadEnabled();
  // OFF で今のカテゴリが未完成だと items が空になり得る → A1 判定へ進める
  if (!items.length && !dlOff) {
    showError('学習できる問題がありません。Categoryを選び直すか、音声DLを確認してください。');
    return;
  }
  var prepareGen = null;

  function isStartGateCancelled_() {
    return prepareGen != null && prepareGen !== startAudioPrepare.sessionGen;
  }

  function ensureStartPrepareGateUp_() {
    if (startAudioPrepare.busy) {
      if (prepareGen == null) {
        prepareGen = startAudioPrepare.sessionGen;
      }
      return;
    }
    startAudioPrepare.sessionGen = (startAudioPrepare.sessionGen || 0) + 1;
    prepareGen = startAudioPrepare.sessionGen;
    startAudioPrepare.busy = true;
    startAudioPrepare.afterPrepare = afterPrepare;
    syncStartAudioPrepareUi();
    armStartPrepareWaitingSfx_();
  }

  function clearStartPrepareGateUi_() {
    if (typeof stopStartPrepareWaitingSfx === 'function') {
      stopStartPrepareWaitingSfx({ immediate: true });
    }
    if (startAudioPrepare.busy) {
      startAudioPrepare.busy = false;
      startAudioPrepare.afterPrepare = '';
      syncStartAudioPrepareUi();
    }
  }

  function beginAfterIdbSync() {
    if (isStartGateCancelled_()) {
      return;
    }
    var currentCat = (typeof findCategoryByNo === 'function' && categoryCatalog.no != null)
      ? findCategoryByNo(categoryCatalog.no)
      : null;

    // 音声ダウンロード OFF：ネット準備せずセット完成カテゴリのみ
    if (dlOff) {
      function failOffNoSet_() {
        clearStartPrepareGateUi_();
        if (typeof playLostSfx === 'function') {
          playLostSfx(3);
        }
        showError('端末に学習セットが揃ったカテゴリがありません。ヘッダーの音声DLをONにして取得してください。');
      }
      if (afterPrepare === 'l10') {
        if (currentCat && typeof isCategoryLearningSetComplete === 'function' &&
            isCategoryLearningSetComplete(currentCat)) {
          clearStartPrepareGateUi_();
          if (typeof finishL9NextAfterPrepare_ === 'function') {
            finishL9NextAfterPrepare_();
          }
          return;
        }
        failOffNoSet_();
        if (typeof restoreL9WaitAfterPrepareFail_ === 'function') {
          restoreL9WaitAfterPrepareFail_();
        }
        return;
      }
      if (currentCat && typeof isCategoryLearningSetComplete === 'function' &&
          isCategoryLearningSetComplete(currentCat)) {
        var localReady = items;
        if (typeof filterItemsForAudioDownloadMode === 'function') {
          localReady = filterItemsForAudioDownloadMode(items);
        }
        if (!localReady.length) {
          failOffNoSet_();
          return;
        }
        clearStartPrepareGateUi_();
        if (isStartGateCancelled_()) {
          return;
        }
        if (afterPrepare === 'l10') {
          if (typeof finishL9NextAfterPrepare_ === 'function') {
            finishL9NextAfterPrepare_();
          }
          return;
        }
        if (playStartIfNoPrepare) {
          playStartSfxThenStartLearning_(startLearning);
        } else {
          startLearning();
        }
        return;
      }
      // A1：表示順で今の次以降のセット完成カテゴリへ切替して開始
      var ordered = (typeof getConfigurableCategories === 'function')
        ? getConfigurableCategories().filter(function(cat) {
          return cat && !isEndCategory(cat) &&
            (typeof isCategoryNoInVisiblePreference !== 'function' ||
              isCategoryNoInVisiblePreference(cat.no));
        })
        : [];
      var startIdx = -1;
      var oi;
      for (oi = 0; oi < ordered.length; oi++) {
        if (currentCat && String(ordered[oi].no) === String(currentCat.no)) {
          startIdx = oi;
          break;
        }
      }
      var found = null;
      for (oi = 1; oi <= ordered.length; oi++) {
        var idx = (startIdx + oi + ordered.length) % ordered.length;
        if (startIdx < 0) {
          idx = (oi - 1) % ordered.length;
        }
        var cand = ordered[idx];
        if (cand && typeof isCategoryLearningSetComplete === 'function' &&
            isCategoryLearningSetComplete(cand)) {
          found = cand;
          break;
        }
      }
      if (!found) {
        failOffNoSet_();
        return;
      }
      // 再入する startLearningAfterAudioPrepare のためゲートを一旦閉じる
      clearStartPrepareGateUi_();
      if (typeof loadCategoryDataAndStartLearning === 'function') {
        loadCategoryDataAndStartLearning(found.no, true);
        return;
      }
      failOffNoSet_();
      return;
    }

    var needsPrepare = false;
    if (currentCat && typeof isCategoryLearningSetComplete === 'function' &&
        !isCategoryLearningSetComplete(currentCat)) {
      needsPrepare = true;
    } else if (typeof getStudyItemMissingAudioFields === 'function') {
      for (var i = 0; i < prepareItems.length; i++) {
        if (getStudyItemMissingAudioFields(prepareItems[i]).length) {
          needsPrepare = true;
          break;
        }
      }
    }
    if (!needsPrepare || typeof prepareStudyItemsAudio !== 'function') {
      clearStartPrepareGateUi_();
      if (isStartGateCancelled_()) {
        return;
      }
      if (afterPrepare === 'l10') {
        if (typeof finishL9NextAfterPrepare_ === 'function') {
          finishL9NextAfterPrepare_();
        }
        return;
      }
      if (playStartIfNoPrepare) {
        playStartSfxThenStartLearning_(startLearning);
      } else {
        startLearning();
      }
      return;
    }
    ensureStartPrepareGateUp_();
    // Start 直前で再集計済みのため、prepare 側の二重走査は避ける
    // （prepare 完了は IdB put 待ち込み。ここでも再集計してから完成判定）
    prepareStudyItemsAudio(prepareItems, function() {
      if (isStartGateCancelled_()) {
        // キャンセル済み：自動 Start しない
        return;
      }
      function finishStartPrepareGate_() {
        if (isStartGateCancelled_()) {
          return;
        }
        clearStartPrepareGateUi_();
        var catAfter = (typeof findCategoryByNo === 'function' && categoryCatalog.no != null)
          ? findCategoryByNo(categoryCatalog.no)
          : currentCat;
        if (catAfter && typeof isCategoryLearningSetComplete === 'function' &&
            !isCategoryLearningSetComplete(catAfter)) {
          if (typeof playLostSfx === 'function') {
            playLostSfx(1);
          }
          showError('音声の準備に失敗しました。再度 START するか、通信環境を確認してください。');
          if (afterPrepare === 'l10' && typeof restoreL9WaitAfterPrepareFail_ === 'function') {
            restoreL9WaitAfterPrepareFail_();
          } else if (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.done &&
              typeof refreshCompletionAnnounceReplayForBrowse_ === 'function') {
            refreshCompletionAnnounceReplayForBrowse_();
          }
          return;
        }
        // 準備あり：学習開始直前に start（押下時は鳴らさない）
        if (afterPrepare === 'l10') {
          if (typeof finishL9NextAfterPrepare_ === 'function') {
            finishL9NextAfterPrepare_();
          }
          return;
        }
        playStartSfxThenStartLearning_(startLearning);
      }
      if (typeof refreshAudioIdbStats === 'function') {
        refreshAudioIdbStats(finishStartPrepareGate_);
        return;
      }
      finishStartPrepareGate_();
    }, { skipIdbRefresh: true });
  }

  // idbIds が古いと不足を見逃して Drv 再生になるため、判定前に IdB を再集計する
  // 直近集計済みなら省略。再集計するときは準備中表示＋waiting を先に出す
  var needIdbRefresh = typeof refreshAudioIdbStats === 'function' &&
    !(typeof isAudioIdbStatsFresh_ === 'function' && isAudioIdbStatsFresh_());
  if (needIdbRefresh) {
    ensureStartPrepareGateUp_();
    refreshAudioIdbStats(function() {
      try {
        if (isStartGateCancelled_()) {
          return;
        }
        beginAfterIdbSync();
      } catch (err) {
        clearStartPrepareGateUi_();
        throw err;
      }
    });
    return;
  }
  beginAfterIdbSync();
}

// 学習開始
function startLearning() {
  if (categoryCatalog.items.length === 0) {
    return;
  }

  sessionRetryPressCountById = {};
  ensureLearningTimeCounterStarted();
  isCategoryTransitionInProgress = false;
  
  // 完了時カテゴリナビ用アイコンを通常（左＝解答再生・右スペーサー）に戻す
  setLearningNavIconsNormal();
  
  // 元のデータを保存
  questionList.original = categoryCatalog.items.slice();
  
  // 選択された問題のみを抽出（未選択時は表示中の全問）。OFF時はローカル揃いのみ
  var filteredData = getItemsForStartLearning();
  if (filteredData.length === 0) {
    return;
  }
  if (typeof hideCompletionListSection === 'function') {
    hideCompletionListSection();
  }
  if (typeof studyEnd !== 'undefined' && studyEnd) {
    studyEnd.categoryNo = null;
    studyEnd.categorySession = false;
  }
  if (typeof clearCompletionAnnounceReplay_ === 'function') {
    clearCompletionAnnounceReplay_();
  }
  if (typeof clearLastQuestionRedoMemory_ === 'function') {
    clearLastQuestionRedoMemory_();
  }
  questionList.selected = [];
  
  // フィルタリングされたデータをcategoryCatalog.itemsに設定
  categoryCatalog.items = filteredData;
  
  // 画面遷移
  var screen1 = dom.screen1;
  var screen2 = dom.screen2;
  if (screen1) screen1.classList.remove('active');
  if (screen2) screen2.classList.add('active');
  refreshLoadDiagUi();
  
  // コンテナのパディングを減らす
  var container = document.querySelector('.container');
  if (container) container.classList.add('learning-mode');

  hideLearningCategorySelect();
  
  // カテゴリ情報を表示
  var currentCategory = dom.currentCategory;
  var selectedCategory = categoryCatalog.list.find(function(cat) {
    return cat.no == categoryCatalog.no;
  });
  if (selectedCategory && currentCategory) {
    currentCategory.classList.remove('is-hidden');
    currentCategory.textContent = formatCategoryOptionText(selectedCategory, {
      breakAfterColon: true
    });
    currentCategory.style.display = 'block';
    currentCategory.style.width = '100%';
    currentCategory.style.maxWidth = '100%';
    currentCategory.style.minWidth = '0';
    currentCategory.style.whiteSpace = 'pre-line';
    currentCategory.style.overflowWrap = 'anywhere';
    currentCategory.style.wordBreak = 'break-word';
    currentCategory.style.overflow = 'visible';
  }
  if (typeof refreshLearningIdbStatusUi === 'function') {
    refreshLearningIdbStatusUi();
  }
  
  // 最初の問題を表示
  questionCursor.index = 0;
  questionCursor.item = null;
  
  // 再チャレンジ関連変数をリセット
  retryMode.indices = [];
  retryMode.active = false;
  retryMode.index = 0;
  questionCursor.completed = [];
  studyEnd.done = false;
  
  // 学習完了メッセージを非表示
  hideCompletionMessage();
  
  // 出題ブロックを学習表示用に復帰（完了後カテゴリ切替で畳んでいた場合）
  restoreCompletionStudyFields();
  
  // 出題数表示を更新
  updateQuestionInfoDisplay();

  beginStudyAfterCategoryGuide_();
  if (typeof studyEnd !== 'undefined' && studyEnd) {
    studyEnd.startGuidePath = 'top';
    studyEnd.afterL9Next = false;
  }
}

/**
 * カテゴリ案内待ち中：前回の出題／解答／note を出さない
 */
function hideStudyFieldsForCategoryGuideWait_() {
  var questionSection = dom.questionSection;
  var answerSection = dom.answerSection;
  var noteSection = dom.noteSection;
  if (questionSection) {
    questionSection.style.display = 'none';
    questionSection.style.opacity = '';
  }
  if (answerSection) {
    answerSection.style.display = 'none';
    answerSection.style.opacity = '';
  }
  if (noteSection) {
    noteSection.style.display = 'none';
    noteSection.style.opacity = '';
  }
  if (dom.questionText) {
    dom.questionText.textContent = '';
  }
  if (dom.answerTextDisplay) {
    dom.answerTextDisplay.textContent = '';
    dom.answerTextDisplay.style.display = 'none';
  }
  if (dom.answerButtonContainer) {
    dom.answerButtonContainer.style.display = 'none';
  }
  if (dom.learningMeta) {
    dom.learningMeta.textContent = '';
  }
  if (typeof updateFieldEditPencils === 'function') {
    updateFieldEditPencils();
  }
}

/**
 * 案内待ち解除後：出題ブロックを再表示（中身は displayQuestion 側）
 */
function showStudyFieldsAfterCategoryGuideWait_() {
  var questionSection = dom.questionSection;
  var answerSection = dom.answerSection;
  if (questionSection) {
    questionSection.style.display = '';
    questionSection.style.opacity = '';
  }
  if (answerSection) {
    answerSection.style.display = '';
    answerSection.style.opacity = '';
  }
}

/**
 * カテゴリ毎は案内のあと、それ以外はそのまま最初の問題を出す。
 */
function beginStudyAfterCategoryGuide_() {
  function showFirst() {
    displayQuestion();
    preloadAudioForCurrentAndNext();
    requestAnimationFrame(function() {
      requestAnimationFrame(syncAppHeaderHeight);
    });
    isCategoryTransitionInProgress = false;
    setLearningCategorySelectDisabled(false);
    refreshAdvanceNavControls();
    updateLearningLockedSideMenuControls();
    updateListNavButtons();
  }
  // 連続3タップで最終問の解答へ戻すとき：開始案内は読まない
  if (studyEnd && studyEnd.skipCategoryGuideOnce) {
    studyEnd.skipCategoryGuideOnce = false;
    if (studyEnd.openLastAnswerOnce) {
      studyEnd.openLastAnswerOnce = false;
      openLastAnswerAfterCompletionRedo_();
      return;
    }
    showFirst();
    return;
  }
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(categoryCatalog.no)
    : null;
  if (typeof playCategoryGuideThen_ === 'function') {
    playCategoryGuideThen_(cat, showFirst);
    return;
  }
  showFirst();
}

// 学習時間カウンターを開始（初回の START 相当の学習開始時のみ）
function ensureLearningTimeCounterStarted() {
  if (learningTimer.startTime !== null) {
    return;
  }
  learningTimer.startTime = Date.now();
  startLearningTimeCounter();
}

// 学習時間カウンターを開始
function startLearningTimeCounter() {
  if (learningTimer.interval) {
    return;
  }
  learningTimer.interval = setInterval(function() {
    updateLearningTime();
  }, 1000);
  updateLearningTime();
}

/**
 * 今日学習件数（LastDateが今日の問題数）を反映
 * @param {*} count
 * @param {string} [dateYmd]
 */
function applyTodayStudiedItemCount(count, dateYmd) {
  todayStudy.countDate = dateYmd || getTodayYmdLocal();
  var n = Math.floor(Number(count));
  if (isNaN(n) || n < 0) {
    n = 0;
  }
  todayStudy.itemCount = n;
  updateDailyStudyStatsDisplay();
}

/**
 * 今日の Ans 押下回数を反映
 * @param {*} count
 * @param {string} [dateYmd]
 */
function applyTodayStudiedAnsCount(count, dateYmd) {
  todayStudy.countDate = dateYmd || getTodayYmdLocal();
  var n = Math.floor(Number(count));
  if (isNaN(n) || n < 0) {
    n = 0;
  }
  todayStudy.ansCount = n;
  updateDailyStudyStatsDisplay();
}

/**
 * 表示用の今日学習件数（日付跨ぎなら 0）
 * @returns {number}
 */
function getTodayStudiedItemCountForDisplay() {
  if (todayStudy.countDate !== getTodayYmdLocal()) {
    return 0;
  }
  return Math.max(0, Math.floor(Number(todayStudy.itemCount) || 0));
}

/**
 * 表示用の今日 Ans 回数（日付跨ぎなら 0）
 * @returns {number}
 */
function getTodayStudiedAnsCountForDisplay() {
  if (todayStudy.countDate !== getTodayYmdLocal()) {
    return 0;
  }
  return Math.max(0, Math.floor(Number(todayStudy.ansCount) || 0));
}

/**
 * シート全体のカテゴリ数（END除く）
 * @returns {number}
 */
function getTotalSheetCategoryCount() {
  if (!categoryCatalog.list || categoryCatalog.list.length === 0) {
    return 0;
  }
  var total = 0;
  for (var i = 0; i < categoryCatalog.list.length; i++) {
    if (!isEndCategory(categoryCatalog.list[i])) {
      total += 1;
    }
  }
  return total;
}

/**
 * シート全体の問題数（ENDカテゴリ除く。getCategories の count 合計）
 * @returns {number}
 */
function getTotalSheetQuestionCount() {
  if (!categoryCatalog.list || categoryCatalog.list.length === 0) {
    return 0;
  }
  var total = 0;
  for (var i = 0; i < categoryCatalog.list.length; i++) {
    var cat = categoryCatalog.list[i];
    if (isEndCategory(cat)) {
      continue;
    }
    var n = Number(cat.count);
    if (!isNaN(n) && n > 0) {
      total += Math.floor(n);
    }
  }
  return total;
}

/**
 * 表示カテゴリの件数と問題数合計（学習対象＝実効表示）
 * @returns {{ categoryCount: number, questionCount: number }}
 */
function getVisibleCategoriesStats() {
  var visible = getVisibleCategories();
  var categoryCount = visible.length;
  var questionCount = 0;
  var useLocalReady = typeof isAudioDownloadEnabled === 'function' && !isAudioDownloadEnabled() &&
    typeof countLocalReadyItemsInCategory === 'function';
  for (var i = 0; i < visible.length; i++) {
    var n = useLocalReady
      ? countLocalReadyItemsInCategory(visible[i].no)
      : Number(visible[i].count);
    if (!isNaN(n) && n > 0) {
      questionCount += Math.floor(n);
    }
  }
  return { categoryCount: categoryCount, questionCount: questionCount };
}

/**
 * 希望ONのうち学習セット完成（音声取得済）のカテゴリ／問題数
 * @returns {{ categoryCount: number, questionCount: number }}
 */
function getAudioReadyScopeStats() {
  var cats = (typeof getConfigurableCategories === 'function')
    ? getConfigurableCategories()
    : [];
  var categoryCount = 0;
  var questionCount = 0;
  var i;
  for (i = 0; i < cats.length; i++) {
    var cat = cats[i];
    if (!cat || cat.no == null || (typeof isEndCategory === 'function' && isEndCategory(cat))) {
      continue;
    }
    if (typeof isCategoryNoInVisiblePreference === 'function' &&
        !isCategoryNoInVisiblePreference(cat.no)) {
      continue;
    }
    if (typeof isCategoryLearningSetComplete !== 'function' ||
        !isCategoryLearningSetComplete(cat)) {
      continue;
    }
    categoryCount += 1;
    var n = Number(cat.count);
    if (!isNaN(n) && n > 0) {
      questionCount += Math.floor(n);
    }
  }
  return { categoryCount: categoryCount, questionCount: questionCount };
}

/**
 * 対象(取得済)/全体
 * @param {number} scope
 * @param {number} ready
 * @param {number} total
 * @returns {string}
 */
function formatScopeReadyTotal_(scope, ready, total) {
  return String(scope) + '(' + String(ready) + ')/' + String(total);
}

/**
 * ハンバーガー「音声・表示カテゴリ」要約（セット完成マトリクス）を同期
 */
function syncVisibleCategoriesMenuStats() {
  if (typeof syncAudioStockStatusUi === 'function') {
    syncAudioStockStatusUi();
  }
}

/**
 * 画面上の学習統計表示を更新
 * 例：14問｜18問　学習対象（括弧内：音声取得済）51(18)/51カテゴリ・51(18)/51問
 */
function updateDailyStudyStatsDisplay() {
  var el = dom.learningItemCount;
  var totalCategories = getTotalSheetCategoryCount();
  var totalQuestions = getTotalSheetQuestionCount();
  var visibleStats = getVisibleCategoriesStats();
  var readyStats = getAudioReadyScopeStats();
  if (el) {
    var itemCount = getTodayStudiedItemCountForDisplay();
    var ansCount = getTodayStudiedAnsCountForDisplay();
    el.textContent = itemCount + '問｜' + ansCount + '問　学習対象（括弧内：音声取得済）' +
      formatScopeReadyTotal_(
        visibleStats.categoryCount,
        readyStats.categoryCount,
        totalCategories
      ) + 'カテゴリ・' +
      formatScopeReadyTotal_(
        visibleStats.questionCount,
        readyStats.questionCount,
        totalQuestions
      ) + '問';
  }
  syncVisibleCategoriesMenuStats();
}

/**
 * 今日の学習件数表示を同期（0:00 跨ぎで 0 にし、必要ならカテゴリ再取得）
 */
function syncDailyStudyStatsDisplay() {
  var today = getTodayYmdLocal();
  if (todayStudy.countDate && todayStudy.countDate !== today) {
    recountTodayStudyStatsFromLocalItems();
    return;
  }
  updateDailyStudyStatsDisplay();
}

/**
 * 0:00 跨ぎなどで日付変化を検知して学習個数表示を同期
 */
function startDailyStudyCountDateWatcher() {
  if (todayStudy.dateCheckInterval) {
    return;
  }
  todayStudy.dateCheckInterval = setInterval(function() {
    syncDailyStudyStatsDisplay();
  }, 1000);
}

/**
 * 問題の LastDate が今日（端末ローカル）かどうか
 * @param {Object} item
 * @returns {boolean}
 */
function isItemLastDateToday(item) {
  if (!item) {
    return false;
  }
  var ymd = normalizeToYmd(item.last_date);
  return ymd !== '' && ymd === getTodayYmdLocal();
}

/**
 * Ans 時：今日の学習統計を楽観更新（A=初回のみ+1、B=常に+1。LastDate 更新前に呼ぶ）
 * @param {Object} item
 */
function recordDailyStudyStatsOnAns(item) {
  if (!item) {
    return;
  }
  var today = getTodayYmdLocal();
  if (todayStudy.countDate !== today) {
    todayStudy.countDate = today;
    todayStudy.itemCount = 0;
    todayStudy.ansCount = 0;
  }
  todayStudy.ansCount += 1;
  if (!isItemLastDateToday(item)) {
    todayStudy.itemCount += 1;
  }
  updateDailyStudyStatsDisplay();
}

// 学習時間を更新
function updateLearningTime() {
  syncDailyStudyStatsDisplay();

  if (learningTimer.startTime === null) return;
  
  var elapsed = Date.now() - learningTimer.startTime;
  var totalSeconds = Math.floor(elapsed / 1000);
  var hours = Math.floor(totalSeconds / 3600);
  var minutes = Math.floor((totalSeconds % 3600) / 60);
  var seconds = totalSeconds % 60;
  // 100時間未満は2桁、以上は桁を伸ばす
  var hoursText = hours < 100 ? String(hours).padStart(2, '0') : String(hours);
  var timeText = '<学習>' + hoursText + ':' +
    String(minutes).padStart(2, '0') + ':' +
    String(seconds).padStart(2, '0');
  
  // 学習画面の学習時間を更新
  var learningTimeElement = dom.learningTime;
  if (learningTimeElement) {
    learningTimeElement.textContent = timeText;
  }
}

// 問題を表示
/**
 * 学習中の #currentCategory 文言をカタログから差し替える（名前更新後など）
 */
function refreshLearningCurrentCategoryLabel() {
  var screen2 = dom.screen2;
  if (!screen2 || !screen2.classList.contains('active')) {
    return;
  }
  if (studyEnd && studyEnd.done) {
    return;
  }
  var currentCategory = dom.currentCategory;
  if (!currentCategory) {
    return;
  }
  var selectedCategory = null;
  if (typeof findCatalogCategory_ === 'function') {
    selectedCategory = findCatalogCategory_(categoryCatalog.no);
  } else if (categoryCatalog && categoryCatalog.list) {
    selectedCategory = categoryCatalog.list.find(function(cat) {
      return cat && String(cat.no) === String(categoryCatalog.no);
    });
  }
  if (!selectedCategory || typeof formatCategoryOptionText !== 'function') {
    return;
  }
  currentCategory.textContent = formatCategoryOptionText(selectedCategory, {
    breakAfterColon: true
  });
  if (typeof refreshLearningIdbStatusUi === 'function') {
    refreshLearningIdbStatusUi();
  }
}

/**
 * 学習画面：IdB 未のカテゴリ／出題／解答テキストを赤表示に同期
 * カテゴリ＝タイトル案内未、出題＝出題側音未、解答＝解答側音未。集計前は付けない。
 */
function refreshLearningIdbStatusUi() {
  var screen2 = dom.screen2;
  if (!screen2 || !screen2.classList.contains('active')) {
    return;
  }
  var inventoryReady = !!(typeof audioStock !== 'undefined' && audioStock && audioStock.idbInventoryReady);
  var currentCategory = dom.currentCategory;
  if (currentCategory) {
    var titleLack = false;
    if (inventoryReady) {
      var cat = (typeof findCatalogCategory_ === 'function')
        ? findCatalogCategory_(categoryCatalog.no)
        : ((typeof findCategoryByNo === 'function') ? findCategoryByNo(categoryCatalog.no) : null);
      if (typeof isCategoryLearningSetComplete === 'function') {
        titleLack = !!(cat && !isCategoryLearningSetComplete(cat));
      } else if (typeof isCategoryTitleAudioReady === 'function') {
        titleLack = isCategoryTitleAudioReady(cat) === false;
      }
    }
    currentCategory.classList.toggle('is-title-audio-lack', titleLack);
  }
  var item = (typeof getCurrentLearningItem === 'function') ? getCurrentLearningItem() : null;
  var qLack = false;
  var aLack = false;
  if (item && inventoryReady && typeof isStudyDisplaySideIdbReady === 'function') {
    qLack = isStudyDisplaySideIdbReady(item, 'question') === false;
    aLack = isStudyDisplaySideIdbReady(item, 'answer') === false;
  }
  var questionText = dom.questionText;
  if (questionText) {
    questionText.classList.toggle('is-q-audio-lack', qLack);
  }
  var answerTextDisplay = dom.answerTextDisplay;
  if (answerTextDisplay) {
    answerTextDisplay.classList.toggle('is-a-audio-lack', aLack);
  }
}

function displayQuestion() {
  if (questionCursor.index < 0 || questionCursor.index >= categoryCatalog.items.length) {
    questionCursor.item = null;
    return;
  }
  
  stopCurrentAudioPlayback();
  clearAudioSourceDebug();
  
  var item = categoryCatalog.items[questionCursor.index];
  questionCursor.item = item || null;
  var effectiveQuestion = getEffectiveQuestion(item);
  
  // セクションラベルを出題／解答タイトルから設定
  var questionLabel = dom.questionSectionLabel;
  if (questionLabel) {
    questionLabel.textContent = getEffectiveQTitle(item) || '';
  }
  var answerLabel = dom.answerSectionLabel;
  if (answerLabel) {
    answerLabel.textContent = getEffectiveATitle(item) || '';
  }
  
  // 出題数表示
  updateQuestionInfoDisplay();
  
  // 質問文を表示（画像対応）
  var questionText = dom.questionText;
  if (questionText) {
    displayImageOrText(questionText, effectiveQuestion);
  }
  
  // 学習回数・最終学習日
  updateLearningMetaDisplay(item, 'learningMeta');
  
  // 上の黒いボックスを表示
  var answerButtonContainer = dom.answerButtonContainer;
  if (answerButtonContainer) answerButtonContainer.style.display = 'block';
  
  // 回答テキストを非表示
  var answerTextDisplay = dom.answerTextDisplay;
  var noteSection = dom.noteSection;
  if (answerTextDisplay) answerTextDisplay.style.display = 'none';
  if (noteSection) noteSection.style.display = 'none';
  learningNote.expanded = false;
  clearNoteClickTimer();
  questionCursor.answerShown = false;
  questionCursor.skipNextAnsStats = false;
  
  // ストップウォッチ：出題表示直後に計測開始
  fieldPlay.resetTimer = false;
  resetStopwatch();
  startStopwatch();
  
  // ナビゲーションバーの中央ボタンを Ans に戻す
  updateNavAnswerButton();
  
  // 出題／解答の再生ボタンを更新
  updateFieldPlayButtons();
  
  // ナビゲーションボタンを無効化（Answerボタンが押されるまで）
  var nextButton = document.getElementById('nextButton');
  if (nextButton) nextButton.disabled = true;
  
  // プラスボタンを無効化（出題中）
  var plusButton = dom.plusButton;
  if (plusButton) plusButton.disabled = true;
  
  // 設問番号案内のあと、出題読みONなら出題を自動再生
  if (fieldPlay.skipNextQuestionAutoplay) {
    fieldPlay.skipNextQuestionAutoplay = false;
    fieldPlay.resetTimer = false;
  } else {
    var shouldPlayQ = readToggle.question &&
      effectiveQuestion && !isImageUrl(effectiveQuestion);
    var shouldAnnounceIndex = !studyEnd.done &&
      categoryCatalog.items && categoryCatalog.items.length > 0 &&
      typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
    if (shouldAnnounceIndex || shouldPlayQ) {
      if (shouldPlayQ && readToggle.question) {
        fieldPlay.resetTimer = true;
      }
      setTimeout(function() {
        var currentItem = getCurrentLearningItem();
        if (!currentItem || questionCursor.answerShown) {
          fieldPlay.resetTimer = false;
          return;
        }
        var text = getEffectiveQuestion(currentItem);
        var playQ = shouldPlayQ && text && !isImageUrl(text);
        function afterNoQuestionAudio() {
          fieldPlay.resetTimer = false;
        }
        if (typeof playQuestionIndexAnnounceThen_ === 'function') {
          playQuestionIndexAnnounceThen_({
            playQuestion: playQ,
            onSettled: playQ ? null : afterNoQuestionAudio
          });
        } else if (playQ) {
          playFieldAudio('question');
        } else {
          afterNoQuestionAudio();
        }
      }, 250);
    }
  }
  
  // 次の問題をプリロード（バックグラウンドで非同期実行）
  updateFieldEditPencils();
  preloadNextQuestions();
  if (typeof refreshLearningIdbStatusUi === 'function') {
    refreshLearningIdbStatusUi();
  }
}

/**
 * 出題読みの自動再生が終わったら計測をゼロから再開（Qボタン聞き直しは対象外）
 */
function resetStopwatchAfterQuestionAutoplay() {
  if (!fieldPlay.resetTimer) return;
  fieldPlay.resetTimer = false;
  if (questionCursor.answerShown || studyEnd.done) return;
  resetStopwatch();
  startStopwatch();
}

/**
 * 出題音声の終了／失敗／中断時。出題読みONの計測リセットを行う
 * @param {'ended'|'fail'|'abort'} reason
 */
function onQuestionAudioSettled(reason) {
  if (reason === 'abort') {
    fieldPlay.resetTimer = false;
    return;
  }
  resetStopwatchAfterQuestionAutoplay();
}

// ストップウォッチを開始
function startStopwatch() {
  if (stopwatch.running) return;
  
  stopwatch.startTime = Date.now() - stopwatch.elapsed;
  stopwatch.running = true;
  stopwatch.interval = setInterval(function() {
    updateStopwatch();
  }, 10);
  updateStopwatch();
}

// ストップウォッチを停止
function stopStopwatch() {
  if (!stopwatch.running) return;
  
  clearInterval(stopwatch.interval);
  stopwatch.elapsed = Date.now() - stopwatch.startTime;
  stopwatch.running = false;
}

// ストップウォッチをリセット
function resetStopwatch() {
  stopStopwatch();
  stopwatch.elapsed = 0;
  var navAnswerStopwatch = dom.navAnswerStopwatch;
  if (navAnswerStopwatch) {
    navAnswerStopwatch.textContent = '00:00:00';
  }
}

// ストップウォッチを更新
function updateStopwatch() {
  if (!stopwatch.running) return;
  
  var elapsed = Date.now() - stopwatch.startTime;
  var totalSeconds = Math.floor(elapsed / 1000);
  var minutes = Math.floor(totalSeconds / 60);
  var seconds = totalSeconds % 60;
  var milliseconds = Math.floor((elapsed % 1000) / 10);
  
  var timeText = String(minutes).padStart(2, '0') + ':' +
                 String(seconds).padStart(2, '0') + ':' +
                 String(milliseconds).padStart(2, '0');
  
  // ナビゲーションバーのAnswerボタン内のストップウォッチを更新
  var navAnswerStopwatch = dom.navAnswerStopwatch;
  if (navAnswerStopwatch) {
    navAnswerStopwatch.textContent = timeText;
  }
}

/**
 * 最終問を解答フェーズから開く（回数再加算なし）。解答音声は先頭から。
 */
function openLastAnswerAfterCompletionRedo_() {
  fieldPlay.skipNextQuestionAutoplay = true;
  displayQuestion();
  fieldPlay.resetTimer = false;
  questionCursor.skipNextAnsStats = true;
  showAnswer();
  if (typeof playFieldAudio === 'function' &&
      !(typeof isFieldHtmlAudioPlaying_ === 'function' && isFieldHtmlAudioPlaying_('answer')) &&
      !(typeof isFieldAudioBusy === 'function' && isFieldAudioBusy())) {
    playFieldAudio('answer', false);
  }
  preloadAudioForCurrentAndNext();
  requestAnimationFrame(function() {
    requestAnimationFrame(syncAppHeaderHeight);
  });
  isCategoryTransitionInProgress = false;
  setLearningCategorySelectDisabled(false);
  refreshAdvanceNavControls();
  updateLearningLockedSideMenuControls();
  updateListNavButtons();
}

/**
 * 解答中の3タップ連鎖2段目：同じ問の出題フェーズへ戻す（再 Ans 可。回数は再加算しない）
 */
function returnToQuestionPhaseFromAnswerChain_() {
  if (studyEnd.done || updateMode.active) {
    return;
  }
  var item = getCurrentLearningItem();
  if (!item) {
    return;
  }
  questionCursor.skipNextAnsStats = true;
  questionCursor.answerShown = false;
  learningNote.expanded = false;
  if (typeof clearNoteClickTimer === 'function') {
    clearNoteClickTimer();
  }

  var answerTextDisplay = dom.answerTextDisplay;
  if (answerTextDisplay) {
    answerTextDisplay.style.display = 'none';
    answerTextDisplay.classList.add('answer-hidden');
  }
  var noteSection = dom.noteSection;
  if (noteSection) {
    noteSection.style.display = 'none';
  }
  var answerButtonContainer = dom.answerButtonContainer;
  if (answerButtonContainer) {
    answerButtonContainer.style.display = 'block';
  }

  var effectiveQuestion = getEffectiveQuestion(item);
  var questionText = dom.questionText;
  if (questionText) {
    displayImageOrText(questionText, effectiveQuestion);
  }

  fieldPlay.resetTimer = true;
  resetStopwatch();
  startStopwatch();

  if (typeof updateNavAnswerButton === 'function') {
    updateNavAnswerButton();
  }
  if (typeof updateFieldPlayButtons === 'function') {
    updateFieldPlayButtons();
  }
  if (typeof updateNavigationButtons === 'function') {
    updateNavigationButtons();
  }
  if (typeof updatePlusButton === 'function') {
    updatePlusButton();
  }
  if (typeof updateFieldEditPencils === 'function') {
    updateFieldEditPencils();
  }
  if (typeof refreshLearningIdbStatusUi === 'function') {
    refreshLearningIdbStatusUi();
  }

  function afterNoQuestionAudio() {
    fieldPlay.resetTimer = false;
  }
  // 連続3タップの L6→L4：設問音声を先頭から。設問番号案内は読まない
  if (effectiveQuestion && !isImageUrl(effectiveQuestion) && typeof playFieldAudio === 'function') {
    playFieldAudio('question', false);
  } else {
    afterNoQuestionAudio();
  }
}

// 答えを表示
function showAnswer() {
  if (questionCursor.answerShown) return;
  
  fieldPlay.resetTimer = false;
  stopStopwatch();
  
  var skipStats = !!questionCursor.skipNextAnsStats;
  questionCursor.skipNextAnsStats = false;

  var item = getCurrentLearningItem();
  if (!item) return;
  var effectiveAnswer = getEffectiveAnswer(item);
  
  // 上の黒いボックスを非表示
  var answerButtonContainer = dom.answerButtonContainer;
  if (answerButtonContainer) answerButtonContainer.style.display = 'none';
  
  // 回答文を表示（画像対応）
  var answerTextDisplay = dom.answerTextDisplay;
  if (answerTextDisplay) {
    displayImageOrText(answerTextDisplay, effectiveAnswer);
    answerTextDisplay.classList.remove('answer-hidden');
    answerTextDisplay.style.display = 'block';
  }
  if (typeof refreshLearningIdbStatusUi === 'function') {
    refreshLearningIdbStatusUi();
  }
  
  // noteを常に表示（空欄／閉じ／開き。問題切替・Ans直後は閉じ）
  learningNote.expanded = false;
  applyLearningNoteDisplay(item);
  var noteSection = dom.noteSection;
  if (noteSection) noteSection.style.display = 'block';
  
  questionCursor.answerShown = true;
  
  // 中央ボタンを Next に切り替え（時間表示は維持）
  updateNavAnswerButton();
  
  if (!skipStats) {
    // 今日の学習統計（LastDate 更新前に判定）
    recordDailyStudyStatsOnAns(item);

    // カテゴリ毎：続き位置を同期（この ID の次から START）
    if (typeof saveResumeAfterId === 'function' && item.id != null && item.id !== '') {
      saveResumeAfterId(item.id, { sync: false });
    }
    if (typeof saveLastHomeCategoryNo === 'function' && categoryCatalog.no != null) {
      saveLastHomeCategoryNo(categoryCatalog.no, { sync: false, clearResumeOnChange: false });
    }
    if (typeof scheduleUserSettingsSync === 'function') {
      scheduleUserSettingsSync();
    }
  }

  // 解答読みON時は音声を先に開始し、シート更新は音声のネット取得完了後（上限あり）に回す
  var willAutoPlayAnswer = readToggle.answer && !updateMode.active;
  if (willAutoPlayAnswer) {
    if (!skipStats) {
      persistAnsStudyStatsAsync(item, stopwatch.elapsed, { deferNetwork: true });
    }
    playFieldAudio('answer', false, {
      onSettled: function() {
        if (!skipStats) {
          flushPendingAnsSheetPersist();
        }
      }
    });
  } else if (!skipStats) {
    persistAnsStudyStatsAsync(item, stopwatch.elapsed);
  }

  updateLearningMetaDisplay(item, 'learningMeta');
  
  // 出題／解答の再生ボタンを更新
  updateFieldPlayButtons();
  
  // ナビゲーションボタンを有効化（busy 中は Next/Plus/HOME も抑止）
  updateNavigationButtons();
  
  // プラスボタンを有効化（回答表示中、学習完了でない場合）
  updatePlusButton();
  
  // 出題／解答／note の編集・note開閉を有効化
  setupFieldEditDoubleClick();
}

/**
 * note シングルクリック判別タイマーをクリア
 */
function clearNoteClickTimer() {
  if (learningNote.clickTimer) {
    clearTimeout(learningNote.clickTimer);
    learningNote.clickTimer = null;
  }
}

/**
 * 学習画面の note 表示を反映（空欄／閉じ／開き）
 * @param {Object} item
 */
function applyLearningNoteDisplay(item) {
  var noteText = dom.noteText;
  if (!noteText) {
    return;
  }
  var noteValue = item && item.note != null ? String(item.note) : '';
  var isNoteEmpty = !noteValue.trim();
  
  noteText.classList.remove('note-empty', 'note-collapsed', 'note-expanded');
  
  if (isNoteEmpty) {
    learningNote.expanded = false;
    noteText.textContent = '';
    noteText.classList.add('note-empty');
    noteText.removeAttribute('aria-expanded');
    noteText.removeAttribute('role');
    noteText.tabIndex = -1;
    return;
  }

  noteText.removeAttribute('role');
  noteText.tabIndex = -1;
  if (learningNote.expanded) {
    noteText.textContent = noteValue;
    noteText.classList.add('note-expanded');
    noteText.removeAttribute('aria-expanded');
  } else {
    noteText.textContent = learningNote.collapsedHint;
    noteText.classList.add('note-collapsed');
    noteText.removeAttribute('aria-expanded');
  }
}
