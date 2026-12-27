// 次の問題に進む
function goToNextQuestion() {
  if (isAdvanceNavBlockedByAudio()) return;
  flushPendingAnsSheetPersist();
  clearAudioSourceDebug();
  
  // 現在の問題を完了リストに追加（重複チェック）
  if (questionCursor.completed.indexOf(questionCursor.index) === -1) {
    questionCursor.completed.push(questionCursor.index);
  }
  
  if (retryMode.active) {
    // 再チャレンジモードの場合、その問題をリストから削除
    var indexInRetry = retryMode.indices.indexOf(questionCursor.index);
    if (indexInRetry !== -1) {
      retryMode.indices.splice(indexInRetry, 1);
      // 削除後、現在のインデックスを調整
      if (retryMode.index > indexInRetry) {
        retryMode.index--;
      }
    }
    // 次の再チャレンジ問題があるか確認
    if (retryMode.indices.length > 0) {
      // 次の再チャレンジ問題に進む
      if (retryMode.index < retryMode.indices.length) {
        questionCursor.index = retryMode.indices[retryMode.index];
        displayQuestion();
      } else {
        // retryMode.indexが範囲外だが、再チャレンジ問題が残っている場合は再度再チャレンジを開始
        startRetryQuestions();
      }
    } else {
      // 再チャレンジ問題が全て終わった場合
      retryMode.active = false;
      retryMode.index = 0;
      studyEnd.done = true;
      // 出題数表示を更新（完了済みとして表示）
      updateQuestionInfoDisplay();
      // 学習完了メッセージを表示
      showCompletionMessage();
    }
  } else {
    // 通常モード
    if (questionCursor.index < categoryCatalog.items.length - 1) {
      questionCursor.index++;
      displayQuestion();
    } else {
      // 最後の問題の場合
      if (retryMode.indices.length > 0) {
        // 再チャレンジ問題があれば表示
        startRetryQuestions();
      } else {
        // 再チャレンジ問題がなければ学習完了
        studyEnd.done = true;
        // 出題数表示を更新（完了済みとして表示）
        updateQuestionInfoDisplay();
        // 学習完了メッセージを表示
        showCompletionMessage();
      }
    }
  }
  updateNavigationButtons();
  updatePlusButton();
}

// プラスボタンクリック処理
function handlePlusButtonClick() {
  if (isCategoryTransitionInProgress) return;
  
  // 学習完了時：同じカテゴリを全問で再学習（位置はそのまま）
  if (studyEnd.done) {
    // Next 着地後（中央 Start）は再学習しない
    if (shouldShowCompletionStartButton()) {
      return;
    }
    restartCurrentCategoryLearning();
    return;
  }
  
  if (!questionCursor.answerShown) return;
  if (isAdvanceNavBlockedByAudio()) return;
  flushPendingAnsSheetPersist();
  
  // RetryCount を非同期で +1（学習フローは止めない）
  var plusTargetItem = getCurrentLearningItem();
  incrementRetryCountAsync(plusTargetItem);
    
    if (retryMode.active) {
      // 再チャレンジモードの場合
      // 現在の問題を再チャレンジリストに追加（重複チェック）
      if (retryMode.indices.indexOf(questionCursor.index) === -1) {
        retryMode.indices.push(questionCursor.index);
      }
      
      // 完了リストから削除（プラスボタンを押したら黒色通常に戻す）
      var completedIndex = questionCursor.completed.indexOf(questionCursor.index);
      if (completedIndex !== -1) {
        questionCursor.completed.splice(completedIndex, 1);
      }
      
      // 出題数表示を更新
      updateQuestionInfoDisplay();
      
      // 次の再チャレンジ問題に進む
      retryMode.index++;
      if (retryMode.index < retryMode.indices.length) {
        // 次の再チャレンジ問題がある場合
        questionCursor.index = retryMode.indices[retryMode.index];
        displayQuestion();
        updateNavigationButtons();
      } else {
        // 最後の再チャレンジ問題の場合、再チャレンジリストに残っている問題があれば再度再チャレンジを開始
        if (retryMode.indices.length > 0) {
          startRetryQuestions();
        } else {
          // 再チャレンジ問題がなければ学習完了
          studyEnd.done = true;
          updateNavigationButtons();
          updatePlusButton();
          // 学習完了メッセージを表示
          showCompletionMessage();
        }
      }
    } else {
      // 通常モードの場合
      // 現在の問題を再チャレンジリストに追加（重複チェック）
      if (retryMode.indices.indexOf(questionCursor.index) === -1) {
        retryMode.indices.push(questionCursor.index);
      }
      
      // 完了リストから削除（プラスボタンを押したら黒色通常に戻す）
      var completedIndex = questionCursor.completed.indexOf(questionCursor.index);
      if (completedIndex !== -1) {
        questionCursor.completed.splice(completedIndex, 1);
      }
      
      // 出題数表示を更新
      updateQuestionInfoDisplay();
      
      // 次の問題に進む
      if (questionCursor.index < categoryCatalog.items.length - 1) {
        // 最後の問題でない場合、次の問題に進む
        questionCursor.index++;
        displayQuestion();
        updateNavigationButtons();
      } else {
        // 最後の問題の場合、最初に戻って再チャレンジ問題を出題
        startRetryQuestions();
      }
    }
}

/**
 * 完了カテゴリの最終問記憶を消す
 */
function clearLastQuestionRedoMemory_() {
  if (typeof studyEnd === 'undefined' || !studyEnd) {
    return;
  }
  studyEnd.lastQuestionRedo = null;
  studyEnd.skipCategoryGuideOnce = false;
  studyEnd.openLastAnswerOnce = false;
}

/**
 * End 成功時：その回の学習順の最終問を記憶（カテゴリ毎）
 */
function rememberLastQuestionRedoFromSession_() {
  var items = categoryCatalog && categoryCatalog.items;
  if (!items || !items.length || categoryCatalog.no == null || categoryCatalog.no === '') {
    clearLastQuestionRedoMemory_();
    return;
  }
  studyEnd.lastQuestionRedo = {
    categoryNo: categoryCatalog.no,
    item: items[items.length - 1]
  };
}

/**
 * L8 連続3タップ：最終問の解答音声を先頭から再生する
 * @returns {boolean}
 */
function restartLastCompletedQuestionLearning_() {
  if (!studyEnd || !studyEnd.done) {
    return false;
  }
  var mem = studyEnd.lastQuestionRedo;
  if (!mem || mem.categoryNo == null || mem.categoryNo === '' || !mem.item) {
    return false;
  }
  if (typeof isCompletionSfxPlaying_ === 'function' && isCompletionSfxPlaying_()) {
    return false;
  }
  if (typeof clearCompletionAnnounceReplay_ === 'function') {
    clearCompletionAnnounceReplay_();
  }
  if (typeof stopCategoryAnnounce === 'function') {
    stopCategoryAnnounce({ cancelPending: true });
  }
  releaseCurrentAudioElement();
  fieldPlay.field = null;
  if (typeof clearFieldEndedReplay_ === 'function') {
    clearFieldEndedReplay_();
  }
  if (typeof clearBodyTripleChain_ === 'function') {
    clearBodyTripleChain_();
  }

  var categoryNo = mem.categoryNo;
  var item = mem.item;
  categoryCatalog.no = categoryNo;
  if (questionList.original && questionList.original.length) {
    categoryCatalog.items = questionList.original.slice();
  } else if (!categoryCatalog.items || !categoryCatalog.items.length) {
    categoryCatalog.items = [item];
  }
  var lastIdx = categoryCatalog.items.length - 1;
  var i;
  for (i = 0; i < categoryCatalog.items.length; i++) {
    var it = categoryCatalog.items[i];
    if (it && item && ((item.id != null && String(it.id) === String(item.id)) || it === item)) {
      lastIdx = i;
    }
  }
  questionList.selected = [];
  questionCursor.index = lastIdx;
  questionCursor.item = categoryCatalog.items[lastIdx] || item;
  questionCursor.answerShown = false;

  var learningSelect = dom.learningCategorySelect;
  if (learningSelect) {
    learningSelect.value = String(categoryNo);
    if (typeof syncCustomCategorySelect === 'function') {
      syncCustomCategorySelect(learningSelect);
    }
  }
  var homeSelect = dom.categorySelect;
  if (homeSelect) {
    homeSelect.value = String(categoryNo);
    if (typeof syncCustomCategorySelect === 'function') {
      syncCustomCategorySelect(homeSelect);
    }
  }

  hideCompletionListSection();
  if (typeof hideCompletionMessage === 'function') {
    hideCompletionMessage();
  }
  studyEnd.done = false;
  studyEnd.categoryNo = null;
  studyEnd.categorySession = false;
  studyEnd.browseStarted = false;
  studyEnd.skipCategoryGuideOnce = false;
  studyEnd.openLastAnswerOnce = false;
  if (typeof setLearningNavIconsNormal === 'function') {
    setLearningNavIconsNormal();
  }
  if (typeof syncLearningCompletedScreenClass === 'function') {
    syncLearningCompletedScreenClass();
  }
  if (typeof openLastAnswerAfterCompletionRedo_ === 'function') {
    openLastAnswerAfterCompletionRedo_();
  }
  return true;
}

function restartCurrentCategoryLearning() {
  if (!studyEnd.done) {
    return;
  }
  if (typeof studyEnd !== 'undefined' && studyEnd) {
    studyEnd.startGuidePath = 'retry';
    studyEnd.afterL9Next = false;
  }
  // Plus 再学習は同カテゴリ先頭から
  if (typeof saveResumeAfterId === 'function') {
    saveResumeAfterId(null, { sync: true });
  }
  var targetNo = studyEnd.categoryNo != null ? studyEnd.categoryNo : categoryCatalog.no;
  if (targetNo == null) {
    return;
  }
  loadCategoryDataAndStartLearning(targetNo, true);
}

// 出題数表示を更新する関数
function updateQuestionInfoDisplay() {
  var questionInfo = dom.questionInfo;
  if (!questionInfo) return;
  
  // 元の全問題データを使用（選択されなかった問題も表示するため）
  var totalQuestions = questionList.original.length > 0 ? questionList.original.length : categoryCatalog.items.length;
  var displayItems = [];
  
  // 現在の問題が元のデータのどのインデックスに対応するかを取得
  var originalCurrentIndex = -1;
  if (questionCursor.index >= 0 && questionCursor.index < categoryCatalog.items.length) {
    var currentItem = getCurrentLearningItem() || categoryCatalog.items[questionCursor.index];
    // 元のデータから同じ問題を検索
    for (var idx = 0; idx < questionList.original.length; idx++) {
      if (questionList.original[idx] === currentItem || 
          (questionList.original[idx].no === currentItem.no && 
           questionList.original[idx].question === currentItem.question)) {
        originalCurrentIndex = idx;
        break;
      }
    }
  }
  
  // 選択された問題のインデックスを元のデータのインデックスに変換
  var originalSelectedIndices = [];
  if (questionList.selected.length > 0) {
    originalSelectedIndices = questionList.selected.slice();
  } else {
    // 未選択時は全問が選択されている
    for (var j = 0; j < totalQuestions; j++) {
      originalSelectedIndices.push(j);
    }
  }
  
  // retryMode.indicesを元のデータのインデックスに変換
  var originalRetryIndices = [];
  if (retryMode.indices.length > 0 && questionList.original.length > 0) {
    retryMode.indices.forEach(function(filteredIndex) {
      if (filteredIndex >= 0 && filteredIndex < categoryCatalog.items.length) {
        var retryItem = categoryCatalog.items[filteredIndex];
        // 元のデータから同じ問題を検索
        for (var retryIdx = 0; retryIdx < questionList.original.length; retryIdx++) {
          if (questionList.original[retryIdx] === retryItem || 
              (questionList.original[retryIdx].no === retryItem.no && 
               questionList.original[retryIdx].question === retryItem.question)) {
            originalRetryIndices.push(retryIdx);
            break;
          }
        }
      }
    });
  }
  
  // questionCursor.completedを元のデータのインデックスに変換
  var originalCompletedIndices = [];
  if (questionCursor.completed.length > 0 && questionList.original.length > 0) {
    questionCursor.completed.forEach(function(filteredIndex) {
      if (filteredIndex >= 0 && filteredIndex < categoryCatalog.items.length) {
        var completedItem = categoryCatalog.items[filteredIndex];
        // 元のデータから同じ問題を検索
        for (var completedIdx = 0; completedIdx < questionList.original.length; completedIdx++) {
          if (questionList.original[completedIdx] === completedItem || 
              (questionList.original[completedIdx].no === completedItem.no && 
               questionList.original[completedIdx].question === completedItem.question)) {
            originalCompletedIndices.push(completedIdx);
            break;
          }
        }
      }
    });
  }
  
  for (var i = 0; i < totalQuestions; i++) {
    var questionNum = i + 1;
    var isCurrent = (i === originalCurrentIndex);
    var isCompleted = (originalCompletedIndices.indexOf(i) !== -1);
    var isRetry = (originalRetryIndices.indexOf(i) !== -1);
    var isSelected = (originalSelectedIndices.indexOf(i) !== -1);
    
    if (!isSelected) {
      // 選択されなかった問題：グレー色
      displayItems.push('<span style="color: #999;">' + questionNum + '</span>');
    } else if (isCompleted) {
      // 完了済み（＞ボタンを押した）：灰色通常（最優先）
      displayItems.push('<span style="color: #999;">' + questionNum + '</span>');
    } else if (isCurrent && isRetry) {
      // 再チャレンジ問題を出題中：赤色太字
      displayItems.push('<strong style="color: #f00;">' + questionNum + '</strong>');
    } else if (isCurrent) {
      // 現在出題中：黒色太字
      displayItems.push('<strong style="color: #000;">' + questionNum + '</strong>');
    } else if (isRetry) {
      // 再チャレンジ対象（プラスボタンを押した）：赤色通常
      displayItems.push('<span style="color: #f00;">' + questionNum + '</span>');
    } else {
      // 未出題：黒色通常
      displayItems.push('<span style="color: #000;">' + questionNum + '</span>');
    }
  }
  
  questionInfo.innerHTML = displayItems.join(',');
}

// 再チャレンジ問題開始関数
function startRetryQuestions() {
  if (retryMode.indices.length > 0) {
    retryMode.active = true;
    studyEnd.done = false; // 再チャレンジ開始時は学習完了フラグをリセット
    retryMode.index = 0;
    questionCursor.index = retryMode.indices[0];
    displayQuestion();
    updateNavigationButtons();
    updatePlusButton();
    updateListNavButtons();
    // 学習完了メッセージを非表示
    hideCompletionMessage();
  } else {
    // 再チャレンジ問題がない場合は学習完了
    studyEnd.done = true;
    updateNavigationButtons();
    updatePlusButton();
    // 学習完了メッセージを表示
    showCompletionMessage();
  }
}

// ナビゲーションボタンの状態を更新
function updateNavigationButtons() {
  syncLearningCompletedScreenClass();
  
  // 学習中・完了とも：[Ans再生] [中央] [プラス] [Q再生] [HOME]
  setLearningNavIconsNormal();
  updateNavAnswerButton();
  updateHomeButton();
}

/**
 * 学習完了時の screen2 クラスを同期（完了画面のスクロールバー非表示用）
 */
function syncLearningCompletedScreenClass() {
  var screen2 = dom.screen2;
  if (!screen2) return;
  if (studyEnd.done) {
    screen2.classList.add('is-learning-completed');
  } else {
    screen2.classList.remove('is-learning-completed');
  }
}

/**
 * 中央ナビボタン（Ans / Next）のクリック処理
 */
function stopPausedPlaybackIfToggleOff_() {
  if (typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn()) {
    return;
  }
  var fieldPaused = !!(typeof fieldPlay !== 'undefined' && fieldPlay && fieldPlay.userPaused);
  var announcePaused = !!(typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
    categoryAnnounce.userPaused);
  if (!fieldPaused && !announcePaused) {
    return;
  }
  if (typeof stopCurrentAudioPlayback === 'function') {
    stopCurrentAudioPlayback();
  }
}

function handleNavAnswerButtonClick() {
  var navAnswerButton = dom.navAnswerButton;
  if (navAnswerButton && navAnswerButton.disabled) return;
  stopPausedPlaybackIfToggleOff_();
  // 開始／終了案内の再生中は中央進行しない（効果音ロックと同様）
  if (typeof isCategoryAnnouncePlaying_ === 'function' && isCategoryAnnouncePlaying_()) {
    var announcePausedOff = typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
      categoryAnnounce.userPaused &&
      !(typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn());
    if (!announcePausedOff) {
      return;
    }
  }
  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    playUiClickSfxThen(advanceFromCategoryGuideWait_);
    return;
  }
  if (isNavActionLockedByAudio()) return;
  
  if (studyEnd.done) {
    if (typeof stopCategoryAnnounce === 'function') {
      stopCategoryAnnounce({ cancelPending: true });
    }
    if (shouldShowCompletionStartButton()) {
      // start は startLearningAfterAudioPrepare 側（準備なし＝すぐ／準備あり＝完了直前）
      startLearningFromCompletion();
    } else {
      studyEnd.afterL9Next = true;
      uiSfx.pendingCharge = true;
      if (isCategoryTransitionInProgress) {
        cancelStartWaitCharge();
        return;
      }
      navigateCompletionCategory(1);
    }
    return;
  }
  if (questionCursor.answerShown) {
    if (isAdvanceNavBlockedByAudio()) return;
    if (isLastQuestionInCurrentFlow()) {
      if (navAnswerButton) {
        navAnswerButton.disabled = true;
      }
      stopCurrentAudioPlayback({ skipButtonUpdate: true, keepAudioQueue: false });
      goToNextQuestion();
      return;
    }
    playUiClickSfxThen(goToNextQuestion);
    return;
  }
  playUiClickSfxThen(showAnswer);
}

/**
 * 中央ナビボタンのラベル／有効状態を更新（Ans / Next / End）
 * ストップウォッチ表示は維持する
 */
function updateNavAnswerButton() {
  var navAnswerButton = dom.navAnswerButton;
  var navAnswerText = dom.navAnswerText;
  if (!navAnswerButton || !navAnswerText) return;

  // 準備中も Ans／Next／Start／End の文言は維持し、末尾で無効化する（はみ出し防止）

  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    navAnswerText.textContent = 'Next';
    navAnswerText.classList.remove('blinking');
    var bothOnGuide = typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
    var announcePausedOff = typeof categoryAnnounce !== 'undefined' && categoryAnnounce &&
      categoryAnnounce.userPaused && !bothOnGuide;
    var guideLocked = !!uiSfx.clickPlaying ||
      ((typeof isCategoryAnnouncePlaying_ === 'function' && isCategoryAnnouncePlaying_()) &&
        !announcePausedOff);
    navAnswerButton.disabled = guideLocked;
    if (guideLocked) {
      navAnswerButton.title = '音声の再生が終わるまでお待ちください';
    } else {
      navAnswerButton.removeAttribute('title');
    }
  } else if (studyEnd.done) {
    if (shouldShowCompletionStartButton()) {
      navAnswerText.textContent = 'Start';
      navAnswerButton.disabled = isCategoryTransitionInProgress || isNavActionLockedByAudio();
      if (isCategoryTransitionInProgress) {
        navAnswerButton.title = 'カテゴリの切り替え中です';
      } else if (isNavActionLockedByAudio()) {
        navAnswerButton.title = '音声の再生が終わるまでお待ちください';
      } else {
        navAnswerButton.removeAttribute('title');
      }
    } else {
      navAnswerText.textContent = 'Next';
      navAnswerText.classList.remove('blinking');
      // カテゴリ毎：末尾の次は先頭へ周回（選択可能が1件以上なら Next 可）
      var idx = getCurrentCategoryIndex();
      var nextIdx = (idx < 0) ? -1 : findSelectableCategoryIndexForwardWrap(idx, 1);
      var blocked = (nextIdx < 0) || isCategoryTransitionInProgress;
      navAnswerButton.disabled = blocked || isNavActionLockedByAudio();
      if (isCategoryTransitionInProgress) {
        navAnswerButton.title = 'カテゴリの切り替え中です';
      } else if (isNavActionLockedByAudio()) {
        navAnswerButton.title = '音声の再生が終わるまでお待ちください';
      } else if (blocked) {
        navAnswerButton.title = '次のカテゴリがありません';
      } else {
        navAnswerButton.removeAttribute('title');
      }
    }
  } else if (questionCursor.answerShown) {
    // 最終問は End、それ以外は Next
    navAnswerText.textContent = isLastQuestionInCurrentFlow() ? 'End' : 'Next';
    navAnswerText.classList.remove('blinking');
    if (isAdvanceNavBlockedByAudio()) {
      navAnswerButton.disabled = true;
      navAnswerButton.title = '音声の再生が終わるまでお待ちください';
    } else {
      navAnswerButton.disabled = false;
      navAnswerButton.removeAttribute('title');
    }
  } else {
    navAnswerText.textContent = 'Ans';
    if (isNavActionLockedByAudio()) {
      navAnswerText.classList.remove('blinking');
      navAnswerButton.disabled = true;
      navAnswerButton.title = '音声の再生が終わるまでお待ちください';
    } else {
      navAnswerText.classList.add('blinking');
      navAnswerButton.disabled = false;
      navAnswerButton.removeAttribute('title');
    }
  }

  if (startAudioPrepare && startAudioPrepare.busy) {
    navAnswerText.classList.remove('blinking');
    navAnswerButton.disabled = true;
    navAnswerButton.title = '音声を準備しています';
  }
}

/**
 * 現在フローにおける最終問かどうか（通常／再チャレンジ）
 * @returns {boolean}
 */
function isLastQuestionInCurrentFlow() {
  if (retryMode.active) {
    if (!retryMode.indices || retryMode.indices.length === 0) {
      return true;
    }
    return retryMode.index >= retryMode.indices.length - 1;
  }
  // 通常モード：最終問でも再チャレンジ対象が残っていれば Next 表示
  if (questionCursor.index < categoryCatalog.items.length - 1) {
    return false;
  }
  return retryMode.indices.length === 0;
}

/**
 * 現在カテゴリの categoryCatalog.list 内インデックスを返す
 * @returns {number}
 */
function getCurrentCategoryIndex() {
  if (categoryCatalog.no == null || categoryCatalog.list.length === 0) {
    return -1;
  }
  for (var i = 0; i < categoryCatalog.list.length; i++) {
    if (categoryCatalog.list[i].no == categoryCatalog.no) {
      return i;
    }
  }
  return -1;
}

/**
 * 学習ナビを通常状態にする（左＝Ans再生、右＝Q再生）
 */
function setLearningNavIconsNormal() {
  var navBar = document.querySelector('.navigation-bar');
  if (navBar) {
    navBar.classList.remove('completion-browse-order');
  }
  updateNavAnswerButton();
}

/**
 * 学習完了時の下ナビ前後は廃止。通常レイアウトのまま中央 Next／Category 下ナビで閲覧する
 */
function setLearningNavIconsCategoryMode() {
  setLearningNavIconsNormal();
  updateFieldPlayButtons();
}

/**
 * 学習完了画面のListセクションを表示
 */
function showCompletionListSection() {
  var section = dom.completionListSection;
  if (section) section.style.display = 'block';
}

/**
 * 学習完了画面のListセクションを非表示
 */
function hideCompletionListSection() {
  var section = dom.completionListSection;
  var message = dom.completionListMessage;
  var container = dom.completionListContainer;
  var selectionCount = dom.completionSelectionCount;
  if (section) section.style.display = 'none';
  if (message) message.style.display = 'none';
  if (container) {
    container.style.display = 'none';
    container.style.minHeight = '';
  }
  if (selectionCount) selectionCount.style.display = 'none';
}

/**
 * 学習完了画面のList操作有効／無効
 * @param {boolean} enabled
 */
function setCompletionListInteractionEnabled(enabled) {
  var container = dom.completionListContainer;
  if (container) {
    container.style.pointerEvents = enabled ? 'auto' : 'none';
  }
  var clearButton = dom.completionClearSelectionButton;
  if (clearButton) {
    clearButton.disabled = !enabled || questionList.selected.length === 0;
  }
}

/**
 * 学習完了画面の中央ボタンを Start 表示にするか
 * @returns {boolean}
 */
function shouldShowCompletionStartButton() {
  if (!studyEnd.done || isCategoryTransitionInProgress) {
    return false;
  }
  if (studyEnd.categoryNo == null || categoryCatalog.no == null) {
    return false;
  }
  if (String(categoryCatalog.no) === String(studyEnd.categoryNo)) {
    // 完了直後（browse 未開始）＋未選択 → Next。選択あり → Start（今回分の選択学習）
    // 閲覧開始後（中央 Next／<<>>／Category で移動済み）→ 完了カテゴリに << で戻っても Start
    if (studyEnd.browseStarted) {
      return true;
    }
    return questionList.selected.length > 0;
  }
  return true;
}

/**
 * 学習完了画面：前後カテゴリのListを表示（学習開始しない）
 * @param {number} direction -1: 前, 1: 次
 */
function isStartPrepareBusy_() {
  return !!(typeof startAudioPrepare !== 'undefined' && startAudioPrepare && startAudioPrepare.busy);
}

function navigateCompletionCategory(direction) {
  if (!studyEnd.done || isCategoryTransitionInProgress || isStartPrepareBusy_()) {
    return;
  }
  // Next 以外の <<>> は L12（L9 Next 由来の L11 待ちを外す）
  if (!(typeof uiSfx !== 'undefined' && uiSfx && uiSfx.pendingCharge)) {
    studyEnd.afterL9Next = false;
  }
  if (typeof stopCategoryAnnounce === 'function') {
    stopCategoryAnnounce({ cancelPending: true });
  }
  if (typeof clearStartGuideHeard_ === 'function') {
    clearStartGuideHeard_();
  }
  // Next / << / >> 操作時はお祝いメッセージを透明化し、出題ブロックを畳んで上端へ
  hideCompletionCongratsMessage();
  revealCompletionBrowseChrome(true);
  ensureCompletionBrowseLayout(function() {
    var select = dom.learningCategorySelect;
    if (!select || !select.value || categoryCatalog.list.length === 0) {
      return;
    }
    var currentIndex = -1;
    for (var i = 0; i < categoryCatalog.list.length; i++) {
      if (String(categoryCatalog.list[i].no) === String(select.value)) {
        currentIndex = i;
        break;
      }
    }
    var targetIndex = (direction > 0)
      ? findSelectableCategoryIndexForwardWrap(currentIndex, direction)
      : findSelectableCategoryIndex(currentIndex, direction);
    if (targetIndex < 0) {
      cancelStartWaitCharge();
      return;
    }
    var targetNo = categoryCatalog.list[targetIndex].no;
    // 1カテゴリ周回：同じ番号でも browse 着地扱いにして Start へ
    if (direction > 0 && targetIndex === currentIndex) {
      hideCompletionCongratsMessage();
      revealCompletionBrowseChrome(true);
      studyEnd.browseStarted = true;
      if (typeof maintainCompletionScrollAtTop === 'function') {
        maintainCompletionScrollAtTop();
      }
      finishCompletionCategoryBrowse();
      return;
    }
    select.value = targetNo;
    syncCustomCategorySelect(select);
    loadCategoryDataForCompletionBrowse(targetNo);
  });
}

/**
 * 学習完了画面：カテゴリデータを取得してList表示（学習開始しない）
 * @param {string|number} categoryNo
 */
function loadCategoryDataForCompletionBrowse(categoryNo) {
  if (!studyEnd.done) {
    return;
  }
  if (isStartPrepareBusy_()) {
    return;
  }
  hideCompletionCongratsMessage();
  revealCompletionBrowseChrome(false);
  ensureCompletionBrowseLayout(function() {
    loadCategoryDataForCompletionBrowseInner(categoryNo);
  });
}

/**
 * 学習完了画面：カテゴリデータ取得の本体（レイアウト畳み込み後）
 * @param {string|number} categoryNo
 */
function loadCategoryDataForCompletionBrowseInner(categoryNo) {
  // 閲覧操作後は出題側Listへ（完了直後セッション表示を終了）
  studyEnd.categorySession = false;
  var targetCat = null;
  for (var ti = 0; ti < categoryCatalog.list.length; ti++) {
    if (String(categoryCatalog.list[ti].no) === String(categoryNo)) {
      targetCat = categoryCatalog.list[ti];
      break;
    }
  }
  if (targetCat && isEndCategory(targetCat)) {
    cancelStartWaitCharge();
    return;
  }
  if (!googleAuth.email) {
    googleAuth.email = localStorage.getItem('userEmail');
  }
  if (!googleAuth.email) {
    showError('メールアドレスが設定されていません。');
    checkUserEmail();
    cancelStartWaitCharge();
    return;
  }
  
  var categoryKey = String(categoryNo);
  var learningSelect = dom.learningCategorySelect;
  var listMessage = dom.completionListMessage;
  var listContainer = dom.completionListContainer;
  
  studyEnd.browseRequestId++;
  var requestId = studyEnd.browseRequestId;
  
  maintainCompletionScrollAtBottom();
  
  isCategoryTransitionInProgress = true;
  setLearningCategorySelectDisabled(true);
  setCompletionListInteractionEnabled(false);
  refreshAdvanceNavControls();
  
  var localCached = getItemsForCategoryFromLocal(categoryNo);
  if (localCached && localCached.length > 0) {
    categoryCatalog.byNo[categoryKey] = localCached;
    applyLoadedCompletionCategoryData(categoryNo, localCached, false);
  } else {
    if (listMessage) {
      listMessage.style.display = 'block';
      listMessage.textContent = '表示できる問題がありません。';
    }
    finishCompletionCategoryBrowse();
  }
  maybeRefreshStudyItemsFromGeneration({
    preserveValue: categoryKey,
    source: 'completionBrowse'
  });
}

/**
 * 学習完了画面：取得済みデータをListへ反映
 * @param {string|number} categoryNo
 * @param {Array} items
 * @param {boolean} keepTransitionLock - true のとき遷移ロックを維持（裏取得待ち）
 */
function applyLoadedCompletionCategoryData(categoryNo, items, keepTransitionLock) {
  maintainCompletionScrollAtBottom();
  
  var source = items || [];
  var categoryKey = String(categoryNo);
  categoryCatalog.byNo[categoryKey] = source;

  categoryCatalog.items = source;
  categoryCatalog.no = categoryNo;
  questionList.selected = [];
  
  var learningSelect = dom.learningCategorySelect;
  if (learningSelect) {
    learningSelect.value = categoryNo;
    syncCustomCategorySelect(learningSelect);
  }
  
  displayList();
  syncCategoryLastDateFromList();
  
  if (!keepTransitionLock) {
    finishCompletionCategoryBrowse();
  }
}

/**
 * 学習完了画面：カテゴリList参照の読込完了処理
 */
function finishCompletionCategoryBrowse() {
  isCategoryTransitionInProgress = false;
  setLearningCategorySelectDisabled(false);
  setCompletionListInteractionEnabled(true);
  refreshAdvanceNavControls();
  updateListNavButtons();
  maintainCompletionScrollAtBottom();
  tryPlayStartWaitCharge();
  if (typeof refreshCompletionAnnounceReplayForBrowse_ === 'function') {
    refreshCompletionAnnounceReplayForBrowse_();
  }
}

/**
 * 学習完了画面：表示中カテゴリで学習開始
 */
function isCurrentStartGuideHeard_() {
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(categoryCatalog.no)
    : null;
  var text = (typeof buildCategoryGuideText_ === 'function')
    ? buildCategoryGuideText_(cat)
    : '';
  return typeof wasStartGuideFullyHeard_ === 'function' && wasStartGuideFullyHeard_(cat, text);
}

function startLearningFromCompletion() {
  if (!studyEnd.done || isCategoryTransitionInProgress) {
    return;
  }
  if (!shouldShowCompletionStartButton()) {
    return;
  }
  if (!categoryCatalog.items || categoryCatalog.items.length === 0) {
    showError('データがありません。');
    return;
  }
  var bothOn = typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
  if (studyEnd.afterL9Next && bothOn && isCurrentStartGuideHeard_()) {
    studyEnd.startGuidePath = 'l11';
  } else {
    studyEnd.startGuidePath = 'l12';
  }
  startLearningAfterAudioPrepare({ playStartIfNoPrepare: true });
}

/**
 * L9 の Next で次カテゴリ未完成 → L0 完了後、学習開始せず L10 開始案内へ
 */
function restoreL9WaitAfterPrepareFail_() {
  var backNo = studyEnd.categoryNo;
  studyEnd.afterL9Next = false;
  if (backNo == null || backNo === '') {
    return;
  }
  // OFF 時も完了カテゴリへ戻す。完成フィルタで空にしない
  var items = (typeof getCategoryStudyItemsSorted_ === 'function')
    ? getCategoryStudyItemsSorted_(backNo)
    : [];
  if (items && items.length) {
    categoryCatalog.byNo[String(backNo)] = items;
    categoryCatalog.items = items;
    categoryCatalog.no = backNo;
  }
  var learningSelect = dom.learningCategorySelect;
  if (learningSelect) {
    learningSelect.value = String(backNo);
    if (typeof syncCustomCategorySelect === 'function') {
      syncCustomCategorySelect(learningSelect);
    }
  }
  studyEnd.browseStarted = false;
  if (typeof hideLearningCategorySelect === 'function') {
    hideLearningCategorySelect();
  }
  if (typeof showCompletionListSection === 'function') {
    showCompletionListSection();
  }
  if (typeof displayList === 'function') {
    displayList();
  }
  if (typeof updateListNavButtons === 'function') {
    updateListNavButtons();
  }
  if (typeof refreshCompletionAnnounceReplayForBrowse_ === 'function') {
    refreshCompletionAnnounceReplayForBrowse_();
  }
  if (typeof updateNavAnswerButton === 'function') {
    updateNavAnswerButton();
  }
  if (typeof updatePlusButton === 'function') {
    updatePlusButton();
  }
  if (typeof updateFieldPlayButtons === 'function') {
    updateFieldPlayButtons();
  }
  if (typeof refreshAdvanceNavControls === 'function') {
    refreshAdvanceNavControls();
  }
}

function finishL9NextAfterPrepare_() {
  if (!studyEnd.done || !studyEnd.afterL9Next) {
    return;
  }
  studyEnd.afterL9Next = true;
  if (typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn() &&
      typeof announceLandedCategoryGuide_ === 'function') {
    if (typeof playStartSfxThen === 'function') {
      playStartSfxThen(function() {
        announceLandedCategoryGuide_();
      });
    } else {
      announceLandedCategoryGuide_();
    }
    return;
  }
}

/**
 * 指定カテゴリのデータを取得し、学習画面のまま学習開始する
 * @param {string|number} categoryNo
 * @param {boolean} [forceAllQuestions=false] - true のとき選択をクリアして全問開始（Plus用）
 */
function loadCategoryDataAndStartLearning(categoryNo, forceAllQuestions) {
  var targetCat = null;
  for (var ti = 0; ti < categoryCatalog.list.length; ti++) {
    if (String(categoryCatalog.list[ti].no) === String(categoryNo)) {
      targetCat = categoryCatalog.list[ti];
      break;
    }
  }
  if (targetCat && isEndCategory(targetCat)) {
    return;
  }
  
  if (!googleAuth.email) {
    googleAuth.email = localStorage.getItem('userEmail');
  }
  if (!googleAuth.email) {
    showError('メールアドレスが設定されていません。');
    checkUserEmail();
    return;
  }
  
  releaseCurrentAudioElement();
  fieldPlay.field = null;
  
  isCategoryTransitionInProgress = true;
  setLearningCategorySelectDisabled(true);
  setCompletionListInteractionEnabled(false);
  refreshAdvanceNavControls();
  
  var learningSelect = dom.learningCategorySelect;
  if (learningSelect) {
    learningSelect.value = categoryNo;
    syncCustomCategorySelect(learningSelect);
  }
  var homeSelect = dom.categorySelect;
  if (homeSelect && !studyEnd.done) {
    homeSelect.value = categoryNo;
    syncCustomCategorySelect(homeSelect);
  }
  
  var items = getItemsForCategoryFromLocal(categoryNo);
  if (!items.length) {
    showError('データがありません');
    finishCompletionCategoryBrowse();
    return;
  }
  categoryCatalog.byNo[String(categoryNo)] = items;
  categoryCatalog.items = items;
  categoryCatalog.no = categoryNo;
  if (forceAllQuestions) {
    questionList.selected = [];
  }
  isCategoryTransitionInProgress = false;
  setLearningCategorySelectDisabled(false);
  if (typeof refreshAdvanceNavControls === 'function') {
    refreshAdvanceNavControls();
  }
  startLearningAfterAudioPrepare();
}

// プラスボタンの状態を更新
function updatePlusButton() {
  var plusButton = dom.plusButton;
  if (!plusButton) return;

  var retrySlot = dom.navRetrySlot;
  var badge = plusButton.querySelector('.plus-retry-badge');

  function setRetrySlotInactive(inactive) {
    if (!retrySlot) {
      return;
    }
    retrySlot.classList.toggle('is-inactive', !!inactive);
  }

  if (typeof isCategoryGuideAwaitingAdvance === 'function' && isCategoryGuideAwaitingAdvance()) {
    plusButton.disabled = true;
    plusButton.removeAttribute('title');
    plusButton.setAttribute('aria-label', 'もう一度');
    setRetrySlotInactive(true);
    if (badge) badge.style.display = '';
    return;
  }
  
  if (studyEnd.done) {
    // Next 着地後（中央 Start）は Retry 無効（次カテゴリ開始前は何もしない）
    if (shouldShowCompletionStartButton()) {
      plusButton.disabled = true;
      plusButton.removeAttribute('title');
      plusButton.setAttribute('aria-label', 'もう一度');
      setRetrySlotInactive(true);
      if (badge) badge.style.display = '';
      return;
    }
    var prepareBusy = !!(startAudioPrepare && startAudioPrepare.busy);
    plusButton.disabled = prepareBusy || isCategoryTransitionInProgress || isNavActionLockedByAudio();
    plusButton.setAttribute('aria-label', '同じカテゴリをもう一度');
    if (prepareBusy) {
      plusButton.title = '音声を準備しています';
    } else if (isCategoryTransitionInProgress) {
      plusButton.title = 'カテゴリの切り替え中です';
    } else {
      plusButton.title = '同じカテゴリをもう一度';
    }
    setRetrySlotInactive(plusButton.disabled);
    if (badge) badge.style.display = '';
    return;
  }
  
  if (!questionCursor.answerShown) {
    plusButton.disabled = true;
    plusButton.removeAttribute('title');
    plusButton.setAttribute('aria-label', 'もう一度');
    setRetrySlotInactive(true);
    if (badge) badge.style.display = '';
    return;
  }
  
  if (isAdvanceNavBlockedByAudio() || isNavActionLockedByAudio()) {
    plusButton.disabled = true;
    plusButton.title = '音声の再生が終わるまでお待ちください';
    setRetrySlotInactive(true);
  } else {
    plusButton.disabled = false;
    plusButton.removeAttribute('title');
    setRetrySlotInactive(false);
  }
  plusButton.setAttribute('aria-label', 'もう一度');
  if (badge) badge.style.display = '';
}

/**
 * ページ（window）を上端へスクロール
 * @param {boolean} [smooth]
 */
function scrollPageToTop(smooth) {
  var useSmooth = smooth === true;
  try {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: useSmooth ? 'smooth' : 'auto' });
      return;
    }
  } catch (e) {
    // fall through
  }
  window.scrollTo(0, 0);
  if (document.documentElement) {
    document.documentElement.scrollTop = 0;
  }
  if (document.body) {
    document.body.scrollTop = 0;
  }
}

/**
 * ページ（window）を最下部へスクロール
 */
function scrollPageToBottom() {
  var top = Math.max(
    document.documentElement ? document.documentElement.scrollHeight : 0,
    document.body ? document.body.scrollHeight : 0
  );
  try {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, top);
      return;
    }
  } catch (e) {
    // fall through
  }
  if (document.documentElement) {
    document.documentElement.scrollTop = top;
  }
  if (document.body) {
    document.body.scrollTop = top;
  }
}

/**
 * 学習画面下ナビ＋余白のクリアランス（px）
 * @returns {number}
 */
function getLearningBottomNavClearancePx() {
  var navH = 58;
  try {
    var raw = window.getComputedStyle(document.documentElement)
      .getPropertyValue('--app-nav-height')
      .trim();
    if (raw) {
      var parsed = parseFloat(raw);
      if (!isNaN(parsed) && parsed > 0) {
        navH = parsed;
      }
    }
  } catch (e) {
    // ignore
  }
  // .container.learning-mode の padding-bottom（nav+12）に少し余裕
  return navH + 12 + 8;
}

/**
 * 完了メッセージ全体が固定下ナビの上に見える位置へスクロール
 */
function scrollPageToShowCompletionMessage() {
  var section = dom.completionMessageSection;
  if (!section || section.style.display === 'none') {
    scrollPageToBottom();
    return;
  }
  var clearance = getLearningBottomNavClearancePx();
  var rect = section.getBoundingClientRect();
  var pageY = window.pageYOffset ||
    (document.documentElement ? document.documentElement.scrollTop : 0) ||
    (document.body ? document.body.scrollTop : 0) ||
    0;
  var absoluteBottom = pageY + rect.bottom;
  var target = Math.max(0, absoluteBottom - window.innerHeight + clearance);
  try {
    if (typeof window.scrollTo === 'function') {
      window.scrollTo(0, target);
      return;
    }
  } catch (e) {
    // fall through
  }
  if (document.documentElement) {
    document.documentElement.scrollTop = target;
  }
  if (document.body) {
    document.body.scrollTop = target;
  }
}

/**
 * 学習完了画面：ページを上端に同期固定（カテゴリ切替後用）
 */
function maintainCompletionScrollAtTop() {
  if (!studyEnd.done) {
    return;
  }
  function pin() {
    scrollPageToTop(false);
  }
  pin();
  requestAnimationFrame(function() {
    pin();
    requestAnimationFrame(pin);
  });
}

/**
 * 学習完了画面：ページを最下部に同期固定（初回完了表示用）
 * 出題ブロック畳み後は上端固定に切り替える
 * ※最下部固定ではなく、完了メッセージが下ナビ上に収まる位置へ合わせる
 */
function maintainCompletionScrollAtBottom() {
  if (studyEnd.browseStarted) {
    maintainCompletionScrollAtTop();
    return;
  }
  if (!studyEnd.done) {
    return;
  }
  var completionSection = dom.completionMessageSection;
  if (!completionSection || completionSection.style.display === 'none') {
    return;
  }
  function pin() {
    scrollPageToShowCompletionMessage();
  }
  pin();
  requestAnimationFrame(function() {
    pin();
    requestAnimationFrame(pin);
  });
}

/**
 * 完了画面の出題／解答／note 要素を取得
 * @returns {HTMLElement[]}
 */
function getCompletionStudyFieldElements() {
  var ids = ['questionSection', 'answerSection', 'noteSection'];
  var els = [];
  for (var i = 0; i < ids.length; i++) {
    var el = document.getElementById(ids[i]);
    if (el) {
      els.push(el);
    }
  }
  return els;
}

/**
 * 完了後カテゴリ切替レイアウト：出題ブロックをフェードアウトして非表示にし、上端へスクロール
 * @param {Function} [done]
 * @param {{scrollToTop?: boolean}} [options] - false のとき End 直後。上端へは送らない
 */
function ensureCompletionBrowseLayout(done, options) {
  var after = typeof done === 'function' ? done : function() {};
  options = options || {};
  var scrollToTop = options.scrollToTop !== false;

  if (studyEnd.fieldsTimer !== null) {
    clearTimeout(studyEnd.fieldsTimer);
    studyEnd.fieldsTimer = null;
  }

  if (studyEnd.fieldsCollapsed) {
    if (scrollToTop) {
      studyEnd.browseStarted = true;
      maintainCompletionScrollAtTop();
    }
    after();
    return;
  }

  isCategoryTransitionInProgress = true;
  refreshAdvanceNavControls();

  var els = getCompletionStudyFieldElements();
  var visibleCount = 0;
  for (var i = 0; i < els.length; i++) {
    if (els[i].style.display === 'none') {
      continue;
    }
    visibleCount++;
    els[i].style.opacity = '0';
  }

  function finishCollapse() {
    studyEnd.fieldsTimer = null;
    for (var j = 0; j < els.length; j++) {
      els[j].style.display = 'none';
      els[j].style.opacity = '';
    }
    studyEnd.fieldsCollapsed = true;
    if (scrollToTop) {
      studyEnd.browseStarted = true;
      scrollPageToTop(true);
      maintainCompletionScrollAtTop();
    }
    isCategoryTransitionInProgress = false;
    refreshAdvanceNavControls();
    after();
  }

  if (visibleCount === 0) {
    finishCollapse();
    return;
  }

  studyEnd.fieldsTimer = setTimeout(finishCollapse, COMPLETION_STUDY_FIELDS_FADE_MS);
}

/**
 * 出題／解答／note を学習表示用に復帰（Start／Plus／HOME 時）
 */
function restoreCompletionStudyFields() {
  if (studyEnd.fieldsTimer !== null) {
    clearTimeout(studyEnd.fieldsTimer);
    studyEnd.fieldsTimer = null;
  }
  studyEnd.fieldsCollapsed = false;
  studyEnd.browseStarted = false;
  var questionSection = dom.questionSection;
  var answerSection = dom.answerSection;
  var noteSection = dom.noteSection;
  if (questionSection) {
    questionSection.style.display = '';
    questionSection.style.opacity = '';
  }
  if (answerSection) {
    answerSection.style.display = '';
    answerSection.style.opacity = '';
  }
  if (noteSection) {
    noteSection.style.opacity = '';
    // 表示／非表示は displayQuestion に任せる（畳み込みで none にしたあとでも一旦 none のまま）
    noteSection.style.display = 'none';
  }
}

/**
 * 完了List内の画像読み込み後にもスクロール位置を維持する
 * @param {HTMLElement|null} listContainerEl
 */
function bindCompletionListImagesToKeepScroll(listContainerEl) {
  if (!listContainerEl || !studyEnd.done) {
    return;
  }
  var imgs = listContainerEl.querySelectorAll('img');
  for (var i = 0; i < imgs.length; i++) {
    var img = imgs[i];
    if (img.complete) {
      continue;
    }
    img.addEventListener('load', maintainCompletionScrollAtBottom);
    img.addEventListener('error', maintainCompletionScrollAtBottom);
  }
}

/**
 * 学習完了時：List が見えるようページを最下部までスクロール（初回表示用）
 */
function scrollLearningContentToCompletionView() {
  if (!studyEnd.done) {
    return;
  }
  maintainCompletionScrollAtBottom();
  requestAnimationFrame(function() {
    maintainCompletionScrollAtBottom();
  });
}

/**
 * pirorin（完了効果音）再生中か
 * @returns {boolean}
 */
function isCompletionSfxPlaying_() {
  var list = uiSfx.completion;
  if (!list || !list.length) {
    return false;
  }
  for (var i = 0; i < list.length; i++) {
    var token = list[i];
    if (token && !token.ended && !token.failed && (token.handle || token.endTimer)) {
      return true;
    }
  }
  return false;
}

/**
 * 開始案内・終了案内・設問番号案内の再生中か（取得待ち含む）
 * @returns {boolean}
 */
function isCategoryAnnouncePlaying_() {
  if (typeof categoryAnnounce === 'undefined' || !categoryAnnounce) {
    return false;
  }
  if (categoryAnnounce.playing) {
    return true;
  }
  if (categoryAnnounce.playKind !== 'guide' && categoryAnnounce.playKind !== 'end' &&
      categoryAnnounce.playKind !== 'index') {
    return false;
  }
  return !!(categoryAnnounce.audio || categoryAnnounce.finish);
}

/**
 * 効果音／waiting の再生中で、進行タップを止めるか
 * （声の再生・一時停止、案内の再生後待ちは対象外）
 * @returns {boolean}
 */
function isUiEffectTapLockActive_() {
  if (uiSfx.clickPlaying || isCompletionSfxPlaying_()) {
    return true;
  }
  return !!(startAudioPrepare && startAudioPrepare.busy);
}

/**
 * Start 前準備（waiting）をキャンセル。自動 Start しない
 * @returns {boolean} キャンセルしたとき true
 */
function cancelStartAudioPrepare_() {
  if (!startAudioPrepare || !startAudioPrepare.busy) {
    return false;
  }
  startAudioPrepare.sessionGen = (startAudioPrepare.sessionGen || 0) + 1;
  startAudioPrepare.busy = false;
  startAudioPrepare.afterPrepare = '';
  isCategoryTransitionInProgress = false;
  if (typeof stopStartPrepareWaitingSfx === 'function') {
    stopStartPrepareWaitingSfx({ immediate: true });
  }
  // 追加画面の準備と共有キューのため、Start 準備だけのときだけ空にする
  if (typeof addStudy === 'undefined' || !addStudy.awaitingAudioPrepare) {
    if (typeof studyAudioPrepare !== 'undefined' && studyAudioPrepare) {
      studyAudioPrepare.queue = [];
      studyAudioPrepare.waiters = [];
      studyAudioPrepare.activeItemId = '';
    }
    if (typeof clearStudyAudioPrepareProgress_ === 'function') {
      clearStudyAudioPrepareProgress_();
    }
    // 通信中の1本を止め、待ち中の再試行と miss 後 TTS の結果を使わない
    if (typeof invalidateGasAudioFetches === 'function') {
      invalidateGasAudioFetches();
    }
    if (typeof resumeAudioPrefetchAfterStartCancel_ === 'function') {
      resumeAudioPrefetchAfterStartCancel_();
    }
  }
  if (typeof syncStartAudioPrepareUi === 'function') {
    syncStartAudioPrepareUi();
  } else if (typeof refreshAdvanceNavControls === 'function') {
    refreshAdvanceNavControls();
  }
  return true;
}

/**
 * 効果音／waiting 中のキャンセル（学習画面＝HOME、呼び出し側で画面分岐）
 */
function cancelUiEffectOrPrepareThenHome_() {
  cancelStartAudioPrepare_();
  stopCompletionSfx();
  if (typeof stopUiClickSfx === 'function') {
    stopUiClickSfx();
  }
  goToHome({ sfx: 'home' });
}

/**
 * 学習完了効果音を止める
 */
function stopCompletionSfx() {
  stopStaticSfxList(uiSfx.completion);
  uiSfx.completion = [];
  if (typeof refreshAudioLockControls_ === 'function') {
    refreshAudioLockControls_();
  }
}

/**
 * 学習完了効果音を1回再生する（ボタン効果音の終了後）
 */
function playCompletionSfx() {
  runAfterUiClickSfx(function() {
    playStaticSfx(COMPLETION_SFX_URL, uiSfx.completion, 1);
  });
}

/**
 * pirorin のあと、カテゴリ毎だけ「名前、終わり」を読む。
 */
function playCompletionSfxThenCategoryEnd_() {
  var catNo = studyEnd.categoryNo != null ? studyEnd.categoryNo : categoryCatalog.no;
  runAfterUiClickSfx(function() {
    playStaticSfx(COMPLETION_SFX_URL, uiSfx.completion, 1);
    var cat = (typeof findCatalogCategory_ === 'function') ? findCatalogCategory_(catNo) : null;
    if (!cat || typeof playCategoryEndAnnouncement_ !== 'function') {
      return;
    }
    var audio = uiSfx.completion && uiSfx.completion.length ? uiSfx.completion[0] : null;
    var spoken = false;
    function speak() {
      if (spoken || !studyEnd.done) {
        return;
      }
      spoken = true;
      playCategoryEndAnnouncement_(cat);
    }
    if (!audio || typeof audio.addEventListener !== 'function') {
      speak();
      return;
    }
    audio.addEventListener('ended', speak);
    audio.addEventListener('error', speak);
  });
}

/**
 * 静的効果音の再生を止める
 * @param {Array} list
 */
function stopStaticSfxList(list) {
  if (!list || !list.length) return;
  for (var i = 0; i < list.length; i++) {
    var token = list[i];
    if (!token) {
      continue;
    }
    token.gen = (token.gen || 0) + 1;
    token._onended = null;
    token._onerror = null;
    if (token.endTimer) {
      clearTimeout(token.endTimer);
      token.endTimer = null;
    }
    if (typeof stopPcmPlayback_ === 'function') {
      stopPcmPlayback_(token.handle);
    }
    token.handle = null;
  }
}

/**
 * 完了効果音など、終わった通知を後から付けられる再生トークン
 * @param {string} url
 * @param {Array} bucket
 * @param {number} volume
 */
function playStaticSfx(url, bucket, volume) {
  stopStaticSfxList(bucket);
  bucket.length = 0;
  var isCompletionBucket = (bucket === uiSfx.completion);
  var token = {
    gen: 1,
    handle: null,
    ended: false,
    failed: false,
    _onended: null,
    _onerror: null,
    addEventListener: function(type, fn) {
      if (type === 'ended') {
        if (token.ended) {
          fn();
          return;
        }
        token._onended = fn;
      } else if (type === 'error') {
        if (token.failed) {
          fn();
          return;
        }
        token._onerror = fn;
      }
    }
  };
  bucket.push(token);
  if (isCompletionBucket && typeof refreshAudioLockControls_ === 'function') {
    refreshAudioLockControls_();
  }
  function markCompletionSettled_() {
    if (isCompletionBucket && typeof refreshAudioLockControls_ === 'function') {
      refreshAudioLockControls_();
    }
  }
  if (typeof kickPcmAudioContext_ === 'function') {
    kickPcmAudioContext_();
  }
  if (typeof decodeSfxUrl_ !== 'function' || typeof playPcmBuffer_ !== 'function') {
    token.failed = true;
    markCompletionSettled_();
    return;
  }
  decodeSfxUrl_(buildStaticSfxUrl(url)).then(function(buffer) {
    if (token.gen !== 1) {
      return;
    }
    var endMs = Math.ceil((Number(buffer.duration) || 0) * 1000) + AUDIO_PLAY_END_GRACE_MS;
    token.endTimer = setTimeout(function() {
      token.endTimer = null;
      if (token.gen !== 1 || token.ended) {
        return;
      }
      token.ended = true;
      if (typeof stopPcmPlayback_ === 'function') {
        stopPcmPlayback_(token.handle);
      }
      token.handle = null;
      markCompletionSettled_();
      if (typeof token._onended === 'function') {
        token._onended();
      }
    }, endMs);
    token.handle = playPcmBuffer_(buffer, {
      volume: (typeof volume === 'number') ? volume : 1,
      onEnded: function() {
        if (token.gen !== 1 || token.ended) {
          return;
        }
        token.ended = true;
        if (token.endTimer) {
          clearTimeout(token.endTimer);
          token.endTimer = null;
        }
        token.handle = null;
        markCompletionSettled_();
        if (typeof token._onended === 'function') {
          token._onended();
        }
      }
    });
    if (isCompletionBucket && typeof refreshAudioLockControls_ === 'function') {
      refreshAudioLockControls_();
    }
  }).catch(function() {
    if (token.gen !== 1) {
      return;
    }
    token.failed = true;
    markCompletionSettled_();
    if (typeof token._onerror === 'function') {
      token._onerror();
    }
  });
}

/**
 * 静的効果音URL（版クエリ付き。ブラウザキャッシュ対象）
 * @param {string} url
 * @returns {string}
 */
function buildStaticSfxUrl(url) {
  var ver = (typeof window.APP_FRONT_VERSION === 'string' && window.APP_FRONT_VERSION)
    ? window.APP_FRONT_VERSION
    : '';
  return url + (ver ? ('?v=' + ver) : '');
}

function flushUiClickSfxWaiters() {
  var list = uiSfx.clickWaiters;
  uiSfx.clickWaiters = [];
  for (var i = 0; i < list.length; i++) {
    try {
      list[i]();
    } catch (e) {}
  }
}

function runAfterUiClickSfx(fn) {
  if (typeof fn !== 'function') return;
  if (!uiSfx.clickPlaying) {
    fn();
    return;
  }
  uiSfx.clickWaiters.push(fn);
}

/**
 * 効果音スロットを止める。終了コールバックは呼ばない。
 * @param {{gen?: number, handle?: object}|null} slot
 */
function stopSfxSlot_(slot) {
  if (!slot) {
    return;
  }
  slot.gen = (slot.gen || 0) + 1;
  if (slot.unlockTimer) {
    clearTimeout(slot.unlockTimer);
    slot.unlockTimer = null;
  }
  if (typeof stopPcmPlayback_ === 'function') {
    stopPcmPlayback_(slot.handle);
  }
  slot.handle = null;
}

/**
 * ボタン効果音を止める（待ち処理は実行しない）
 */
function stopUiClickSfx() {
  uiSfx.clickPlaying = false;
  uiSfx.clickSlot = null;
  uiSfx.clickWaiters = [];
  stopSfxSlot_(uiSfx.click);
  stopSfxSlot_(uiSfx.start);
  stopSfxSlot_(uiSfx.retry);
  stopSfxSlot_(uiSfx.charge);
  stopSfxSlot_(uiSfx.home);
  if (typeof stopStartPrepareWaitingSfx === 'function') {
    stopStartPrepareWaitingSfx({ immediate: true });
  }
  refreshAudioLockControls_();
}

/**
 * @param {string} slotName
 * @param {string} url
 * @returns {{url: string, gen: number, handle: object|null}}
 */
function ensureSfxSlot_(slotName, url) {
  var slot = uiSfx[slotName];
  if (!slot || slot.url !== url) {
    uiSfx[slotName] = { url: url, gen: 0, handle: null };
  }
  return uiSfx[slotName];
}

/**
 * ボタン効果音用 Audio を用意する（未作成なら生成）
 * @returns {HTMLAudioElement}
 */
function ensureUiClickSfxAudio() {
  return ensureSfxSlot_('click', UI_CLICK_SFX_URL);
}

/**
 * START効果音用スロット
 */
function ensureStartSfxAudio() {
  return ensureSfxSlot_('start', START_SFX_URL);
}

function ensureRetrySfxAudio() {
  return ensureSfxSlot_('retry', RETRY_SFX_URL);
}

/**
 * 起動時にボタン効果音を先にほどく
 */
function preloadUiClickSfx() {
  try {
    var slots = [
      ensureUiClickSfxAudio(),
      ensureStartSfxAudio(),
      ensureRetrySfxAudio(),
      ensureChargeSfxAudio(),
      ensureHomeSfxAudio(),
      ensureWaitingSfxAudio(),
      ensureLostSfxAudio()
    ];
    var urls = [];
    var i;
    for (i = 0; i < slots.length; i++) {
      if (slots[i] && slots[i].url) {
        urls.push(buildStaticSfxUrl(slots[i].url));
      }
    }
    urls.push(buildStaticSfxUrl(COMPLETION_SFX_URL));
    if (typeof sfxStock !== 'undefined' && sfxStock) {
      sfxStock.target = urls.length;
      sfxStock.ready = 0;
      sfxStock.byUrl = {};
      sfxStock.inventoryReady = false;
    }
    for (i = 0; i < urls.length; i++) {
      if (typeof preloadPcmUrl_ === 'function') {
        preloadPcmUrl_(urls[i]);
      }
    }
  } catch (e) {}
}

/**
 * 効果音開始を優先し、画面遷移などは次ティックへ回す
 * @param {function(): void} fn
 */
function playUiClickSfxThen(fn) {
  playUiClickSfx();
  if (typeof fn !== 'function') {
    return;
  }
  setTimeout(fn, 0);
}

/**
 * START効果音開始を優先し、画面遷移などは次ティックへ回す
 * @param {function(): void} fn
 */
function playStartSfxThen(fn) {
  playStartSfx();
  if (typeof fn !== 'function') {
    return;
  }
  setTimeout(fn, 0);
}

function playRetrySfxThen(fn) {
  playRetrySfx();
  if (typeof fn !== 'function') {
    return;
  }
  setTimeout(fn, 0);
}

/**
 * 指定スロットをボタン効果音として再生する
 * @param {{url: string, gen: number, handle: object|null}} slot
 */
function playButtonSfxAudio_(slot) {
  stopCompletionSfx();
  stopCurrentAudioPlayback({ skipButtonUpdate: true, keepAudioQueue: false });
  uiSfx.clickWaiters = [];
  if (slot !== uiSfx.click) {
    stopSfxSlot_(uiSfx.click);
  }
  if (slot !== uiSfx.start) {
    stopSfxSlot_(uiSfx.start);
  }
  if (slot !== uiSfx.retry) {
    stopSfxSlot_(uiSfx.retry);
  }
  if (slot !== uiSfx.charge) {
    stopSfxSlot_(uiSfx.charge);
  }
  if (slot !== uiSfx.home) {
    stopSfxSlot_(uiSfx.home);
  }
  if (slot !== uiSfx.lost) {
    stopSfxSlot_(uiSfx.lost);
  }
  if (typeof stopStartPrepareWaitingSfx === 'function') {
    stopStartPrepareWaitingSfx({ immediate: true });
  }
  if (!slot) {
    return;
  }
  kickPcmAudioContext_();
  stopSfxSlot_(slot);
  slot.gen += 1;
  var gen = slot.gen;
  uiSfx.clickPlaying = true;
  uiSfx.clickSlot = slot;
  refreshAudioLockControls_();
  function finishSlot_(failed) {
    if (slot.gen !== gen || uiSfx.clickSlot !== slot) {
      return;
    }
    uiSfx.clickPlaying = false;
    uiSfx.clickSlot = null;
    flushUiClickSfxWaiters();
    refreshAudioLockControls_();
    if (failed) {
      return;
    }
  }
  if (typeof decodeSfxUrl_ !== 'function' || typeof playPcmBuffer_ !== 'function') {
    finishSlot_(true);
    return;
  }
  decodeSfxUrl_(buildStaticSfxUrl(slot.url)).then(function(buffer) {
    if (slot.gen !== gen) {
      return;
    }
    var unlockMs = Math.ceil((Number(buffer.duration) || 0) * 1000) + AUDIO_PLAY_END_GRACE_MS;
    slot.unlockTimer = setTimeout(function() {
      slot.unlockTimer = null;
      if (slot.handle && typeof stopPcmPlayback_ === 'function') {
        stopPcmPlayback_(slot.handle);
        slot.handle = null;
      }
      finishSlot_(false);
    }, unlockMs);
    slot.handle = playPcmBuffer_(buffer, {
      volume: UI_CLICK_SFX_VOLUME,
      onEnded: function() {
        if (slot.unlockTimer) {
          clearTimeout(slot.unlockTimer);
          slot.unlockTimer = null;
        }
        slot.handle = null;
        finishSlot_(false);
      }
    });
  }).catch(function() {
    finishSlot_(true);
  });
}

/**
 * 効果音／本問音声ロックに合わせて START と中央ボタンを更新する
 */
function refreshAudioLockControls_() {
  updateNavAnswerButton();
  updateStartButtonEnabled();
  updatePlusButton();
}

/**
 * Ans / Next / End / 完了画面 Next の効果音
 */
function playUiClickSfx() {
  playButtonSfxAudio_(ensureUiClickSfxAudio());
}

/**
 * トップ START / 学習完了時 Start の効果音
 */
function playStartSfx() {
  playButtonSfxAudio_(ensureStartSfxAudio());
}

function playRetrySfx() {
  playButtonSfxAudio_(ensureRetrySfxAudio());
}

function ensureChargeSfxAudio() {
  return ensureSfxSlot_('charge', CHARGE_SFX_URL);
}

function playChargeSfx() {
  playButtonSfxAudio_(ensureChargeSfxAudio());
}

function ensureHomeSfxAudio() {
  return ensureSfxSlot_('home', HOME_SFX_URL);
}

function playHomeSfx() {
  playButtonSfxAudio_(ensureHomeSfxAudio());
}

function ensureWaitingSfxAudio() {
  return ensureSfxSlot_('waiting', WAITING_SFX_URL);
}

function ensureLostSfxAudio() {
  return ensureSfxSlot_('lost', LOST_SFX_URL);
}

/**
 * 準備失敗・学習不可の効果音（n 回連続）
 * @param {number} [times]
 * @param {function(): void} [onDone]
 */
function playLostSfx(times, onDone) {
  var n = Math.max(1, Number(times) || 1);
  var done = typeof onDone === 'function' ? onDone : function() {};
  var i = 0;
  function next() {
    if (i >= n) {
      done();
      return;
    }
    i += 1;
    playButtonSfxAudio_(ensureLostSfxAudio());
    if (i < n) {
      setTimeout(next, 700);
      return;
    }
    setTimeout(done, 700);
  }
  next();
}

/**
 * waiting のフェード用タイマーを消す
 */
function clearWaitingSfxFadeTimer_() {
  if (uiSfx.waitingFadeTimer) {
    clearTimeout(uiSfx.waitingFadeTimer);
    clearInterval(uiSfx.waitingFadeTimer);
    uiSfx.waitingFadeTimer = null;
  }
}

/**
 * waiting の開始遅延タイマーを消す
 */
function clearWaitingSfxArmTimer_() {
  if (uiSfx.waitingArmTimer) {
    clearTimeout(uiSfx.waitingArmTimer);
    uiSfx.waitingArmTimer = null;
  }
}

/**
 * PCM の音量を目標まで段階的に変える
 * @param {{gain?: GainNode}|null} handle
 * @param {number} targetVol
 * @param {number} fadeMs
 * @param {function(): void} [onDone]
 */
function fadeSfxVolume_(handle, targetVol, fadeMs, onDone) {
  clearWaitingSfxFadeTimer_();
  if (!handle || !handle.gain) {
    if (typeof onDone === 'function') {
      onDone();
    }
    return;
  }
  var steps = Math.max(4, Math.round((fadeMs || 300) / 50));
  var from = Number(handle.gain.gain.value) || 0;
  var to = Math.max(0, Math.min(1, targetVol));
  var i = 0;
  if (fadeMs <= 0 || Math.abs(from - to) < 0.01) {
    try {
      handle.gain.gain.value = to;
    } catch (eVol) {}
    if (typeof onDone === 'function') {
      onDone();
    }
    return;
  }
  uiSfx.waitingFadeTimer = setInterval(function() {
    i += 1;
    var t = Math.min(1, i / steps);
    try {
      handle.gain.gain.value = from + (to - from) * t;
    } catch (eStep) {}
    if (t >= 1) {
      clearWaitingSfxFadeTimer_();
      if (typeof onDone === 'function') {
        onDone();
      }
    }
  }, Math.max(16, Math.round((fadeMs || 300) / steps)));
}

/**
 * Start前準備の waiting 1サイクル（末尾フェード→再送）
 */
/**
 * waiting ループの次サイクルを間隔空けて予約
 */
function scheduleNextWaitingSfxCycle_() {
  clearWaitingSfxArmTimer_();
  uiSfx.waitingArmTimer = setTimeout(function() {
    uiSfx.waitingArmTimer = null;
    if (!uiSfx.waitingLoopActive || !startAudioPrepare.busy) {
      return;
    }
    playWaitingSfxCycle_();
  }, WAITING_SFX_GAP_MS);
}

function playWaitingSfxCycle_() {
  if (!uiSfx.waitingLoopActive || !startAudioPrepare.busy) {
    return;
  }
  kickPcmAudioContext_();
  var slot = ensureWaitingSfxAudio();
  clearWaitingSfxFadeTimer_();
  stopPcmPlayback_(slot.handle);
  slot.handle = null;
  uiSfx.waitingGen = (uiSfx.waitingGen || 0) + 1;
  var gen = uiSfx.waitingGen;
  if (typeof decodeSfxUrl_ !== 'function' || typeof playPcmBuffer_ !== 'function') {
    uiSfx.waitingLoopActive = false;
    return;
  }
  decodeSfxUrl_(buildStaticSfxUrl(slot.url)).then(function(buffer) {
    if (gen !== uiSfx.waitingGen || !uiSfx.waitingLoopActive || !startAudioPrepare.busy) {
      return;
    }
    var rate = WAITING_SFX_PLAYBACK_RATE;
    var advanced = false;
    function advanceCycle_() {
      if (advanced || gen !== uiSfx.waitingGen) {
        return;
      }
      advanced = true;
      clearWaitingSfxFadeTimer_();
      if (uiSfx.waitingLoopActive && startAudioPrepare.busy) {
        scheduleNextWaitingSfxCycle_();
      }
    }
    var handle = playPcmBuffer_(buffer, {
      volume: WAITING_SFX_VOLUME,
      playbackRate: rate,
      onEnded: advanceCycle_
    });
    slot.handle = handle;
    var durSec = Number(buffer.duration);
    if (!isFinite(durSec) || durSec <= 0.2) {
      return;
    }
    var wallDurMs = Math.floor((durSec / rate) * 1000);
    var fadeMs = Math.min(WAITING_SFX_FADE_OUT_MS, Math.floor(wallDurMs * 0.45));
    var startFadeMs = Math.max(0, wallDurMs - fadeMs);
    uiSfx.waitingFadeTimer = setTimeout(function() {
      uiSfx.waitingFadeTimer = null;
      if (gen !== uiSfx.waitingGen) {
        return;
      }
      fadeSfxVolume_(handle, 0, fadeMs, function() {
        stopPcmPlayback_(handle);
        if (slot.handle === handle) {
          slot.handle = null;
        }
        advanceCycle_();
      });
    }, startFadeMs);
  }).catch(function() {
    if (gen !== uiSfx.waitingGen) {
      return;
    }
    clearWaitingSfxFadeTimer_();
    uiSfx.waitingLoopActive = false;
  });
}

/**
 * Start前準備中：waiting.mp3 を控え目にフェードアウトループ
 */
function startStartPrepareWaitingSfx() {
  stopStartPrepareWaitingSfx({ immediate: true });
  uiSfx.waitingLoopActive = true;
  clearWaitingSfxArmTimer_();
  uiSfx.waitingArmTimer = setTimeout(function() {
    uiSfx.waitingArmTimer = null;
    if (!uiSfx.waitingLoopActive || !startAudioPrepare.busy) {
      return;
    }
    playWaitingSfxCycle_();
  }, WAITING_SFX_START_DELAY_MS);
}

/**
 * Start前準備の waiting を止める
 * @param {{immediate?: boolean}} [options]
 */
function stopStartPrepareWaitingSfx(options) {
  options = options || {};
  uiSfx.waitingLoopActive = false;
  uiSfx.waitingGen = (uiSfx.waitingGen || 0) + 1;
  clearWaitingSfxArmTimer_();
  var slot = uiSfx.waiting;
  var handle = slot && slot.handle;
  if (!handle) {
    clearWaitingSfxFadeTimer_();
    return;
  }
  if (options.immediate) {
    clearWaitingSfxFadeTimer_();
    stopPcmPlayback_(handle);
    slot.handle = null;
    return;
  }
  fadeSfxVolume_(handle, 0, WAITING_SFX_STOP_FADE_MS, function() {
    stopPcmPlayback_(handle);
    if (slot.handle === handle) {
      slot.handle = null;
    }
  });
}

function cancelStartWaitCharge() {
  if (!uiSfx.pendingCharge) {
    return;
  }
  uiSfx.pendingCharge = false;
  playUiClickSfx();
}

function isStartWaitChargeReady_() {
  return studyEnd.done
    && !isCategoryTransitionInProgress
    && shouldShowCompletionStartButton()
    && categoryCatalog.items
    && categoryCatalog.items.length > 0;
}

function tryPlayStartWaitCharge() {
  if (!uiSfx.pendingCharge) {
    return;
  }
  if (isCategoryTransitionInProgress) {
    return;
  }
  if (!isStartWaitChargeReady_()) {
    uiSfx.pendingCharge = false;
    return;
  }
  uiSfx.pendingCharge = false;
  if (!studyEnd.done || !shouldShowCompletionStartButton()) {
    return;
  }
  if (!categoryCatalog.items || categoryCatalog.items.length === 0) {
    return;
  }
  studyEnd.afterL9Next = true;
  var bothOn = typeof areBothReadTogglesOn === 'function' && areBothReadTogglesOn();
  var cat = (typeof findCategoryByNo === 'function' && categoryCatalog.no != null)
    ? findCategoryByNo(categoryCatalog.no)
    : ((typeof findCatalogCategory_ === 'function') ? findCatalogCategory_(categoryCatalog.no) : null);
  var complete = !!(cat && typeof isCategoryLearningSetComplete === 'function' &&
    isCategoryLearningSetComplete(cat));
  // 両方オンかつ未完成：waiting → L0 → 完了後 L10（charge は鳴らさない）
  if (bothOn && !complete) {
    if (typeof startLearningAfterAudioPrepare === 'function') {
      startLearningAfterAudioPrepare({ afterPrepare: 'l10' });
    }
    return;
  }
  // 一覧が得られ Start になったので charge。どちらかオフなら開始案内は読まない
  playChargeSfx();
  if (!bothOn) {
    return;
  }
  if (typeof announceLandedCategoryGuide_ === 'function') {
    announceLandedCategoryGuide_();
  }
}

/**
 * 完了直後の Category / <<>> を、最初の Next またはドロップダウン操作から出す
 * @param {boolean} showCategorySelect - カテゴリ毎の Next ではドロップダウンを開く
 */
function revealCompletionBrowseChrome(showCategorySelect) {
  studyEnd.browseStarted = true;
  if (showCategorySelect) {
    showLearningCategorySelect();
  }
  updateListNavButtons();
}

/**
 * 完了メッセージを List のあとに出す（フェード完了後）
 */
function presentCompletionCongratsMessage() {
  var completionSection = dom.completionMessageSection;
  var completionMessageText = document.querySelector('#completionMessage .completion-message-text');
  var completionMessageIcon = dom.completionMessageIcon;
  if (!completionSection || !completionMessageText || !completionMessageIcon) {
    return;
  }
  if (studyEnd.iconTimer !== null) {
    clearTimeout(studyEnd.iconTimer);
    studyEnd.iconTimer = null;
  }
  studyEnd.congratsCleared = false;

  var randomMessageIndex = Math.floor(Math.random() * COMPLETION_MESSAGES.length);
  var message = COMPLETION_MESSAGES[randomMessageIndex];
  var randomImageIndex = Math.floor(Math.random() * COMPLETION_MESSAGE_IMAGES.length);
  var imageFileName = COMPLETION_MESSAGE_IMAGES[randomImageIndex];

  completionMessageText.textContent = message;
  completionMessageText.style.color = '';
  completionMessageIcon.src = 'img/msg/' + imageFileName;

  completionSection.style.display = 'block';
  completionMessageIcon.style.visibility = 'hidden';
  completionMessageIcon.style.opacity = '0';
  completionMessageIcon.style.transform = 'scale(0.8)';

  studyEnd.iconTimer = setTimeout(function() {
    studyEnd.iconTimer = null;
    if (!studyEnd.done || studyEnd.congratsCleared) {
      return;
    }
    completionMessageIcon.style.visibility = 'visible';
    requestAnimationFrame(function() {
      completionMessageIcon.style.opacity = '1';
      completionMessageIcon.style.transform = 'scale(1)';
      scrollLearningContentToCompletionView();
    });
  }, 500);
}

function showCompletionMessage() {
  rememberLastQuestionRedoFromSession_();
  playCompletionSfxThenCategoryEnd_();
  updateFieldEditPencils();
  scheduleAudioPrefetch();
  studyEnd.categoryNo = categoryCatalog.no;
  studyEnd.browseStarted = false;
  // カテゴリ毎：完了直後に次カテゴリ先頭を同期（A/B の着地を揃える）
  if (typeof saveResumeAfterCategoryComplete_ === 'function') {
    saveResumeAfterCategoryComplete_(categoryCatalog.no);
  }
  if (typeof enterCompletionEndAnnounceReplay_ === 'function') {
    enterCompletionEndAnnounceReplay_();
  }

  var completionSection = dom.completionMessageSection;
  if (completionSection) {
    completionSection.style.display = 'none';
  }
  hideLearningCategorySelect();

  if (questionList.original.length > 0) {
    categoryCatalog.items = questionList.original.slice();
    categoryCatalog.byNo[String(categoryCatalog.no)] = categoryCatalog.items.slice();
  }
  questionList.selected = [];
  studyEnd.categorySession = true;
  showCompletionListSection();
  displayList();
  loadCategories({
    preserveValue: categoryCatalog.no,
    quiet: true
  });
  setLearningNavIconsCategoryMode();
  refreshAdvanceNavControls();
  updateListNavButtons();

  ensureCompletionBrowseLayout(function() {
    presentCompletionCongratsMessage();
    scrollLearningContentToCompletionView();
  }, { scrollToTop: false });
}

/**
 * Next / << / >> 時：文言・アイコンを透明にする（文字はそのまま残し領域を維持）
 */
function hideCompletionCongratsMessage() {
  if (studyEnd.iconTimer !== null) {
    clearTimeout(studyEnd.iconTimer);
    studyEnd.iconTimer = null;
  }
  studyEnd.congratsCleared = true;

  var completionMessageText = document.querySelector('#completionMessage .completion-message-text');
  var completionMessageIcon = dom.completionMessageIcon;
  if (completionMessageText) {
    completionMessageText.style.color = 'transparent';
  }
  if (completionMessageIcon) {
    // visibility:hidden だとレイアウトが変わる場合があるため opacity のみ
    completionMessageIcon.style.visibility = 'visible';
    completionMessageIcon.style.opacity = '0';
    completionMessageIcon.style.transform = 'scale(1)';
  }
}

// 学習完了メッセージを非表示（HOME／再学習開始時など、領域ごと閉じる）
function hideCompletionMessage() {
  stopCompletionSfx();
  if (studyEnd.iconTimer !== null) {
    clearTimeout(studyEnd.iconTimer);
    studyEnd.iconTimer = null;
  }
  studyEnd.congratsCleared = false;
  restoreCompletionStudyFields();

  var completionSection = dom.completionMessageSection;
  var completionMessageText = document.querySelector('#completionMessage .completion-message-text');
  var completionMessageIcon = dom.completionMessageIcon;
  if (completionSection) {
    completionSection.style.display = 'none';
  }
  if (completionMessageText) {
    completionMessageText.textContent = '';
    completionMessageText.style.color = '';
  }
  if (completionMessageIcon) {
    completionMessageIcon.src = '';
    completionMessageIcon.style.visibility = '';
    completionMessageIcon.style.opacity = '';
    completionMessageIcon.style.transform = '';
  }
  hideLearningCategorySelect();
  hideCompletionListSection();
}

/**
 * 完了カテゴリの次（表示中の並び）。最後の次は先頭。1件ならそのカテゴリ。
 * @param {string|number} completedNo
 * @returns {string|number|null}
 */
function nextVisibleCategoryNoAfter(completedNo) {
  var visible = getVisibleCategories();
  if (!visible.length) {
    return null;
  }
  var idx = -1;
  for (var i = 0; i < visible.length; i++) {
    if (String(visible[i].no) === String(completedNo)) {
      idx = i;
      break;
    }
  }
  var next = visible[(idx + 1) % visible.length];
  return next ? next.no : null;
}

// ホームに戻る
function clearHomeTextSelection() {
  function clearOnce() {
    var sel = window.getSelection ? window.getSelection() : null;
    if (sel && sel.removeAllRanges) sel.removeAllRanges();
  }
  clearOnce();
  requestAnimationFrame(clearOnce);
}

/**
 * 連続3タップ：一つ前の再生状態へ戻す
 * @param {string} state
 * @returns {boolean}
 */
function runContinuousTripleChain_(state) {
  if (state === 'L4') {
    if (typeof playQuestionIndexAnnounceThen_ === 'function') {
      var item = (typeof getCurrentLearningItem === 'function') ? getCurrentLearningItem() : null;
      var effectiveQuestion = item && typeof getEffectiveQuestion === 'function'
        ? getEffectiveQuestion(item)
        : null;
      var playQ = !!((typeof readToggle !== 'undefined' && readToggle && readToggle.question) &&
        effectiveQuestion && typeof isImageUrl === 'function' && !isImageUrl(effectiveQuestion));
      playQuestionIndexAnnounceThen_({ playQuestion: playQ });
      return true;
    }
    return false;
  }
  if (state === 'L6') {
    if (typeof returnToQuestionPhaseFromAnswerChain_ === 'function') {
      returnToQuestionPhaseFromAnswerChain_();
      return true;
    }
    return false;
  }
  if (state === 'L3') {
    return returnFromIndexAnnounceChain_();
  }
  if (state === 'L1') {
    return goToPreviousCategoryEndAnnounceChain_();
  }
  if (state === 'L8') {
    return !!restartLastCompletedQuestionLearning_();
  }
  if (state === 'L10') {
    return goBackToCompletedCategoryEndAnnounceChain_();
  }
  return false;
}

/**
 * L3 連続3タップ：1問目は開始案内、2問目以降は前問の解答
 * @returns {boolean}
 */
function returnFromIndexAnnounceChain_() {
  if (typeof stopCategoryAnnounce === 'function') {
    stopCategoryAnnounce({ cancelPending: true });
  }
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(categoryCatalog.no)
    : null;
  var pos = (typeof resolveQuestionIndexAnnouncePosition_ === 'function')
    ? resolveQuestionIndexAnnouncePosition_(cat)
    : { index1: (questionCursor && questionCursor.index ? questionCursor.index + 1 : 1) };
  var sessionIdx = questionCursor && typeof questionCursor.index === 'number'
    ? questionCursor.index
    : 0;
  var isFirst = !(pos && pos.index1 > 1);
  if (isFirst) {
    var text = (typeof buildCategoryGuideText_ === 'function')
      ? buildCategoryGuideText_(cat)
      : '';
    if (!cat || !text || typeof playCategoryPhrase_ !== 'function') {
      return false;
    }
    if (typeof enterCategoryGuideWait_ === 'function') {
      enterCategoryGuideWait_(cat, function() {
        displayQuestion();
      });
    }
    playCategoryPhrase_(text, cat.no, { saveDrive: true, markHeard: true });
    return true;
  }
  if (sessionIdx > 0) {
    questionCursor.index = sessionIdx - 1;
  } else if (!insertPreviousCategoryQuestionForChain_(cat)) {
    return false;
  }
  questionCursor.skipNextAnsStats = true;
  fieldPlay.skipNextQuestionAutoplay = true;
  displayQuestion();
  showAnswer();
  if (typeof playFieldAudio === 'function') {
    playFieldAudio('answer', false);
  }
  return true;
}

/**
 * 再開先頭が2問目以降のとき、カテゴリ順の前問をセッション先頭へ入れる
 * @param {Object|null} cat
 * @returns {boolean}
 */
function insertPreviousCategoryQuestionForChain_(cat) {
  var raw = (cat && typeof getCategoryStudyItemsSorted_ === 'function')
    ? getCategoryStudyItemsSorted_(cat.no)
    : [];
  var cur = (typeof getCurrentLearningItem === 'function') ? getCurrentLearningItem() : null;
  if (!cur || !raw.length) {
    return false;
  }
  var i;
  var at = -1;
  for (i = 0; i < raw.length; i++) {
    if (raw[i] && cur.id != null && String(raw[i].id) === String(cur.id)) {
      at = i;
      break;
    }
  }
  if (at <= 0) {
    return false;
  }
  var prev = raw[at - 1];
  if (!prev) {
    return false;
  }
  categoryCatalog.items = [prev].concat(categoryCatalog.items || []);
  if (questionList.original && questionList.original.length) {
    questionList.original = [prev].concat(questionList.original);
  }
  if (questionCursor.completed && questionCursor.completed.length) {
    questionCursor.completed = questionCursor.completed.map(function(n) {
      return n + 1;
    });
  }
  questionCursor.index = 0;
  questionCursor.item = prev;
  return true;
}

/**
 * L1 連続3タップ：先頭カテゴリ以外は前カテゴリの終了案内へ
 * @returns {boolean}
 */
function goToPreviousCategoryEndAnnounceChain_() {
  if (typeof getVisibleCategories !== 'function') {
    return false;
  }
  var list = getVisibleCategories();
  var cur = categoryCatalog && categoryCatalog.no != null ? String(categoryCatalog.no) : '';
  var i;
  var prev = null;
  for (i = 0; i < list.length; i++) {
    if (list[i] && String(list[i].no) === cur) {
      if (i > 0) {
        prev = list[i - 1];
      }
      break;
    }
  }
  if (!prev) {
    return false;
  }
  return openCategoryEndAnnounceForChain_(prev.no);
}

/**
 * L10 連続3タップ：完了したカテゴリの終了案内へ戻す
 * @returns {boolean}
 */
function goBackToCompletedCategoryEndAnnounceChain_() {
  var no = (typeof studyEnd !== 'undefined' && studyEnd && studyEnd.categoryNo != null)
    ? studyEnd.categoryNo
    : null;
  if (no == null || no === '') {
    return false;
  }
  return openCategoryEndAnnounceForChain_(no);
}

/**
 * 指定カテゴリへ切り替え、終了案内を先頭から再生する
 * @param {string|number} categoryNo
 * @returns {boolean}
 */
function openCategoryEndAnnounceForChain_(categoryNo) {
  if (categoryNo == null || categoryNo === '') {
    return false;
  }
  if (typeof stopCategoryAnnounce === 'function') {
    stopCategoryAnnounce({ cancelPending: true });
  }
  if (typeof clearCategoryGuideWait_ === 'function') {
    clearCategoryGuideWait_();
  }
  releaseCurrentAudioElement();
  fieldPlay.field = null;
  categoryCatalog.no = categoryNo;
  var items = (typeof getItemsForCategoryFromLocal === 'function')
    ? getItemsForCategoryFromLocal(categoryNo).slice()
    : [];
  categoryCatalog.items = items;
  questionList.selected = [];
  studyEnd.done = true;
  studyEnd.categoryNo = categoryNo;
  studyEnd.browseStarted = false;
  studyEnd.categorySession = true;
  var learningSelect = dom.learningCategorySelect;
  if (learningSelect) {
    learningSelect.value = String(categoryNo);
    if (typeof syncCustomCategorySelect === 'function') {
      syncCustomCategorySelect(learningSelect);
    }
  }
  if (typeof hideLearningCategorySelect === 'function') {
    hideLearningCategorySelect();
  }
  if (typeof showCompletionListSection === 'function') {
    showCompletionListSection();
  }
  if (typeof displayList === 'function') {
    displayList();
  }
  if (typeof rememberLastQuestionRedoFromSession_ === 'function') {
    rememberLastQuestionRedoFromSession_();
  }
  if (typeof enterCompletionEndAnnounceReplay_ === 'function') {
    enterCompletionEndAnnounceReplay_();
  }
  var cat = (typeof findCatalogCategory_ === 'function')
    ? findCatalogCategory_(categoryNo)
    : null;
  if (typeof playCategoryEndAnnouncement_ === 'function') {
    playCategoryEndAnnouncement_(cat);
  }
  if (typeof refreshAdvanceNavControls === 'function') {
    refreshAdvanceNavControls();
  }
  return true;
}

function goToHome(options) {
  options = options || {};
  if (isCategoryTransitionInProgress) return;
  // 出題／解答の再生・取得・一時停止中も緊急HOME可（音声は止めてから戻る）
  
  // 万一の抜け対策：再生中音声を停止してから遷移する
  cancelStartAudioPrepare_();
  clearLastQuestionRedoMemory_();
  if (typeof clearBodyTripleChain_ === 'function') {
    clearBodyTripleChain_();
  }
  if (typeof clearCategoryGuideWait_ === 'function') {
    clearCategoryGuideWait_();
  }
  if (typeof clearCompletionAnnounceReplay_ === 'function') {
    clearCompletionAnnounceReplay_();
  }
  flushPendingAnsSheetPersist();
  stopCurrentAudioPlayback();
  cancelStartWaitCharge();
  stopCompletionSfx();
  stopUiClickSfx();
  clearAudioSourceDebug();
  
  // ストップウォッチを停止
  stopStopwatch();
  questionCursor.item = null;
  
  // 完了時カテゴリナビ用アイコンを通常に戻す
  setLearningNavIconsNormal();
  
  // 画面遷移
  var screen2 = dom.screen2;
  var screen1 = dom.screen1;
  var leftLearningScreen = !!(screen2 && screen2.classList.contains('active'));
  if (screen2) screen2.classList.remove('active');
  if (screen1) screen1.classList.add('active');
  
  // トグルボタンの位置を更新（screen1に戻った時）
  requestAnimationFrame(function() {
    requestAnimationFrame(syncAppHeaderHeight);
  });
  
  // コンテナのパディングを元に戻す
  var container = document.querySelector('.container');
  if (container) container.classList.remove('learning-mode');
  
  // 出題画面HOMEは今回学習分を維持。完了後HOMEはカテゴリ全問へ戻す
  var homeFromIncompleteLearning = !studyEnd.done;
  var incompleteSessionItems = homeFromIncompleteLearning ? categoryCatalog.items.slice() : [];
  if (!homeFromIncompleteLearning) {
    var shownNo = categoryCatalog.no;
    if (options.advanceToCategoryNo != null && options.advanceToCategoryNo !== '') {
      shownNo = options.advanceToCategoryNo;
      categoryCatalog.no = shownNo;
    }
    var sameCompleted = studyEnd.categoryNo != null && String(shownNo) === String(studyEnd.categoryNo);
    // 完了カテゴリのまま HOME（4タップ等）：先頭からやり直せるよう続きをクリア
    if (sameCompleted && typeof saveResumeAfterId === 'function') {
      saveResumeAfterId(null, { sync: false });
    }
    if (sameCompleted && questionList.original.length > 0) {
      categoryCatalog.items = questionList.original.slice();
    } else if (shownNo != null && shownNo !== '') {
      var shownItems = getItemsForCategoryFromLocal(shownNo).slice();
      categoryCatalog.items = shownItems;
    }
  } else if (homeFromIncompleteLearning) {
    categoryCatalog.items = incompleteSessionItems;
  }
  questionList.selected = [];
  questionList.original = [];
  
  // 学習完了メッセージを非表示（初期画面List描画前に完了フラグを戻す）
  hideCompletionMessage();
  studyEnd.categoryNo = null;
  studyEnd.categorySession = false;
  studyEnd.done = false;
  studyEnd.startGuidePath = 'top';
  studyEnd.afterL9Next = false;
  syncLearningCompletedScreenClass();
  
  if (categoryCatalog.items.length > 0) {
    // Listを再描画（メモリ上の retry_count / total_study_count / duration / last_date を反映）
    displayList();
    syncCategoryLastDateFromList();
    updateListNavButtons();
  }
  
  // カテゴリ一覧を再取得し、ドロップダウンの最終学習日をシート集計でも更新
  if (categoryCatalog.no != null && categoryCatalog.no !== '') {
    loadCategories({
      preserveValue: categoryCatalog.no,
      quiet: true
    });
  }
  
  updateLearningLockedSideMenuControls();
  ensureAudioPrefetchInventory();
  if (categoryCatalog.no != null && categoryCatalog.no !== '') {
    saveLastHomeCategoryNo(categoryCatalog.no);
  }

  if (options.sfx === 'charge') {
    playChargeSfx();
  } else if (options.sfx === 'home') {
    playHomeSfx();
  }
  if (options.sfx === 'charge' &&
      typeof announceLandedCategoryGuide_ === 'function') {
    announceLandedCategoryGuide_();
  }

  if (leftLearningScreen) clearHomeTextSelection();
  
  // 学習時間はリセットしない（継続）
}
